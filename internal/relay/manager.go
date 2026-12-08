// Package relay supervises FFmpeg relay processes and publishes telemetry.
package relay

import (
	"bufio"
	"context"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/google/uuid"

	"github.com/banguncode/golive/internal/config"
	"github.com/banguncode/golive/internal/media"
	"github.com/banguncode/golive/internal/platform"
	"github.com/banguncode/golive/internal/secret"
	"github.com/banguncode/golive/internal/store"
)

// Errors returned by the Manager.
var (
	ErrCapacity = errors.New("relay: maximum concurrent streams reached")
	ErrRunning  = errors.New("relay: stream is already running")
	ErrNotFound = errors.New("relay: stream is not running")
)

const (
	startupTimeout = 40 * time.Second
	stallTimeout   = 25 * time.Second
	stableAfter    = 60 * time.Second
	stopGrace      = 6 * time.Second
	testTTL        = 10 * time.Minute
)

// Manager owns every running relay.
type Manager struct {
	cfg  *config.Config
	st   *store.Store
	box  *secret.Box
	hub  *Hub
	log  *slog.Logger
	mu   sync.Mutex
	runs map[string]*run
	wg   sync.WaitGroup
	root context.Context
	stop context.CancelFunc
}

type run struct {
	id         string
	userID     string
	title      string
	mode       string
	persist    bool
	stream     *store.Stream
	job        media.Job
	redact     []string
	autoRetry  bool
	maxRetries int
	cancel     context.CancelFunc
	done       chan struct{}
	buf        ring

	mu       sync.RWMutex
	tel      Telemetry
	lastLog  string
	lastProg atomic.Int64
	started  time.Time
}

// NewManager creates a Manager.
func NewManager(cfg *config.Config, st *store.Store, box *secret.Box, hub *Hub, log *slog.Logger) *Manager {
	ctx, cancel := context.WithCancel(context.Background())
	return &Manager{cfg: cfg, st: st, box: box, hub: hub, log: log, runs: map[string]*run{}, root: ctx, stop: cancel}
}

// Start launches the relay for a stored stream.
func (m *Manager) Start(ctx context.Context, s *store.Stream) error {
	key, err := m.box.Open(s.StreamKeyEnc)
	if err != nil {
		return fmt.Errorf("decrypt stream key: %w", err)
	}
	dest, err := composeDestination(s, key)
	if err != nil {
		return err
	}
	src, err := media.ParseSource(ctx, s.SourceURL, s.SourceType, m.cfg.AllowPrivateNets)
	if err != nil {
		return err
	}
	job := media.Job{
		SourceURL: src.URL, SourceType: src.Type, DestinationURL: dest, OutputProtocol: s.OutputProtocol,
		Resolution: s.Resolution, Orientation: s.Orientation, FPS: s.FPS, VideoBitrate: s.VideoBitrate,
		AudioBitrate: s.AudioBitrate, VideoCodec: s.VideoCodec, AudioCodec: s.AudioCodec, Preset: s.Preset,
		BGMVolume: s.BGMVolume, MuteSourceAudio: s.MuteSourceAudio,
	}
	if s.BGMFile != "" {
		p := filepath.Join(m.cfg.UploadDir, "bgm", filepath.Base(s.BGMFile))
		if _, err := os.Stat(p); err == nil {
			job.BGMPath = p
		}
	}
	if s.Loopback {
		job.LoopbackDir = filepath.Join(m.cfg.LoopbackDir, s.ID)
	}
	if _, err := job.Args(); err != nil {
		return err
	}
	r := &run{
		id: s.ID, userID: s.UserID, title: s.Title, mode: "relay", persist: true, stream: s, job: job,
		redact: redactions(dest, key, src.URL), autoRetry: s.AutoRestart, maxRetries: s.MaxRestarts,
	}
	return m.launch(r)
}

// StartTest launches a loopback monitor run that never leaves the host.
func (m *Manager) StartTest(userID string, src *media.Source) (string, error) {
	id := "test-" + uuid.NewString()
	job := media.Job{
		SourceURL: src.URL, SourceType: src.Type, OutputProtocol: "loopback", Resolution: "original",
		Orientation: "landscape", FPS: 30, VideoBitrate: "2500k", AudioBitrate: "128k", VideoCodec: "libx264",
		AudioCodec: "aac", Preset: "veryfast", BGMVolume: 1, LoopbackDir: filepath.Join(m.cfg.LoopbackDir, id),
	}
	r := &run{id: id, userID: userID, title: "Loopback test", mode: "loopback", job: job,
		redact: redactions("", "", src.URL), autoRetry: false}
	if err := m.launch(r); err != nil {
		return "", err
	}
	time.AfterFunc(testTTL, func() { _ = m.Stop(id) })
	return id, nil
}

func (m *Manager) launch(r *run) error {
	m.mu.Lock()
	if _, ok := m.runs[r.id]; ok {
		m.mu.Unlock()
		return ErrRunning
	}
	if len(m.runs) >= m.cfg.MaxConcurrent {
		m.mu.Unlock()
		return ErrCapacity
	}
	if r.job.LoopbackDir != "" {
		_ = os.RemoveAll(r.job.LoopbackDir)
		if err := os.MkdirAll(r.job.LoopbackDir, 0o750); err != nil {
			m.mu.Unlock()
			return fmt.Errorf("create loopback dir: %w", err)
		}
	}
	ctx, cancel := context.WithCancel(m.root)
	r.cancel, r.done = cancel, make(chan struct{})
	r.tel = Telemetry{StreamID: r.id, Status: "starting", Mode: r.mode, StartedAt: nowMs(), UpdatedAt: nowMs()}
	r.started = time.Now()
	m.runs[r.id] = r
	m.mu.Unlock()

	m.setStatus(r, "starting", "")
	m.logf(r, "info", "relay", "starting %s (%s -> %s)", r.title, r.job.SourceType, redactDest(r))
	m.wg.Add(1)
	go func() {
		defer m.wg.Done()
		m.supervise(ctx, r)
	}()
	return nil
}

func redactDest(r *run) string {
	if r.job.DestinationURL == "" {
		return "local loopback"
	}
	return media.RedactURL(r.job.DestinationURL)
}

// Stop requests a graceful stop and waits for the process to exit.
func (m *Manager) Stop(id string) error {
	m.mu.Lock()
	r, ok := m.runs[id]
	m.mu.Unlock()
	if !ok {
		return ErrNotFound
	}
	r.cancel()
	select {
	case <-r.done:
	case <-time.After(stopGrace + 5*time.Second):
	}
	return nil
}

// Shutdown stops all relays and waits for them.
func (m *Manager) Shutdown(ctx context.Context) {
	m.stop()
	done := make(chan struct{})
	go func() { m.wg.Wait(); close(done) }()
	select {
	case <-done:
	case <-ctx.Done():
	}
}

// IsRunning reports whether id has a live supervisor.
func (m *Manager) IsRunning(id string) bool {
	m.mu.Lock()
	defer m.mu.Unlock()
	_, ok := m.runs[id]
	return ok
}

// Owner returns the user that owns a run.
func (m *Manager) Owner(id string) (string, bool) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if r, ok := m.runs[id]; ok {
		return r.userID, true
	}
	return "", false
}

// Telemetry returns live metrics and the sample window of a run.
func (m *Manager) Telemetry(id string) (Telemetry, []Sample, bool) {
	m.mu.Lock()
	r, ok := m.runs[id]
	m.mu.Unlock()
	if !ok {
		return Telemetry{}, nil, false
	}
	r.mu.RLock()
	t := r.tel
	r.mu.RUnlock()
	t.UptimeSec = int64(time.Since(r.started).Seconds())
	t.Health = healthOf(&t)
	return t, r.buf.snapshotSamples(), true
}

// Logs returns the in-memory log window of a run.
func (m *Manager) Logs(id string) ([]LogLine, bool) {
	m.mu.Lock()
	r, ok := m.runs[id]
	m.mu.Unlock()
	if !ok {
		return nil, false
	}
	return r.buf.snapshotLogs(), true
}

// Active lists telemetry of every run owned by userID.
func (m *Manager) Active(userID string) []Telemetry {
	m.mu.Lock()
	defer m.mu.Unlock()
	out := []Telemetry{}
	for _, r := range m.runs {
		if r.userID != userID {
			continue
		}
		r.mu.RLock()
		t := r.tel
		r.mu.RUnlock()
		t.UptimeSec = int64(time.Since(r.started).Seconds())
		t.Health = healthOf(&t)
		out = append(out, t)
	}
	return out
}

// Count returns the number of live runs.
func (m *Manager) Count() int {
	m.mu.Lock()
	defer m.mu.Unlock()
	return len(m.runs)
}

func (m *Manager) supervise(ctx context.Context, r *run) {
	defer close(r.done)
	attempt := 0
	reason, lastErr := "stopped", ""
	for {
		began := time.Now()
		err := m.runOnce(ctx, r)
		if ctx.Err() != nil {
			break
		}
		if err != nil {
			lastErr = err.Error()
		}
		if time.Since(began) > stableAfter {
			attempt = 0
		}
		attempt++
		if !r.autoRetry || attempt > r.maxRetries {
			reason = "failed"
			m.logf(r, "error", "relay", "giving up after %d attempts: %s", attempt, lastErr)
			break
		}
		r.mu.Lock()
		r.tel.Restarts++
		r.tel.LastError = lastErr
		r.mu.Unlock()
		wait := backoff(attempt)
		m.setStatus(r, "retrying", lastErr)
		m.logf(r, "warn", "relay", "restarting in %s (attempt %d of %d): %s", wait, attempt, r.maxRetries, lastErr)
		select {
		case <-time.After(wait):
		case <-ctx.Done():
		}
		if ctx.Err() != nil {
			break
		}
	}
	m.finalize(r, reason, lastErr)
}

func backoff(attempt int) time.Duration {
	d := time.Duration(1<<min(attempt, 5)) * time.Second
	return min(d, 30*time.Second)
}

func (m *Manager) finalize(r *run, reason, lastErr string) {
	status := "offline"
	if reason == "failed" {
		status = "error"
	}
	m.setStatus(r, status, lastErr)
	if r.persist {
		r.mu.RLock()
		restarts := r.tel.Restarts
		r.mu.RUnlock()
		var sid *string
		id := r.id
		sid = &id
		hist := &store.History{
			StreamID: sid, UserID: r.userID, Title: r.title, Platform: r.stream.Platform,
			SourceURL: media.RedactURL(r.job.SourceURL), Resolution: r.job.Resolution, FPS: r.job.FPS,
			VideoBitrate: r.job.VideoBitrate, StartedAt: r.started.UTC().Format(time.RFC3339Nano),
			EndedAt: store.Now(), DurationSec: int(time.Since(r.started).Seconds()),
			Restarts: restarts, ExitReason: reason,
		}
		if err := m.st.AddHistory(context.Background(), hist); err != nil {
			m.log.Error("save history", "err", err)
		}
	}
	if r.job.LoopbackDir != "" {
		_ = os.RemoveAll(r.job.LoopbackDir)
	}
	m.logf(r, "info", "relay", "relay ended (%s)", reason)
	m.mu.Lock()
	delete(m.runs, r.id)
	m.mu.Unlock()
	m.hub.Publish(Event{Type: "telemetry", StreamID: r.id, UserID: r.userID, Data: Telemetry{
		StreamID: r.id, Status: status, Mode: r.mode, LastError: lastErr, Health: status, UpdatedAt: nowMs()}})
}

func (m *Manager) runOnce(ctx context.Context, r *run) error {
	args, err := r.job.Args()
	if err != nil {
		return err
	}
	cmd := exec.Command(m.cfg.FFmpegPath, args...)
	stdin, err := cmd.StdinPipe()
	if err != nil {
		return err
	}
	stdout, err := cmd.StdoutPipe()
	if err != nil {
		return err
	}
	stderr, err := cmd.StderrPipe()
	if err != nil {
		return err
	}
	if err := cmd.Start(); err != nil {
		return fmt.Errorf("start ffmpeg: %w", err)
	}
	r.lastProg.Store(time.Now().UnixNano())
	m.logf(r, "info", "ffmpeg", "process started (pid %d)", cmd.Process.Pid)

	var tail tailBuffer
	var readers sync.WaitGroup
	readers.Add(2)
	go func() { defer readers.Done(); m.readProgress(r, stdout) }()
	go func() { defer readers.Done(); m.readStderr(r, stderr, &tail) }()

	exited := make(chan struct{})
	var killedBy atomic.Value
	go func() {
		first := time.Now()
		tick := time.NewTicker(2 * time.Second)
		defer tick.Stop()
		for {
			select {
			case <-exited:
				return
			case <-ctx.Done():
				_, _ = io.WriteString(stdin, "q\n")
				select {
				case <-exited:
				case <-time.After(stopGrace):
					_ = cmd.Process.Kill()
				}
				return
			case <-tick.C:
				idle := time.Since(time.Unix(0, r.lastProg.Load()))
				r.mu.RLock()
				streaming := r.tel.Status == "streaming"
				r.mu.RUnlock()
				limit := stallTimeout
				if !streaming {
					limit = startupTimeout
				}
				if idle > limit && time.Since(first) > limit {
					killedBy.Store(fmt.Sprintf("no data for %s", idle.Round(time.Second)))
					_ = cmd.Process.Kill()
					return
				}
			}
		}
	}()

	readers.Wait()
	waitErr := cmd.Wait()
	close(exited)
	if v, ok := killedBy.Load().(string); ok {
		return errors.New(v)
	}
	if ctx.Err() != nil {
		return nil
	}
	if waitErr != nil {
		msg := tail.last()
		if msg == "" {
			msg = waitErr.Error()
		}
		return errors.New(msg)
	}
	return errors.New("source ended")
}

func (m *Manager) readProgress(r *run, rd io.Reader) {
	var p media.Progress
	var lastSample time.Time
	sc := bufio.NewScanner(rd)
	for sc.Scan() {
		if !p.Feed(sc.Text()) {
			continue
		}
		r.lastProg.Store(time.Now().UnixNano())
		r.mu.Lock()
		first := r.tel.Status != "streaming" && (p.Frame > 0 || p.OutTime > 0)
		r.tel.Frame, r.tel.FPS, r.tel.BitrateKbps, r.tel.Speed = p.Frame, p.FPS, p.BitrateKbps, p.Speed
		r.tel.Dropped, r.tel.Duplicated, r.tel.OutBytes = p.Dropped, p.Dup, p.TotalSize
		r.tel.UpdatedAt = nowMs()
		r.tel.UptimeSec = int64(time.Since(r.started).Seconds())
		snap := r.tel
		r.mu.Unlock()
		if first {
			m.setStatus(r, "streaming", "")
			m.logf(r, "info", "relay", "first frames received, relay is live")
		}
		if time.Since(lastSample) >= 2*time.Second {
			lastSample = time.Now()
			r.buf.addSample(Sample{T: nowMs(), Bitrate: p.BitrateKbps, FPS: p.FPS, Speed: p.Speed})
		}
		snap.Health = healthOf(&snap)
		m.hub.Publish(Event{Type: "telemetry", StreamID: r.id, UserID: r.userID, Data: snap})
	}
}

func (m *Manager) readStderr(r *run, rd io.Reader, tail *tailBuffer) {
	sc := bufio.NewScanner(rd)
	sc.Buffer(make([]byte, 64*1024), 256*1024)
	for sc.Scan() {
		line := m.scrub(r, strings.TrimSpace(sc.Text()))
		if line == "" {
			continue
		}
		tail.add(line)
		m.logf(r, classify(line), "ffmpeg", "%s", line)
	}
}

func (m *Manager) setStatus(r *run, status, lastErr string) {
	r.mu.Lock()
	r.tel.Status = status
	if lastErr != "" {
		r.tel.LastError = lastErr
	}
	r.tel.UpdatedAt = nowMs()
	snap := r.tel
	r.mu.Unlock()
	if r.persist {
		if err := m.st.SetStreamStatus(context.Background(), r.id, status, lastErr); err != nil {
			m.log.Error("persist status", "stream", r.id, "err", err)
		}
	}
	snap.Health = healthOf(&snap)
	m.hub.Publish(Event{Type: "telemetry", StreamID: r.id, UserID: r.userID, Data: snap})
}

func (m *Manager) logf(r *run, level, source, format string, args ...any) {
	msg := m.scrub(r, fmt.Sprintf(format, args...))
	r.mu.Lock()
	dup := msg == r.lastLog
	r.lastLog = msg
	r.mu.Unlock()
	if dup {
		return
	}
	line := LogLine{TS: store.Now(), Level: level, Source: source, Message: msg}
	r.buf.addLog(line)
	m.hub.Publish(Event{Type: "log", StreamID: r.id, UserID: r.userID, Data: line})
	if r.persist {
		entry := store.LogEntry{StreamID: r.id, Level: level, Source: source, Message: msg, TS: line.TS}
		if err := m.st.AddLog(context.Background(), entry, r.userID); err != nil {
			m.log.Error("persist log", "err", err)
		}
	}
}

func (m *Manager) scrub(r *run, s string) string {
	for _, secretValue := range r.redact {
		if secretValue != "" {
			s = strings.ReplaceAll(s, secretValue, "****")
		}
	}
	return urlSecret.ReplaceAllString(s, "$1****")
}

var urlSecret = regexp.MustCompile(`((?:rtmps?|srt)://[^/\s]+/[^\s]*/)[^/\s?]+`)

func redactions(dest, key, src string) []string {
	out := []string{dest, key, src}
	if i := strings.Index(src, "?"); i > 0 {
		out = append(out, src[i:])
	}
	return out
}

func composeDestination(s *store.Stream, key string) (string, error) {
	base := s.DestinationURL
	if p, ok := platform.ByID(s.Platform); ok && !p.Editable {
		base = p.IngestURL
	}
	if base == "" {
		return "", errors.New("destination url is required")
	}
	if _, err := media.ParseDestination(base, s.OutputProtocol); err != nil {
		return "", err
	}
	if s.OutputProtocol == "rtmp" {
		if key == "" {
			return "", errors.New("stream key is required for rtmp output")
		}
		if !strings.HasSuffix(base, "/") {
			base += "/"
		}
	}
	full := base + key
	if _, err := media.ParseDestination(full, s.OutputProtocol); err != nil {
		return "", err
	}
	return full, nil
}

type tailBuffer struct {
	mu    sync.Mutex
	lines []string
}

func (t *tailBuffer) add(s string) {
	t.mu.Lock()
	defer t.mu.Unlock()
	t.lines = append(t.lines, s)
	if len(t.lines) > 8 {
		t.lines = t.lines[1:]
	}
}

func (t *tailBuffer) last() string {
	t.mu.Lock()
	defer t.mu.Unlock()
	if len(t.lines) == 0 {
		return ""
	}
	return t.lines[len(t.lines)-1]
}
