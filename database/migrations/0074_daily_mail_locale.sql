-- Migration 0074: Daily Mail Multilingual & Locale Preferences
-- Allows subscribers to configure preferred daily mail language:
-- 'zh' (Simplified Chinese), 'en' (English International), 'bilingual' (Dual Language), or 'auto' (Smart Detection)

ALTER TABLE daily_mail_subscriptions
ADD COLUMN IF NOT EXISTS locale VARCHAR(16) NOT NULL DEFAULT 'auto'
CHECK (locale IN ('zh', 'en', 'bilingual', 'auto'));

CREATE INDEX IF NOT EXISTS idx_daily_mail_subscriptions_locale
ON daily_mail_subscriptions (status, locale);
