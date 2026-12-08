-- Migration 0046: Feishu Newsletter Headline Exclusive Sponsorships & Attribution

-- 1. 冠名赞助商客户资产档案表 (Headline Sponsors Directory)
CREATE TABLE IF NOT EXISTS headline_sponsors (
  id                    text PRIMARY KEY,                   -- hs_xxx
  name                  text NOT NULL,                      -- 赞助商名称（如 "Supabase", "Zilliz"）
  logo_url              text NOT NULL,                      -- 品牌高清透明 Logo 图标
  website_url           text NOT NULL,                      -- 官方网站首页
  default_tagline       text NOT NULL,                      -- 默认技术定位标语（30字以内）
  default_cta_text      text NOT NULL,                      -- 默认按钮文案（如 "体验 Supabase 开发者平台"）
  default_cta_url       text NOT NULL,                      -- 默认落地页链接
  lark_card_theme       text NOT NULL DEFAULT 'wathet',     -- 飞书卡片配色（'wathet', 'carmine', 'turquoise', 'indigo' 等）
  contact_name          text,                               -- 品牌联系人姓名
  contact_email         text,                               -- 联系邮箱
  contact_wechat        text,                               -- 联系微信
  internal_notes        text,                               -- 内部商务备注
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now()
);

-- 2. 冠名排期席位表 (Headline Sponsorship Slots - 月度/季度排期)
CREATE TABLE IF NOT EXISTS headline_sponsor_slots (
  id                    text PRIMARY KEY,                   -- hslot_2026_10
  slot_key              text UNIQUE NOT NULL,               -- 排期唯一标识（如 "2026-10", "2026-11", "2026-Q4"）
  period_type           text NOT NULL DEFAULT 'monthly'     -- 'monthly' | 'quarterly'
                        CHECK (period_type IN ('monthly', 'quarterly')),
  sponsor_id            text REFERENCES headline_sponsors (id) ON DELETE SET NULL,
  status                text NOT NULL DEFAULT 'available'   -- 'available' | 'reserved' | 'active' | 'completed'
                        CHECK (status IN ('available', 'reserved', 'active', 'completed')),
  price_cny             integer NOT NULL DEFAULT 25000,     -- 合同刊例金额（元）
  custom_tagline        text,                               -- 本档期特设技术标语（覆盖默认值）
  custom_cta_text       text,                               -- 本档期特设按钮文案
  custom_cta_url        text,                               -- 本档期特设落地页链接
  start_date            date NOT NULL,                      -- 档期开始日期
  end_date              date NOT NULL,                      -- 档期结束日期
  notes                 text,                               -- 档期备忘
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS headline_slots_status_idx ON headline_sponsor_slots (status, start_date);

-- 3. 扩展现有 pro_issues 表：关联冠名赞助商与各期打点
ALTER TABLE pro_issues
  ADD COLUMN IF NOT EXISTS headline_sponsor_id text REFERENCES headline_sponsors (id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS headline_slot_id text REFERENCES headline_sponsor_slots (id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS headline_tagline text,
  ADD COLUMN IF NOT EXISTS headline_cta_text text,
  ADD COLUMN IF NOT EXISTS headline_cta_url text,
  ADD COLUMN IF NOT EXISTS headline_clicks_feishu integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS headline_clicks_web integer NOT NULL DEFAULT 0;

-- 4. 冠名外链点击审计流水表 (Headline Click Attribution Events)
CREATE TABLE IF NOT EXISTS headline_click_events (
  id                    text PRIMARY KEY,                   -- hclk_xxx
  issue_id              text NOT NULL REFERENCES pro_issues (id) ON DELETE CASCADE,
  sponsor_id            text NOT NULL REFERENCES headline_sponsors (id) ON DELETE CASCADE,
  source_channel        text NOT NULL DEFAULT 'feishu'      -- 'feishu' | 'web'
                        CHECK (source_channel IN ('feishu', 'web')),
  target_url            text NOT NULL,
  ip_hash               text,                               -- 匿名化 IP 散列
  user_agent            text,
  referrer              text,
  created_at            timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS headline_clicks_issue_idx ON headline_click_events (issue_id, created_at DESC);
CREATE INDEX IF NOT EXISTS headline_clicks_sponsor_idx ON headline_click_events (sponsor_id, created_at DESC);
