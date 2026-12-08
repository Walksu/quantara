-- Migration 0044: PRO Membership, License Keys and Paywall Gating

-- 1. 会员主表（支持微信绑定与匿名极客模式）
CREATE TABLE IF NOT EXISTS members (
  id                  text PRIMARY KEY,                   -- 统一 member_id (如 mem_xxx)
  wechat_openid       text UNIQUE,                        -- 微信 OpenID
  wechat_unionid      text UNIQUE,                        -- 微信 UnionID
  nickname            text NOT NULL DEFAULT 'Quantara 读者',
  avatar_url          text,
  tier                text NOT NULL DEFAULT 'free'        -- 'free' | 'pro_personal' | 'pro_team'
                        CHECK (tier IN ('free', 'pro_personal', 'pro_team')),
  valid_until         timestamptz,                        -- PRO 到期时间，NULL 表示免费或已过期
  session_token       text UNIQUE,                        -- 鉴权凭证
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS members_valid_idx ON members (valid_until) WHERE valid_until IS NOT NULL;
CREATE INDEX IF NOT EXISTS members_token_idx ON members (session_token) WHERE session_token IS NOT NULL;

-- 2. 授权码 / 激活码表 (License Keys)
CREATE TABLE IF NOT EXISTS license_keys (
  id                  text PRIMARY KEY,                   -- key_xxx
  key_code            text NOT NULL UNIQUE,               -- 16位大写字母数字，如 QTR-PRO-8F2A-99E1
  tier                text NOT NULL DEFAULT 'pro_personal'
                        CHECK (tier IN ('pro_personal', 'pro_team')),
  valid_days          integer NOT NULL DEFAULT 365,       -- 兑换后增加的有效天数
  status              text NOT NULL DEFAULT 'unused'
                        CHECK (status IN ('unused', 'used', 'revoked')),
  max_seats           integer NOT NULL DEFAULT 1,         -- 企业版支持多席位，个人版为 1
  used_seats          integer NOT NULL DEFAULT 0,
  redeemed_by         text REFERENCES members (id) ON DELETE SET NULL, -- 绑定首位兑换者
  note                text,                               -- 主理人备注（如："经纬张总团队赠码"）
  created_at          timestamptz NOT NULL DEFAULT now(),
  redeemed_at         timestamptz
);

CREATE INDEX IF NOT EXISTS license_keys_code_idx ON license_keys (key_code);

-- 3. 扩展现有 product_insights 表：增加付费墙标记
ALTER TABLE product_insights 
  ADD COLUMN IF NOT EXISTS is_pro_exclusive boolean NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS product_insights_pro_exclusive_idx 
  ON product_insights (is_pro_exclusive, published_at DESC) 
  WHERE status = 'published';

-- 4. 扩展现有 pro_subscriptions 表：与会员和到期时间关联
ALTER TABLE pro_subscriptions
  ADD COLUMN IF NOT EXISTS member_id text REFERENCES members (id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS tier text NOT NULL DEFAULT 'team' CHECK (tier IN ('personal', 'team')),
  ADD COLUMN IF NOT EXISTS valid_until timestamptz,
  ADD COLUMN IF NOT EXISTS license_key_id text REFERENCES license_keys (id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS max_seats integer NOT NULL DEFAULT 1;

-- 5. 订单与支付记录表（为全自动扫码支付预留）
CREATE TABLE IF NOT EXISTS orders (
  id                  text PRIMARY KEY,                   -- ord_xxx
  order_no            text NOT NULL UNIQUE,
  member_id           text REFERENCES members (id) ON DELETE SET NULL,
  tier                text NOT NULL,                      -- 'pro_personal' | 'pro_team'
  amount_cents        integer NOT NULL,                   -- 金额（分）例如 29900 = 299.00元
  currency            text NOT NULL DEFAULT 'CNY',
  status              text NOT NULL DEFAULT 'pending'
                        CHECK (status IN ('pending', 'paid', 'refunded', 'failed')),
  payment_method      text CHECK (payment_method IS NULL OR payment_method IN ('wechat', 'alipay', 'manual')),
  paid_at             timestamptz,
  metadata            jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);
