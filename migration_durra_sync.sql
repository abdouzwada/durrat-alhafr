-- Durra sync state migration
CREATE TABLE IF NOT EXISTS durra_sync_state (
    id SERIAL PRIMARY KEY,
    key TEXT UNIQUE NOT NULL,
    value TEXT,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);