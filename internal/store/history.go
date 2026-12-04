package store

import (
	"context"
	"time"

	"github.com/google/uuid"
)

// History is a finished streaming session.
type History struct {
	ID           string  `json:"id"`
	StreamID     *string `json:"streamId"`
	UserID       string  `json:"userId"`
	Title        string  `json:"title"`
	Platform     string  `json:"platform"`
	SourceURL    string  `json:"sourceUrl"`
	Resolution   string  `json:"resolution"`
	FPS          int     `json:"fps"`
	VideoBitrate string  `json:"videoBitrate"`
	StartedAt    string  `json:"startedAt"`
	EndedAt      string  `json:"endedAt"`
	DurationSec  int     `json:"durationSec"`
	Restarts     int     `json:"restarts"`
	ExitReason   string  `json:"exitReason"`
}

// AddHistory records a finished session.
func (s *Store) AddHistory(ctx context.Context, h *History) error {
	h.ID = uuid.NewString()
	_, err := s.db.ExecContext(ctx, `INSERT INTO stream_history
		(id, stream_id, user_id, title, platform, source_url, resolution, fps, video_bitrate,
		 started_at, ended_at, duration_sec, restarts, exit_reason, created_at)
		VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
		h.ID, h.StreamID, h.UserID, h.Title, h.Platform, h.SourceURL, h.Resolution, h.FPS,
		h.VideoBitrate, h.StartedAt, h.EndedAt, h.DurationSec, h.Restarts, h.ExitReason, Now())
	return err
}

// ListHistory pages through finished sessions of a user.
func (s *Store) ListHistory(ctx context.Context, userID string, limit, offset int) ([]*History, int, error) {
	var total int
	if err := s.db.QueryRowContext(ctx, `SELECT COUNT(*) FROM stream_history WHERE user_id = ?`, userID).Scan(&total); err != nil {
		return nil, 0, err
	}
	rows, err := s.db.QueryContext(ctx, `SELECT id, stream_id, user_id, title, platform, source_url, resolution,
		fps, video_bitrate, started_at, ended_at, duration_sec, restarts, exit_reason
		FROM stream_history WHERE user_id = ? ORDER BY started_at DESC LIMIT ? OFFSET ?`, userID, limit, offset)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()
	var out []*History
	for rows.Next() {
		var h History
		if err := rows.Scan(&h.ID, &h.StreamID, &h.UserID, &h.Title, &h.Platform, &h.SourceURL, &h.Resolution,
			&h.FPS, &h.VideoBitrate, &h.StartedAt, &h.EndedAt, &h.DurationSec, &h.Restarts, &h.ExitReason); err != nil {
			return nil, 0, err
		}
		out = append(out, &h)
	}
	return out, total, rows.Err()
}

// DeleteHistory removes one history row owned by the user.
func (s *Store) DeleteHistory(ctx context.Context, id, userID string) error {
	res, err := s.db.ExecContext(ctx, `DELETE FROM stream_history WHERE id = ? AND user_id = ?`, id, userID)
	if err != nil {
		return err
	}
	return affected(res)
}

// HistoryTotals returns total sessions and seconds streamed.
func (s *Store) HistoryTotals(ctx context.Context, userID string) (sessions int, seconds int64, err error) {
	err = s.db.QueryRowContext(ctx,
		`SELECT COUNT(*), COALESCE(SUM(duration_sec), 0) FROM stream_history WHERE user_id = ?`, userID).
		Scan(&sessions, &seconds)
	return
}

// LogEntry is a persisted diagnostic line.
type LogEntry struct {
	ID       int64  `json:"id"`
	StreamID string `json:"streamId"`
	Level    string `json:"level"`
	Source   string `json:"source"`
	Message  string `json:"message"`
	TS       string `json:"ts"`
}

// AddLog persists a log line.
func (s *Store) AddLog(ctx context.Context, e LogEntry, userID string) error {
	_, err := s.db.ExecContext(ctx,
		`INSERT INTO event_logs (stream_id, user_id, level, source, message, ts) VALUES (?,?,?,?,?,?)`,
		nullable(e.StreamID), nullable(userID), e.Level, e.Source, e.Message, e.TS)
	return err
}

// QueryLogs returns logs visible to a user, newest first.
func (s *Store) QueryLogs(ctx context.Context, userID, streamID, level string, beforeID int64, limit int) ([]*LogEntry, error) {
	q := `SELECT id, COALESCE(stream_id, ''), level, source, message, ts FROM event_logs WHERE 1=1`
	var args []any
	if userID != "" {
		q += ` AND (user_id = ? OR user_id IS NULL)`
		args = append(args, userID)
	}
	if streamID != "" {
		q += ` AND stream_id = ?`
		args = append(args, streamID)
	}
	if level != "" {
		q += ` AND level = ?`
		args = append(args, level)
	}
	if beforeID > 0 {
		q += ` AND id < ?`
		args = append(args, beforeID)
	}
	q += ` ORDER BY id DESC LIMIT ?`
	args = append(args, limit)
	rows, err := s.db.QueryContext(ctx, q, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []*LogEntry
	for rows.Next() {
		var e LogEntry
		if err := rows.Scan(&e.ID, &e.StreamID, &e.Level, &e.Source, &e.Message, &e.TS); err != nil {
			return nil, err
		}
		out = append(out, &e)
	}
	return out, rows.Err()
}

// PurgeLogs removes logs older than the retention window.
func (s *Store) PurgeLogs(ctx context.Context, olderThan time.Duration) (int64, error) {
	cut := time.Now().Add(-olderThan).UTC().Format(time.RFC3339Nano)
	res, err := s.db.ExecContext(ctx, `DELETE FROM event_logs WHERE ts < ?`, cut)
	if err != nil {
		return 0, err
	}
	return res.RowsAffected()
}

// Audit records a security relevant action.
func (s *Store) Audit(ctx context.Context, userID, action, target, ip string) {
	_, _ = s.db.ExecContext(ctx, `INSERT INTO audit_log (user_id, action, target, ip, ts) VALUES (?,?,?,?,?)`,
		nullable(userID), action, target, ip, Now())
}

// AuditEntry is one audit record.
type AuditEntry struct {
	ID     int64  `json:"id"`
	UserID string `json:"userId"`
	Action string `json:"action"`
	Target string `json:"target"`
	IP     string `json:"ip"`
	TS     string `json:"ts"`
}

// ListAudit returns the latest audit records.
func (s *Store) ListAudit(ctx context.Context, limit int) ([]*AuditEntry, error) {
	rows, err := s.db.QueryContext(ctx,
		`SELECT id, COALESCE(user_id,''), action, target, ip, ts FROM audit_log ORDER BY id DESC LIMIT ?`, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []*AuditEntry
	for rows.Next() {
		var a AuditEntry
		if err := rows.Scan(&a.ID, &a.UserID, &a.Action, &a.Target, &a.IP, &a.TS); err != nil {
			return nil, err
		}
		out = append(out, &a)
	}
	return out, rows.Err()
}

func nullable(s string) any {
	if s == "" {
		return nil
	}
	return s
}
