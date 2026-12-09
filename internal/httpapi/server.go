// Package httpapi exposes the REST API, server sent events and the embedded
// dashboard powered by Laravel Go.
package httpapi

import (
	"context"
	"encoding/base64"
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

	laravel "go.laravel.com"
	lconfig "go.laravel.com/config"
	"go.laravel.com/inertia"
	"go.laravel.com/middleware"
	"go.laravel.com/routing"
	"go.laravel.com/web"

	"github.com/banguncode/golive/internal/auth"
	"github.com/banguncode/golive/internal/config"
	"github.com/banguncode/golive/internal/media"
	"github.com/banguncode/golive/internal/relay"
	"github.com/banguncode/golive/internal/secret"
	"github.com/banguncode/golive/internal/store"
	"github.com/banguncode/golive/internal/webui"
	"github.com/banguncode/golive/resources"
)

// Server wires every dependency of the Laravel Go HTTP layer.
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
	app      *laravel.App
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
	Ticks   []laravel.Tick
}

// New builds a Server backed by a Laravel Go application instance.
func New(d Deps) *Server {
	s := &Server{
		cfg: d.Config, st: d.Store, auth: d.Auth, box: d.Box, relay: d.Relay, hub: d.Hub, log: d.Logger,
		ui: d.UI, started: time.Now(), version: d.Version,
		prober:   &media.Prober{FFprobe: d.Config.FFprobePath, FFmpeg: d.Config.FFmpegPath},
		extract:  &media.Extractor{ChromePath: d.Config.ChromePath, UserDataDir: filepath.Join(d.Config.DataDir, "browser-profile")},
		login:    auth.NewLimiter(5, 10*time.Minute, 15*time.Minute),
		probeLim: auth.NewLimiter(20, time.Minute, time.Minute),
		apiLim:   auth.NewLimiter(600, time.Minute, time.Minute),
	}

	lcfg := lconfig.Default()
	lcfg.App.Name = "GoLive"
	lcfg.App.Env = lconfig.Environment(d.Config.Env)
	lcfg.App.Debug = !d.Config.Production()
	if len(d.Config.SecretKey) == 32 {
		lcfg.App.Key = "base64:" + base64.StdEncoding.EncodeToString(d.Config.SecretKey)
	}
	lcfg.Server.ShutdownTimeout = 20 * time.Second

	app, err := laravel.New(laravel.Options{
		Config: lcfg,
		Logger: d.Logger,
		Views:  resources.Views(),
		Routes: laravel.Routes{
			Web:    s.RegisterWebRoutes,
			API:    s.RegisterAPIRoutes,
			Bare:   s.RegisterBareRoutes,
			Health: "/up",
		},
		Middleware: s.ConfigureMiddleware,
		Ticks:      d.Ticks,
	})
	if err != nil {
		panic("golive: failed to initialize laravel app: " + err.Error())
	}
	s.app = app
	return s
}

// App returns the underlying Laravel Go application.
func (s *Server) App() *laravel.App { return s.app }

// Handler returns the root http.Handler served by Laravel Go.
func (s *Server) Handler() http.Handler { return s.app }

func wrap(fn http.HandlerFunc) web.Handler { return web.WrapHandler(fn) }

// ConfigureMiddleware registers global security/auth middleware and Inertia.
func (s *Server) ConfigureMiddleware(m *laravel.Middleware, _ *lconfig.Config) {
	if s.cfg.TrustProxy {
		m.Proxies = []string{"*"}
	}
	m.Remove(middleware.TrustHosts{}, middleware.SecurityHeaders{})
	m.Global.Append(
		web.WrapMiddleware(s.recoverer),
		web.WrapMiddleware(s.accessLog),
		web.WrapMiddleware(s.securityHeaders),
		web.WrapMiddleware(s.rateLimit),
		web.WrapMiddleware(s.auth.Authenticate),
	)
	m.Web = web.Stack{
		inertia.Middleware{
			RootView:  "app",
			RootID:    "app",
			Share:     s.inertiaShare,
			Version:   s.inertiaVersion,
			ErrorPage: "NotFound",
		},
		web.MiddlewareFunc(func(r *web.Request, next web.Next) *web.Response {
			scripts, styles, _ := webui.EntryAssets(s.ui)
			inertia.ViewData(r, "scripts", scripts)
			inertia.ViewData(r, "styles", styles)
			return next(r)
		}),
	}
}

// RegisterAPIRoutes mounts all /api endpoints onto the Laravel Go router.
func (s *Server) RegisterAPIRoutes(r *routing.Router, _ *lconfig.Config) {
	req, adm := auth.Require, auth.RequireAdmin

	r.Get("/health", wrap(s.handleHealth)).Name("api.health")
	r.Get("/ready", wrap(s.handleReady)).Name("api.ready")
	r.Get("/setup/status", wrap(s.handleSetupStatus)).Name("api.setup.status")
	r.Post("/setup", wrap(s.handleSetup)).Name("api.setup")
	r.Post("/auth/login", wrap(s.handleLogin)).Name("api.auth.login")
	r.Post("/auth/logout", wrap(s.handleLogout)).Name("api.auth.logout")
	r.Get("/auth/me", wrap(s.handleMe)).Name("api.auth.me")

	r.Put("/profile", wrap(req(s.handleProfileUpdate))).Name("api.profile.update")
	r.Post("/profile/password", wrap(req(s.handlePasswordChange))).Name("api.profile.password")
	r.Post("/profile/avatar", wrap(req(s.handleAvatarUpload))).Name("api.profile.avatar")

	r.Get("/options", wrap(req(s.handleOptions))).Name("api.options")
	r.Get("/dashboard", wrap(req(s.handleDashboard))).Name("api.dashboard")

	r.Get("/streams", wrap(req(s.handleStreamList))).Name("api.streams.index")
	r.Post("/streams", wrap(req(s.handleStreamCreate))).Name("api.streams.store")
	r.Get("/streams/{id}", wrap(req(s.handleStreamGet))).Name("api.streams.show")
	r.Put("/streams/{id}", wrap(req(s.handleStreamUpdate))).Name("api.streams.update")
	r.Delete("/streams/{id}", wrap(req(s.handleStreamDelete))).Name("api.streams.destroy")
	r.Post("/streams/{id}/start", wrap(req(s.handleStreamStart))).Name("api.streams.start")
	r.Post("/streams/{id}/stop", wrap(req(s.handleStreamStop))).Name("api.streams.stop")
	r.Post("/streams/{id}/duplicate", wrap(req(s.handleStreamDuplicate))).Name("api.streams.duplicate")
	r.Get("/streams/{id}/telemetry", wrap(req(s.handleTelemetry))).Name("api.streams.telemetry")
	r.Get("/streams/{id}/logs", wrap(req(s.handleStreamLogs))).Name("api.streams.logs")

	r.Get("/platforms", wrap(req(s.handlePlatformList))).Name("api.platforms.index")
	r.Post("/platforms", wrap(req(s.handlePlatformCreate))).Name("api.platforms.store")
	r.Put("/platforms/{id}", wrap(req(s.handlePlatformUpdate))).Name("api.platforms.update")
	r.Delete("/platforms/{id}", wrap(req(s.handlePlatformDelete))).Name("api.platforms.destroy")

	r.Post("/tools/extract", wrap(req(s.handleExtract))).Name("api.tools.extract")
	r.Post("/tools/probe", wrap(req(s.handleProbe))).Name("api.tools.probe")
	r.Post("/tools/loopback", wrap(req(s.handleLoopbackStart))).Name("api.tools.loopback.start")
	r.Delete("/tools/loopback/{id}", wrap(req(s.handleLoopbackStop))).Name("api.tools.loopback.stop")
	r.Get("/loopback/{id}/{file}", wrap(req(s.handleLoopbackFile))).Name("api.loopback.file")

	r.Timeout(0).Get("/events", wrap(req(s.handleEvents))).Name("api.events")
	r.Get("/history", wrap(req(s.handleHistory))).Name("api.history.index")
	r.Delete("/history/{id}", wrap(req(s.handleHistoryDelete))).Name("api.history.destroy")
	r.Get("/logs", wrap(req(s.handleLogs))).Name("api.logs.index")
	r.Get("/diagnostics", wrap(req(s.handleDiagnostics))).Name("api.diagnostics")
	r.Get("/diagnostics/updates", wrap(req(s.handleCheckUpdates))).Name("api.diagnostics.updates")

	r.Get("/bgm", wrap(req(s.handleBGMList))).Name("api.bgm.index")
	r.Post("/bgm", wrap(req(s.handleBGMUpload))).Name("api.bgm.store")
	r.Delete("/bgm/{name}", wrap(req(s.handleBGMDelete))).Name("api.bgm.destroy")

	admin := r.Prefix("/admin")
	admin.Get("/users", wrap(adm(s.handleUserList))).Name("api.admin.users.index")
	admin.Post("/users", wrap(adm(s.handleUserCreate))).Name("api.admin.users.store")
	admin.Patch("/users/{id}", wrap(adm(s.handleUserPatch))).Name("api.admin.users.update")
	admin.Delete("/users/{id}", wrap(adm(s.handleUserDelete))).Name("api.admin.users.destroy")
	admin.Get("/audit", wrap(adm(s.handleAudit))).Name("api.admin.audit")
	admin.Post("/updates/ffmpeg", wrap(adm(s.handleUpdateFFmpeg))).Name("api.admin.updates.ffmpeg")
}

// RegisterWebRoutes mounts all Inertia v3 browser routes.
func (s *Server) RegisterWebRoutes(r *routing.Router, _ *lconfig.Config) {
	r.Get("/signin", s.handleSignInPage).Name("signin")
	r.Get("/setup", s.handleSetupPage).Name("setup")
	r.Get("/", s.renderPage("Dashboard")).Name("dashboard")
	r.Get("/streams", s.renderPage("Streams")).Name("streams")
	r.Get("/platforms", s.renderPage("Platforms")).Name("platforms")
	r.Get("/telemetry", s.renderPage("Telemetry")).Name("telemetry")
	r.Get("/signal-test", s.renderPage("SignalTest")).Name("signal-test")
	r.Get("/loopback", func(_ *web.Request) *web.Response { return web.Redirect("/signal-test") })
	r.Get("/diagnostics", s.renderPage("Diagnostics")).Name("diagnostics")
	r.Get("/history", s.renderPage("History")).Name("history")
	r.Get("/bgm", s.renderPage("Bgm")).Name("bgm")
	r.Get("/profile", s.renderPage("Profile")).Name("profile")
	r.Get("/admin/users", s.renderAdminPage("Admin/Users")).Name("admin.users")
	r.Fallback(func(req *web.Request) *web.Response {
		res := inertia.Render("NotFound")
		res.Status = http.StatusNotFound
		return res
	})
}

// RegisterBareRoutes mounts static asset, PWA, and avatar routes.
func (s *Server) RegisterBareRoutes(r *routing.Router, _ *lconfig.Config) {
	r.Get("/avatars/{file}", wrap(s.handleAvatar)).Name("avatars.show")
	static := web.WrapHandler(s.staticHandler())
	r.Get("/manifest.webmanifest", static)
	r.Get("/sw.js", static)
	r.Get("/offline.html", static)
	r.Get("/assets/{path...}", static)
	r.Get("/images/{path...}", static)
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
			"script-src 'self' 'unsafe-inline'; connect-src 'self'; media-src 'self' blob:; worker-src 'self' blob:; "+
			"manifest-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'")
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
