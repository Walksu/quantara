-- Migration 0054: Native Agent Radar Topic Hunter schema and system source
-- 1. Expand sources_kind_check to allow 'radar_scout'
ALTER TABLE sources DROP CONSTRAINT IF EXISTS sources_kind_check;
ALTER TABLE sources ADD CONSTRAINT sources_kind_check
  CHECK (kind = ANY (ARRAY['rss'::text, 'web_list'::text, 'json_list'::text, 'x_search'::text, 'mp_account'::text, 'external'::text, 'youtube_channel'::text, 'radar_scout'::text]));

-- 2. Ensure radar system source exists
INSERT INTO sources (
  id, name, kind, tier, participation_mode, site_fulltext, syndicate_fulltext, enabled, interval_minutes, config
) VALUES (
  'src_radar',
  '雷达猎手',
  'radar_scout',
  'T1',
  'editorial',
  true,
  false,
  true,
  480,
  '{"system": true, "curator": "Autonomous Topic Hunter Agent"}'::jsonb
) ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  kind = EXCLUDED.kind,
  tier = EXCLUDED.tier,
  participation_mode = EXCLUDED.participation_mode;

-- 3. Create radar_investigations table
CREATE TABLE IF NOT EXISTS radar_investigations (
  id TEXT PRIMARY KEY,
  signal_type TEXT NOT NULL,                   -- 'github_trending' | 'hn_hot' | 'hf_papers'
  signal_source_url TEXT NOT NULL,
  title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending_review', -- 'investigating' | 'pending_review' | 'published' | 'rejected'
  metrics_summary TEXT,                        -- e.g. "6小时狂飙 1,800 Stars"
  dossier_json JSONB,                          -- Full investigation payload
  agent_traces JSONB,                          -- Complete ReAct execution trajectory
  article_id TEXT REFERENCES articles(id) ON DELETE SET NULL,
  sync_feishu BOOLEAN NOT NULL DEFAULT true,
  reviewed_at TIMESTAMPTZ,
  reviewed_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_radar_investigations_status ON radar_investigations(status);
CREATE INDEX IF NOT EXISTS idx_radar_investigations_created ON radar_investigations(created_at DESC);
