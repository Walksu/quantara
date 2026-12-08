-- Migration 0067: PRO Member Personal Sandbox (Private Intelligence Radar)
-- Enables PRO members to bind private sources, private ingestion queues, and personal executive briefs.

CREATE TABLE IF NOT EXISTS member_sandbox_sources (
  id                  TEXT PRIMARY KEY,
  member_id           TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  name                TEXT NOT NULL,
  url                 TEXT NOT NULL,
  feed_url            TEXT,
  kind                TEXT NOT NULL DEFAULT 'rss',
  status              TEXT NOT NULL DEFAULT 'active', -- 'active', 'paused', 'error'
  interval_minutes    INTEGER NOT NULL DEFAULT 120,
  feishu_webhook      TEXT,                           -- optional private feishu webhook
  last_fetch_at       TIMESTAMPTZ,
  last_error          TEXT,
  fetch_count         INTEGER NOT NULL DEFAULT 0,
  item_count          INTEGER NOT NULL DEFAULT 0,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_member_sandbox_sources_member
  ON member_sandbox_sources(member_id, status);

CREATE TABLE IF NOT EXISTS member_sandbox_articles (
  id                  TEXT PRIMARY KEY,
  sandbox_source_id   TEXT NOT NULL REFERENCES member_sandbox_sources(id) ON DELETE CASCADE,
  member_id           TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  title               TEXT NOT NULL,
  url                 TEXT NOT NULL,
  summary_zh          TEXT,
  key_takeaways       JSONB,                          -- string[]
  published_at        TIMESTAMPTZ,
  discovered_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_sandbox_member_url UNIQUE (member_id, url)
);

CREATE INDEX IF NOT EXISTS idx_member_sandbox_articles_member_time
  ON member_sandbox_articles(member_id, discovered_at DESC);

CREATE TABLE IF NOT EXISTS member_sandbox_digests (
  id                  TEXT PRIMARY KEY,
  member_id           TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  title               TEXT NOT NULL,
  date_str            TEXT NOT NULL,                  -- 'YYYY-MM-DD'
  content_zh          TEXT NOT NULL,                  -- AI executive briefing markdown
  article_ids         TEXT[],
  sent_to_feishu      BOOLEAN NOT NULL DEFAULT FALSE,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_member_sandbox_digests_member
  ON member_sandbox_digests(member_id, created_at DESC);
