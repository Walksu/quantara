-- 0083_github_trending_repos.sql
-- Independent table for caching and tracking real-time trending GitHub projects
CREATE TABLE IF NOT EXISTS github_trending_repos (
  id TEXT PRIMARY KEY, -- e.g. "vllm-project/vllm"
  owner TEXT NOT NULL,
  repo TEXT NOT NULL,
  url TEXT NOT NULL,
  description TEXT,
  language TEXT,
  language_color TEXT,
  stars INT NOT NULL DEFAULT 0,
  forks INT NOT NULL DEFAULT 0,
  current_period_stars INT NOT NULL DEFAULT 0,
  since TEXT NOT NULL DEFAULT 'daily',
  topics JSONB NOT NULL DEFAULT '[]'::jsonb,
  built_by JSONB NOT NULL DEFAULT '[]'::jsonb,
  article_id TEXT,
  discovered_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_github_trending_since_stars ON github_trending_repos(since, current_period_stars DESC);
CREATE INDEX IF NOT EXISTS idx_github_trending_language ON github_trending_repos(language);
CREATE INDEX IF NOT EXISTS idx_github_trending_updated_at ON github_trending_repos(updated_at DESC);
