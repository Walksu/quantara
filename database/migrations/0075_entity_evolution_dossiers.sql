-- Migration 0075: Living Entity Dossiers & Evolution Timelines (企业与实体演化档案与一手信源溯源雷达)
-- Broadens dossier_timeline_events to attach to entities, articles, and library dossiers with flexible event types.

-- 1. Create entity_dossiers table
CREATE TABLE IF NOT EXISTS entity_dossiers (
  entity_id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(128) NOT NULL,
  summary_zh TEXT NOT NULL,
  summary_en TEXT,
  logo_url TEXT,
  website_url TEXT,
  github_org TEXT,
  huggingface_org TEXT,
  status VARCHAR(32) NOT NULL DEFAULT 'active',
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Relax library_article_id requirement on dossier_timeline_events
ALTER TABLE dossier_timeline_events
  ALTER COLUMN library_article_id DROP NOT NULL;

-- 3. Add entity_id, article_id, event_date, importance_score, title_en, summary_en
ALTER TABLE dossier_timeline_events
  ADD COLUMN IF NOT EXISTS entity_id VARCHAR(64);

ALTER TABLE dossier_timeline_events
  ADD COLUMN IF NOT EXISTS article_id TEXT REFERENCES articles(id) ON DELETE SET NULL;

ALTER TABLE dossier_timeline_events
  ADD COLUMN IF NOT EXISTS event_date DATE;

ALTER TABLE dossier_timeline_events
  ADD COLUMN IF NOT EXISTS importance_score INTEGER NOT NULL DEFAULT 50 CHECK (importance_score BETWEEN 0 AND 100);

ALTER TABLE dossier_timeline_events
  ADD COLUMN IF NOT EXISTS title_en TEXT;

ALTER TABLE dossier_timeline_events
  ADD COLUMN IF NOT EXISTS summary_en TEXT;

-- 4. Update check constraint on event_type to include funding, research_breakthrough, strategic_partnership
ALTER TABLE dossier_timeline_events
  DROP CONSTRAINT IF EXISTS dossier_timeline_events_event_type_check;

ALTER TABLE dossier_timeline_events
  ADD CONSTRAINT dossier_timeline_events_event_type_check
  CHECK (event_type IN (
    'milestone', 'caveat', 'release', 'benchmark_shift', 'deprecation',
    'funding', 'research_breakthrough', 'strategic_partnership'
  ));

-- 5. Indexes for fast entity and article lookup
CREATE INDEX IF NOT EXISTS idx_dossier_timeline_events_entity
  ON dossier_timeline_events(entity_id, event_date DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_dossier_timeline_events_article
  ON dossier_timeline_events(article_id);

INSERT INTO schema_migrations (name) VALUES ('0075_entity_evolution_dossiers.sql') ON CONFLICT DO NOTHING;
