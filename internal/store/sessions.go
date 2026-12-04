package store

import (
	"context"
	"database/sql"
	"errors"
	"time"
)

// Session is a server side login session.
type Session struct {
	TokenHash string
	UserID    string
	CSRFToken string
	IP        string
	UserAgent string
	CreatedAt string
	ExpiresAt time.Time
}

// CreateSession persists a session.
func (s *Store) CreateSession(ctx context.Context, sess *Session) error {
	_, err := s.db.ExecContext(ctx,
		`INSERT INTO sessions (token_hash, user_id, csrf_token, ip, user_agent, created_at, expires_at)
		 VALUES ($1, $2, $3, $4, $5, $6, $7)`,
		sess.TokenHash, sess.UserID, sess.CSRFToken, sess.IP, sess.UserAgent, time.Now().UTC(), sess.ExpiresAt.UTC())
	return err
}

// SessionByHash loads a non expired session.
func (s *Store) SessionByHash(ctx context.Context, hash string) (*Session, error) {
	var sess Session
	var created time.Time
	err := s.db.QueryRowContext(ctx,
		`SELECT token_hash, user_id, csrf_token, ip, user_agent, created_at, expires_at
		 FROM sessions WHERE token_hash = $1`, hash).
		Scan(&sess.TokenHash, &sess.UserID, &sess.CSRFToken, &sess.IP, &sess.UserAgent, &created, &sess.ExpiresAt)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	sess.CreatedAt = fmtTime(created)
	if time.Now().After(sess.ExpiresAt) {
		_ = s.DeleteSession(ctx, hash)
		return nil, ErrNotFound
	}
	return &sess, nil
}

// ExtendSession pushes the expiry of a session forward.
func (s *Store) ExtendSession(ctx context.Context, hash string, until time.Time) error {
	_, err := s.db.ExecContext(ctx, `UPDATE sessions SET expires_at = $1 WHERE token_hash = $2`,
		until.UTC(), hash)
	return err
}

// DeleteSession removes a single session.
func (s *Store) DeleteSession(ctx context.Context, hash string) error {
	_, err := s.db.ExecContext(ctx, `DELETE FROM sessions WHERE token_hash = $1`, hash)
	return err
}

// DeleteUserSessions removes every session of a user except the optional keep hash.
func (s *Store) DeleteUserSessions(ctx context.Context, userID, keep string) error {
	_, err := s.db.ExecContext(ctx, `DELETE FROM sessions WHERE user_id = $1 AND token_hash != $2`, userID, keep)
	return err
}

// PurgeExpiredSessions deletes expired sessions and returns the count.
func (s *Store) PurgeExpiredSessions(ctx context.Context) (int64, error) {
	res, err := s.db.ExecContext(ctx, `DELETE FROM sessions WHERE expires_at < $1`, time.Now().UTC())
	if err != nil {
		return 0, err
	}
	return res.RowsAffected()
}
