-- Migration 0073: Primary Source Origin & Deep Intelligence Tracing (一手信源溯源与证据链深挖)
-- Supports academic papers, open-source projects, model weights, official company blogs, and author deep dives.

CREATE TABLE IF NOT EXISTS article_primary_sources (
  article_id TEXT PRIMARY KEY REFERENCES articles(id) ON DELETE CASCADE,
  archetype VARCHAR(32) NOT NULL CHECK (archetype IN ('paper', 'open_source', 'model_release', 'official_announcement', 'deep_dive')),
  title TEXT NOT NULL,
  subtitle TEXT,
  published_on VARCHAR(32),
  entities JSONB NOT NULL DEFAULT '[]'::jsonb,
  links JSONB NOT NULL DEFAULT '[]'::jsonb,
  summary TEXT,
  status VARCHAR(20) NOT NULL DEFAULT 'verified' CHECK (status IN ('verified', 'investigating', 'untraced')),
  confidence_score INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_article_primary_sources_archetype
ON article_primary_sources (archetype);
