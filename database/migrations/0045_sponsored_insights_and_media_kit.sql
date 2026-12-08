-- Migration 0045: Sponsor Metadata, Attribution Click Events, and Media Kit Inquiries

-- 1. 扩展现有 product_insights 表：增加商业赞助元数据
ALTER TABLE product_insights
  ADD COLUMN IF NOT EXISTS is_sponsored boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS sponsor_name text,                      -- 赞助商名称（如 "Cloudflare", "Zilliz"）
  ADD COLUMN IF NOT EXISTS sponsor_logo_url text,                  -- 赞助商高清透明 Logo 图标
  ADD COLUMN IF NOT EXISTS sponsor_tagline text,                   -- 赞助商硬核口号或定位
  ADD COLUMN IF NOT EXISTS sponsor_cta_text text,                  -- 读者专属福利文案（如 "Quantara 读者专属：领取 $50 算力券"）
  ADD COLUMN IF NOT EXISTS sponsor_cta_url text,                   -- 赞助商专属落地页链接（带追踪参数）
  ADD COLUMN IF NOT EXISTS sponsor_disclosure text,                -- 独立客观声明覆盖文案
  ADD COLUMN IF NOT EXISTS sponsor_clicks integer NOT NULL DEFAULT 0; -- 专属福利点击计数

CREATE INDEX IF NOT EXISTS product_insights_sponsored_idx 
  ON product_insights (is_sponsored, published_at DESC) 
  WHERE status = 'published';

-- 2. 赞助外链点击审计流水表（用于结案防刷量统计与分析）
CREATE TABLE IF NOT EXISTS sponsor_click_events (
  id                  text PRIMARY KEY,                   -- sp_clk_xxx
  product_id          text NOT NULL REFERENCES product_insights (id) ON DELETE CASCADE,
  sponsor_name        text NOT NULL,
  target_url          text NOT NULL,
  ip_hash             text,                               -- 匿名化 IP 散列，保护隐私
  user_agent          text,
  referrer            text,
  created_at          timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS sponsor_clicks_prod_idx ON sponsor_click_events (product_id, created_at DESC);

-- 3. 商业合作咨询意向表 (Media Kit Inbound Leads)
CREATE TABLE IF NOT EXISTS sponsor_inquiries (
  id                  text PRIMARY KEY,                   -- inq_xxx
  company_name        text NOT NULL,                      -- 企业/品牌名称
  brand_product       text NOT NULL,                      -- 拟拆解/推广的产品
  contact_name        text NOT NULL,                      -- 联系人称谓
  contact_role        text,                               -- 职务（如 "市场总监", "创始人"）
  contact_wechat      text,                               -- 微信号（中国区首选）
  contact_email       text NOT NULL,                      -- 工作邮箱
  budget_range        text NOT NULL DEFAULT 'single'      -- 'single' | 'quarterly' | 'launchpad' | 'custom'
                        CHECK (budget_range IN ('single', 'quarterly', 'launchpad', 'custom')),
  target_timeline     text,                               -- 期望发布时间窗口（如 "11月中旬"）
  brief_notes         text,                               -- 合作需求补充说明
  status              text NOT NULL DEFAULT 'pending'     -- 'pending' | 'contacted' | 'negotiating' | 'closed' | 'rejected'
                        CHECK (status IN ('pending', 'contacted', 'negotiating', 'closed', 'rejected')),
  internal_notes      text,                               -- 主理人内部沟通备注
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS sponsor_inquiries_status_idx ON sponsor_inquiries (status, created_at DESC);
