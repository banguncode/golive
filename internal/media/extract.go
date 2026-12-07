package media

import (
	"context"
	"errors"
	"fmt"
	"html"
	"io"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"time"

	"github.com/chromedp/cdproto/network"
	"github.com/chromedp/chromedp"
)

const extractUA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36"

// Extractor sniffs the first direct HLS or HTTP-FLV stream URL from a webpage.
// It tries a fast HTTP HTML/JSON scan first, then falls back to headless Chromium.
type Extractor struct {
	ChromePath  string
	UserDataDir string
	mu          sync.Mutex
}

// FindChrome locates a Chromium or Chrome executable on the host.
func FindChrome(configured string) string {
	if configured != "" {
		if p, err := exec.LookPath(configured); err == nil {
			return p
		}
		if _, err := os.Stat(configured); err == nil {
			return configured
		}
	}
	candidates := []string{
		"chromium-browser",
		"chromium",
		"google-chrome",
		"google-chrome-stable",
		"/usr/bin/chromium-browser",
		"/usr/bin/chromium",
		`C:\Program Files\Google\Chrome\Application\chrome.exe`,
		`C:\Program Files (x86)\Google\Chrome\Application\chrome.exe`,
		`C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`,
	}
	for _, c := range candidates {
		if p, err := exec.LookPath(c); err == nil {
			return p
		}
		if _, err := os.Stat(c); err == nil {
			return c
		}
	}
	return ""
}

// MatchStreamURL checks whether raw (or its HTTP content-type) is a direct HLS
// or HTTP-FLV stream URL and returns its detected type.
func MatchStreamURL(raw, contentType string) (string, bool) {
	u, err := url.Parse(raw)
	if err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.Host == "" {
		return "", false
	}
	lowerPath := strings.ToLower(u.Path)
	if strings.Contains(lowerPath, ".m3u8") {
		return TypeHLS, true
	}
	if strings.Contains(lowerPath, ".flv") {
		return TypeFLV, true
	}
	ct := strings.ToLower(contentType)
	if strings.Contains(ct, "mpegurl") {
		return TypeHLS, true
	}
	if strings.Contains(ct, "x-flv") || strings.Contains(ct, "video/flv") {
		return TypeFLV, true
	}
	return "", false
}

var reEmbeddedStream = regexp.MustCompile(`https?://[^\s"'<>\\]+\.(?:flv|m3u8)(?:\?[^\s"'<>\\]*)?`)

// ScanStreamURLsInText finds the first direct .flv or .m3u8 URL embedded in an
// HTML or JSON payload, normalizing single- and double-escaped JSON/HTML sequences.
func ScanStreamURLsInText(body string) (string, string, bool) {
	if body == "" {
		return "", "", false
	}
	normalized := strings.NewReplacer(
		`\\u002F`, `/`,
		`\\u002f`, `/`,
		`\\u0026`, `&`,
		`\\u003D`, `=`,
		`\\u003d`, `=`,
		`\\u003F`, `?`,
		`\\u003f`, `?`,
		`\\/`, `/`,
		`\"`, `"`,
		`\u002F`, `/`,
		`\u002f`, `/`,
		`\u0026`, `&`,
		`\u003D`, `=`,
		`\u003d`, `=`,
		`\u003F`, `?`,
		`\u003f`, `?`,
		`\/`, `/`,
	).Replace(body)
	normalized = html.UnescapeString(normalized)

	matches := reEmbeddedStream.FindAllString(normalized, 20)
	for _, m := range matches {
		cleaned := strings.TrimRight(m, `.,;)}]"'`)
		if typ, ok := MatchStreamURL(cleaned, ""); ok {
			return cleaned, typ, true
		}
	}
	return "", "", false
}

// Extract returns the first captured .m3u8 or .flv stream URL for pageURL.
func (e *Extractor) Extract(ctx context.Context, pageURL string, allowPrivate bool) (*Source, error) {
	pageURL = strings.TrimSpace(pageURL)
	if pageURL == "" || len(pageURL) > 2048 || controlChars.MatchString(pageURL) {
		return nil, fmt.Errorf("%w: url is empty or contains invalid characters", ErrInvalidSource)
	}
	if src, err := ParseSource(ctx, pageURL, "", allowPrivate); err == nil {
		return src, nil
	}
	u, err := url.Parse(pageURL)
	if err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.Host == "" {
		return nil, fmt.Errorf("%w: webpage url must use http:// or https://", ErrInvalidSource)
	}
	if !allowPrivate {
		if err := rejectPrivateHost(ctx, u.Hostname()); err != nil {
			return nil, err
		}
	}

	resolvedURL := pageURL
	if src, finalURL, ok := e.extractFastHTTP(ctx, pageURL, allowPrivate); ok {
		return src, nil
	} else if finalURL != "" {
		resolvedURL = finalURL
	}

	return e.extractWithBrowser(ctx, resolvedURL, allowPrivate)
}

func (e *Extractor) extractFastHTTP(ctx context.Context, pageURL string, allowPrivate bool) (*Source, string, bool) {
	fctx, cancel := context.WithTimeout(ctx, 4*time.Second)
	defer cancel()

	client := &http.Client{
		Timeout: 4 * time.Second,
		CheckRedirect: func(req *http.Request, via []*http.Request) error {
			if len(via) >= 10 {
				return errors.New("too many redirects")
			}
			if !allowPrivate {
				return rejectPrivateHost(req.Context(), req.URL.Hostname())
			}
			return nil
		},
	}

	req, err := http.NewRequestWithContext(fctx, http.MethodGet, pageURL, nil)
	if err != nil {
		return nil, "", false
	}
	req.Header.Set("User-Agent", extractUA)
	req.Header.Set("Accept", "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8")
	req.Header.Set("Accept-Language", "en-US,en;q=0.9,id;q=0.8")

	resp, err := client.Do(req)
	if err != nil {
		return nil, "", false
	}
	defer resp.Body.Close()

	finalURL := resp.Request.URL.String()
	if typ, ok := MatchStreamURL(finalURL, resp.Header.Get("Content-Type")); ok {
		if src, err := ParseSource(ctx, finalURL, typ, allowPrivate); err == nil {
			return src, finalURL, true
		}
	}

	bodyBytes, err := io.ReadAll(io.LimitReader(resp.Body, 4<<20))
	if err != nil || len(bodyBytes) == 0 {
		return nil, finalURL, false
	}
	candidate, typ, ok := ScanStreamURLsInText(string(bodyBytes))
	if !ok {
		return nil, finalURL, false
	}
	src, err := ParseSource(ctx, candidate, typ, allowPrivate)
	if err != nil {
		return nil, finalURL, false
	}
	return src, finalURL, true
}

func (e *Extractor) extractWithBrowser(ctx context.Context, pageURL string, allowPrivate bool) (*Source, error) {
	chrome := FindChrome(e.ChromePath)
	if chrome == "" {
		return nil, errors.New("chromium binary not found (set GOLIVE_CHROME_PATH)")
	}

	e.mu.Lock()
	defer e.mu.Unlock()

	if e.UserDataDir != "" {
		_ = os.MkdirAll(e.UserDataDir, 0o700)
		for _, lock := range []string{"SingletonLock", "SingletonSocket", "SingletonCookie"} {
			_ = os.Remove(filepath.Join(e.UserDataDir, lock))
		}
	}

	tctx, cancel := context.WithTimeout(ctx, 25*time.Second)
	defer cancel()

	opts := append(chromedp.DefaultExecAllocatorOptions[:],
		chromedp.ExecPath(chrome),
		chromedp.Flag("headless", "new"),
		chromedp.Flag("mute-audio", true),
		chromedp.Flag("autoplay-policy", "no-user-gesture-required"),
		chromedp.Flag("no-sandbox", true),
		chromedp.Flag("disable-gpu", true),
		chromedp.Flag("disable-software-rasterizer", true),
		chromedp.Flag("disable-dev-shm-usage", true),
		chromedp.Flag("disable-extensions", true),
		chromedp.Flag("disable-background-networking", true),
		chromedp.Flag("disable-sync", true),
		chromedp.Flag("disable-translate", true),
		chromedp.Flag("disable-blink-features", "AutomationControlled"),
		chromedp.WindowSize(1280, 720),
		chromedp.UserAgent(extractUA),
	)
	if e.UserDataDir != "" {
		opts = append(opts, chromedp.UserDataDir(e.UserDataDir))
	}

	allocCtx, allocCancel := chromedp.NewExecAllocator(tctx, opts...)
	defer allocCancel()

	foundCh := make(chan Source, 1)
	var once sync.Once
	tryMatch := func(candidate, contentType string) {
		typ, ok := MatchStreamURL(candidate, contentType)
		if !ok {
			return
		}
		once.Do(func() {
			foundCh <- Source{URL: candidate, Type: typ}
		})
	}

	var bodyMu sync.Mutex
	inspectIDs := make(map[network.RequestID]struct{})
	var tabCtx context.Context
	var tabCancel context.CancelFunc
	tabCtx, tabCancel = chromedp.NewContext(allocCtx, chromedp.WithListener(func(ev any) {
		switch m := ev.(type) {
		case *network.EventRequestWillBeSent:
			if m.Request != nil {
				tryMatch(m.Request.URL, "")
			}
		case *network.EventResponseReceived:
			if m.Response == nil {
				return
			}
			ct, _ := m.Response.Headers["content-type"].(string)
			if ct == "" {
				ct, _ = m.Response.Headers["Content-Type"].(string)
			}
			tryMatch(m.Response.URL, ct)
			mime := strings.ToLower(m.Response.MimeType + " " + ct)
			if m.Type == network.ResourceTypeXHR || m.Type == network.ResourceTypeFetch || m.Type == network.ResourceTypeDocument ||
				strings.Contains(mime, "json") || strings.Contains(mime, "html") {
				bodyMu.Lock()
				inspectIDs[m.RequestID] = struct{}{}
				bodyMu.Unlock()
			}
		case *network.EventLoadingFinished:
			bodyMu.Lock()
			_, wanted := inspectIDs[m.RequestID]
			delete(inspectIDs, m.RequestID)
			bodyMu.Unlock()
			if !wanted || m.EncodedDataLength <= 0 || m.EncodedDataLength > 2<<20 {
				return
			}
			reqID := m.RequestID
			go func() {
				res, err := chromedp.Call(tabCtx, network.GetResponseBody, network.GetResponseBodyParams{RequestID: reqID})
				if err != nil || len(res.Body) == 0 {
					return
				}
				if candidate, _, ok := ScanStreamURLsInText(string(res.Body)); ok {
					tryMatch(candidate, "")
				}
			}()
		}
	}))
	defer tabCancel()

	blockedAssets := []*network.BlockPattern{
		{URLPattern: "*://*:*/*.png", Block: true},
		{URLPattern: "*://*:*/*.jpg", Block: true},
		{URLPattern: "*://*:*/*.jpeg", Block: true},
		{URLPattern: "*://*:*/*.webp", Block: true},
		{URLPattern: "*://*:*/*.gif", Block: true},
		{URLPattern: "*://*:*/*.ico", Block: true},
		{URLPattern: "*://*:*/*.woff", Block: true},
		{URLPattern: "*://*:*/*.woff2", Block: true},
		{URLPattern: "*://*:*/*.ttf", Block: true},
		{URLPattern: "*://*:*/*.eot", Block: true},
	}

	navDone := make(chan error, 1)
	go func() {
		if _, err := chromedp.Call(tabCtx, network.Enable, network.EnableParams{}); err != nil {
			navDone <- err
			return
		}
		_, _ = chromedp.Call(tabCtx, network.SetBlockedURLs, network.SetBlockedURLsParams{URLPatterns: blockedAssets})
		if err := chromedp.Do(tabCtx, chromedp.Navigate(pageURL)); err != nil {
			navDone <- err
			return
		}
		if pageHTML, err := chromedp.Run(tabCtx, chromedp.OuterHTML("html")); err == nil {
			if candidate, _, ok := ScanStreamURLsInText(pageHTML); ok {
				tryMatch(candidate, "")
			}
		}
		navDone <- nil
	}()

	select {
	case src := <-foundCh:
		return ParseSource(ctx, src.URL, src.Type, allowPrivate)
	case <-tctx.Done():
		return nil, errors.New("timed out waiting for a live .m3u8 or .flv stream in network traffic")
	case err := <-navDone:
		select {
		case src := <-foundCh:
			return ParseSource(ctx, src.URL, src.Type, allowPrivate)
		default:
		}
		if err != nil {
			return nil, fmt.Errorf("browser navigation failed: %w", err)
		}
		select {
		case src := <-foundCh:
			return ParseSource(ctx, src.URL, src.Type, allowPrivate)
		case <-time.After(12 * time.Second):
			return nil, errors.New("timed out waiting for a live .m3u8 or .flv stream in network traffic")
		case <-tctx.Done():
			return nil, errors.New("timed out waiting for a live .m3u8 or .flv stream in network traffic")
		}
	}
}
