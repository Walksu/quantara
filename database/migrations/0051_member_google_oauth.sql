-- Migration 0051: Google OAuth for Members
ALTER TABLE members 
  ADD COLUMN IF NOT EXISTS google_id text UNIQUE,
  ADD COLUMN IF NOT EXISTS email text;

CREATE INDEX IF NOT EXISTS members_google_id_idx ON members (google_id) WHERE google_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS members_email_idx ON members (email) WHERE email IS NOT NULL;
