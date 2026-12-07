package store

import (
	"context"
	"database/sql"
	"errors"
	"time"

	"github.com/google/uuid"
)

// PlatformAccount stores an encrypted RTMP destination preset for a user.
type PlatformAccount struct {
	ID           string `json:"id"`
	UserID       string `json:"userId"`
	Platform     string `json:"platform"`
	Label        string `json:"label"`
	RTMPURL      string `json:"rtmpUrl"`
	StreamKeyEnc string `json:"-"`
	HasKey       bool   `json:"hasKey"`
	KeyHint      string `json:"keyHint"`
	CreatedAt    string `json:"createdAt"`
	UpdatedAt    string `json:"updatedAt"`
}

// ListPlatformAccounts returns all saved platform accounts for userID.
func (s *Store) ListPlatformAccounts(ctx context.Context, userID string) ([]*PlatformAccount, error) {
	rows, err := s.db.QueryContext(ctx, `SELECT id, user_id, platform, label, rtmp_url, stream_key_enc, created_at, updated_at
		FROM platform_accounts WHERE user_id = $1 ORDER BY updated_at DESC`, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []*PlatformAccount
	for rows.Next() {
		a, err := scanPlatformAccount(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, a)
	}
	return out, rows.Err()
}

// GetPlatformAccount loads a single platform account owned by userID.
func (s *Store) GetPlatformAccount(ctx context.Context, id, userID string) (*PlatformAccount, error) {
	row := s.db.QueryRowContext(ctx, `SELECT id, user_id, platform, label, rtmp_url, stream_key_enc, created_at, updated_at
		FROM platform_accounts WHERE id = $1 AND user_id = $2`, id, userID)
	a, err := scanPlatformAccount(row)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrNotFound
	}
	return a, err
}

// CreatePlatformAccount inserts a new platform account.
func (s *Store) CreatePlatformAccount(ctx context.Context, a *PlatformAccount) error {
	now := time.Now().UTC()
	a.ID = uuid.NewString()
	a.CreatedAt, a.UpdatedAt = fmtTime(now), fmtTime(now)
	_, err := s.db.ExecContext(ctx, `INSERT INTO platform_accounts
		(id, user_id, platform, label, rtmp_url, stream_key_enc, created_at, updated_at)
		VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
		a.ID, a.UserID, a.Platform, a.Label, a.RTMPURL, a.StreamKeyEnc, now, now)
	return err
}

// UpdatePlatformAccount modifies an existing platform account owned by userID.
func (s *Store) UpdatePlatformAccount(ctx context.Context, a *PlatformAccount) error {
	now := time.Now().UTC()
	a.UpdatedAt = fmtTime(now)
	res, err := s.db.ExecContext(ctx, `UPDATE platform_accounts
		SET platform = $1, label = $2, rtmp_url = $3, stream_key_enc = $4, updated_at = $5
		WHERE id = $6 AND user_id = $7`,
		a.Platform, a.Label, a.RTMPURL, a.StreamKeyEnc, now, a.ID, a.UserID)
	if err != nil {
		return err
	}
	return affected(res)
}

// DeletePlatformAccount removes a platform account owned by userID.
func (s *Store) DeletePlatformAccount(ctx context.Context, id, userID string) error {
	res, err := s.db.ExecContext(ctx, `DELETE FROM platform_accounts WHERE id = $1 AND user_id = $2`, id, userID)
	if err != nil {
		return err
	}
	return affected(res)
}

func scanPlatformAccount(sc interface{ Scan(dest ...any) error }) (*PlatformAccount, error) {
	var a PlatformAccount
	var created, updated time.Time
	err := sc.Scan(&a.ID, &a.UserID, &a.Platform, &a.Label, &a.RTMPURL, &a.StreamKeyEnc, &created, &updated)
	if err != nil {
		return nil, err
	}
	a.HasKey = a.StreamKeyEnc != ""
	a.CreatedAt, a.UpdatedAt = fmtTime(created), fmtTime(updated)
	return &a, nil
}
