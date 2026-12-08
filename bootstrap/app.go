// Package bootstrap wires the Laravel Go application options, middleware,
// embedded views, routes, and periodic maintenance ticks.
package bootstrap

import (
	"context"
	"encoding/base64"
	"log/slog"
	"time"

	laravel "go.laravel.com"
	lconfig "go.laravel.com/config"

	"github.com/banguncode/golive/internal/config"
	"github.com/banguncode/golive/internal/httpapi"
	"github.com/banguncode/golive/internal/store"
	"github.com/banguncode/golive/resources"
	"github.com/banguncode/golive/routes"
)

// Options builds the laravel.Options used to construct and run GoLive.
func Options(cfg *config.Config, st *store.Store, srv *httpapi.Server, log *slog.Logger) laravel.Options {
	lcfg := lconfig.Default()
	lcfg.App.Name = "GoLive"
	lcfg.App.Env = lconfig.Environment(cfg.Env)
	lcfg.App.Debug = !cfg.Production()
	if len(cfg.SecretKey) == 32 {
		lcfg.App.Key = "base64:" + base64.StdEncoding.EncodeToString(cfg.SecretKey)
	}
	lcfg.Server.ShutdownTimeout = 20 * time.Second

	return laravel.Options{
		Config: lcfg,
		Logger: log,
		Views:  resources.Views(),
		Routes: laravel.Routes{
			Web:    routes.Web(srv),
			API:    routes.API(srv),
			Bare:   routes.Bare(srv),
			Health: "/up",
		},
		Middleware: srv.ConfigureMiddleware,
		Ticks: []laravel.Tick{
			{
				Name:        "golive-maintenance",
				Every:       time.Hour,
				Immediately: true,
				Run: func(ctx context.Context) error {
					if n, err := st.PurgeExpiredSessions(ctx); err == nil && n > 0 {
						log.Info("purged expired sessions", "count", n)
					}
					if n, err := st.PurgeLogs(ctx, cfg.LogRetention); err == nil && n > 0 {
						log.Info("purged old logs", "count", n)
					}
					return nil
				},
			},
		},
	}
}
