-- Migration 0047: DaaS & MCP Feed Commercial Key Management, Quota Metering & Auditing

-- 1. DaaS API 凭据档案表 (API Keys Directory)
CREATE TABLE IF NOT EXISTS daas_api_keys (
  id                    text PRIMARY KEY,                   -- dkey_xxx
  member_id             text REFERENCES members (id) ON DELETE SET NULL, -- 关联会员或企业主理人
  client_name           text NOT NULL,                      -- 客户端/企业标识 (如 "Claude Desktop", "某团队 Agent")
  key_prefix            text NOT NULL,                      -- 公开前缀 (如 "qtr_live_a1b2")
  hashed_key            text NOT NULL UNIQUE,               -- SHA-256 密文散列
  plan_tier             text NOT NULL DEFAULT 'developer'   -- 'free' | 'developer' | 'team' | 'enterprise'
                        CHECK (plan_tier IN ('free', 'developer', 'team', 'enterprise')),
  status                text NOT NULL DEFAULT 'active'      -- 'active' | 'revoked' | 'suspended' | 'expired'
                        CHECK (status IN ('active', 'revoked', 'suspended', 'expired')),
  rate_limit_per_min    integer NOT NULL DEFAULT 60,        -- 每分钟速率限制 (QPM)
  daily_quota           integer NOT NULL DEFAULT 5000,      -- 每日最大调用次数配额
  total_calls           bigint NOT NULL DEFAULT 0,          -- 历史累计调用计数
  last_used_at          timestamptz,                        -- 最近活跃时间
  expires_at            timestamptz,                        -- 过期时间，NULL 表示永不过期
  allowed_ips           text[],                             -- IP 白名单 (可选)
  notes                 text,                               -- 商务备注
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS daas_api_keys_prefix_idx ON daas_api_keys (key_prefix);
CREATE INDEX IF NOT EXISTS daas_api_keys_status_idx ON daas_api_keys (status);
CREATE INDEX IF NOT EXISTS daas_api_keys_member_idx ON daas_api_keys (member_id);
CREATE INDEX IF NOT EXISTS daas_api_keys_hash_idx ON daas_api_keys (hashed_key);

-- 2. 每日调用配额与用量原子统计表 (Daily Usage Metering)
CREATE TABLE IF NOT EXISTS daas_usage_daily (
  id                    text PRIMARY KEY,                   -- dusage_xxx
  key_id                text NOT NULL REFERENCES daas_api_keys (id) ON DELETE CASCADE,
  usage_date            date NOT NULL,                      -- 统计日期 (YYYY-MM-DD)
  call_count            integer NOT NULL DEFAULT 0,         -- 当日成功调用次数
  error_count           integer NOT NULL DEFAULT 0,         -- 当日被拦截/异常次数
  tool_breakdown        jsonb NOT NULL DEFAULT '{}'::jsonb, -- 各 Tool 消费计数
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_daas_usage_key_date UNIQUE (key_id, usage_date)
);

CREATE INDEX IF NOT EXISTS daas_usage_daily_date_idx ON daas_usage_daily (usage_date);

-- 3. API 调用审计与性能日志表 (Audit & Observability Logs)
CREATE TABLE IF NOT EXISTS daas_audit_logs (
  id                    text PRIMARY KEY,                   -- daudit_xxx
  key_id                text REFERENCES daas_api_keys (id) ON DELETE SET NULL,
  tool_name             text NOT NULL,                      -- 调用的 Tool 名称
  status                text NOT NULL DEFAULT 'ok'          -- 'ok' | 'unauthorized' | 'rate_limited' | 'quota_exceeded' | 'error'
                        CHECK (status IN ('ok', 'unauthorized', 'rate_limited', 'quota_exceeded', 'error')),
  duration_ms           integer NOT NULL DEFAULT 0,         -- 耗时 (毫秒)
  client_ip_hash        text,                               -- 脱敏客户端 IP 哈希
  user_agent            text,                               -- 客户端 User-Agent
  error_code            text,                               -- 异常代码
  created_at            timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS daas_audit_key_created_idx ON daas_audit_logs (key_id, created_at DESC);
CREATE INDEX IF NOT EXISTS daas_audit_created_idx ON daas_audit_logs (created_at DESC);
