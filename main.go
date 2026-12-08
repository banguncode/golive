// Command golive runs the GoLive live stream relay platform on Laravel Go.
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

	laravel "go.laravel.com"

	"github.com/banguncode/golive/bootstrap"
	"github.com/banguncode/golive/internal/auth"
	"github.com/banguncode/golive/internal/config"
	"github.com/banguncode/golive/internal/httpapi"
	"github.com/banguncode/golive/internal/relay"
	"github.com/banguncode/golive/internal/secret"
	"github.com/banguncode/golive/internal/store"
	"github.com/banguncode/golive/internal/webui"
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

	app, err := laravel.New(bootstrap.Options(cfg, st, api, log))
	if err != nil {
		return fmt.Errorf("init laravel app: %w", err)
	}
	defer func() { _ = app.Close() }()

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	log.Info("listening", "addr", cfg.Addr, "version", version, "env", cfg.Env, "framework", "laravel-go-"+laravel.Version)
	err = app.Serve(ctx, cfg.Addr)

	shutCtx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	mgr.Shutdown(shutCtx)

	if err != nil && !errors.Is(err, http.ErrServerClosed) {
		return err
	}
	return nil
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
