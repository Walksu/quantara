-- Migration 0068: Multi-Device Member Sessions Support
CREATE TABLE IF NOT EXISTS member_sessions (
  id            text PRIMARY KEY,                   -- sess_xxx
  member_id     text NOT NULL REFERENCES members (id) ON DELETE CASCADE,
  token         text NOT NULL UNIQUE,
  user_agent    text,
  ip_address    text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  expires_at    timestamptz NOT NULL,
  last_used_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS member_sessions_token_idx ON member_sessions (token);
CREATE INDEX IF NOT EXISTS member_sessions_member_idx ON member_sessions (member_id);
CREATE INDEX IF NOT EXISTS member_sessions_expires_idx ON member_sessions (expires_at);

-- Migrate existing members' session_tokens into member_sessions so active users are preserved
INSERT INTO member_sessions (id, member_id, token, expires_at, last_used_at)
SELECT 
  'sess_' || substr(md5(random()::text || clock_timestamp()::text || id), 1, 16),
  id,
  session_token,
  now() + interval '90 days',
  now()
FROM members
WHERE session_token IS NOT NULL AND session_token != ''
ON CONFLICT (token) DO NOTHING;
