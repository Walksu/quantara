-- 1. Extend articles with fact check verification fields
ALTER TABLE articles ADD COLUMN IF NOT EXISTS fact_check_status VARCHAR(32) DEFAULT NULL;
ALTER TABLE articles ADD COLUMN IF NOT EXISTS fact_check_summary TEXT DEFAULT NULL;
ALTER TABLE articles ADD COLUMN IF NOT EXISTS evidence_sources JSONB DEFAULT NULL;

-- 2. Agent Tasks execution table
CREATE TABLE IF NOT EXISTS agent_tasks (
  id BIGSERIAL PRIMARY KEY,
  article_id VARCHAR(64) REFERENCES articles(id) ON DELETE CASCADE,
  purpose VARCHAR(64) NOT NULL DEFAULT 'fact_check',
  status VARCHAR(32) NOT NULL DEFAULT 'completed',
  iterations INT NOT NULL DEFAULT 0,
  verdict JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_agent_tasks_article ON agent_tasks(article_id);

-- 3. Agent Step traces and tool invocation audit log
CREATE TABLE IF NOT EXISTS agent_traces (
  id BIGSERIAL PRIMARY KEY,
  task_id BIGINT REFERENCES agent_tasks(id) ON DELETE CASCADE,
  step_index INT NOT NULL,
  thought TEXT,
  tool_name VARCHAR(64),
  tool_input JSONB,
  tool_output JSONB,
  latency_ms INT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_agent_traces_task ON agent_traces(task_id, step_index);
