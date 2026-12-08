CREATE TABLE users (
    id            TEXT PRIMARY KEY,
    username      TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    avatar_path   TEXT NOT NULL DEFAULT '',
    role          TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('admin', 'user')),
    status        TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disabled')),
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX idx_users_username_lower ON users (LOWER(username));

CREATE TABLE sessions (
    token_hash  TEXT PRIMARY KEY,
    user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    csrf_token  TEXT NOT NULL,
    ip          TEXT NOT NULL DEFAULT '',
    user_agent  TEXT NOT NULL DEFAULT '',
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at  TIMESTAMPTZ NOT NULL
);
CREATE INDEX idx_sessions_user ON sessions(user_id);
CREATE INDEX idx_sessions_expiry ON sessions(expires_at);

CREATE TABLE streams (
    id                TEXT PRIMARY KEY,
    user_id           TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title             TEXT NOT NULL,
    source_url        TEXT NOT NULL,
    source_type       TEXT NOT NULL CHECK (source_type IN ('hls', 'flv', 'rtmp', 'srt')),
    platform          TEXT NOT NULL,
    destination_url   TEXT NOT NULL DEFAULT '',
    output_protocol   TEXT NOT NULL DEFAULT 'rtmp' CHECK (output_protocol IN ('rtmp', 'hls', 'srt')),
    stream_key_enc    TEXT NOT NULL DEFAULT '',
    orientation       TEXT NOT NULL DEFAULT 'landscape',
    resolution        TEXT NOT NULL DEFAULT '1280x720',
    fps               INTEGER NOT NULL DEFAULT 30,
    video_bitrate     TEXT NOT NULL DEFAULT '2500k',
    audio_bitrate     TEXT NOT NULL DEFAULT '128k',
    video_codec       TEXT NOT NULL DEFAULT 'libx264',
    audio_codec       TEXT NOT NULL DEFAULT 'aac',
    preset            TEXT NOT NULL DEFAULT 'veryfast',
    bgm_file          TEXT NOT NULL DEFAULT '',
    bgm_volume        DOUBLE PRECISION NOT NULL DEFAULT 1.0,
    mute_source_audio BOOLEAN NOT NULL DEFAULT FALSE,
    loopback          BOOLEAN NOT NULL DEFAULT FALSE,
    auto_restart      BOOLEAN NOT NULL DEFAULT TRUE,
    max_restarts      INTEGER NOT NULL DEFAULT 5,
    status            TEXT NOT NULL DEFAULT 'offline',
    last_error        TEXT NOT NULL DEFAULT '',
    started_at        TIMESTAMPTZ,
    ended_at          TIMESTAMPTZ,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_streams_user ON streams(user_id);
CREATE INDEX idx_streams_status ON streams(status);

CREATE TABLE stream_history (
    id            TEXT PRIMARY KEY,
    stream_id     TEXT REFERENCES streams(id) ON DELETE SET NULL,
    user_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title         TEXT NOT NULL,
    platform      TEXT NOT NULL DEFAULT '',
    source_url    TEXT NOT NULL DEFAULT '',
    resolution    TEXT NOT NULL DEFAULT '',
    fps           INTEGER NOT NULL DEFAULT 0,
    video_bitrate TEXT NOT NULL DEFAULT '',
    started_at    TIMESTAMPTZ NOT NULL,
    ended_at      TIMESTAMPTZ NOT NULL,
    duration_sec  INTEGER NOT NULL DEFAULT 0,
    restarts      INTEGER NOT NULL DEFAULT 0,
    exit_reason   TEXT NOT NULL DEFAULT '',
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_history_user ON stream_history(user_id, started_at DESC);

CREATE TABLE event_logs (
    id        BIGSERIAL PRIMARY KEY,
    stream_id TEXT,
    user_id   TEXT,
    level     TEXT NOT NULL,
    source    TEXT NOT NULL DEFAULT 'app',
    message   TEXT NOT NULL,
    ts        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_logs_stream ON event_logs(stream_id, id DESC);
CREATE INDEX idx_logs_ts ON event_logs(ts);

CREATE TABLE audit_log (
    id        BIGSERIAL PRIMARY KEY,
    user_id   TEXT,
    action    TEXT NOT NULL,
    target    TEXT NOT NULL DEFAULT '',
    ip        TEXT NOT NULL DEFAULT '',
    ts        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_audit_ts ON audit_log(ts DESC);
