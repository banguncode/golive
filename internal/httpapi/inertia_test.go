package httpapi

import (
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/banguncode/golive/internal/auth"
	"github.com/banguncode/golive/internal/config"
	"github.com/banguncode/golive/internal/webui"
)

func TestInertiaRootTemplateRenders(t *testing.T) {
	cfg := &config.Config{
		Env:           "production",
		SecretKey:     make([]byte, 32),
		MaxConcurrent: 2,
	}
	srv := New(Deps{
		Config:  cfg,
		Auth:    auth.New(nil, 0, false, false),
		Logger:  slog.Default(),
		UI:      webui.FS(),
		Version: "test",
	})

	req := httptest.NewRequest(http.MethodGet, "/up", nil)
	rec := httptest.NewRecorder()
	srv.Handler().ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("/up status = %d, body = %s", rec.Code, rec.Body.String())
	}

	req2 := httptest.NewRequest(http.MethodGet, "/unknown-page-test", nil)
	rec2 := httptest.NewRecorder()
	srv.Handler().ServeHTTP(rec2, req2)
	t.Logf("/unknown-page-test status = %d, body = %s", rec2.Code, rec2.Body.String())
	if rec2.Code != http.StatusNotFound {
		t.Fatalf("expected 404 Inertia page, got %d: %s", rec2.Code, rec2.Body.String())
	}
	csp := rec2.Header().Get("Content-Security-Policy")
	if !strings.Contains(csp, "script-src 'self' 'unsafe-inline'") {
		t.Fatalf("expected CSP to allow inline scripts, got %q", csp)
	}
	if !strings.Contains(csp, "manifest-src 'self'") {
		t.Fatalf("expected CSP to include manifest-src 'self', got %q", csp)
	}
	if !strings.Contains(rec2.Body.String(), `rel="manifest" href="/manifest.webmanifest"`) {
		t.Fatalf("expected root HTML to link manifest.webmanifest")
	}

	if webui.FS() != nil {
		for _, tc := range []struct {
			path     string
			wantType string
			wantSW   string
		}{
			{"/manifest.webmanifest", "application/manifest+json", ""},
			{"/sw.js", "application/javascript", "/"},
			{"/offline.html", "text/html", ""},
		} {
			r := httptest.NewRequest(http.MethodGet, tc.path, nil)
			w := httptest.NewRecorder()
			srv.Handler().ServeHTTP(w, r)
			if w.Code != http.StatusOK {
				t.Fatalf("%s status = %d, want 200", tc.path, w.Code)
			}
			if ct := w.Header().Get("Content-Type"); !strings.Contains(ct, tc.wantType) {
				t.Fatalf("%s Content-Type = %q, want substring %q", tc.path, ct, tc.wantType)
			}
			if tc.wantSW != "" && w.Header().Get("Service-Worker-Allowed") != tc.wantSW {
				t.Fatalf("%s Service-Worker-Allowed = %q, want %q", tc.path, w.Header().Get("Service-Worker-Allowed"), tc.wantSW)
			}
		}
	}
}
