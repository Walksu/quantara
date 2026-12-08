-- Mode 1: Personalized source subscriptions and filtering for members
CREATE TABLE IF NOT EXISTS member_source_preferences (
  member_id text NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  source_id text NOT NULL REFERENCES sources(id) ON DELETE CASCADE,
  state text NOT NULL CHECK (state IN ('following', 'muted')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (member_id, source_id)
);

CREATE INDEX IF NOT EXISTS idx_member_source_prefs_member ON member_source_preferences(member_id);
CREATE INDEX IF NOT EXISTS idx_member_source_prefs_source ON member_source_preferences(source_id);
