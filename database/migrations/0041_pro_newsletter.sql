-- Migration 0041: PRO Newsletter Module (Feishu-focused)

-- 1. PRO 通讯期刊表（用于前台归档与后台管理）
CREATE TABLE IF NOT EXISTS pro_issues (
  id                  text PRIMARY KEY,
  issue_no            integer NOT NULL UNIQUE,
  title               text NOT NULL,
  summary             text NOT NULL DEFAULT '',
  content_markdown    text NOT NULL DEFAULT '',
  feishu_card         jsonb,
  status              text NOT NULL DEFAULT 'draft'
                        CHECK (status IN ('draft', 'scheduled', 'published')),
  cover_url           text,
  metadata            jsonb NOT NULL DEFAULT '{}'::jsonb,
  published_at        timestamptz,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS pro_issues_published_idx ON pro_issues (published_at DESC) WHERE status = 'published';
CREATE INDEX IF NOT EXISTS pro_issues_issue_no_idx ON pro_issues (issue_no DESC);

-- 2. 外部团队/用户自主填写的 Webhook 订阅登记表
CREATE TABLE IF NOT EXISTS pro_subscriptions (
  id                  text PRIMARY KEY,
  target_kind         text NOT NULL DEFAULT 'feishu_webhook' CHECK (target_kind IN ('feishu_webhook')),
  webhook_url         text NOT NULL UNIQUE,
  name                text NOT NULL DEFAULT '读者飞书群',
  status              text NOT NULL DEFAULT 'active'
                        CHECK (status IN ('active', 'disabled', 'failed')),
  fail_count          integer NOT NULL DEFAULT 0,
  last_delivered_at   timestamptz,
  last_error          text,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS pro_subscriptions_active_idx ON pro_subscriptions (status);

-- 3. 期刊投递日志表
CREATE TABLE IF NOT EXISTS pro_deliveries (
  id                  bigserial PRIMARY KEY,
  issue_id            text NOT NULL REFERENCES pro_issues (id) ON DELETE CASCADE,
  target_url          text NOT NULL,
  target_name         text NOT NULL DEFAULT '',
  status              text NOT NULL DEFAULT 'pending'
                        CHECK (status IN ('pending', 'sending', 'sent', 'failed')),
  attempts            integer NOT NULL DEFAULT 0,
  response            text,
  sent_at             timestamptz,
  created_at          timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS pro_deliveries_issue_idx ON pro_deliveries (issue_id);
