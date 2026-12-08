-- Migration 0077: Source Proposals Agent Discovery & Intelligence Tracing
-- Adds origin tracking and referencing articles for autonomously scouted sources.

ALTER TABLE source_proposals
  ADD COLUMN IF NOT EXISTS origin TEXT NOT NULL DEFAULT 'community' CHECK (origin IN ('community', 'agent_discovery')),
  ADD COLUMN IF NOT EXISTS referring_article_ids TEXT[] NOT NULL DEFAULT '{}';

CREATE INDEX IF NOT EXISTS idx_source_proposals_origin_status
  ON source_proposals(origin, status, created_at DESC);
