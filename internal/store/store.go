// Package store provides PostgreSQL persistence for golive.
package store

import (
	"context"
	"database/sql"
	"embed"
	"errors"
	"fmt"
	"sort"
	"time"

	"github.com/jackc/pgx/v5/pgconn"
	"go.laravel.com/db"
	"go.laravel.com/db/postgres"
)

//go:embed migrations/*.sql
var migrationFS embed.FS

// Store wraps the Laravel Go PostgreSQL database handle and exposes typed queries.
type Store struct {
	ldb *db.DB
	db  *sql.DB
}

// Open connects to PostgreSQL via Laravel Go's postgres driver, verifies
// connectivity, and runs pending migrations.
func Open(dsn string) (*Store, error) {
	if dsn == "" {
		return nil, errors.New("store: GOLIVE_DATABASE_URL is required")
	}
	ldb, err := db.Open(db.Config{
		URL:            dsn,
		MaxConnections: 20,
		IdleTimeout:    5 * time.Minute,
		MaxLifetime:    30 * time.Minute,
		Name:           "default",
	}, postgres.Driver)
	if err != nil {
		return nil, err
	}
	pool := ldb.Pool()

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := pool.PingContext(ctx); err != nil {
		_ = ldb.Close()
		return nil, err
	}
	s := &Store{ldb: ldb, db: pool}
	if err := s.migrate(ctx); err != nil {
		_ = ldb.Close()
		return nil, err
	}
	return s, nil
}

// DB returns the underlying Laravel Go database handle.
func (s *Store) DB() *db.DB { return s.ldb }

// Close releases the database handle.
func (s *Store) Close() error { return s.ldb.Close() }

// Ping verifies database connectivity.
func (s *Store) Ping(ctx context.Context) error { return s.db.PingContext(ctx) }

func (s *Store) migrate(ctx context.Context) error {
	if _, err := s.db.ExecContext(ctx, `CREATE TABLE IF NOT EXISTS schema_migrations (
		version TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`); err != nil {
		return err
	}
	entries, err := migrationFS.ReadDir("migrations")
	if err != nil {
		return err
	}
	names := make([]string, 0, len(entries))
	for _, e := range entries {
		names = append(names, e.Name())
	}
	sort.Strings(names)
	for _, name := range names {
		var n int
		if err := s.db.QueryRowContext(ctx, `SELECT COUNT(*) FROM schema_migrations WHERE version = $1`, name).Scan(&n); err != nil {
			return err
		}
		if n > 0 {
			continue
		}
		body, err := migrationFS.ReadFile("migrations/" + name)
		if err != nil {
			return err
		}
		tx, err := s.db.BeginTx(ctx, nil)
		if err != nil {
			return err
		}
		if _, err := tx.ExecContext(ctx, string(body)); err != nil {
			tx.Rollback()
			return fmt.Errorf("migration %s: %w", name, err)
		}
		if _, err := tx.ExecContext(ctx, `INSERT INTO schema_migrations (version, applied_at) VALUES ($1, $2)`, name, time.Now().UTC()); err != nil {
			tx.Rollback()
			return err
		}
		if err := tx.Commit(); err != nil {
			return err
		}
	}
	return nil
}

// Now returns the current UTC time formatted as RFC3339Nano.
func Now() string { return time.Now().UTC().Format(time.RFC3339Nano) }

func isUniqueViolation(err error) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == "23505"
}

func fmtTime(t time.Time) string {
	return t.UTC().Format(time.RFC3339Nano)
}

func fmtNullTime(nt sql.NullTime) *string {
	if !nt.Valid {
		return nil
	}
	s := nt.Time.UTC().Format(time.RFC3339Nano)
	return &s
}
