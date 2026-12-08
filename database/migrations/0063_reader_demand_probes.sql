-- Migration 0063: Demand-Driven Reader Probes and Epistemic Conflict Appendices
-- Implements product-native reader inquiry tickets, agent investigation, and Bayesian truth grounding.

CREATE TABLE IF NOT EXISTS article_probe_tickets (
  id TEXT PRIMARY KEY,
  library_article_id TEXT NOT NULL REFERENCES library_articles(id) ON DELETE CASCADE,
  member_id TEXT REFERENCES members(id) ON DELETE SET NULL,
  guest_email TEXT,
  highlighted_text TEXT NOT NULL CHECK (char_length(highlighted_text) > 0),
  question TEXT NOT NULL CHECK (char_length(question) > 0),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'investigating', 'answered', 'rejected')),
  agent_verdict TEXT CHECK (agent_verdict IN ('corroborated', 'refuted', 'boundary_clarified', 'inconclusive')),
  confidence_score NUMERIC(4, 3) CHECK (confidence_score >= 0.0 AND confidence_score <= 1.0),
  resolution_appendix_zh TEXT,
  evidence_sources JSONB NOT NULL DEFAULT '[]'::jsonb,
  agent_traces JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_article_probe_tickets_article 
  ON article_probe_tickets(library_article_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_article_probe_tickets_status 
  ON article_probe_tickets(status);
