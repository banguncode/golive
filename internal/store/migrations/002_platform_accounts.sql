CREATE TABLE platform_accounts (
    id             TEXT PRIMARY KEY,
    user_id        TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    platform       TEXT NOT NULL CHECK (platform IN ('tiktok', 'shopee')),
    label          TEXT NOT NULL,
    rtmp_url       TEXT NOT NULL,
    stream_key_enc TEXT NOT NULL DEFAULT '',
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_platform_accounts_user ON platform_accounts(user_id, updated_at DESC);
