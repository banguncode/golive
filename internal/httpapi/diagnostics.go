package httpapi

import (
	"archive/tar"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/exec"
	"path"
	"path/filepath"
	"regexp"
	"runtime"
	"strings"
	"sync"
	"time"

	"github.com/banguncode/golive/internal/media"
)

type check struct {
	Name   string `json:"name"`
	OK     bool   `json:"ok"`
	Detail string `json:"detail"`
}

var (
	capsMu     sync.Mutex
	capsLoaded bool
	caps       struct {
		ffmpeg, ffprobe string
		encoders        map[string]bool
	}
	ffmpegUpdateMu sync.Mutex
)

func (s *Server) resetCaps() {
	capsMu.Lock()
	capsLoaded = false
	capsMu.Unlock()
}

func (s *Server) loadCaps() {
	capsMu.Lock()
	defer capsMu.Unlock()
	if capsLoaded {
		return
	}
	caps.ffmpeg, caps.ffprobe = "", ""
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
	capsLoaded = true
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
	reFFmpegVer = regexp.MustCompile(`ffmpeg version\s+([^\s]+)`)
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
	res.UpToDate = current != "" && (strings.HasPrefix(current, "N-") || current == latest || strings.HasPrefix(current, latest+".") || strings.HasPrefix(latest, current+"."))
	return res
}

func parseFFmpegVersion(banner string) string {
	m := reFFmpegVer.FindStringSubmatch(banner)
	if len(m) == 2 {
		return m[1]
	}
	return ""
}

func (s *Server) handleUpdateFFmpeg(w http.ResponseWriter, r *http.Request) {
	if runtime.GOOS != "linux" {
		s.fail(w, http.StatusBadRequest, "in-app FFmpeg update is supported on Linux deployments only")
		return
	}
	var archiveURL string
	switch runtime.GOARCH {
	case "amd64":
		archiveURL = "https://github.com/BtbN/FFmpeg-Builds/releases/download/latest/ffmpeg-master-latest-linux64-gpl.tar.xz"
	case "arm64":
		archiveURL = "https://github.com/BtbN/FFmpeg-Builds/releases/download/latest/ffmpeg-master-latest-linuxarm64-gpl.tar.xz"
	default:
		s.fail(w, http.StatusBadRequest, "unsupported CPU architecture for automatic FFmpeg update")
		return
	}

	if !ffmpegUpdateMu.TryLock() {
		s.fail(w, http.StatusConflict, "FFmpeg update is already in progress")
		return
	}
	defer ffmpegUpdateMu.Unlock()

	rc := http.NewResponseController(w)
	_ = rc.SetWriteDeadline(time.Now().Add(5 * time.Minute))

	ctx, cancel := context.WithTimeout(r.Context(), 4*time.Minute)
	defer cancel()

	binDir := filepath.Join(s.cfg.DataDir, "bin")
	if err := os.MkdirAll(binDir, 0o750); err != nil {
		s.serverErr(w, err)
		return
	}
	tmpDir, err := os.MkdirTemp(binDir, ".ffmpeg-update-*")
	if err != nil {
		s.serverErr(w, err)
		return
	}
	defer os.RemoveAll(tmpDir)

	archivePath := filepath.Join(tmpDir, "ffmpeg.tar.xz")
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, archiveURL, nil)
	if err != nil {
		s.serverErr(w, err)
		return
	}
	req.Header.Set("User-Agent", "golive-updater")
	resp, err := (&http.Client{Timeout: 3 * time.Minute}).Do(req)
	if err != nil {
		s.fail(w, http.StatusBadGateway, "failed to download FFmpeg archive: "+err.Error())
		return
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		s.fail(w, http.StatusBadGateway, fmt.Sprintf("FFmpeg download returned HTTP %d", resp.StatusCode))
		return
	}
	f, err := os.Create(archivePath)
	if err != nil {
		s.serverErr(w, err)
		return
	}
	if _, err := io.Copy(f, io.LimitReader(resp.Body, 400<<20)); err != nil {
		f.Close()
		s.fail(w, http.StatusBadGateway, "failed saving FFmpeg archive")
		return
	}
	f.Close()

	newFFmpeg := filepath.Join(tmpDir, "ffmpeg")
	newFFprobe := filepath.Join(tmpDir, "ffprobe")
	if err := extractStaticFFmpeg(ctx, archivePath, newFFmpeg, newFFprobe); err != nil {
		s.fail(w, http.StatusInternalServerError, "failed extracting FFmpeg: "+err.Error())
		return
	}
	verOut, err := exec.CommandContext(ctx, newFFmpeg, "-version").Output()
	if err != nil {
		s.fail(w, http.StatusInternalServerError, "downloaded ffmpeg binary failed verification")
		return
	}
	dstFFmpeg := filepath.Join(binDir, "ffmpeg")
	dstFFprobe := filepath.Join(binDir, "ffprobe")
	if err := os.Rename(newFFmpeg, dstFFmpeg); err != nil {
		s.serverErr(w, err)
		return
	}
	if err := os.Rename(newFFprobe, dstFFprobe); err != nil {
		s.serverErr(w, err)
		return
	}

	s.cfg.FFmpegPath = dstFFmpeg
	s.cfg.FFprobePath = dstFFprobe
	s.prober.FFmpeg = dstFFmpeg
	s.prober.FFprobe = dstFFprobe
	s.resetCaps()
	s.loadCaps()

	banner := firstLineOf(string(verOut))
	s.audit(r, "admin.update_ffmpeg", banner)
	s.json(w, http.StatusOK, map[string]string{
		"version": banner,
		"path":    dstFFmpeg,
	})
}

func extractStaticFFmpeg(ctx context.Context, archivePath, dstFFmpeg, dstFFprobe string) error {
	cmd := exec.CommandContext(ctx, "xz", "-dc", archivePath)
	stdout, err := cmd.StdoutPipe()
	if err != nil {
		return err
	}
	if err := cmd.Start(); err != nil {
		return fmt.Errorf("start xz: %w", err)
	}
	tr := tar.NewReader(stdout)
	var gotFFmpeg, gotFFprobe bool
	for {
		hdr, err := tr.Next()
		if err == io.EOF {
			break
		}
		if err != nil {
			_ = cmd.Process.Kill()
			_ = cmd.Wait()
			return err
		}
		if hdr.Typeflag != tar.TypeReg {
			continue
		}
		base := path.Base(hdr.Name)
		var dst string
		switch base {
		case "ffmpeg":
			dst = dstFFmpeg
		case "ffprobe":
			dst = dstFFprobe
		default:
			continue
		}
		out, err := os.OpenFile(dst, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0o755)
		if err != nil {
			_ = cmd.Process.Kill()
			_ = cmd.Wait()
			return err
		}
		_, cerr := io.Copy(out, tr)
		out.Close()
		if cerr != nil {
			_ = cmd.Process.Kill()
			_ = cmd.Wait()
			return cerr
		}
		if base == "ffmpeg" {
			gotFFmpeg = true
		} else {
			gotFFprobe = true
		}
		if gotFFmpeg && gotFFprobe {
			break
		}
	}
	_ = stdout.Close()
	_ = cmd.Wait()
	if !gotFFmpeg || !gotFFprobe {
		return fmt.Errorf("archive missing ffmpeg or ffprobe binary")
	}
	return nil
}
