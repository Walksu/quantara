# Quantara 特工中枢控制网关与无头运维架构规范 (Agentic Control Gateway & Headless Ops Spec)

> **版本**：v1.0.0  
> **面向受众**：Quantara 核心开发团队、AI 外部特工开发者（Grok Bot、OpenAI Codex、Cursor、Claude Desktop）  
> **状态**：Ready for Implementation  

---

## 1. 架构愿景与问题定义 (Executive Summary)

### 1.1 核心痛点与需求背景
Quantara 现有的管理系统主要服务于人类管理员在 Web 浏览器后台（`/admin/*`）的人工交互，强依赖浏览器端 **Session Cookie 与 CSRF Token（`x-csrf-token`）**。
然而，在由外部智能体（例如 **xAI Grok Bot、OpenAI Codex、Cursor、Claude Desktop、飞书/Telegram 运营特工、CI/CD 自动化流水线**）协同参与的次世代智库运维中，人类不可能每次都打开网页去录入信源、发布白皮书或修正快讯。

我们亟需一套专门面向 **机器与特工（Agent-Ready & Machine-Callable）** 的**无头控制网关（Agentic Control Gateway）**，满足以下核心诉求：
1. **零 Cookie / 零 CSRF 摩擦**：采用工业标准 `Authorization: Bearer <CONTROL_API_KEY>` 签名鉴权；
2. **多协议双轨接入**：
   - **Track A (RESTful & OpenAPI 3.0)**：面向 Grok Bot、Custom GPT Actions、Python / Node 脚本与 Webhook；
   - **Track B (Model Context Protocol - MCP)**：面向 Codex、Cursor、Claude 等支持 MCP 的原生 AI 编程与工作流客户端；
3. **覆盖四大核心资产**：
   - **信息源（Sources）**：探测、新增、即时触发抓取、健康度监控、拉黑停用；
   - **深度研报与文章（Library Articles）**：多模态 Markdown 草稿录入、内容修改、一键发布、下架撤回；
   - **白皮书与出版物电子书（E-Books / Whitepapers）**：分卷章节增改、阅读时长统计、EPUB 3.0 编译验证；
   - **即时资讯与事实流（News & Stories）**：紧急插播快讯、前台可见性切换、重复事件合并、AI 清洗流水线重跑；
4. **特工级安全与防呆屏障**：
   - **幂等性保障（Idempotency Key）**：防止 Bot 在网络抖动重试时重复发布或重复创建；
   - **破坏性操作演练（Dry-Run）**：敏感操作（删除、批量下架）支持试运行并评估影响范围；
   - **全量特工审计追踪（Audit Trail）**：毫秒级记录调用者、Prompt 意图或 Token ID、参数 Diff、执行耗时与状态。

---

## 2. 总体架构拓扑 (Architecture Topology)

```mermaid
flowchart TD
    subgraph Clients["外部控制端 (Controllers)"]
        Grok["xAI Grok Bot<br/>(Webhook / Tool-Use)"]
        Codex["OpenAI Codex / Cursor<br/>(MCP Client / IDE)"]
        Scripts["自动化脚本 / CI-CD<br/>(cURL / Python SDK)"]
    end

    subgraph Gateway["特工控制网关 (Agentic Control Gateway)"]
        AuthFilter["Bearer Token 鉴权 & 角色权限 (RBAC)"]
        Idempotency["幂等性校验器 (Idempotency Guard)"]
        AuditLogger["特工审计记录器 (Audit Logger)"]
        DryRunChecker["高危动作预演检查器 (Dry-Run Evaluator)"]
    end

    subgraph Protocols["双轨协议层 (Protocol Adaptors)"]
        RestAPI["RESTful API (/api/control/v1/*)<br/>+ OpenAPI 3.0 JSON"]
        McpServer["Admin MCP Server (/api/mcp/admin)<br/>Model Context Protocol Tools"]
    end

    subgraph Domains["核心领域业务层 (Quantara Domain Engines)"]
        D_Sources["信息源巡检与抓取引擎<br/>(Sources & Scrapers)"]
        D_Articles["深度研报与多模态引擎<br/>(Library & Articles)"]
        D_EBooks["多卷章节与 EPUB 生成器<br/>(EBooks & EPUB 3.0)"]
        D_News["即时资讯与事件聚合流<br/>(News & Story Pipeline)"]
    end

    subgraph Storage["持久化与状态 (Persistence)"]
        DB[(PostgreSQL)]
        AuditTable[("control_audit_logs")]
        KeyTable[("control_api_keys")]
    end

    Clients --> Protocols
    Protocols --> Gateway
    Gateway --> Domains
    Domains --> Storage
    Gateway -.写入流水.-> AuditTable
    Gateway -.校验凭据.-> KeyTable
```

---

## 3. 安全体系与鉴权模型 (Security & Auth Model)

### 3.1 凭据结构与作用域 (Token Scopes)
系统支持通过环境变量预设静态主令牌（用于自建内部 Bot），同时也支持数据库动态签发多级 Token：
- **静态环境变量 Token**：`QUANTARA_CONTROL_TOKEN`（默认拥有 `admin:full` 权限，适合开发者单机脚本或内部专用 Bot）；
- **动态 Token 结构（`control_api_keys` 表）**：
  - `id`: `key_cuid2...`
  - `name`: 密钥标签（如 `"Grok Telegram Dispatcher"`, `"Codex Workstation 01"`）
  - `key_hash`: SHA-256 加盐哈希
  - `key_prefix`: 前缀明文（如 `qnt_ctrl_` + 8 位用于识别）
  - `scopes`: 权限数组，支持细粒度控制：
    - `sources:read`, `sources:write`
    - `articles:read`, `articles:write`, `articles:publish`
    - `ebooks:read`, `ebooks:write`, `ebooks:compile`
    - `news:read`, `news:write`, `news:admin`
    - `admin:full`
  - `ip_whitelist`: CIDR 数组（可选限制 Bot 来源 IP）
  - `rate_limit_per_min`: 频控上限（默认 120 次/分）

### 3.2 幂等性协议 (Idempotency Protocol)
Bot 发起的写操作（`POST`, `PUT`, `DELETE`）支持携带请求头：
```http
Idempotency-Key: 550e8400-e29b-41d4-a716-446655440000
```
- 控制网关记录每一个 Key 的执行状态与返回快照，TTL 为 24 小时；
- 若检测到相同 Key 在短时间内重复到达：
  - 若上次执行已完成，直接返回上次生成的缓存结果，不重复执行入库；
  - 若上次正在执行中，返回 HTTP 409 Conflict（`in_flight`）。

### 3.3 审计日志（Audit Trail）
每一次调用无论成功或失败，均异步存入 `control_audit_logs` 表：
- `actor_type`: `"grok_bot"` | `"codex"` | `"script"` | `"system"`
- `actor_name`: Token 名称
- `method` / `path` / `tool_name`: HTTP 方法或 MCP 工具名
- `params`: 请求参数脱敏快照
- `status`: HTTP 状态码或 ok/error
- `duration_ms`: 执行耗时
- `diff`: 核心状态变更摘要（如发布前后的 status）

---

## 4. RESTful API 契约设计 (RESTful API Specification)

所有 REST API 位于根路径 `/api/control/v1/*`，必须携带：
```http
Authorization: Bearer <TOKEN>
Content-Type: application/json
```

### 4.1 信息源管控模块 (Sources)

#### `GET /api/control/v1/sources`
- **说明**：检索当前监控的所有信息源及健康度指标。
- **查询参数**：
  - `q` (string): 关键词检索（支持名字、URL）
  - `health` (string): `healthy` | `failing` | `stale`
  - `enabled` (boolean): 是否启用
  - `limit` (number): 默认 50，最大 200
  - `page` (number): 默认 1
- **响应示例**：
  ```json
  {
    "total": 38,
    "page": 1,
    "items": [
      {
        "id": "src_arxiv_cs_cl",
        "name": "ArXiv CS.CL Daily Papers",
        "url": "http://export.arxiv.org/rss/cs.CL",
        "kind": "rss",
        "category": "academic",
        "enabled": true,
        "health": "healthy",
        "lastFetchedAt": "2026-10-14T06:30:00.000Z",
        "consecutiveErrors": 0
      }
    ]
  }
  ```

#### `POST /api/control/v1/sources`
- **说明**：添加新的信息源。
- **请求体**：
  ```json
  {
    "name": "vLLM Project Releases",
    "url": "https://github.com/vllm-project/vllm/releases.atom",
    "kind": "rss",
    "category": "infrastructure",
    "cronExpression": "*/30 * * * *",
    "enabled": true,
    "weight": 1.2
  }
  ```
- **响应**：HTTP 201 Created，返回新生成的信源完整信息。

#### `POST /api/control/v1/sources/:id/fetch`
- **说明**：向系统下发“即时抓取”指令，立即触发采集与候选信号分析。
- **响应**：
  ```json
  {
    "sourceId": "src_arxiv_cs_cl",
    "status": "triggered",
    "fetchedCount": 12,
    "newCandidates": 3
  }
  ```

#### `PATCH /api/control/v1/sources/:id`
- **说明**：更新信源参数（权重、停用/启用、分类）。

#### `DELETE /api/control/v1/sources/:id`
- **说明**：删除或拉黑信源。支持 `?hard=true` 物理删除或默认软停用。

---

### 4.2 深度研报与文章模块 (Library Articles)

#### `GET /api/control/v1/articles`
- **说明**：列出文章，支持按状态过滤。
- **查询参数**：
  - `status`: `draft` | `published` | `withdrawn`
  - `query`: 标题/摘要关键词模糊检索
  - `limit`: 默认 20

#### `POST /api/control/v1/articles`
- **说明**：创建新文章或研报草稿（支持原生带有 Showcase/Carousel 的 Markdown）。
- **请求体**：
  ```json
  {
    "slug": "flash-attention-v4-deep-dive",
    "title": "FlashAttention-4 算子解构与极佳显存调度实录",
    "summary": "深入剖析英伟达 Blackwell 架构下的全新异步 TMA 机制与微块融合策略。",
    "author": "Quantara 架构委员会 & Grok Scout",
    "markdown": "# FlashAttention-4 算子解构\n\n正文详细推导...",
    "sentinelRepoUrl": "https://github.com/Dao-AILab/flash-attention",
    "tags": ["Inference", "CUDA", "Kernel"]
  }
  ```

#### `PUT /api/control/v1/articles/:id`
- **说明**：全量更新文章 Markdown、标题、摘要或关联巡检仓库。

#### `POST /api/control/v1/articles/:id/publish`
- **说明**：将草稿正式发布为线上前台文章，自动生成 HTML、提取目录、通知订阅者。
- **请求体**：
  ```json
  {
    "notifyFeishu": true,
    "notifyEmailSubscribers": true,
    "reason": "通过 Grok Bot 自动审核并排版完成"
  }
  ```

#### `POST /api/control/v1/articles/:id/withdraw`
- **说明**：紧急下架撤回已发布文章（前台立即隐藏并返回 404，历史记录归档于管理后台）。
- **请求体**：
  ```json
  {
    "reason": "实验复现数据存在口径偏差，技术委员会决定下架重审"
  }
  ```

#### `DELETE /api/control/v1/articles/:id`
- **说明**：物理删除草稿状态的文章。如果文章已发布，必须先执行 `withdraw` 才能删除（防呆安全保障）。

---

### 4.3 白皮书与多章节电子书模块 (E-Books & Whitepapers)

#### `GET /api/control/v1/ebooks/:slug/manifest`
- **说明**：获取整部白皮书的卷目结构、所有章节与字数/阅读耗时统计。

#### `POST /api/control/v1/ebooks/:slug/chapters`
- **说明**：幂等增添或更新特定章节。如果 `(book_id, chapter_index)` 已存在，则自动就地更新正文与 HTML，无需人工查找 Chapter ID。
- **请求体**：
  ```json
  {
    "volumeTitle": "第一卷：底层计算拓扑",
    "chapterIndex": 1,
    "title": "第 1 章：微内核设计与虚实页映射",
    "summary": "解析 PagedAttention 显存物理页面映射拓扑与数学证明",
    "markdown": "# 第 1 章\n\n正文内容，公式：$$\\text{Loss} \\le 0.01$$"
  }
  ```

#### `POST /api/control/v1/ebooks/:slug/compile-epub`
- **说明**：预编译全书为标准 EPUB 3.0，校验所有 XHTML 标签自闭合与 CSS 规范，返回编译状态、二进制字节数与 MD5 校验和。
- **响应**：
  ```json
  {
    "slug": "agentic-inference-kernel-2026",
    "status": "valid",
    "epubSizeBytes": 18230,
    "totalChapters": 4,
    "downloadUrl": "/api/site/library/agentic-inference-kernel-2026/epub",
    "hashSha256": "8f3ab...4c1"
  }
  ```

#### `DELETE /api/control/v1/ebooks/:slug/chapters/:chapterId`
- **说明**：移除指定章节。

---

### 4.4 信息资讯与事实流模块 (News Items & Stories)

#### `GET /api/control/v1/news`
- **说明**：全文检索全站实时快讯条目、事实卡片与聚合故事。

#### `POST /api/control/v1/news`
- **说明**：外部 Bot 监测到行业重大突发事件时，直接向系统插播一条快讯，并可指定直接置顶于前台滚动热搜（Hot Strip）。
- **请求体**：
  ```json
  {
    "title": "xAI 突发开源 Grok-3 推理微内核代码库",
    "summary": "包含全套 FP4 矩阵乘法 CUTLASS 算子与流水线重叠调度实现，实测 H100 吞吐提升 35%。",
    "sourceUrl": "https://github.com/xai-org/grok-3-kernel",
    "category": "infrastructure",
    "pinToHot": true,
    "tags": ["Grok", "OpenSource"]
  }
  ```

#### `POST /api/control/v1/news/:id/visibility`
- **说明**：切换资讯可见性（`{ "visible": false, "reason": "官方已辟谣" }`）。

#### `POST /api/control/v1/news/merge-stories`
- **说明**：将两条发展重合的碎片化资讯聚合为同一个主线事件追踪 Story。
- **请求体**：
  ```json
  {
    "fromStoryId": 1042,
    "intoStoryId": 1039,
    "reason": "后续报道确认为同一次芯片流片事件"
  }
  ```

#### `POST /api/control/v1/news/:id/rerun`
- **说明**：命令 AI 后台工作流重跑清洗流水线（`"step": "extract" | "analyze" | "group"`）。

---

## 5. OpenAPI 3.0 规范自动生成 (`/api/control/v1/openapi.json`)

系统在启动时自动组装一份符合 OpenAPI 3.0 规范的 JSON 文档。
- **使用场景**：
  - **Grok Bot / xAI Actions**：直接在 Grok 控制台导入该 URL，即可让 Grok Bot 原生获得操作 Quantara 的全套 Tool-Use 能力；
  - **OpenAI Custom GPTs**：在 Action 页面粘贴该规范，设置 Bearer 鉴权，即可打造专属的“Quantara 智库总编 GPT”；
  - **Dify / FastGPT / Postman**：一键导入全部请求 Schema。

---

## 6. Model Context Protocol (Admin MCP Tools)

针对 **OpenAI Codex、Cursor、Claude Desktop**，我们在 `/api/mcp` 的基础上暴露专门的特权工具集，工具名称与职责如下：

| MCP 工具名称 | 对应底层业务动作 | 适用特工场景 |
| :--- | :--- | :--- |
| `control_sources_list` | 检索信源与健康度 | 特工巡检信源状态 |
| `control_sources_create` | 新增信源 | “帮我把这个 GitHub Repo 加到监控源” |
| `control_sources_fetch` | 立即触发采集 | “立刻爬取 ArXiv 最新的论文” |
| `control_articles_list` | 文章检索与状态查询 | 查阅当前草稿列表 |
| `control_articles_upsert` | 创建或修改 Markdown 文章 | 编程特工撰写完代码后自动撰写研报 |
| `control_articles_publish` | 发布文章为正式公开状态 | “核对通过，帮我发布这篇研报” |
| `control_articles_withdraw`| 撤回下架文章 | “该文章有错，立即撤回” |
| `control_ebook_manifest` | 获取白皮书章节大纲 | 检查书籍完整度 |
| `control_ebook_upsert_chapter`| 幂等更新白皮书章节 | 特工协同编写特定章节并自动更新 |
| `control_ebook_compile_epub` | 编译并校验 EPUB 电子书 | “检查 EPUB 格式是否合法” |
| `control_news_create` | 录入并置顶紧急快讯 | Grok Bot 抓取到重大新闻直接插播 |
| `control_news_set_visibility`| 隐藏/显示特定资讯条目 | 清理前台错误资讯 |
| `control_news_merge_stories` | 合并衍生事件 Story | 技术演进脉络追踪整理 |

---

## 7. 数据库表设计 (Database Migration: 0065)

```sql
-- Migration 0065: Agentic Control API Keys and Audit Trails

-- 1. Control API Keys
CREATE TABLE IF NOT EXISTS control_api_keys (
  id                  TEXT PRIMARY KEY,
  name                TEXT NOT NULL,
  key_prefix          TEXT NOT NULL,
  key_hash            TEXT NOT NULL UNIQUE,
  scopes              TEXT[] NOT NULL DEFAULT ARRAY['admin:full']::TEXT[],
  ip_whitelist        TEXT[],
  rate_limit_per_min  INTEGER NOT NULL DEFAULT 120,
  is_active           BOOLEAN NOT NULL DEFAULT TRUE,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_used_at        TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_control_api_keys_active_hash
  ON control_api_keys(key_hash) WHERE is_active = TRUE;

-- 2. Audit Trail
CREATE TABLE IF NOT EXISTS control_audit_logs (
  id                  TEXT PRIMARY KEY,
  key_id              TEXT REFERENCES control_api_keys(id) ON DELETE SET NULL,
  actor_name          TEXT NOT NULL,
  action              TEXT NOT NULL, -- e.g. "articles:publish", "sources:create"
  method              TEXT NOT NULL, -- "POST", "PUT", "DELETE", "MCP"
  path                TEXT NOT NULL,
  client_ip           TEXT NOT NULL,
  idempotency_key     TEXT,
  request_payload     JSONB,
  response_status     INTEGER NOT NULL,
  duration_ms         INTEGER NOT NULL,
  error_message       TEXT,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_control_audit_logs_action_time
  ON control_audit_logs(action, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_control_audit_idempotency
  ON control_audit_logs(idempotency_key) WHERE idempotency_key IS NOT NULL;
```

---

## 8. 实施路径与工序拆解 (Implementation Roadmap)

```
[Phase 1: 基础设施与鉴权网关]
  ├─ 1.1 编写并执行迁移脚本 0065_control_api_audit_and_keys.sql
  ├─ 1.2 编写 control-auth.ts 鉴权中间件（支持 Bearer Token、环境变量后备、权限校验、审计记录、幂等性拦截）
  └─ 1.3 编写核心路由骨架 apps/api/src/routes/control.ts

[Phase 2: 四大受控领域端点落地]
  ├─ 2.1 Sources 信息源管控（List / Create / Fetch / Patch / Delete）
  ├─ 2.2 Articles 研报长文管控（List / CreateDraft / Update / Publish / Withdraw / Delete）
  ├─ 2.3 E-Books 白皮书章节管控（GetManifest / UpsertChapter / CompileEpub / DeleteChapter）
  └─ 2.4 News 快讯与事件管控（Search / Create / Visibility / Merge / Rerun）

[Phase 3: 外部特工接入适配]
  ├─ 3.1 动态生成 OpenAPI 3.0 文档端点：GET /api/control/v1/openapi.json
  ├─ 3.2 将管理动作注入 Admin MCP 工具集（/api/mcp）
  └─ 3.3 编写自动化单元测试套件 tests/control-api.test.ts 覆盖全量 CRUD 动作
```

---

## 9. 最佳实践与开发准则 (Engineering Principles)
1. **类型零容忍（Zero TypeScript Drift）**：所有请求与响应体必须由 Zod 或 Contracts 严格声明，全仓 `npm run typecheck` 必须保持 0 错误；
2. **幂等性优先（Idempotency First）**：所有写操作均保证无论 Bot 重试多少次，最终数据库状态完全一致；
3. **敏感操作隔离（Fail-Safe）**：已发布文章的删除必须两阶段确认（先 withdraw 再 delete），避免 Bot 误删已对外公开的技术资料；
4. **透明化调试（Observability）**：所有错误均返回符合 RFC 7807 规范的标准 Problem Details JSON，附带明确的排查提示。
