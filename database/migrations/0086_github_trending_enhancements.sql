-- 0086_github_trending_enhancements.sql
-- Add summary_zh (architecture highlights), pain_point, is_early_star (Trendshift early wave),
-- sparkline points, and repo_created_at to github_trending_repos

ALTER TABLE github_trending_repos ADD COLUMN IF NOT EXISTS summary_zh TEXT;
ALTER TABLE github_trending_repos ADD COLUMN IF NOT EXISTS pain_point TEXT;
ALTER TABLE github_trending_repos ADD COLUMN IF NOT EXISTS is_early_star BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE github_trending_repos ADD COLUMN IF NOT EXISTS sparkline JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE github_trending_repos ADD COLUMN IF NOT EXISTS repo_created_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_github_trending_early_star ON github_trending_repos(since, is_early_star, current_period_stars DESC);
