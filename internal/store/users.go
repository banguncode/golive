package store

import (
	"context"
	"database/sql"
	"errors"
	"time"

	"github.com/google/uuid"
)

// ErrNotFound is returned when a row does not exist.
var ErrNotFound = errors.New("store: not found")

// ErrConflict is returned on a uniqueness violation.
var ErrConflict = errors.New("store: conflict")

// User is an account that can sign in.
type User struct {
	ID           string `json:"id"`
	Username     string `json:"username"`
	PasswordHash string `json:"-"`
	AvatarPath   string `json:"avatarPath"`
	Role         string `json:"role"`
	Status       string `json:"status"`
	CreatedAt    string `json:"createdAt"`
	UpdatedAt    string `json:"updatedAt"`
}

const userCols = `id, username, password_hash, avatar_path, role, status, created_at, updated_at`

func scanUser(row interface{ Scan(...any) error }) (*User, error) {
	var u User
	var created, updated time.Time
	if err := row.Scan(&u.ID, &u.Username, &u.PasswordHash, &u.AvatarPath, &u.Role, &u.Status, &created, &updated); err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	u.CreatedAt, u.UpdatedAt = fmtTime(created), fmtTime(updated)
	return &u, nil
}

// CountUsers returns the number of registered users.
func (s *Store) CountUsers(ctx context.Context) (int, error) {
	var n int
	err := s.db.QueryRowContext(ctx, `SELECT COUNT(*) FROM users`).Scan(&n)
	return n, err
}

// CreateUser inserts a new user.
func (s *Store) CreateUser(ctx context.Context, username, hash, role string) (*User, error) {
	now := time.Now().UTC()
	u := &User{
		ID: uuid.NewString(), Username: username, PasswordHash: hash,
		Role: role, Status: "active", CreatedAt: fmtTime(now), UpdatedAt: fmtTime(now),
	}
	_, err := s.db.ExecContext(ctx,
		`INSERT INTO users (`+userCols+`) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
		u.ID, u.Username, u.PasswordHash, u.AvatarPath, u.Role, u.Status, now, now)
	if err != nil {
		if isUniqueViolation(err) {
			return nil, ErrConflict
		}
		return nil, err
	}
	return u, nil
}

// UserByID loads a user by identifier.
func (s *Store) UserByID(ctx context.Context, id string) (*User, error) {
	return scanUser(s.db.QueryRowContext(ctx, `SELECT `+userCols+` FROM users WHERE id = $1`, id))
}

// UserByUsername loads a user by case-insensitive username.
func (s *Store) UserByUsername(ctx context.Context, username string) (*User, error) {
	return scanUser(s.db.QueryRowContext(ctx, `SELECT `+userCols+` FROM users WHERE LOWER(username) = LOWER($1)`, username))
}

// ListUsers returns all users ordered by creation time.
func (s *Store) ListUsers(ctx context.Context) ([]*User, error) {
	rows, err := s.db.QueryContext(ctx, `SELECT `+userCols+` FROM users ORDER BY created_at`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []*User
	for rows.Next() {
		u, err := scanUser(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, u)
	}
	return out, rows.Err()
}

// UpdateUsername changes the username of a user.
func (s *Store) UpdateUsername(ctx context.Context, id, username string) error {
	res, err := s.db.ExecContext(ctx, `UPDATE users SET username = $1, updated_at = $2 WHERE id = $3`, username, time.Now().UTC(), id)
	if err != nil {
		if isUniqueViolation(err) {
			return ErrConflict
		}
		return err
	}
	return affected(res)
}

// UpdateAvatar stores a new avatar path.
func (s *Store) UpdateAvatar(ctx context.Context, id, path string) error {
	res, err := s.db.ExecContext(ctx, `UPDATE users SET avatar_path = $1, updated_at = $2 WHERE id = $3`, path, time.Now().UTC(), id)
	if err != nil {
		return err
	}
	return affected(res)
}

// UpdatePassword stores a new password hash.
func (s *Store) UpdatePassword(ctx context.Context, id, hash string) error {
	res, err := s.db.ExecContext(ctx, `UPDATE users SET password_hash = $1, updated_at = $2 WHERE id = $3`, hash, time.Now().UTC(), id)
	if err != nil {
		return err
	}
	return affected(res)
}

// SetUserState updates role and status of a user.
func (s *Store) SetUserState(ctx context.Context, id, role, status string) error {
	res, err := s.db.ExecContext(ctx, `UPDATE users SET role = $1, status = $2, updated_at = $3 WHERE id = $4`, role, status, time.Now().UTC(), id)
	if err != nil {
		return err
	}
	return affected(res)
}

// DeleteUser removes a user and, through cascade, their data.
func (s *Store) DeleteUser(ctx context.Context, id string) error {
	res, err := s.db.ExecContext(ctx, `DELETE FROM users WHERE id = $1`, id)
	if err != nil {
		return err
	}
	return affected(res)
}

func affected(res sql.Result) error {
	n, err := res.RowsAffected()
	if err != nil {
		return err
	}
	if n == 0 {
		return ErrNotFound
	}
	return nil
}
