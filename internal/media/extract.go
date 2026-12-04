package media

import (
	"context"
	"errors"
	"fmt"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/chromedp/cdproto/network"
	"github.com/chromedp/chromedp"
)

// Extractor sniffs the first direct HLS or HTTP-FLV stream URL from a webpage's
// network traffic using headless Chromium.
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

// Extract opens pageURL in headless Chromium and returns the first captured
// .m3u8 or .flv network stream URL.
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

	tctx, cancel := context.WithTimeout(ctx, 35*time.Second)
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
		chromedp.Flag("disable-blink-features", "AutomationControlled"),
		chromedp.WindowSize(1280, 720),
		chromedp.UserAgent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36"),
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

	tabCtx, tabCancel := chromedp.NewContext(allocCtx, chromedp.WithListener(func(ev any) {
		switch m := ev.(type) {
		case *network.EventRequestWillBeSent:
			if m.Request != nil {
				tryMatch(m.Request.URL, "")
			}
		case *network.EventResponseReceived:
			if m.Response != nil {
				ct, _ := m.Response.Headers["content-type"].(string)
				if ct == "" {
					ct, _ = m.Response.Headers["Content-Type"].(string)
				}
				tryMatch(m.Response.URL, ct)
			}
		}
	}))
	defer tabCancel()

	navDone := make(chan error, 1)
	go func() {
		if _, err := chromedp.Call(tabCtx, network.Enable, network.EnableParams{}); err != nil {
			navDone <- err
			return
		}
		navDone <- chromedp.Do(tabCtx, chromedp.Navigate(pageURL))
	}()

	select {
	case src := <-foundCh:
		return ParseSource(ctx, src.URL, src.Type, allowPrivate)
	case <-tctx.Done():
		return nil, errors.New("timed out waiting for a live .m3u8 or .flv stream in network traffic")
	case err := <-navDone:
		if err != nil {
			select {
			case src := <-foundCh:
				return ParseSource(ctx, src.URL, src.Type, allowPrivate)
			default:
			}
		}
		select {
		case src := <-foundCh:
			return ParseSource(ctx, src.URL, src.Type, allowPrivate)
		case <-tctx.Done():
			return nil, errors.New("timed out waiting for a live .m3u8 or .flv stream in network traffic")
		}
	}
}
