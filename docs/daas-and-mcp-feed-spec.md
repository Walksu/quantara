# Quantara 商业化落地规范（四）：数据与智能体服务 (DaaS / MCP Feed：面向企业与开发者的 API)

> **版本**：v1.0.0  
> **状态**：已制定，待实施 (Approved & Ready for Implementation)  
> **定位**：面向技术团队、AI Agent（Claude Desktop / Cursor / 企业私有智能体）及量化投研机构的“高信噪比、确定性、高保真”AI 基础设施与前沿情报数据源。  
> **刊例与商业定价**：
> - **个人开发者版 (Developer Plan)**：¥99 / 月 或 ¥999 / 年（限频 60 QPM，5,000 次/日，解锁核心研报与基准数据）
> - **企业团队版 (Team Plan)**：¥4,999 / 年（限频 300 QPM，50,000 次/日，多 Key 统一结算）
> - **企业旗舰/专属私有节点 (Enterprise Dedicated Node)**：¥19,999 / 年起（无硬顶调用，专属网络 SLA 99.9%，定制数据流 Feed，开具企业发票与专属大客户架构师微信支持）

---

## 一、 战略定位与商业价值 (Strategic Positioning & Commercial Value)

### 1. 行业痛点：大模型与 Agent 生态的“垃圾进，垃圾出”
1. **公开互联网数据噪音泛滥**：通用搜索引擎搜索出来的 AI 资讯充满营销号搬运、洗稿软文和公关吹捧，LLM 检索（RAG）后容易产生严重幻觉；
2. **缺乏标准化的 Agentic 数据协议**：绝大多数科技媒体仍停留在“供人类用肉眼阅读的网页”或“原始 HTML/RSS”，缺乏开箱即用的结构化 JSON-RPC / MCP（Model Context Protocol）接入能力；
3. **高净值专业数据断层**：企业在做模型选型、架构决策、Infra 选型时，急需可直接编程调取的“基准压测对比（Benchmark Matrix）”、“PRO 架构深度内参”以及“顶尖主理人闭门访谈”。

### 2. Quantara DaaS 的商业壁垒与商业模式
* **卖的不是泛爬虫数据，而是确定性认知与工程基准**：
  - 数据由资深架构师编辑部与自动压测引擎双重过滤，信噪比极高；
  - 严格遵守 MCP 协议安全标准（Untrusted Data 隔离隔离隔离、防 Prompt Injection 提示词围栏）；
* **高粘性与负流失率 (Negative Churn)**：
  - 一旦技术团队的日常工作流（Cursor 编写代码时的技术选型、Claude Desktop 每日早报规划、企业内网 Dify 知识库）接入了 Quantara MCP，其技术依赖极为稳固，续费率极高；
  - 边际服务成本低：通过内存 LRU 缓存与高效 PostgreSQL 索引，边际算力成本趋近于零，毛利率超过 90%。

---

## 二、 总体架构与接入生态 (System Architecture & Integration Ecosystem)

```
                                  【Quantara DaaS / MCP Feed 商业架构体系】

      [ 客户端与智能体接入生态 (Clients) ]
      ┌─────────────────────────┐  ┌─────────────────────────┐  ┌─────────────────────────┐
      │  Claude Desktop / Code  │  │   Cursor / Windsurf IDE │  │  Dify / FastGPT 知识库  │
      └────────────┬────────────┘  └────────────┬────────────┘  └────────────┬────────────┘
                   │                            │                            │
                   └────────────────────────────┼────────────────────────────┘
                                                │ (Streamable HTTP / SSE / JSON-RPC)
                                                ▼
      [ DaaS 智能网关与安全中枢 (Gateway & Auth Guard) ]
      ┌──────────────────────────────────────────────────────────────────────────────────┐
      │  1. API Key 鉴权：Authorization: Bearer qtr_live_... (SHA-256 哈希防泄露)        │
      │  2. 租户等级识别：Free (试用) | Developer (¥99/月) | Team (¥4,999) | Enterprise  │
      │  3. 阶梯流控引擎：滑动窗口 QPM 限制 (5 ~ 1,000 QPM) + 每日配额原子计数           │
      │  4. 审计与账单：调用耗时、客户端指纹、Tool 消费分布异步写入审计表               │
      └─────────────────────────────────┬────────────────────────────────────────────────┘
                                        │
      [ MCP Tools 工具路由与数据分权 (Tools & Access Tiers) ]
      ┌─────────────────────────────────┴────────────────────────────────────────────────┐
      │  【公共基础工具 (Public Free Tier)】                                             │
      │  · quantara_get_latest (资讯速览，支持 source/分类) · quantara_search (关键词与信源检索)    │
      │  · quantara_list_sources (权威信源目录查询与统计) · quantara_get_hot_topics (热点排行)      │
      │  · quantara_get_story (时间线脉络)               · quantara_get_daily (公开日报精选)        │
      ├──────────────────────────────────────────────────────────────────────────────────┤
      │  【高阶商业专属工具 (Commercial / PRO Exclusive Tier)】                          │
      │  ⭐ quantara_get_pro_insight       -> PRO 独家内参全文、决策框架与架构实测         │
      │  ⭐ quantara_query_benchmark_matrix -> 权威模型与硬件 TPS/TTFT/精度评测跑分矩阵    │
      │  ⭐ quantara_get_expert_interview   -> 顶尖架构师/主理人独家闭门访谈全文实录       │
      │  ⭐ quantara_search_radar_signals   -> 技术雷达异动监测 (突破性论文/高星开源突发)  │
      └─────────────────────────────────┬────────────────────────────────────────────────┘
                                        │
      [ 开发者体验与商业化闭环 (Developer Experience & Commercialization) ]
      ┌─────────────────────────────────┴────────────────────────────────────────────────┐
      │  · 前台开发者控制台 (/developer): Key 自助管理、实时配额看板、一键配置生成、Playground │
      │  · 后台 DaaS 运营中枢 (/admin/daas): 企业 Key 发放、配额调优、调用热力分析       │
      │  · 商业定价与采购矩阵: 媒体手册 (/sponsor) 与会员页 (/pro) 专属企业订购引导       │
      └──────────────────────────────────────────────────────────────────────────────────┘
```

---

## 三、 数据模型与数据库设计 (Database Schema: Migration 0047)

### 迁移脚本：`0047_daas_and_mcp_subscriptions.sql`

```sql
-- Migration 0047: DaaS & MCP Feed Commercial Key Management, Quota Metering & Auditing

-- 1. DaaS API 凭据档案表 (API Keys Directory)
CREATE TABLE IF NOT EXISTS daas_api_keys (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT REFERENCES users(id) ON DELETE SET NULL, -- 绑定的前台用户（企业对接人或个人开发者）
  client_name VARCHAR(128) NOT NULL,                     -- 客户端/企业名称（如 "Anthropic Agent", "某智能量化团队"）
  key_prefix VARCHAR(16) NOT NULL,                       -- 密钥公开前缀（如 "qtr_live_a1b2", 供前台安全展示）
  hashed_key VARCHAR(64) NOT NULL UNIQUE,                -- SHA-256 哈希密文（绝不存明文）
  plan_tier VARCHAR(32) NOT NULL DEFAULT 'developer',    -- 'free' | 'developer' | 'team' | 'enterprise'
  status VARCHAR(32) NOT NULL DEFAULT 'active',          -- 'active' | 'revoked' | 'suspended' | 'expired'
  rate_limit_per_min INT NOT NULL DEFAULT 60,            -- 每分钟速率上限 (QPM)
  daily_quota INT NOT NULL DEFAULT 5000,                 -- 每日调用总配额 (次/日)
  total_calls BIGINT NOT NULL DEFAULT 0,                 -- 历史累计调用次数
  last_used_at TIMESTAMPTZ,                              -- 最近一次调用时间
  expires_at TIMESTAMPTZ,                                -- 有效期截止时间 (NULL 表示永久或跟随企业合同)
  allowed_ips TEXT[],                                    -- 允许的 IP 白名单 (企业版专属，为空表示不限制)
  notes TEXT,                                            -- 商务备注/合同编号
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_daas_api_keys_prefix ON daas_api_keys(key_prefix);
CREATE INDEX IF NOT EXISTS idx_daas_api_keys_status ON daas_api_keys(status);
CREATE INDEX IF NOT EXISTS idx_daas_api_keys_user_id ON daas_api_keys(user_id);

-- 2. 每日调用配额与用量原子统计表 (Daily Usage Metering)
CREATE TABLE IF NOT EXISTS daas_usage_daily (
  id BIGSERIAL PRIMARY KEY,
  key_id BIGINT NOT NULL REFERENCES daas_api_keys(id) ON DELETE CASCADE,
  usage_date DATE NOT NULL,                              -- 统计日期 (YYYY-MM-DD)
  call_count INT NOT NULL DEFAULT 0,                     -- 当日成功调用次数
  error_count INT NOT NULL DEFAULT 0,                    -- 当日异常/限流拦截次数
  tool_breakdown JSONB NOT NULL DEFAULT '{}'::jsonb,     -- 按 Tool 名称分布统计: {"aihot_get_pro_insight": 120, ...}
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_daas_usage_key_date UNIQUE (key_id, usage_date)
);

CREATE INDEX IF NOT EXISTS idx_daas_usage_daily_date ON daas_usage_daily(usage_date);

-- 3. API 调用审计与性能日志表 (Audit & Observability Logs)
-- 企业级客户对数据请求合规与延迟有高要求，按保留期滚动清理
CREATE TABLE IF NOT EXISTS daas_audit_logs (
  id BIGSERIAL PRIMARY KEY,
  key_id BIGINT REFERENCES daas_api_keys(id) ON DELETE SET NULL,
  tool_name VARCHAR(64) NOT NULL,                        -- 调用的 Tool 或 API 路由
  status VARCHAR(16) NOT NULL,                           -- 'ok' | 'unauthorized' | 'rate_limited' | 'error'
  duration_ms INT NOT NULL DEFAULT 0,                    -- 耗时 (毫秒)
  client_ip_hash VARCHAR(64),                            -- 脱敏的客户端 IP 哈希
  user_agent VARCHAR(256),                               -- 客户端标识 (Claude, Cursor, Python sdk)
  error_code VARCHAR(32),                                -- 错误码 (如 "quota_exceeded", "forbidden_tool")
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_daas_audit_key_created ON daas_audit_logs(key_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_daas_audit_created ON daas_audit_logs(created_at DESC);
```

---

## 四、 鉴权机制与速率限制规范 (Auth & Rate Limiting Engine)

### 1. 凭据规范 (Key Format & Storage)
- **密钥生成格式**：`qtr_live_${16位加密随机16进制字符}`（如 `qtr_live_a1b2c3d4e5f678901234567890abcdef`）；
- **前缀留存**：系统截取前 12 字符（如 `qtr_live_a1b2`）存储于 `key_prefix` 作为辨识码；
- **哈希安全存储**：对整个密钥执行 `crypto.createHash('sha256').update(rawKey).digest('hex')`，仅存哈希值；
- **明文生命周期**：用户生成或管理员签发 Key 时，仅在前端弹窗呈现一次，关闭后服务端再无任何明文记录。

### 2. 请求传递与认证顺序 (Authentication Pipeline)
客户端在调用 `/api/mcp` 或 REST DaaS 时，支持以下方式传递 Key：
1. **HTTP Authorization Header（首选）**：
   ```http
   Authorization: Bearer qtr_live_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
   ```
2. **URL Query Parameter（适合无法自定义 Header 的 Webhook / 简单 MCP 客户端）**：
   ```http
   GET/POST /api/mcp?api_key=qtr_live_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
   ```
3. **未传 Key（匿名访问）**：
   - 自动赋予 `free` 体验身份；
   - 共享全局匿名流控（5 QPM / 50 次每日）；
   - 仅允许访问 5 个公共基础工具。若调用商业专属工具，返回 `401 / 403` 结构化引导信息。

### 3. 限流与配额规则矩阵 (Quota & Rate Limit Matrix)

| 套餐方案 (Plan) | 刊例价格 | 速率限制 (QPM) | 每日配额上限 | 专属工具解锁 | SLA 保障 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Free (公测体验)** | 0 元 | 5 QPM | 50 次 / 日 | 仅限 5 项公共基础工具 | 尽力而为 (Best Effort) |
| **Developer (个人专业版)** | ¥99/月 (¥999/年) | 60 QPM | 5,000 次 / 日 | 解锁 PRO 内参、技术雷达异动 | 99.0% |
| **Team (企业团队版)** | ¥4,999 / 年 | 300 QPM | 50,000 次 / 日 | 全量解锁（内参 + Benchmark + 访谈） | 99.5% + 邮件支持 |
| **Enterprise (企业旗舰版)** | ¥19,999 / 年起 | 1,000 QPM | 无硬顶限制 | 全量解锁 + 专属私有子域节点 + 定制 Feed | 99.9% + 架构师群支持 |

### 4. 优雅降级与升单提示 (Graceful Upgrade Responses)
当用户未授权或配额超限时，MCP 响应绝不粗暴抛出网络 500，而是返回合规且具有转化引导的 JSON-RPC 内容：
```json
{
  "content": [
    {
      "type": "text",
      "text": "【权限受限】调用 aihot_get_pro_insight 需要 Quantara 商业版 API Key 授权。\n当前状态：未提供有效凭据或今日免费额度已耗尽。\n\n获取专属 Key 与额度：\n👉 个人开发者版 (¥99/月)：访问 https://quantara.com/developer 自助开通\n👉 企业私有节点与数据 Feed：商务咨询 https://quantara.com/sponsor"
    }
  ],
  "structuredContent": {
    "error": {
      "code": "plan_upgrade_required",
      "upgradeUrl": "https://quantara.com/developer",
      "planTier": "developer"
    }
  },
  "isError": true
}
```

---

## 五、 MCP Tools 工具契约与参数规范 (MCP Tools Specification)

### 1. 公共基础工具集 (Public Tools - 免费开放)

#### 1.1 `quantara_get_latest`：实时前沿资讯速览与精确信源获取
- **定位**：调取最新前沿技术动态，支持按行业分类（Category）与精确信源（Source）过滤。
- **参数 Schema**：
  ```json
  {
    "category": "可选，字符串。分类 slug（如 'ai', 'infra', 'research', 'fintech' 等）",
    "source": "可选，字符串。精确信源标识。支持信源全名（如 'Hugging Face Daily Papers'）、信源 ID（如 'json-hf-daily-papers'）、或者机构/平台别名（如 'openai', 'anthropic', 'arxiv', 'deepseek' 等）",
    "limit": "可选，整数。返回条数限制，1-50，默认 10",
    "mode": "可选，'selected' | 'all'。默认 'selected'。注：若指定了具体 source 且 selected 模式为空，后端会自动降级至 all 模式检索该源已公开文章"
  }
  ```
- **典型 Agent Prompt 示例**：
  > “调取 Hugging Face Daily Papers 今天的最新前沿论文”  
  > “帮我看看 OpenAI 官方博客最新更新了什么技术内容”

#### 1.2 `quantara_list_sources`：权威技术信源目录检索与状态发现
- **定位**：供 Agent 或开发者实时检索平台已收录并激活的技术信源、博客、论文库及投研频道，查询信源 ID 与活跃收录指标。
- **参数 Schema**：
  ```json
  {
    "q": "可选，字符串。按信源 ID、名称、所属机构进行中英文关键词搜索（如 'huggingface', 'openai', 'arxiv', 'blog'）",
    "category": "可选，字符串。按分类过滤（如 'ai', 'infra', 'research'）",
    "limit": "可选，整数。返回信源数量上限，1-50，默认 20"
  }
  ```
- **返回数据**：信源唯一 ID、标准展示名称、所属母体机构、标签（Tags）、对应分类提示、已收录文章数、最新更新时间。

#### 1.3 `quantara_search`：高信噪比技术关键词搜索
- **定位**：针对技术概念、开源框架或企业动态进行全文精确检索，支持按 source 联合过滤。
- **参数 Schema**：
  ```json
  {
    "query": "必填，字符串。检索关键词（如 'vLLM', 'DeepSeek-V3', 'Speculative Decoding'）",
    "source": "可选，字符串。限定信源或机构别名",
    "category": "可选，字符串。限定分类 slug",
    "limit": "可选，整数。返回条数上限，1-30，默认 10"
  }
  ```

#### 1.4 `quantara_get_hot_topics`：爆发中技术热点与聚合事件
- **定位**：调取全网跨源聚类后的热门技术议题与突发事件。
- **参数**：`limit` (可选，1-20，默认 5)。

#### 1.5 `quantara_get_story`：技术热点深度时间线脉络
- **定位**：根据事件唯一标识 `topic_id`，调取该技术热点的完整演进脉络与关联报道。
- **参数**：`topic_id` (必填)。

#### 1.6 `quantara_get_daily`：晨间技术简报精选
- **定位**：调取每日早报结构化要闻速览。
- **参数**：`date` (可选，'YYYY-MM-DD'，省略时为最新一期)。

---

### 2. 商业级专属工具集 (Commercial Tier - 需 API Key 授权)

系统针对付费开发者与企业订阅用户，提供 4 个高阶商业工具（前缀标准为 `quantara_`，向后兼容 `aihot_`）：

#### 2.1 `quantara_get_pro_insight`：PRO 独家内参全文与技术架构研判
- **定位**：面向 AI 技术架构师与选型决策者，调取 Quantara PRO 独家内参全文，包含技术决策矩阵与实战避坑指南；
- **参数 Schema**：
  ```json
  {
    "issue_no": "可选，整数。指定期刊期数（如 42）。省略时返回最新一期 PRO 内参",
    "format": "可选，'markdown' | 'summary'。默认 'markdown'，包含完整架构剖析"
  }
  ```
- **返回数据包含**：期号、发布日期、核心议题、深度拆解正文（Markdown）、架构选型建议与风险提示。

### 2. `aihot_query_benchmark_matrix`：大模型与基础软硬件评测矩阵
- **定位**：面向技术团队与算力采购决策者，查询权威基准压测最新跑分、吞吐 TPS、首字延迟 TTFT 及性价比排行榜；
- **参数 Schema**：
  ```json
  {
    "category": "可选，'llm' | 'inference_engine' | 'embedding' | 'multimodal'。默认 'llm'",
    "min_score": "可选，浮点数。最低分数阈值",
    "limit": "可选，1-30，默认 10"
  }
  ```
- **返回数据包含**：模型/框架名称、测试环境规格、TPS、TTFT、性价比综合得分、最新评测跑分报告链接。

### 3. `aihot_get_expert_interview`：技术主理人/架构师独家闭门访谈实录
- **定位**：面向高端技术团队与行业分析师，调取一线顶尖团队闭门访谈的独家文字实录与底层决策心法；
- **参数 Schema**：
  ```json
  {
    "slug": "可选，访谈标识符。省略时返回最新 3 篇独家专访摘要列表",
    "include_transcript": "可选，布尔值，默认 true。是否包含完整问答实录"
  }
  ```
- **返回数据包含**：嘉宾姓名与职衔、公司定位、专访议题、核心认知精华、完整逐字稿实录。

### 4. `aihot_search_radar_signals`：早期技术雷达异动监测
- **定位**：面向量化技术投研与开源黑客，监测 GitHub 爆发性飙升仓库、arXiv 突破性论文以及重要基础设施的重大版本变更；
- **参数 Schema**：
  ```json
  {
    "window": "可选，'24h' | '7d' | '30d'。默认 '7d'",
    "signal_type": "可选，'github_burst' | 'paper_breakthrough' | 'infra_release' | 'all'。默认 'all'",
    "limit": "可选，1-20，默认 10"
  }
  ```
- **返回数据包含**：信号类型、来源库/论文、异动指标（Star 飙升倍数、Citation 突增）、核心突破点与工程价值解读。

---

## 六、 开发者中心与管理后台功能规范 (Portal & UI Specifications)

### 1. 前台开发者工作台 (`/developer`)
页面分为 4 个主要模块：
1. **凭据管理中心 (API Keys Manager)**：
   - 当前拥有的 API Key 列表（脱敏显示前缀 `qtr_live_a1b2...`）；
   - 一键「创建新 Key」按钮，生成弹窗强制提示“此密钥仅显示一次，请妥善保管”，提供一键复制；
   - 吊销 (Revoke) 与重置功能；
2. **实时配额与用量看板 (Quota & Usage Gauge)**：
   - 环形/条形进度条：今日已用额度 / 每日上限；
   - 速率指标：当前生效的 QPM 上限；
   - 当前订阅 Plan 标签与到期倒计时，附一键升级/续费按钮；
3. **一键客户端配置生成器 (One-Click Config Generator)**：
   - 选项卡：`Claude Desktop` | `Cursor` | `Windsurf` | `Dify` | `Python SDK`；
   - 自动带入用户的当前有效 Key，动态生成配置文件，提供“一键复制代码”；
4. **在线交互式调试器 (Interactive MCP Playground)**：
   - 免终端配置，直接在网页端下拉选择已解锁的 Tool，填写测试参数；
   - 点击“执行请求”，下方右侧分栏即时渲染返回的 Markdown 预览与 JSON-RPC 原始数据报文。

### 2. 媒体手册与商业定价集成 (`/sponsor` & `/pro`)
1. **媒体手册 `/sponsor` 专区扩展**：
   - 新增「四、企业级数据与智能体服务 (DaaS / MCP Feed)」卡片；
   - 清晰列出团队版 ¥4,999/年 与企业旗舰版 ¥19,999/年的规格对比；
   - 放置「咨询企业专属私有节点」直达表单/二维码。
2. **PRO 会员页 `/pro` 权益整合**：
   - 在个人 PRO 会员权益中明确标注包含“赠送个人开发者 MCP API Key（每日 5,000 次调用）”，增强个人会员的客单价心智与性价比说服力。

### 3. 管理后台 DaaS 监控与运营中心 (`/admin/daas`)
1. **租户凭据列表**：按企业名、Key 前缀、Plan 等级、状态多维筛选，支持一键封禁与调优配额；
2. **手动发卡弹窗**：支持管理员为大客户手动签发专属 Key（设置企业名称、指定 QPM、自定义每日配额、绑定到期时间）；
3. **全站 API 吞吐与热度看板**：展示今日总调用量、活跃客户端分布、各 Tool 调用热度排行、错误率监控。

---

## 七、 实施里程碑与验收标准 (Implementation Milestones & Verification)

```mermaid
flowchart TD
    M1["阶段一：数据库迁移与模型层<br/>· Migration 0047<br/>· API Key 哈希存储<br/>· 每日配额与审计表"]
    M2["阶段二：鉴权中间件与限流引擎<br/>· Bearer Token 校验<br/>· 滑动窗口限流<br/>· 优雅错误引导"]
    M3["阶段三：MCP 商业级高阶 Tools<br/>· aihot_get_pro_insight<br/>· aihot_query_benchmark_matrix<br/>· aihot_get_expert_interview<br/>· aihot_search_radar_signals"]
    M4["阶段四：前台开发者中心与配置生成<br/>· /developer 工作台<br/>· Claude Desktop 一键配置<br/>· 在线 Playground"]
    M5["阶段五：后台管理与定价手册<br/>· /admin/daas 企业管控<br/>· /sponsor DaaS 刊例集成<br/>· 自动化测试套件验收"]

    M1 --> M2 --> M3 --> M4 --> M5
```

### 验收测试清单 (Acceptance Checklist)
1. **鉴权与安全验证**：
   - [ ] 匿名调用公共工具正常放行；
   - [ ] 匿名或无效 Key 调用高阶工具（如 `get_pro_insight`）拦截并返回规范引导响应；
   - [ ] 正确的 Bearer Key 校验成功，记录最后活跃时间；
2. **配额与限流验证**：
   - [ ] 频繁高并发调用触发 QPM 保护并返回 `rate_limited`；
   - [ ] 达到日配额时阻止调用并返回 `quota_exceeded`，`daas_usage_daily` 正确原子累计；
3. **MCP Tools 功能验证**：
   - [ ] `aihot_get_pro_insight` 成功调取最新内参结构化数据；
   - [ ] `aihot_query_benchmark_matrix` 成功返回基准评测数据；
   - [ ] `aihot_get_expert_interview` 成功返回访谈内容；
   - [ ] `aihot_search_radar_signals` 成功返回异动信号；
4. **前端体验验证**：
   - [ ] `/developer` 页面流畅创建 Key，生成弹窗正确单次展示完整密钥；
   - [ ] Claude Desktop 配置与 Cursor 配置一键复制无乱码；
   - [ ] 在线 Playground 测试执行各 Tool 正常响应并渲染。
