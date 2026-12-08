-- Migration 0065: Agentic Control API Keys and Audit Trails
-- Supports headless machine/agent management (Grok Bot, Codex, Cursor, Scripts)

CREATE TABLE IF NOT EXISTS control_api_keys (
  id                  TEXT PRIMARY KEY,
  name                TEXT NOT NULL,
  key_prefix          TEXT NOT NULL,
  key_hash            TEXT NOT NULL UNIQUE,
  scopes              TEXT[] NOT NULL DEFAULT ARRAY['admin:full']::TEXT[],
  ip_whitelist        TEXT[],
  rate_limit_per_min  INTEGER NOT NULL DEFAULT 120,
  is_active           BOOLEAN NOT NULL DEFAULT TRUE,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_used_at        TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_control_api_keys_active_hash
  ON control_api_keys(key_hash) WHERE is_active = TRUE;

CREATE TABLE IF NOT EXISTS control_audit_logs (
  id                  TEXT PRIMARY KEY,
  key_id              TEXT REFERENCES control_api_keys(id) ON DELETE SET NULL,
  actor_name          TEXT NOT NULL,
  action              TEXT NOT NULL,
  method              TEXT NOT NULL,
  path                TEXT NOT NULL,
  client_ip           TEXT NOT NULL,
  idempotency_key     TEXT,
  request_payload     JSONB,
  response_status     INTEGER NOT NULL,
  duration_ms         INTEGER NOT NULL,
  error_message       TEXT,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_control_audit_logs_action_time
  ON control_audit_logs(action, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_control_audit_idempotency
  ON control_audit_logs(idempotency_key) WHERE idempotency_key IS NOT NULL;
