package httpapi

import (
	"context"
	"errors"
	"net/http"
	"os"
	"path/filepath"
	"strings"

	"github.com/banguncode/golive/internal/auth"
	"github.com/banguncode/golive/internal/media"
	"github.com/banguncode/golive/internal/platform"
	"github.com/banguncode/golive/internal/relay"
	"github.com/banguncode/golive/internal/secret"
	"github.com/banguncode/golive/internal/store"
)

type streamInput struct {
	Title             string  `json:"title"`
	SourceURL         string  `json:"sourceUrl"`
	SourceType        string  `json:"sourceType"`
	Platform          string  `json:"platform"`
	PlatformAccountID string  `json:"platformAccountId"`
	DestinationURL    string  `json:"destinationUrl"`
	OutputProtocol    string  `json:"outputProtocol"`
	StreamKey         string  `json:"streamKey"`
	Orientation       string  `json:"orientation"`
	Resolution        string  `json:"resolution"`
	FPS               int     `json:"fps"`
	VideoBitrate      string  `json:"videoBitrate"`
	AudioBitrate      string  `json:"audioBitrate"`
	VideoCodec        string  `json:"videoCodec"`
	AudioCodec        string  `json:"audioCodec"`
	Preset            string  `json:"preset"`
	BGMFile           string  `json:"bgmFile"`
	BGMVolume         float64 `json:"bgmVolume"`
	MuteSourceAudio   bool    `json:"muteSourceAudio"`
	Loopback          bool    `json:"loopback"`
	AutoRestart       bool    `json:"autoRestart"`
	MaxRestarts       int     `json:"maxRestarts"`
}

type streamView struct {
	*store.Stream
	HasKey  bool             `json:"hasKey"`
	KeyHint string           `json:"keyHint"`
	Live    *relay.Telemetry `json:"live,omitempty"`
}

func (s *Server) viewStream(st *store.Stream) streamView {
	v := streamView{Stream: st}
	if st.StreamKeyEnc != "" {
		v.HasKey = true
		if k, err := s.box.Open(st.StreamKeyEnc); err == nil {
			v.KeyHint = secret.Mask(k)
		}
	}
	if t, _, ok := s.relay.Telemetry(st.ID); ok {
		v.Live = &t
	}
	return v
}

func (s *Server) ownedStream(w http.ResponseWriter, r *http.Request) (*store.Stream, bool) {
	st, err := s.st.StreamByID(r.Context(), r.PathValue("id"))
	if err != nil || st.UserID != auth.User(r).ID {
		s.fail(w, http.StatusNotFound, "stream not found")
		return nil, false
	}
	return st, true
}

// build validates input and fills dst, preserving existing key when none is sent.
func (s *Server) build(ctx context.Context, in *streamInput, dst *store.Stream) error {
	in.Title = strings.TrimSpace(in.Title)
	if in.Title == "" || len(in.Title) > 100 {
		return errors.New("title is required and must be at most 100 characters")
	}
	src, err := media.ParseSource(ctx, in.SourceURL, in.SourceType, s.cfg.AllowPrivateNets)
	if err != nil {
		return err
	}
	if acctID := strings.TrimSpace(in.PlatformAccountID); acctID != "" {
		acct, err := s.st.GetPlatformAccount(ctx, acctID, dst.UserID)
		if err != nil {
			return errors.New("selected platform account not found")
		}
		in.Platform = acct.Platform
		in.DestinationURL = acct.RTMPURL
		in.OutputProtocol = "rtmp"
		if in.StreamKey == "" {
			dst.StreamKeyEnc = acct.StreamKeyEnc
		}
	}
	p, ok := platform.ByID(in.Platform)
	if !ok {
		return errors.New("unknown platform")
	}
	proto := p.OutputProtocol
	dest := ""
	if p.Editable {
		if in.OutputProtocol != "" {
			proto = in.OutputProtocol
		}
		dest = strings.TrimSpace(in.DestinationURL)
		if dest == "" {
			dest = p.IngestURL
		}
		if _, err := media.ParseDestination(dest, proto); err != nil {
			return err
		}
	}
	d := defaults(in)
	job := media.Job{
		Resolution: d.Resolution, Orientation: d.Orientation, FPS: d.FPS, VideoBitrate: d.VideoBitrate,
		AudioBitrate: d.AudioBitrate, VideoCodec: d.VideoCodec, AudioCodec: d.AudioCodec, Preset: d.Preset,
		BGMVolume: d.BGMVolume,
	}
	if err := job.Validate(); err != nil {
		return err
	}
	bgm := ""
	if d.BGMFile != "" {
		bgm = filepath.Base(d.BGMFile)
		if !strings.HasPrefix(bgm, dst.UserID+"_") {
			return errors.New("background music file does not exist")
		}
		if _, err := os.Stat(filepath.Join(s.cfg.UploadDir, "bgm", bgm)); err != nil {
			return errors.New("background music file does not exist")
		}
	}
	if d.MaxRestarts < 0 || d.MaxRestarts > 20 {
		return errors.New("max restarts must be between 0 and 20")
	}
	if len(in.StreamKey) > 512 {
		return errors.New("stream key is too long")
	}
	if in.StreamKey != "" {
		enc, err := s.box.Seal(in.StreamKey)
		if err != nil {
			return err
		}
		dst.StreamKeyEnc = enc
	}
	if proto == "rtmp" && dst.StreamKeyEnc == "" {
		return errors.New("stream key is required for rtmp output")
	}
	dst.Title, dst.SourceURL, dst.SourceType = in.Title, src.URL, src.Type
	dst.Platform, dst.DestinationURL, dst.OutputProtocol = p.ID, dest, proto
	dst.Orientation, dst.Resolution, dst.FPS = d.Orientation, d.Resolution, d.FPS
	dst.VideoBitrate, dst.AudioBitrate, dst.VideoCodec, dst.AudioCodec = d.VideoBitrate, d.AudioBitrate, d.VideoCodec, d.AudioCodec
	dst.Preset, dst.BGMFile, dst.BGMVolume = d.Preset, bgm, d.BGMVolume
	dst.MuteSourceAudio, dst.Loopback, dst.AutoRestart, dst.MaxRestarts = d.MuteSourceAudio, d.Loopback, d.AutoRestart, d.MaxRestarts
	return nil
}

func defaults(in *streamInput) streamInput {
	d := *in
	if d.Orientation == "" {
		d.Orientation = "landscape"
	}
	if d.Resolution == "" {
		d.Resolution = "1280x720"
	}
	if d.FPS == 0 {
		d.FPS = 30
	}
	if d.VideoBitrate == "" {
		d.VideoBitrate = "2500k"
	}
	if d.AudioBitrate == "" {
		d.AudioBitrate = "128k"
	}
	if d.VideoCodec == "" {
		d.VideoCodec = "libx264"
	}
	if d.AudioCodec == "" {
		d.AudioCodec = "aac"
	}
	if d.Preset == "" {
		d.Preset = "veryfast"
	}
	if d.BGMVolume == 0 {
		d.BGMVolume = 1
	}
	return d
}

func (s *Server) handleStreamList(w http.ResponseWriter, r *http.Request) {
	list, err := s.st.ListStreams(r.Context(), auth.User(r).ID, r.URL.Query().Get("status"))
	if err != nil {
		s.serverErr(w, err)
		return
	}
	out := make([]streamView, 0, len(list))
	for _, st := range list {
		out = append(out, s.viewStream(st))
	}
	s.json(w, http.StatusOK, map[string]any{"streams": out})
}

func (s *Server) handleStreamGet(w http.ResponseWriter, r *http.Request) {
	if st, ok := s.ownedStream(w, r); ok {
		s.json(w, http.StatusOK, s.viewStream(st))
	}
}

func (s *Server) handleStreamCreate(w http.ResponseWriter, r *http.Request) {
	var in streamInput
	if !s.decode(w, r, &in) {
		return
	}
	st := &store.Stream{UserID: auth.User(r).ID}
	if err := s.build(r.Context(), &in, st); err != nil {
		s.fail(w, http.StatusUnprocessableEntity, err.Error())
		return
	}
	if err := s.st.CreateStream(r.Context(), st); err != nil {
		s.serverErr(w, err)
		return
	}
	s.audit(r, "stream.create", st.ID)
	s.json(w, http.StatusCreated, s.viewStream(st))
}

func (s *Server) handleStreamUpdate(w http.ResponseWriter, r *http.Request) {
	st, ok := s.ownedStream(w, r)
	if !ok {
		return
	}
	if s.relay.IsRunning(st.ID) {
		s.fail(w, http.StatusConflict, "stop the stream before editing")
		return
	}
	var in streamInput
	if !s.decode(w, r, &in) {
		return
	}
	if err := s.build(r.Context(), &in, st); err != nil {
		s.fail(w, http.StatusUnprocessableEntity, err.Error())
		return
	}
	if err := s.st.UpdateStream(r.Context(), st); err != nil {
		s.serverErr(w, err)
		return
	}
	s.audit(r, "stream.update", st.ID)
	s.json(w, http.StatusOK, s.viewStream(st))
}

func (s *Server) handleStreamDelete(w http.ResponseWriter, r *http.Request) {
	st, ok := s.ownedStream(w, r)
	if !ok {
		return
	}
	if s.relay.IsRunning(st.ID) {
		_ = s.relay.Stop(st.ID)
	}
	if err := s.st.DeleteStream(r.Context(), st.ID, st.UserID); err != nil {
		s.serverErr(w, err)
		return
	}
	s.audit(r, "stream.delete", st.ID)
	s.json(w, http.StatusOK, map[string]bool{"ok": true})
}

func (s *Server) handleStreamDuplicate(w http.ResponseWriter, r *http.Request) {
	st, ok := s.ownedStream(w, r)
	if !ok {
		return
	}
	cp := *st
	cp.Title = truncateTitle(st.Title + " (copy)")
	if err := s.st.CreateStream(r.Context(), &cp); err != nil {
		s.serverErr(w, err)
		return
	}
	s.audit(r, "stream.duplicate", cp.ID)
	s.json(w, http.StatusCreated, s.viewStream(&cp))
}

func truncateTitle(t string) string {
	if len(t) > 100 {
		return t[:100]
	}
	return t
}

func (s *Server) handleStreamStart(w http.ResponseWriter, r *http.Request) {
	st, ok := s.ownedStream(w, r)
	if !ok {
		return
	}
	switch err := s.relay.Start(r.Context(), st); {
	case err == nil:
		s.audit(r, "stream.start", st.ID)
		s.json(w, http.StatusAccepted, map[string]string{"status": "starting"})
	case errors.Is(err, relay.ErrRunning):
		s.fail(w, http.StatusConflict, err.Error())
	case errors.Is(err, relay.ErrCapacity):
		s.fail(w, http.StatusServiceUnavailable, err.Error())
	default:
		s.fail(w, http.StatusUnprocessableEntity, err.Error())
	}
}

func (s *Server) handleStreamStop(w http.ResponseWriter, r *http.Request) {
	st, ok := s.ownedStream(w, r)
	if !ok {
		return
	}
	if err := s.relay.Stop(st.ID); err != nil && !errors.Is(err, relay.ErrNotFound) {
		s.serverErr(w, err)
		return
	}
	s.audit(r, "stream.stop", st.ID)
	s.json(w, http.StatusOK, map[string]string{"status": "offline"})
}

func (s *Server) handleTelemetry(w http.ResponseWriter, r *http.Request) {
	st, ok := s.ownedStream(w, r)
	if !ok {
		return
	}
	t, samples, running := s.relay.Telemetry(st.ID)
	if !running {
		t = relay.Telemetry{StreamID: st.ID, Status: st.Status, Mode: "relay", LastError: st.LastError, Health: st.Status}
		samples = []relay.Sample{}
	}
	s.json(w, http.StatusOK, map[string]any{"telemetry": t, "samples": samples, "running": running})
}

func (s *Server) handleStreamLogs(w http.ResponseWriter, r *http.Request) {
	st, ok := s.ownedStream(w, r)
	if !ok {
		return
	}
	if lines, running := s.relay.Logs(st.ID); running {
		s.json(w, http.StatusOK, map[string]any{"logs": lines, "live": true})
		return
	}
	rows, err := s.st.QueryLogs(r.Context(), auth.User(r).ID, st.ID, "", 0, 200)
	if err != nil {
		s.serverErr(w, err)
		return
	}
	lines := make([]relay.LogLine, 0, len(rows))
	for i := len(rows) - 1; i >= 0; i-- {
		lines = append(lines, relay.LogLine{TS: rows[i].TS, Level: rows[i].Level, Source: rows[i].Source, Message: rows[i].Message})
	}
	s.json(w, http.StatusOK, map[string]any{"logs": lines, "live": false})
}
