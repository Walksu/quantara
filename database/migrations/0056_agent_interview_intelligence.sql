-- Migration 0056: Agent Interview Intelligence (方案四: 访谈智库深度穿透与双核联动)

-- 1. 为 interviews 表增加嘉宾技术谱系/底蕴画像 JSON
ALTER TABLE interviews
ADD COLUMN IF NOT EXISTS guest_lineage_json JSONB;

-- 2. 创建 interview_annotations 表 (长访谈争议断言交叉核验与主理人穿透批注)
CREATE TABLE IF NOT EXISTS interview_annotations (
  id TEXT PRIMARY KEY,
  interview_id TEXT NOT NULL REFERENCES interviews(id) ON DELETE CASCADE,
  timestamp_seconds INT,
  timestamp_label TEXT,
  claim_text TEXT NOT NULL,
  verification_status TEXT NOT NULL CHECK (verification_status IN ('verified', 'disputed', 'unsupported', 'noted')),
  curator_note TEXT NOT NULL,
  reference_links JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'pending_review' CHECK (status IN ('pending_review', 'approved', 'rejected')),
  reviewed_by TEXT,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_interview_annotations_interview ON interview_annotations(interview_id, timestamp_seconds ASC);
CREATE INDEX IF NOT EXISTS idx_interview_annotations_status ON interview_annotations(status);

-- 3. 创建 radar_leads 表 (访谈中捕捉到的前瞻技术/开源暗线，派发至雷达猎手)
CREATE TABLE IF NOT EXISTS radar_leads (
  id TEXT PRIMARY KEY,
  interview_id TEXT REFERENCES interviews(id) ON DELETE SET NULL,
  annotation_id TEXT REFERENCES interview_annotations(id) ON DELETE SET NULL,
  clue_title TEXT NOT NULL,
  clue_summary TEXT NOT NULL,
  target_query_or_url TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'investigated', 'dismissed')),
  investigation_id TEXT REFERENCES radar_investigations(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_radar_leads_status ON radar_leads(status);
