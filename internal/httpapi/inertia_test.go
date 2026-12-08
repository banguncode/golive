package httpapi

import (
	"log/slog"
	"net/http"
	"net/http/httptest"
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
}
