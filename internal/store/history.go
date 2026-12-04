package store

import (
	"context"
	"fmt"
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
	started, err := time.Parse(time.RFC3339Nano, h.StartedAt)
	if err != nil {
		started = time.Now().UTC()
	}
	ended, err := time.Parse(time.RFC3339Nano, h.EndedAt)
	if err != nil {
		ended = time.Now().UTC()
	}
	_, err = s.db.ExecContext(ctx, `INSERT INTO stream_history
		(id, stream_id, user_id, title, platform, source_url, resolution, fps, video_bitrate,
		 started_at, ended_at, duration_sec, restarts, exit_reason, created_at)
		VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
		h.ID, h.StreamID, h.UserID, h.Title, h.Platform, h.SourceURL, h.Resolution, h.FPS,
		h.VideoBitrate, started, ended, h.DurationSec, h.Restarts, h.ExitReason, time.Now().UTC())
	return err
}

// ListHistory pages through finished sessions of a user.
func (s *Store) ListHistory(ctx context.Context, userID string, limit, offset int) ([]*History, int, error) {
	var total int
	if err := s.db.QueryRowContext(ctx, `SELECT COUNT(*) FROM stream_history WHERE user_id = $1`, userID).Scan(&total); err != nil {
		return nil, 0, err
	}
	rows, err := s.db.QueryContext(ctx, `SELECT id, stream_id, user_id, title, platform, source_url, resolution,
		fps, video_bitrate, started_at, ended_at, duration_sec, restarts, exit_reason
		FROM stream_history WHERE user_id = $1 ORDER BY started_at DESC LIMIT $2 OFFSET $3`, userID, limit, offset)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()
	var out []*History
	for rows.Next() {
		var h History
		var started, ended time.Time
		if err := rows.Scan(&h.ID, &h.StreamID, &h.UserID, &h.Title, &h.Platform, &h.SourceURL, &h.Resolution,
			&h.FPS, &h.VideoBitrate, &started, &ended, &h.DurationSec, &h.Restarts, &h.ExitReason); err != nil {
			return nil, 0, err
		}
		h.StartedAt, h.EndedAt = fmtTime(started), fmtTime(ended)
		out = append(out, &h)
	}
	return out, total, rows.Err()
}

// DeleteHistory removes one history row owned by the user.
func (s *Store) DeleteHistory(ctx context.Context, id, userID string) error {
	res, err := s.db.ExecContext(ctx, `DELETE FROM stream_history WHERE id = $1 AND user_id = $2`, id, userID)
	if err != nil {
		return err
	}
	return affected(res)
}

// HistoryTotals returns total sessions and seconds streamed.
func (s *Store) HistoryTotals(ctx context.Context, userID string) (sessions int, seconds int64, err error) {
	err = s.db.QueryRowContext(ctx,
		`SELECT COUNT(*), COALESCE(SUM(duration_sec), 0) FROM stream_history WHERE user_id = $1`, userID).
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
	ts, err := time.Parse(time.RFC3339Nano, e.TS)
	if err != nil {
		ts = time.Now().UTC()
	}
	_, err = s.db.ExecContext(ctx,
		`INSERT INTO event_logs (stream_id, user_id, level, source, message, ts) VALUES ($1,$2,$3,$4,$5,$6)`,
		nullable(e.StreamID), nullable(userID), e.Level, e.Source, e.Message, ts)
	return err
}

// QueryLogs returns logs visible to a user, newest first.
func (s *Store) QueryLogs(ctx context.Context, userID, streamID, level string, beforeID int64, limit int) ([]*LogEntry, error) {
	q := `SELECT id, COALESCE(stream_id, ''), level, source, message, ts FROM event_logs WHERE 1=1`
	var args []any
	idx := 1
	if userID != "" {
		q += fmt.Sprintf(` AND (user_id = $%d OR user_id IS NULL)`, idx)
		args = append(args, userID)
		idx++
	}
	if streamID != "" {
		q += fmt.Sprintf(` AND stream_id = $%d`, idx)
		args = append(args, streamID)
		idx++
	}
	if level != "" {
		q += fmt.Sprintf(` AND level = $%d`, idx)
		args = append(args, level)
		idx++
	}
	if beforeID > 0 {
		q += fmt.Sprintf(` AND id < $%d`, idx)
		args = append(args, beforeID)
		idx++
	}
	q += fmt.Sprintf(` ORDER BY id DESC LIMIT $%d`, idx)
	args = append(args, limit)
	rows, err := s.db.QueryContext(ctx, q, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []*LogEntry
	for rows.Next() {
		var e LogEntry
		var ts time.Time
		if err := rows.Scan(&e.ID, &e.StreamID, &e.Level, &e.Source, &e.Message, &ts); err != nil {
			return nil, err
		}
		e.TS = fmtTime(ts)
		out = append(out, &e)
	}
	return out, rows.Err()
}

// PurgeLogs removes logs older than the retention window.
func (s *Store) PurgeLogs(ctx context.Context, olderThan time.Duration) (int64, error) {
	cut := time.Now().Add(-olderThan).UTC()
	res, err := s.db.ExecContext(ctx, `DELETE FROM event_logs WHERE ts < $1`, cut)
	if err != nil {
		return 0, err
	}
	return res.RowsAffected()
}

// Audit records a security relevant action.
func (s *Store) Audit(ctx context.Context, userID, action, target, ip string) {
	_, _ = s.db.ExecContext(ctx, `INSERT INTO audit_log (user_id, action, target, ip, ts) VALUES ($1,$2,$3,$4,$5)`,
		nullable(userID), action, target, ip, time.Now().UTC())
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
		`SELECT id, COALESCE(user_id,''), action, target, ip, ts FROM audit_log ORDER BY id DESC LIMIT $1`, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []*AuditEntry
	for rows.Next() {
		var a AuditEntry
		var ts time.Time
		if err := rows.Scan(&a.ID, &a.UserID, &a.Action, &a.Target, &a.IP, &ts); err != nil {
			return nil, err
		}
		a.TS = fmtTime(ts)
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
