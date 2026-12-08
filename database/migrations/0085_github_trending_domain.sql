-- 0085_github_trending_domain.sql
-- Add domain_category to github_trending_repos table for functional categorization
ALTER TABLE github_trending_repos ADD COLUMN IF NOT EXISTS domain_category TEXT NOT NULL DEFAULT 'devtools';
CREATE INDEX IF NOT EXISTS idx_github_trending_domain ON github_trending_repos(since, domain_category, current_period_stars DESC);
