package httpapi

import (
	"encoding/json"
	"errors"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"time"

	"github.com/banguncode/golive/internal/auth"
	"github.com/banguncode/golive/internal/media"
	"github.com/banguncode/golive/internal/platform"
	"github.com/banguncode/golive/internal/relay"
)

type probeRequest struct {
	URL    string `json:"url"`
	Type   string `json:"type"`
	Sample int    `json:"sampleSeconds"`
}

func (s *Server) parseProbe(w http.ResponseWriter, r *http.Request) (*probeRequest, *media.Source, bool) {
	var in probeRequest
	if !s.decode(w, r, &in) {
		return nil, nil, false
	}
	ip := s.auth.ClientIP(r)
	if ok, _ := s.probeLim.Allowed(ip); !ok {
		s.fail(w, http.StatusTooManyRequests, "too many signal tests, slow down")
		return nil, nil, false
	}
	s.probeLim.Fail(ip)
	src, err := media.ParseSource(r.Context(), in.URL, in.Type, s.cfg.AllowPrivateNets)
	if err != nil {
		s.fail(w, http.StatusUnprocessableEntity, err.Error())
		return nil, nil, false
	}
	return &in, src, true
}

func (s *Server) handleExtract(w http.ResponseWriter, r *http.Request) {
	var in struct {
		URL string `json:"url"`
	}
	if !s.decode(w, r, &in) {
		return
	}
	ip := s.auth.ClientIP(r)
	if ok, _ := s.probeLim.Allowed(ip); !ok {
		s.fail(w, http.StatusTooManyRequests, "too many extraction requests, slow down")
		return
	}
	s.probeLim.Fail(ip)
	src, err := s.extract.Extract(r.Context(), in.URL, s.cfg.AllowPrivateNets)
	if err != nil {
		s.fail(w, http.StatusUnprocessableEntity, err.Error())
		return
	}
	s.audit(r, "tools.extract", media.RedactURL(src.URL))
	s.json(w, http.StatusOK, map[string]string{"url": src.URL, "sourceType": src.Type})
}

func (s *Server) handleProbe(w http.ResponseWriter, r *http.Request) {
	in, src, ok := s.parseProbe(w, r)
	if !ok {
		return
	}
	sample := in.Sample
	if sample < 0 {
		sample = 0
	}
	if sample > 15 {
		sample = 15
	}
	res := s.prober.Probe(r.Context(), src, sample)
	s.audit(r, "tools.probe", media.RedactURL(src.URL))
	s.json(w, http.StatusOK, map[string]any{"sourceType": src.Type, "result": res})
}

func (s *Server) handleLoopbackStart(w http.ResponseWriter, r *http.Request) {
	_, src, ok := s.parseProbe(w, r)
	if !ok {
		return
	}
	id, err := s.relay.StartTest(auth.User(r).ID, src)
	if err != nil {
		code := http.StatusUnprocessableEntity
		if errors.Is(err, relay.ErrCapacity) {
			code = http.StatusServiceUnavailable
		}
		s.fail(w, code, err.Error())
		return
	}
	s.audit(r, "tools.loopback", media.RedactURL(src.URL))
	s.json(w, http.StatusAccepted, map[string]string{"id": id, "playlist": "/api/loopback/" + id + "/index.m3u8"})
}

func (s *Server) handleLoopbackStop(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if owner, ok := s.relay.Owner(id); !ok || owner != auth.User(r).ID {
		s.fail(w, http.StatusNotFound, "loopback session not found")
		return
	}
	_ = s.relay.Stop(id)
	s.json(w, http.StatusOK, map[string]bool{"ok": true})
}

var loopbackFile = regexp.MustCompile(`^(index\.m3u8|seg_[0-9]{5}\.ts)$`)

func (s *Server) handleLoopbackFile(w http.ResponseWriter, r *http.Request) {
	id, name := r.PathValue("id"), r.PathValue("file")
	owner, ok := s.relay.Owner(id)
	if !ok || owner != auth.User(r).ID || !loopbackFile.MatchString(name) {
		s.fail(w, http.StatusNotFound, "not found")
		return
	}
	full := filepath.Join(s.cfg.LoopbackDir, filepath.Base(id), name)
	f, err := os.Open(full)
	if err != nil {
		s.fail(w, http.StatusNotFound, "not ready")
		return
	}
	defer f.Close()
	if filepath.Ext(name) == ".m3u8" {
		w.Header().Set("Content-Type", "application/vnd.apple.mpegurl")
	} else {
		w.Header().Set("Content-Type", "video/mp2t")
	}
	w.Header().Set("Cache-Control", "no-store")
	st, _ := f.Stat()
	http.ServeContent(w, r, name, st.ModTime(), f)
}

func (s *Server) handleEvents(w http.ResponseWriter, r *http.Request) {
	fl, ok := w.(http.Flusher)
	if !ok {
		s.fail(w, http.StatusInternalServerError, "streaming unsupported")
		return
	}
	rc := http.NewResponseController(w)
	_ = rc.SetWriteDeadline(time.Time{})
	h := w.Header()
	h.Set("Content-Type", "text/event-stream")
	h.Set("Cache-Control", "no-cache")
	h.Set("Connection", "keep-alive")
	h.Set("X-Accel-Buffering", "no")
	ch, cancel := s.hub.Subscribe(auth.User(r).ID)
	defer cancel()
	w.Write([]byte("retry: 3000\n\n"))
	fl.Flush()
	beat := time.NewTicker(15 * time.Second)
	defer beat.Stop()
	for {
		select {
		case <-r.Context().Done():
			return
		case <-beat.C:
			if _, err := w.Write([]byte(": ping\n\n")); err != nil {
				return
			}
			fl.Flush()
		case e, ok := <-ch:
			if !ok {
				return
			}
			b, err := jsonBytes(e)
			if err != nil {
				continue
			}
			if _, err := w.Write(append(append([]byte("event: "+e.Type+"\ndata: "), b...), '\n', '\n')); err != nil {
				return
			}
			fl.Flush()
		}
	}
}

func (s *Server) handleOptions(w http.ResponseWriter, r *http.Request) {
	s.json(w, http.StatusOK, platform.Catalog())
}

func (s *Server) handleDashboard(w http.ResponseWriter, r *http.Request) {
	ctx, uid := r.Context(), auth.User(r).ID
	counts, err := s.st.StreamCounts(ctx, uid)
	if err != nil {
		s.serverErr(w, err)
		return
	}
	sessions, seconds, err := s.st.HistoryTotals(ctx, uid)
	if err != nil {
		s.serverErr(w, err)
		return
	}
	recent, _, err := s.st.ListHistory(ctx, uid, 5, 0)
	if err != nil {
		s.serverErr(w, err)
		return
	}
	total := 0
	for _, n := range counts {
		total += n
	}
	active := s.relay.Active(uid)
	var bitrate float64
	for _, a := range active {
		bitrate += a.BitrateKbps
	}
	s.json(w, http.StatusOK, map[string]any{
		"totalStreams": total, "counts": counts, "active": active, "activeCount": len(active),
		"capacity": s.cfg.MaxConcurrent, "totalSessions": sessions, "totalSeconds": seconds,
		"totalBitrateKbps": bitrate, "recent": recent,
	})
}

func (s *Server) handleHistory(w http.ResponseWriter, r *http.Request) {
	limit := clampInt(r.URL.Query().Get("limit"), 20, 1, 100)
	offset := clampInt(r.URL.Query().Get("offset"), 0, 0, 1<<30)
	rows, total, err := s.st.ListHistory(r.Context(), auth.User(r).ID, limit, offset)
	if err != nil {
		s.serverErr(w, err)
		return
	}
	s.json(w, http.StatusOK, map[string]any{"history": rows, "total": total, "limit": limit, "offset": offset})
}

func (s *Server) handleHistoryDelete(w http.ResponseWriter, r *http.Request) {
	if err := s.st.DeleteHistory(r.Context(), r.PathValue("id"), auth.User(r).ID); err != nil {
		s.fail(w, http.StatusNotFound, "history entry not found")
		return
	}
	s.json(w, http.StatusOK, map[string]bool{"ok": true})
}

func (s *Server) handleLogs(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	level := q.Get("level")
	if level != "" && level != "info" && level != "warn" && level != "error" {
		s.fail(w, http.StatusBadRequest, "invalid level")
		return
	}
	before, _ := strconv.ParseInt(q.Get("before"), 10, 64)
	rows, err := s.st.QueryLogs(r.Context(), auth.User(r).ID, q.Get("stream"), level, before, clampInt(q.Get("limit"), 100, 1, 500))
	if err != nil {
		s.serverErr(w, err)
		return
	}
	s.json(w, http.StatusOK, map[string]any{"logs": rows})
}

func clampInt(raw string, def, lo, hi int) int {
	n, err := strconv.Atoi(raw)
	if err != nil {
		return def
	}
	return min(max(n, lo), hi)
}

func jsonBytes(v any) ([]byte, error) { return json.Marshal(v) }
