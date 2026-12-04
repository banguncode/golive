package httpapi

import (
	"context"
	"net/http"
	"os/exec"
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
