-- 0087_github_trending_social.sql
-- Add social_platforms JSONB column to github_trending_repos for Hackernews, Reddit, X mentions

ALTER TABLE github_trending_repos ADD COLUMN IF NOT EXISTS social_platforms JSONB NOT NULL DEFAULT '[]'::jsonb;
