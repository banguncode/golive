package httpapi

import (
	"context"
	"encoding/json"
	"net/http"
	"os/exec"
	"regexp"
	"runtime"
	"strings"
	"sync"
	"time"

	"github.com/rum/golive/internal/media"
)

type check struct {
	Name   string `json:"name"`
	OK     bool   `json:"ok"`
	Detail string `json:"detail"`
}

var (
	capsOnce sync.Once
	caps     struct {
		ffmpeg, ffprobe string
		encoders        map[string]bool
	}
)

func (s *Server) loadCaps() {
	capsOnce.Do(func() {
		caps.encoders = map[string]bool{}
		ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		if out, err := exec.CommandContext(ctx, s.cfg.FFmpegPath, "-version").Output(); err == nil {
			caps.ffmpeg = firstLineOf(string(out))
		}
		if out, err := exec.CommandContext(ctx, s.cfg.FFprobePath, "-version").Output(); err == nil {
			caps.ffprobe = firstLineOf(string(out))
		}
		if out, err := exec.CommandContext(ctx, s.cfg.FFmpegPath, "-hide_banner", "-encoders").Output(); err == nil {
			for _, name := range []string{"libx264", "libx265", "h264_nvenc", "h264_qsv", "aac", "libopus", "libmp3lame"} {
				caps.encoders[name] = strings.Contains(string(out), " "+name+" ")
			}
		}
	})
}

func firstLineOf(s string) string {
	if i := strings.IndexByte(s, '\n'); i >= 0 {
		s = s[:i]
	}
	return strings.TrimSpace(s)
}

func (s *Server) handleDiagnostics(w http.ResponseWriter, r *http.Request) {
	s.loadCaps()
	var mem runtime.MemStats
	runtime.ReadMemStats(&mem)

	dbStart := time.Now()
	dbErr := s.st.Ping(r.Context())
	dbMs := time.Since(dbStart).Milliseconds()

	chromePath := media.FindChrome(s.cfg.ChromePath)
	checks := []check{
		{"ffmpeg", caps.ffmpeg != "", orDash(caps.ffmpeg, "not found at "+s.cfg.FFmpegPath)},
		{"ffprobe", caps.ffprobe != "", orDash(caps.ffprobe, "not found at "+s.cfg.FFprobePath)},
		{"chromium", chromePath != "", orDash(chromePath, "not found (set GOLIVE_CHROME_PATH for URL extraction)")},
		{"database", dbErr == nil, "ping " + time.Duration(dbMs*int64(time.Millisecond)).String()},
		{"libx264 encoder", caps.encoders["libx264"], "required for re-encoding"},
		{"aac encoder", caps.encoders["aac"], "required for audio re-encoding"},
	}
	healthy := true
	for _, c := range checks {
		healthy = healthy && c.OK
	}
	s.json(w, http.StatusOK, map[string]any{
		"healthy": healthy,
		"checks":  checks,
		"runtime": map[string]any{
			"version": s.version, "goVersion": runtime.Version(), "os": runtime.GOOS, "arch": runtime.GOARCH,
			"cpus": runtime.NumCPU(), "goroutines": runtime.NumGoroutine(),
			"heapAllocMb": float64(mem.HeapAlloc) / 1048576, "sysMb": float64(mem.Sys) / 1048576,
			"gcCycles": mem.NumGC, "uptimeSec": int64(time.Since(s.started).Seconds()),
		},
		"encoders": caps.encoders,
		"relay": map[string]any{
			"running": s.relay.Count(), "capacity": s.cfg.MaxConcurrent,
		},
		"config": map[string]any{
			"env": s.cfg.Env, "secureCookies": s.cfg.SecureCookies, "allowPrivateSources": s.cfg.AllowPrivateNets,
			"trustProxy": s.cfg.TrustProxy, "logRetentionDays": int(s.cfg.LogRetention.Hours() / 24),
			"sessionHours": int(s.cfg.SessionTTL.Hours()),
		},
	})
}

func orDash(v, alt string) string {
	if v == "" {
		return alt
	}
	return v
}

type updateComponent struct {
	Current  string `json:"current"`
	Latest   string `json:"latest"`
	UpToDate bool   `json:"upToDate"`
	URL      string `json:"url"`
	Error    string `json:"error,omitempty"`
}

var (
	reFFmpegVer = regexp.MustCompile(`ffmpeg version\s+([0-9]+(?:\.[0-9]+)*)`)
	reFFmpegTag = regexp.MustCompile(`^n([0-9]+\.[0-9]+(?:\.[0-9]+)?)$`)
)

func (s *Server) handleCheckUpdates(w http.ResponseWriter, r *http.Request) {
	s.loadCaps()
	ctx, cancel := context.WithTimeout(r.Context(), 10*time.Second)
	defer cancel()

	client := &http.Client{Timeout: 8 * time.Second}
	gl := checkGoLiveUpdate(ctx, client, s.version)
	ff := checkFFmpegUpdate(ctx, client, parseFFmpegVersion(caps.ffmpeg))

	s.json(w, http.StatusOK, map[string]any{
		"checkedAt": time.Now().UTC().Format(time.RFC3339),
		"golive":    gl,
		"ffmpeg":    ff,
	})
}

func fetchJSON(ctx context.Context, client *http.Client, rawURL string, out any) error {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, rawURL, nil)
	if err != nil {
		return err
	}
	req.Header.Set("User-Agent", "golive-update-checker")
	req.Header.Set("Accept", "application/vnd.github+json")
	resp, err := client.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return http.ErrNotSupported
	}
	return json.NewDecoder(resp.Body).Decode(out)
}

func checkGoLiveUpdate(ctx context.Context, client *http.Client, current string) updateComponent {
	res := updateComponent{
		Current: current,
		URL:     "https://github.com/banguncode/golive",
	}
	var rel struct {
		TagName string `json:"tag_name"`
		HTMLURL string `json:"html_url"`
	}
	if err := fetchJSON(ctx, client, "https://api.github.com/repos/banguncode/golive/releases/latest", &rel); err == nil && rel.TagName != "" {
		res.Latest = rel.TagName
		if rel.HTMLURL != "" {
			res.URL = rel.HTMLURL
		}
		res.UpToDate = strings.TrimPrefix(current, "v") == strings.TrimPrefix(rel.TagName, "v")
		return res
	}
	var commit struct {
		SHA     string `json:"sha"`
		HTMLURL string `json:"html_url"`
	}
	if err := fetchJSON(ctx, client, "https://api.github.com/repos/banguncode/golive/commits/main", &commit); err == nil && len(commit.SHA) >= 7 {
		res.Latest = commit.SHA[:7]
		if commit.HTMLURL != "" {
			res.URL = commit.HTMLURL
		}
		res.UpToDate = current == res.Latest
		return res
	}
	res.Error = "unable to reach GitHub API"
	return res
}

func checkFFmpegUpdate(ctx context.Context, client *http.Client, current string) updateComponent {
	res := updateComponent{
		Current: orDash(current, "unknown"),
		URL:     "https://ffmpeg.org/download.html",
	}
	var tags []struct {
		Name string `json:"name"`
	}
	if err := fetchJSON(ctx, client, "https://api.github.com/repos/FFmpeg/FFmpeg/tags?per_page=30", &tags); err != nil {
		res.Error = "unable to check FFmpeg releases"
		return res
	}
	latest := ""
	for _, t := range tags {
		m := reFFmpegTag.FindStringSubmatch(t.Name)
		if len(m) == 2 {
			latest = m[1]
			break
		}
	}
	if latest == "" {
		res.Error = "no release tag found"
		return res
	}
	res.Latest = latest
	res.UpToDate = current != "" && (current == latest || strings.HasPrefix(current, latest+".") || strings.HasPrefix(latest, current+"."))
	return res
}

func parseFFmpegVersion(banner string) string {
	m := reFFmpegVer.FindStringSubmatch(banner)
	if len(m) == 2 {
		return m[1]
	}
	return ""
}
