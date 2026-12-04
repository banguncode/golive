package store

import (
	"context"
	"database/sql"
	"errors"

	"github.com/google/uuid"
)

// Stream is a configured relay from one source to one destination.
type Stream struct {
	ID              string  `json:"id"`
	UserID          string  `json:"userId"`
	Title           string  `json:"title"`
	SourceURL       string  `json:"sourceUrl"`
	SourceType      string  `json:"sourceType"`
	Platform        string  `json:"platform"`
	DestinationURL  string  `json:"destinationUrl"`
	OutputProtocol  string  `json:"outputProtocol"`
	StreamKeyEnc    string  `json:"-"`
	Orientation     string  `json:"orientation"`
	Resolution      string  `json:"resolution"`
	FPS             int     `json:"fps"`
	VideoBitrate    string  `json:"videoBitrate"`
	AudioBitrate    string  `json:"audioBitrate"`
	VideoCodec      string  `json:"videoCodec"`
	AudioCodec      string  `json:"audioCodec"`
	Preset          string  `json:"preset"`
	BGMFile         string  `json:"bgmFile"`
	BGMVolume       float64 `json:"bgmVolume"`
	MuteSourceAudio bool    `json:"muteSourceAudio"`
	Loopback        bool    `json:"loopback"`
	AutoRestart     bool    `json:"autoRestart"`
	MaxRestarts     int     `json:"maxRestarts"`
	Status          string  `json:"status"`
	LastError       string  `json:"lastError"`
	StartedAt       *string `json:"startedAt"`
	EndedAt         *string `json:"endedAt"`
	CreatedAt       string  `json:"createdAt"`
	UpdatedAt       string  `json:"updatedAt"`
}

const streamCols = `id, user_id, title, source_url, source_type, platform, destination_url, output_protocol,
	stream_key_enc, orientation, resolution, fps, video_bitrate, audio_bitrate, video_codec, audio_codec,
	preset, bgm_file, bgm_volume, mute_source_audio, loopback, auto_restart, max_restarts, status,
	last_error, started_at, ended_at, created_at, updated_at`

func scanStream(row interface{ Scan(...any) error }) (*Stream, error) {
	var st Stream
	var mute, loop, auto int
	err := row.Scan(&st.ID, &st.UserID, &st.Title, &st.SourceURL, &st.SourceType, &st.Platform,
		&st.DestinationURL, &st.OutputProtocol, &st.StreamKeyEnc, &st.Orientation, &st.Resolution,
		&st.FPS, &st.VideoBitrate, &st.AudioBitrate, &st.VideoCodec, &st.AudioCodec, &st.Preset,
		&st.BGMFile, &st.BGMVolume, &mute, &loop, &auto, &st.MaxRestarts, &st.Status, &st.LastError,
		&st.StartedAt, &st.EndedAt, &st.CreatedAt, &st.UpdatedAt)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	st.MuteSourceAudio, st.Loopback, st.AutoRestart = mute == 1, loop == 1, auto == 1
	return &st, nil
}

// CreateStream inserts a stream.
func (s *Store) CreateStream(ctx context.Context, st *Stream) error {
	now := Now()
	st.ID, st.CreatedAt, st.UpdatedAt, st.Status = uuid.NewString(), now, now, "offline"
	_, err := s.db.ExecContext(ctx, `INSERT INTO streams (`+streamCols+`)
		VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
		st.ID, st.UserID, st.Title, st.SourceURL, st.SourceType, st.Platform, st.DestinationURL,
		st.OutputProtocol, st.StreamKeyEnc, st.Orientation, st.Resolution, st.FPS, st.VideoBitrate,
		st.AudioBitrate, st.VideoCodec, st.AudioCodec, st.Preset, st.BGMFile, st.BGMVolume,
		boolInt(st.MuteSourceAudio), boolInt(st.Loopback), boolInt(st.AutoRestart), st.MaxRestarts,
		st.Status, st.LastError, st.StartedAt, st.EndedAt, st.CreatedAt, st.UpdatedAt)
	return err
}

// UpdateStream rewrites the editable fields of a stream owned by the user.
func (s *Store) UpdateStream(ctx context.Context, st *Stream) error {
	res, err := s.db.ExecContext(ctx, `UPDATE streams SET
		title=?, source_url=?, source_type=?, platform=?, destination_url=?, output_protocol=?,
		stream_key_enc=?, orientation=?, resolution=?, fps=?, video_bitrate=?, audio_bitrate=?,
		video_codec=?, audio_codec=?, preset=?, bgm_file=?, bgm_volume=?, mute_source_audio=?,
		loopback=?, auto_restart=?, max_restarts=?, updated_at=?
		WHERE id=? AND user_id=?`,
		st.Title, st.SourceURL, st.SourceType, st.Platform, st.DestinationURL, st.OutputProtocol,
		st.StreamKeyEnc, st.Orientation, st.Resolution, st.FPS, st.VideoBitrate, st.AudioBitrate,
		st.VideoCodec, st.AudioCodec, st.Preset, st.BGMFile, st.BGMVolume, boolInt(st.MuteSourceAudio),
		boolInt(st.Loopback), boolInt(st.AutoRestart), st.MaxRestarts, Now(), st.ID, st.UserID)
	if err != nil {
		return err
	}
	return affected(res)
}

// StreamByID loads a stream.
func (s *Store) StreamByID(ctx context.Context, id string) (*Stream, error) {
	return scanStream(s.db.QueryRowContext(ctx, `SELECT `+streamCols+` FROM streams WHERE id = ?`, id))
}

// ListStreams lists streams of a user, or of everyone when userID is empty.
func (s *Store) ListStreams(ctx context.Context, userID, status string) ([]*Stream, error) {
	q := `SELECT ` + streamCols + ` FROM streams WHERE 1=1`
	var args []any
	if userID != "" {
		q += ` AND user_id = ?`
		args = append(args, userID)
	}
	if status != "" {
		q += ` AND status = ?`
		args = append(args, status)
	}
	q += ` ORDER BY created_at DESC`
	rows, err := s.db.QueryContext(ctx, q, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []*Stream
	for rows.Next() {
		st, err := scanStream(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, st)
	}
	return out, rows.Err()
}

// SetStreamStatus updates runtime state of a stream.
func (s *Store) SetStreamStatus(ctx context.Context, id, status, lastErr string) error {
	now := Now()
	var q string
	switch status {
	case "streaming":
		q = `UPDATE streams SET status=?, last_error=?, started_at=COALESCE(started_at, ?), ended_at=NULL, updated_at=? WHERE id=?`
		_, err := s.db.ExecContext(ctx, q, status, lastErr, now, now, id)
		return err
	case "offline", "error":
		q = `UPDATE streams SET status=?, last_error=?, ended_at=?, updated_at=? WHERE id=?`
		_, err := s.db.ExecContext(ctx, q, status, lastErr, now, now, id)
		return err
	default:
		q = `UPDATE streams SET status=?, last_error=?, updated_at=? WHERE id=?`
		_, err := s.db.ExecContext(ctx, q, status, lastErr, now, id)
		return err
	}
}

// ResetRunningStreams marks leftover running streams as offline after a crash.
func (s *Store) ResetRunningStreams(ctx context.Context) (int64, error) {
	res, err := s.db.ExecContext(ctx,
		`UPDATE streams SET status='offline', updated_at=? WHERE status IN ('starting','streaming','retrying')`, Now())
	if err != nil {
		return 0, err
	}
	return res.RowsAffected()
}

// DeleteStream removes a stream owned by the user.
func (s *Store) DeleteStream(ctx context.Context, id, userID string) error {
	res, err := s.db.ExecContext(ctx, `DELETE FROM streams WHERE id = ? AND user_id = ?`, id, userID)
	if err != nil {
		return err
	}
	return affected(res)
}

// StreamCounts returns per status stream counts for a user, or all users when empty.
func (s *Store) StreamCounts(ctx context.Context, userID string) (map[string]int, error) {
	q := `SELECT status, COUNT(*) FROM streams`
	var args []any
	if userID != "" {
		q += ` WHERE user_id = ?`
		args = append(args, userID)
	}
	q += ` GROUP BY status`
	rows, err := s.db.QueryContext(ctx, q, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := map[string]int{}
	for rows.Next() {
		var k string
		var n int
		if err := rows.Scan(&k, &n); err != nil {
			return nil, err
		}
		out[k] = n
	}
	return out, rows.Err()
}
