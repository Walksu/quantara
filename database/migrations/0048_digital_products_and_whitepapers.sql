-- Migration 0048: Digital Products, Whitepapers & Entitlements Commerce

-- 1. 数字商品与白皮书主表 (Digital Products & Whitepapers)
CREATE TABLE IF NOT EXISTS digital_products (
  id                    text PRIMARY KEY,                   -- dp_xxx
  slug                  text UNIQUE NOT NULL,               -- 语义化 URL 标识 (如 "code-agent-architecture-2026")
  title                 text NOT NULL,                      -- 商品/报告主标题
  subtitle              text,                               -- 副标题/定位口号
  category              text NOT NULL DEFAULT 'whitepaper'  -- 'whitepaper' | 'workflow_pack' | 'eval_dataset' | 'architecture_kit'
                        CHECK (category IN ('whitepaper', 'workflow_pack', 'eval_dataset', 'architecture_kit')),
  price_cny             integer NOT NULL DEFAULT 199,       -- 单品售价 (元)
  original_price_cny    integer NOT NULL DEFAULT 399,       -- 单品原价 (划线价)
  is_pro_free           boolean NOT NULL DEFAULT true,      -- PRO 会员是否免费解锁
  cover_url             text NOT NULL,                      -- 高清封面海报图
  banner_url            text,                               -- 顶部宽屏背景 Banner
  file_url              text,                               -- 受保护的高清 PDF / 资产包压缩包下载链接
  file_name             text,                               -- 下载时默认呈现的文件名 (如 "2026_Code_Agent_Report.pdf")
  file_size_bytes       bigint DEFAULT 0,                   -- 文件大小 (字节)
  file_format           text DEFAULT 'pdf',                 -- 'pdf' | 'zip' | 'csv' | 'json'
  abstract              text NOT NULL,                      -- 报告执行摘要 (纯文本简介)
  highlights            jsonb NOT NULL DEFAULT '[]'::jsonb, -- 核心看点列表 (Array of string)
  table_of_contents     jsonb NOT NULL DEFAULT '[]'::jsonb, -- 结构化章节目录 JSON
  sample_markdown       text NOT NULL,                      -- 免密公开试读正文 (前言/第一章)
  full_markdown         text NOT NULL,                      -- 完整全文内容 (用于在线阅读器)
  reading_minutes       integer NOT NULL DEFAULT 60,        -- 预估通读时长 (分钟)
  sales_count           integer NOT NULL DEFAULT 0,         -- 累计购买/兑换人次
  download_count        integer NOT NULL DEFAULT 0,         -- 累计下载次数
  status                text NOT NULL DEFAULT 'published'   -- 'draft' | 'published' | 'archived'
                        CHECK (status IN ('draft', 'published', 'archived')),
  published_at          timestamptz DEFAULT now(),          -- 正式发布时间
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS digital_products_slug_idx ON digital_products (slug);
CREATE INDEX IF NOT EXISTS digital_products_status_idx ON digital_products (status, published_at DESC);
CREATE INDEX IF NOT EXISTS digital_products_category_idx ON digital_products (category);

-- 2. 数字资产拥有权与购买记录表 (Digital Entitlements)
CREATE TABLE IF NOT EXISTS digital_product_entitlements (
  id                    text PRIMARY KEY,                   -- dpur_xxx
  product_id            text NOT NULL REFERENCES digital_products (id) ON DELETE CASCADE,
  member_id             text NOT NULL REFERENCES members (id) ON DELETE CASCADE,
  purchase_type         text NOT NULL DEFAULT 'direct_purchase' -- 'direct_purchase' | 'pro_benefit' | 'license_key'
                        CHECK (purchase_type IN ('direct_purchase', 'pro_benefit', 'license_key')),
  amount_cny            integer NOT NULL DEFAULT 0,         -- 实付金额 (0 表示 PRO 会员直通或兑换)
  license_key_id        text,                               -- 关联合同或激活码 ID
  download_count        integer NOT NULL DEFAULT 0,         -- 个人累计下载次数
  last_downloaded_at    timestamptz,                        -- 最近一次下载时间
  watermark_text        text,                               -- 专属防伪签名
  created_at            timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_product_member_entitlement UNIQUE (product_id, member_id)
);

CREATE INDEX IF NOT EXISTS digital_entitlements_member_idx ON digital_product_entitlements (member_id);
CREATE INDEX IF NOT EXISTS digital_entitlements_product_idx ON digital_product_entitlements (product_id);

-- 3. 数字商品专属兑换激活码表 (Digital Product License Keys)
CREATE TABLE IF NOT EXISTS digital_product_keys (
  id                    text PRIMARY KEY,                   -- dpk_xxx
  product_id            text NOT NULL REFERENCES digital_products (id) ON DELETE CASCADE,
  key_code              text NOT NULL UNIQUE,               -- 16位大写激活码，如 QTR-RPT-88FA-991B
  status                text NOT NULL DEFAULT 'unused'      -- 'unused' | 'used' | 'revoked'
                        CHECK (status IN ('unused', 'used', 'revoked')),
  redeemed_by           text REFERENCES members (id) ON DELETE SET NULL,
  redeemed_at           timestamptz,
  note                  text,                               -- 合作机构/商务备注 (如 "某大厂采购赠码")
  created_at            timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS digital_product_keys_code_idx ON digital_product_keys (key_code);
CREATE INDEX IF NOT EXISTS digital_product_keys_status_idx ON digital_product_keys (product_id, status);
