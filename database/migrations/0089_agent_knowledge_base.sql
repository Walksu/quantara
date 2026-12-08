-- Migration 0089: Agent Knowledge Base & Research Sessions
-- Supports Multi-Agent Deep Research, Session History, and Citation Tracking

CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- 1. 会话主表 (支持多轮追问与 Focus Mode 记录)
CREATE TABLE IF NOT EXISTS agent_research_sessions (
  id              TEXT PRIMARY KEY,
  user_id         TEXT,
  title           TEXT NOT NULL DEFAULT '新探索课题',
  focus_mode      TEXT NOT NULL DEFAULT 'all' CHECK (focus_mode IN ('all', 'interviews', 'radar', 'products', 'reports')),
  tier            TEXT NOT NULL DEFAULT 'standard' CHECK (tier IN ('standard', 'pro', 'team')),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_agent_research_sessions_created ON agent_research_sessions (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_agent_research_sessions_user ON agent_research_sessions (user_id, created_at DESC);

-- 2. 消息流与研报事实归档表
CREATE TABLE IF NOT EXISTS agent_research_messages (
  id              TEXT PRIMARY KEY,
  session_id      TEXT NOT NULL REFERENCES agent_research_sessions (id) ON DELETE CASCADE,
  role            TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'system')),
  content         TEXT NOT NULL,
  structured_data JSONB NOT NULL DEFAULT '{}',
  citations       JSONB NOT NULL DEFAULT '[]',
  mode            TEXT NOT NULL DEFAULT 'fast' CHECK (mode IN ('fast', 'deep')),
  tokens_used     INTEGER NOT NULL DEFAULT 0,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_agent_research_messages_session ON agent_research_messages (session_id, created_at ASC);

-- 3. 细粒度知识切片向量与三元词表 (专为访谈逐字稿与深度专栏分块检索加速设计)
CREATE TABLE IF NOT EXISTS knowledge_chunks (
  id              TEXT PRIMARY KEY,
  source_type     TEXT NOT NULL CHECK (source_type IN ('article', 'interview_transcript', 'product_breakdown', 'report', 'radar')),
  source_id       TEXT NOT NULL,
  chunk_index     INTEGER NOT NULL DEFAULT 0,
  header          TEXT,
  content         TEXT NOT NULL,
  start_second    INTEGER,
  end_second      INTEGER,
  meta            JSONB NOT NULL DEFAULT '{}',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_knowledge_chunks_source ON knowledge_chunks (source_type, source_id);
CREATE INDEX IF NOT EXISTS idx_knowledge_chunks_trgm ON knowledge_chunks USING gin (content gin_trgm_ops);
