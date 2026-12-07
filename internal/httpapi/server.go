// Package httpapi exposes the REST API, server sent events and the embedded dashboard.
package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"io/fs"
	"log/slog"
	"net/http"
	"path/filepath"
	"runtime/debug"
	"strconv"
	"strings"
	"time"

	"github.com/rum/golive/internal/auth"
	"github.com/rum/golive/internal/config"
	"github.com/rum/golive/internal/media"
	"github.com/rum/golive/internal/relay"
	"github.com/rum/golive/internal/secret"
	"github.com/rum/golive/internal/store"
)

// Server wires every dependency of the HTTP layer.
type Server struct {
	cfg      *config.Config
	st       *store.Store
	auth     *auth.Service
	box      *secret.Box
	relay    *relay.Manager
	hub      *relay.Hub
	prober   *media.Prober
	extract  *media.Extractor
	log      *slog.Logger
	ui       fs.FS
	started  time.Time
	version  string
	login    *auth.Limiter
	probeLim *auth.Limiter
	apiLim   *auth.Limiter
}

// Deps groups constructor arguments.
type Deps struct {
	Config  *config.Config
	Store   *store.Store
	Auth    *auth.Service
	Box     *secret.Box
	Relay   *relay.Manager
	Hub     *relay.Hub
	Logger  *slog.Logger
	UI      fs.FS
	Version string
}

// New builds a Server.
func New(d Deps) *Server {
	return &Server{
		cfg: d.Config, st: d.Store, auth: d.Auth, box: d.Box, relay: d.Relay, hub: d.Hub, log: d.Logger,
		ui: d.UI, started: time.Now(), version: d.Version,
		prober:   &media.Prober{FFprobe: d.Config.FFprobePath, FFmpeg: d.Config.FFmpegPath},
		extract:  &media.Extractor{ChromePath: d.Config.ChromePath, UserDataDir: filepath.Join(d.Config.DataDir, "browser-profile")},
		login:    auth.NewLimiter(5, 10*time.Minute, 15*time.Minute),
		probeLim: auth.NewLimiter(20, time.Minute, time.Minute),
		apiLim:   auth.NewLimiter(600, time.Minute, time.Minute),
	}
}

// Handler returns the root handler with all middleware applied.
func (s *Server) Handler() http.Handler {
	mux := http.NewServeMux()
	s.routes(mux)
	var h http.Handler = mux
	h = s.auth.Authenticate(h)
	h = s.rateLimit(h)
	h = s.securityHeaders(h)
	h = s.accessLog(h)
	h = s.recoverer(h)
	return h
}

func (s *Server) routes(m *http.ServeMux) {
	req, adm := auth.Require, auth.RequireAdmin

	m.HandleFunc("GET /api/health", s.handleHealth)
	m.HandleFunc("GET /api/ready", s.handleReady)
	m.HandleFunc("GET /api/setup/status", s.handleSetupStatus)
	m.HandleFunc("POST /api/setup", s.handleSetup)
	m.HandleFunc("POST /api/auth/login", s.handleLogin)
	m.HandleFunc("POST /api/auth/logout", s.handleLogout)
	m.HandleFunc("GET /api/auth/me", s.handleMe)

	m.HandleFunc("PUT /api/profile", req(s.handleProfileUpdate))
	m.HandleFunc("POST /api/profile/password", req(s.handlePasswordChange))
	m.HandleFunc("POST /api/profile/avatar", req(s.handleAvatarUpload))
	m.HandleFunc("GET /avatars/{file}", s.handleAvatar)

	m.HandleFunc("GET /api/options", req(s.handleOptions))
	m.HandleFunc("GET /api/dashboard", req(s.handleDashboard))

	m.HandleFunc("GET /api/streams", req(s.handleStreamList))
	m.HandleFunc("POST /api/streams", req(s.handleStreamCreate))
	m.HandleFunc("GET /api/streams/{id}", req(s.handleStreamGet))
	m.HandleFunc("PUT /api/streams/{id}", req(s.handleStreamUpdate))
	m.HandleFunc("DELETE /api/streams/{id}", req(s.handleStreamDelete))
	m.HandleFunc("POST /api/streams/{id}/start", req(s.handleStreamStart))
	m.HandleFunc("POST /api/streams/{id}/stop", req(s.handleStreamStop))
	m.HandleFunc("POST /api/streams/{id}/duplicate", req(s.handleStreamDuplicate))
	m.HandleFunc("GET /api/streams/{id}/telemetry", req(s.handleTelemetry))
	m.HandleFunc("GET /api/streams/{id}/logs", req(s.handleStreamLogs))

	m.HandleFunc("GET /api/platforms", req(s.handlePlatformList))
	m.HandleFunc("POST /api/platforms", req(s.handlePlatformCreate))
	m.HandleFunc("PUT /api/platforms/{id}", req(s.handlePlatformUpdate))
	m.HandleFunc("DELETE /api/platforms/{id}", req(s.handlePlatformDelete))

	m.HandleFunc("POST /api/tools/extract", req(s.handleExtract))
	m.HandleFunc("POST /api/tools/probe", req(s.handleProbe))
	m.HandleFunc("POST /api/tools/loopback", req(s.handleLoopbackStart))
	m.HandleFunc("DELETE /api/tools/loopback/{id}", req(s.handleLoopbackStop))
	m.HandleFunc("GET /api/loopback/{id}/{file}", req(s.handleLoopbackFile))

	m.HandleFunc("GET /api/events", req(s.handleEvents))
	m.HandleFunc("GET /api/history", req(s.handleHistory))
	m.HandleFunc("DELETE /api/history/{id}", req(s.handleHistoryDelete))
	m.HandleFunc("GET /api/logs", req(s.handleLogs))
	m.HandleFunc("GET /api/diagnostics", req(s.handleDiagnostics))
	m.HandleFunc("GET /api/diagnostics/updates", req(s.handleCheckUpdates))

	m.HandleFunc("GET /api/bgm", req(s.handleBGMList))
	m.HandleFunc("POST /api/bgm", req(s.handleBGMUpload))
	m.HandleFunc("DELETE /api/bgm/{name}", req(s.handleBGMDelete))

	m.HandleFunc("GET /api/admin/users", adm(s.handleUserList))
	m.HandleFunc("POST /api/admin/users", adm(s.handleUserCreate))
	m.HandleFunc("PATCH /api/admin/users/{id}", adm(s.handleUserPatch))
	m.HandleFunc("DELETE /api/admin/users/{id}", adm(s.handleUserDelete))
	m.HandleFunc("GET /api/admin/audit", adm(s.handleAudit))
	m.HandleFunc("POST /api/admin/updates/ffmpeg", adm(s.handleUpdateFFmpeg))

	m.HandleFunc("/api/", func(w http.ResponseWriter, r *http.Request) { s.fail(w, http.StatusNotFound, "not found") })
	m.Handle("/", s.spa())
}

func (s *Server) securityHeaders(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h := w.Header()
		h.Set("X-Content-Type-Options", "nosniff")
		h.Set("X-Frame-Options", "DENY")
		h.Set("Referrer-Policy", "same-origin")
		h.Set("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
		h.Set("Cross-Origin-Opener-Policy", "same-origin")
		h.Set("Content-Security-Policy", "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; "+
			"script-src 'self'; connect-src 'self'; media-src 'self' blob:; worker-src 'self' blob:; "+
			"frame-ancestors 'none'; base-uri 'self'; form-action 'self'")
		if s.cfg.SecureCookies {
			h.Set("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
		}
		if strings.HasPrefix(r.URL.Path, "/api/") {
			h.Set("Cache-Control", "no-store")
		}
		next.ServeHTTP(w, r)
	})
}

func (s *Server) rateLimit(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if strings.HasPrefix(r.URL.Path, "/api/") && r.URL.Path != "/api/events" && !strings.HasPrefix(r.URL.Path, "/api/loopback/") {
			ip := s.auth.ClientIP(r)
			if ok, wait := s.apiLim.Allowed(ip); !ok {
				w.Header().Set("Retry-After", strconv.Itoa(int(wait.Seconds())+1))
				s.fail(w, http.StatusTooManyRequests, "too many requests")
				return
			}
			s.apiLim.Fail(ip)
		}
		next.ServeHTTP(w, r)
	})
}

type statusWriter struct {
	http.ResponseWriter
	code int
}

func (w *statusWriter) WriteHeader(c int)           { w.code = c; w.ResponseWriter.WriteHeader(c) }
func (w *statusWriter) Unwrap() http.ResponseWriter { return w.ResponseWriter }
func (w *statusWriter) Flush() {
	if f, ok := w.ResponseWriter.(http.Flusher); ok {
		f.Flush()
	}
}

func (s *Server) accessLog(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		sw := &statusWriter{ResponseWriter: w, code: http.StatusOK}
		next.ServeHTTP(sw, r)
		if strings.HasPrefix(r.URL.Path, "/api/") && r.URL.Path != "/api/health" {
			s.log.Info("http", "method", r.Method, "path", r.URL.Path, "status", sw.code,
				"ms", time.Since(start).Milliseconds(), "ip", s.auth.ClientIP(r))
		}
	})
}

func (s *Server) recoverer(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			if rec := recover(); rec != nil {
				s.log.Error("panic", "err", rec, "stack", string(debug.Stack()))
				s.fail(w, http.StatusInternalServerError, "internal error")
			}
		}()
		next.ServeHTTP(w, r)
	})
}

func (s *Server) json(w http.ResponseWriter, code int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(code)
	_ = json.NewEncoder(w).Encode(v)
}

func (s *Server) fail(w http.ResponseWriter, code int, msg string) {
	s.json(w, code, map[string]string{"error": msg})
}

func (s *Server) serverErr(w http.ResponseWriter, err error) {
	s.log.Error("request failed", "err", err)
	s.fail(w, http.StatusInternalServerError, "internal error")
}

var errBody = errors.New("invalid request body")

func (s *Server) decode(w http.ResponseWriter, r *http.Request, v any) bool {
	r.Body = http.MaxBytesReader(w, r.Body, 1<<20)
	dec := json.NewDecoder(r.Body)
	dec.DisallowUnknownFields()
	if err := dec.Decode(v); err != nil {
		s.fail(w, http.StatusBadRequest, errBody.Error())
		return false
	}
	if _, err := dec.Token(); err != io.EOF {
		s.fail(w, http.StatusBadRequest, errBody.Error())
		return false
	}
	return true
}

func (s *Server) audit(r *http.Request, action, target string) {
	uid := ""
	if u := auth.User(r); u != nil {
		uid = u.ID
	}
	s.st.Audit(context.Background(), uid, action, target, s.auth.ClientIP(r))
}
