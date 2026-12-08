-- Migration 0061: Living Dossier Sentinel & Cognitive Blackboard State
-- Enables living articles with active health monitoring and dynamic milestone timeline events.

-- 1. Extend library_articles with health status and sentinel tracking
ALTER TABLE library_articles
ADD COLUMN IF NOT EXISTS health_status TEXT NOT NULL DEFAULT 'active'
  CHECK (health_status IN ('active', 'caveat', 'deprecated'));

ALTER TABLE library_articles
ADD COLUMN IF NOT EXISTS sentinel_repo_url TEXT;

ALTER TABLE library_articles
ADD COLUMN IF NOT EXISTS sentinel_last_checked_at TIMESTAMPTZ;

-- 2. Create dossier_timeline_events table for tracking real-world evolution
CREATE TABLE IF NOT EXISTS dossier_timeline_events (
  id TEXT PRIMARY KEY,
  library_article_id TEXT NOT NULL REFERENCES library_articles(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL CHECK (event_type IN ('milestone', 'caveat', 'release', 'benchmark_shift', 'deprecation')),
  title TEXT NOT NULL CHECK (char_length(title) > 0),
  summary_zh TEXT NOT NULL CHECK (char_length(summary_zh) > 0),
  source_url TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_dossier_timeline_events_article 
  ON dossier_timeline_events(library_article_id, created_at DESC);
