CREATE TABLE IF NOT EXISTS paypal_subscriptions (
 user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 request_id TEXT NOT NULL UNIQUE,
 paypal_id TEXT UNIQUE,
 approval_url TEXT,
 created_at INTEGER NOT NULL,
 status TEXT NOT NULL DEFAULT 'CREATING',
 checked_at INTEGER,
 premium_until INTEGER NOT NULL DEFAULT 0
);
