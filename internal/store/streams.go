package store

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"time"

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
	var started, ended sql.NullTime
	var created, updated time.Time
	err := row.Scan(&st.ID, &st.UserID, &st.Title, &st.SourceURL, &st.SourceType, &st.Platform,
		&st.DestinationURL, &st.OutputProtocol, &st.StreamKeyEnc, &st.Orientation, &st.Resolution,
		&st.FPS, &st.VideoBitrate, &st.AudioBitrate, &st.VideoCodec, &st.AudioCodec, &st.Preset,
		&st.BGMFile, &st.BGMVolume, &st.MuteSourceAudio, &st.Loopback, &st.AutoRestart, &st.MaxRestarts,
		&st.Status, &st.LastError, &started, &ended, &created, &updated)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	st.StartedAt, st.EndedAt = fmtNullTime(started), fmtNullTime(ended)
	st.CreatedAt, st.UpdatedAt = fmtTime(created), fmtTime(updated)
	return &st, nil
}

// CreateStream inserts a stream.
func (s *Store) CreateStream(ctx context.Context, st *Stream) error {
	now := time.Now().UTC()
	st.ID, st.CreatedAt, st.UpdatedAt, st.Status = uuid.NewString(), fmtTime(now), fmtTime(now), "offline"
	_, err := s.db.ExecContext(ctx, `INSERT INTO streams (`+streamCols+`)
		VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29)`,
		st.ID, st.UserID, st.Title, st.SourceURL, st.SourceType, st.Platform, st.DestinationURL,
		st.OutputProtocol, st.StreamKeyEnc, st.Orientation, st.Resolution, st.FPS, st.VideoBitrate,
		st.AudioBitrate, st.VideoCodec, st.AudioCodec, st.Preset, st.BGMFile, st.BGMVolume,
		st.MuteSourceAudio, st.Loopback, st.AutoRestart, st.MaxRestarts,
		st.Status, st.LastError, nil, nil, now, now)
	return err
}

// UpdateStream rewrites the editable fields of a stream owned by the user.
func (s *Store) UpdateStream(ctx context.Context, st *Stream) error {
	res, err := s.db.ExecContext(ctx, `UPDATE streams SET
		title=$1, source_url=$2, source_type=$3, platform=$4, destination_url=$5, output_protocol=$6,
		stream_key_enc=$7, orientation=$8, resolution=$9, fps=$10, video_bitrate=$11, audio_bitrate=$12,
		video_codec=$13, audio_codec=$14, preset=$15, bgm_file=$16, bgm_volume=$17, mute_source_audio=$18,
		loopback=$19, auto_restart=$20, max_restarts=$21, updated_at=$22
		WHERE id=$23 AND user_id=$24`,
		st.Title, st.SourceURL, st.SourceType, st.Platform, st.DestinationURL, st.OutputProtocol,
		st.StreamKeyEnc, st.Orientation, st.Resolution, st.FPS, st.VideoBitrate, st.AudioBitrate,
		st.VideoCodec, st.AudioCodec, st.Preset, st.BGMFile, st.BGMVolume, st.MuteSourceAudio,
		st.Loopback, st.AutoRestart, st.MaxRestarts, time.Now().UTC(), st.ID, st.UserID)
	if err != nil {
		return err
	}
	return affected(res)
}

// StreamByID loads a stream.
func (s *Store) StreamByID(ctx context.Context, id string) (*Stream, error) {
	return scanStream(s.db.QueryRowContext(ctx, `SELECT `+streamCols+` FROM streams WHERE id = $1`, id))
}

// ListStreams lists streams of a user, or of everyone when userID is empty.
func (s *Store) ListStreams(ctx context.Context, userID, status string) ([]*Stream, error) {
	q := `SELECT ` + streamCols + ` FROM streams WHERE 1=1`
	var args []any
	idx := 1
	if userID != "" {
		q += fmt.Sprintf(` AND user_id = $%d`, idx)
		args = append(args, userID)
		idx++
	}
	if status != "" {
		q += fmt.Sprintf(` AND status = $%d`, idx)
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
	now := time.Now().UTC()
	switch status {
	case "streaming":
		_, err := s.db.ExecContext(ctx,
			`UPDATE streams SET status=$1, last_error=$2, started_at=COALESCE(started_at, $3), ended_at=NULL, updated_at=$4 WHERE id=$5`,
			status, lastErr, now, now, id)
		return err
	case "offline", "error":
		_, err := s.db.ExecContext(ctx,
			`UPDATE streams SET status=$1, last_error=$2, ended_at=$3, updated_at=$4 WHERE id=$5`,
			status, lastErr, now, now, id)
		return err
	default:
		_, err := s.db.ExecContext(ctx,
			`UPDATE streams SET status=$1, last_error=$2, updated_at=$3 WHERE id=$4`,
			status, lastErr, now, id)
		return err
	}
}

// ResetRunningStreams marks leftover running streams as offline after a crash.
func (s *Store) ResetRunningStreams(ctx context.Context) (int64, error) {
	res, err := s.db.ExecContext(ctx,
		`UPDATE streams SET status='offline', updated_at=$1 WHERE status IN ('starting','streaming','retrying')`, time.Now().UTC())
	if err != nil {
		return 0, err
	}
	return res.RowsAffected()
}

// DeleteStream removes a stream owned by the user.
func (s *Store) DeleteStream(ctx context.Context, id, userID string) error {
	res, err := s.db.ExecContext(ctx, `DELETE FROM streams WHERE id = $1 AND user_id = $2`, id, userID)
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
		q += ` WHERE user_id = $1`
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
