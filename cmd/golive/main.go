// Command golive runs the live stream relay server.
package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/rum/golive/internal/auth"
	"github.com/rum/golive/internal/config"
	"github.com/rum/golive/internal/httpapi"
	"github.com/rum/golive/internal/relay"
	"github.com/rum/golive/internal/secret"
	"github.com/rum/golive/internal/store"
	"github.com/rum/golive/internal/webui"
)

// version is overridden at build time with -ldflags.
var version = "dev"

func main() {
	showVersion := flag.Bool("version", false, "print version and exit")
	flag.Parse()
	if *showVersion {
		fmt.Println(version)
		return
	}
	if err := run(); err != nil {
		fmt.Fprintln(os.Stderr, "golive:", err)
		os.Exit(1)
	}
}

func run() error {
	cfg, err := config.Load()
	if err != nil {
		return err
	}
	log := newLogger(cfg)

	st, err := store.Open(cfg.DatabaseURL)
	if err != nil {
		return fmt.Errorf("open database: %w", err)
	}
	defer st.Close()

	if n, err := st.ResetRunningStreams(context.Background()); err == nil && n > 0 {
		log.Info("reset interrupted streams", "count", n)
	}
	box, err := secret.New(cfg.SecretKey)
	if err != nil {
		return err
	}

	hub := relay.NewHub()
	mgr := relay.NewManager(cfg, st, box, hub, log)
	svc := auth.New(st, cfg.SessionTTL, cfg.SecureCookies, cfg.TrustProxy)
	api := httpapi.New(httpapi.Deps{
		Config: cfg, Store: st, Auth: svc, Box: box, Relay: mgr, Hub: hub, Logger: log,
		UI: webui.FS(), Version: version,
	})

	srv := &http.Server{
		Addr:              cfg.Addr,
		Handler:           api.Handler(),
		ReadHeaderTimeout: 10 * time.Second,
		ReadTimeout:       60 * time.Second,
		WriteTimeout:      60 * time.Second,
		IdleTimeout:       120 * time.Second,
		MaxHeaderBytes:    1 << 16,
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	go maintenance(ctx, cfg, st, log)

	errc := make(chan error, 1)
	go func() {
		log.Info("listening", "addr", cfg.Addr, "version", version, "env", cfg.Env)
		errc <- srv.ListenAndServe()
	}()

	select {
	case err := <-errc:
		if !errors.Is(err, http.ErrServerClosed) {
			return err
		}
	case <-ctx.Done():
		log.Info("shutting down")
	}

	shutCtx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	mgr.Shutdown(shutCtx)
	return srv.Shutdown(shutCtx)
}

func maintenance(ctx context.Context, cfg *config.Config, st *store.Store, log *slog.Logger) {
	t := time.NewTicker(time.Hour)
	defer t.Stop()
	sweep := func() {
		if n, err := st.PurgeExpiredSessions(ctx); err == nil && n > 0 {
			log.Info("purged expired sessions", "count", n)
		}
		if n, err := st.PurgeLogs(ctx, cfg.LogRetention); err == nil && n > 0 {
			log.Info("purged old logs", "count", n)
		}
	}
	sweep()
	for {
		select {
		case <-ctx.Done():
			return
		case <-t.C:
			sweep()
		}
	}
}

func newLogger(cfg *config.Config) *slog.Logger {
	var lvl slog.Level
	_ = lvl.UnmarshalText([]byte(cfg.LogLevel))
	opts := &slog.HandlerOptions{Level: lvl}
	if cfg.Production() {
		return slog.New(slog.NewJSONHandler(os.Stdout, opts))
	}
	return slog.New(slog.NewTextHandler(os.Stdout, opts))
}
