-- 0069_source_feed_rules.sql
-- Plan A: Platform/admin global source feed routing rules
ALTER TABLE sources ADD COLUMN IF NOT EXISTS feed_rules jsonb NOT NULL DEFAULT '{}'::jsonb;

-- Plan B: Member-specific custom source filtering rules
ALTER TABLE member_source_preferences ADD COLUMN IF NOT EXISTS custom_rules jsonb NOT NULL DEFAULT '{}'::jsonb;
