package httpapi

import (
	"io/fs"
	"net/http"
	"strings"

	"go.laravel.com/inertia"
	"go.laravel.com/web"

	"github.com/banguncode/golive/internal/auth"
	"github.com/banguncode/golive/internal/webui"
)

func (s *Server) inertiaShare(r *web.Request) (inertia.Props, error) {
	needsSetup := false
	if s.st != nil {
		count, _ := s.st.CountUsers(r.Context())
		needsSetup = count == 0
	}

	var authProp any
	if u, sess := auth.User(r.Request), auth.Session(r.Request); u != nil && sess != nil {
		authProp = map[string]any{
			"user":      viewOf(u),
			"csrfToken": sess.CSRFToken,
		}
	}

	return inertia.Props{
		"auth":       authProp,
		"needsSetup": needsSetup,
		"app": map[string]any{
			"name":    "GoLive",
			"version": s.version,
		},
	}, nil
}

func (s *Server) inertiaVersion(_ *web.Request) string {
	_, _, ver := webui.EntryAssets(s.ui)
	return ver
}

func (s *Server) renderPage(component string) web.Handler {
	return func(r *web.Request) *web.Response {
		count, _ := s.st.CountUsers(r.Context())
		if count == 0 {
			return web.Redirect("/setup")
		}
		if auth.User(r.Request) == nil || auth.Session(r.Request) == nil {
			return web.Redirect("/signin")
		}
		return inertia.Render(component)
	}
}

func (s *Server) renderAdminPage(component string) web.Handler {
	return func(r *web.Request) *web.Response {
		count, _ := s.st.CountUsers(r.Context())
		if count == 0 {
			return web.Redirect("/setup")
		}
		u := auth.User(r.Request)
		if u == nil || auth.Session(r.Request) == nil {
			return web.Redirect("/signin")
		}
		if u.Role != "admin" {
			return web.Redirect("/")
		}
		return inertia.Render(component)
	}
}

func (s *Server) handleSignInPage(r *web.Request) *web.Response {
	count, _ := s.st.CountUsers(r.Context())
	if count == 0 {
		return web.Redirect("/setup")
	}
	if auth.User(r.Request) != nil && auth.Session(r.Request) != nil {
		return web.Redirect("/")
	}
	return inertia.Render("Auth/SignIn")
}

func (s *Server) handleSetupPage(r *web.Request) *web.Response {
	count, _ := s.st.CountUsers(r.Context())
	if count > 0 {
		if auth.User(r.Request) != nil && auth.Session(r.Request) != nil {
			return web.Redirect("/")
		}
		return web.Redirect("/signin")
	}
	return inertia.Render("Auth/Setup")
}

func (s *Server) staticHandler() http.Handler {
	if s.ui == nil {
		return http.NotFoundHandler()
	}
	fileSrv := http.FileServer(http.FS(s.ui))
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		p := strings.TrimPrefix(r.URL.Path, "/")
		if p == "" || strings.HasPrefix(p, ".vite/") {
			http.NotFound(w, r)
			return
		}
		if info, err := fs.Stat(s.ui, p); err == nil && !info.IsDir() {
			switch {
			case strings.HasPrefix(p, "assets/"):
				w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
			case p == "sw.js":
				w.Header().Set("Content-Type", "application/javascript; charset=utf-8")
				w.Header().Set("Cache-Control", "no-cache")
				w.Header().Set("Service-Worker-Allowed", "/")
			case p == "manifest.webmanifest":
				w.Header().Set("Content-Type", "application/manifest+json; charset=utf-8")
				w.Header().Set("Cache-Control", "no-cache")
			}
			fileSrv.ServeHTTP(w, r)
			return
		}
		http.NotFound(w, r)
	})
}
