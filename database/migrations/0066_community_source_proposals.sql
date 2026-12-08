-- Migration 0066: Community Source Proposals and Voting Pool (Curated Ingestion)
-- Enables community-driven source curation with AI probe scout validation and voting.

CREATE TABLE IF NOT EXISTS source_proposals (
  id                  TEXT PRIMARY KEY,
  url                 TEXT NOT NULL,
  name                TEXT NOT NULL,
  kind                TEXT NOT NULL DEFAULT 'rss',
  feed_url            TEXT,
  category            TEXT NOT NULL DEFAULT 'research',
  reason              TEXT NOT NULL,
  submitter_id        TEXT,
  submitter_name      TEXT NOT NULL DEFAULT '社区极客',
  status              TEXT NOT NULL DEFAULT 'probing', -- 'probing', 'pending_review', 'approved', 'rejected'
  probe_score         INTEGER,                         -- 0 to 100
  probe_summary       TEXT,                            -- AI scout verdict summary
  probe_details       JSONB,                           -- { is_accessible, http_status, latest_post_at, detected_kind, sample_titles, suggested_tier }
  vote_count          INTEGER NOT NULL DEFAULT 0,
  target_source_id    TEXT REFERENCES sources(id) ON DELETE SET NULL,
  admin_notes         TEXT,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_source_proposals_status_votes
  ON source_proposals(status, vote_count DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_source_proposals_url
  ON source_proposals(url);

CREATE TABLE IF NOT EXISTS source_proposal_votes (
  id                  TEXT PRIMARY KEY,
  proposal_id         TEXT NOT NULL REFERENCES source_proposals(id) ON DELETE CASCADE,
  member_id           TEXT,
  ip_hash             TEXT NOT NULL,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_proposal_member UNIQUE (proposal_id, member_id),
  CONSTRAINT uq_proposal_ip UNIQUE (proposal_id, ip_hash)
);

CREATE INDEX IF NOT EXISTS idx_source_proposal_votes_proposal
  ON source_proposal_votes(proposal_id);
