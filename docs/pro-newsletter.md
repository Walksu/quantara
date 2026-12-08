# PRO 通讯订阅模块设计与实施规范（以飞书为核心）

> **状态**：设计完成，等待评审与后续实施（当前未做代码变更）  
> **核心定位**：高信息密度、主动触达的 AI 行业内参体系  
> **交付通道**：**100% 依托飞书开放生态**（免费群机器人 Webhook + 精美交互卡片），辅以前台往期期刊沉淀  
> **设计原则**：零第三方收费门槛、免繁琐企业资质、卡片视觉引流、网页长久归档

---

## 一、背景与业务定位

### 1.1 现状与诉求
在现有系统导航（`apps/web/app/components/shell/nav.ts`）中，桌面端侧边栏、顶栏以及移动端“更多”中均已保留入口：
- 路径：`/pro`
- 标签：`PRO通讯订阅`
- 目前状态：映射至 `routes/empty.tsx`，仅显示页面标题。

用户对该模块的核心诉求为：
1. **不做复杂的邮箱订阅（免除邮件服务器维护、反垃圾邮件、域名 SPF/DKIM 等成本）**；
2. **以飞书（Feishu）为唯一核心推送渠道**，因为飞书完全免费、无需繁琐审核、排版极佳且代码库中已有底层实现；
3. **保留往期通讯的前台归档与阅读体验**，既能在飞书内瞬间触达，又能将流量带回网站沉淀。

### 1.2 为什么选择飞书？
1. **终身免费**：飞书对个人和团队完全开放群聊自定义机器人能力，没有类似微信公众号的 300 元/年认证费或邮件发信按量收费。
2. **极简接入**：建群后只需添加“自定义机器人”，复制一行 Webhook 地址即可使用，零企业资质审核，零封号风险。
3. **卡片排版极美观**：飞书提供官方支持的**“富文本交互卡片（Interactive Card）”**，具备彩色顶部横幅、Markdown 多级排版、标签徽章、高亮金句，以及原生跳转按钮（如“在 Quantara 查看全文”）。
4. **现有代码高复用**：系统在 `packages/backend/src/notify/feishu.ts` 中已完整封装了飞书 Webhook 交互协议与签名验证逻辑。

---

## 二、端到端业务流程与用户旅程

### 2.1 读者端旅程（Reader Journey）
```mermaid
flowchart TD
    A[读者访问 /pro 页面] --> B{选择订阅方式}
    B -->|个人读者| C[扫码或点击链接加入<br>官方飞书读者内参群]
    B -->|团队/技术负责人| D[填写自己团队飞书群的<br>机器人 Webhook 地址]
    A --> E[浏览往期通讯列表 Archive]
    E --> F[点击进入详情页 /pro/:id 阅读完整图文]
    C --> G[飞书客户端收到新期内参卡片推送]
    D --> G
    G -->|点击卡片中的按钮| F
```

1. **个人读者**：在 `/pro` 页面直接查看“官方飞书内参群”二维码或一键加入链接，入群后即可每周/定期在飞书内接收系统推送的精美卡片。
2. **团队/技术负责人（自建群订阅）**：若用户希望把内参同步到他们自己的技术团队群，可在页面填入其群机器人的 Webhook，系统每次发刊自动抄送一份。
3. **在线阅读**：读者无论是否使用飞书，均可在网页端阅读完整的往期期数，享受精致排版。

---

### 2.2 编辑与管理端旅程（Editorial Journey）
```mermaid
sequenceDiagram
    autonumber
    actor Admin as 管理员 / 编辑
    participant Web as 后台管理界面 (/admin/pro)
    participant API as 后端 API
    participant LLM as 大模型 (Editorial AI)
    participant DB as PostgreSQL
    participant Feishu as 飞书群 Webhook

    Admin->>Web: 进入 PRO 通讯管理，点击【生成本期草稿】
    Web->>API: POST /api/admin/pro/issues/generate
    API->>DB: 查询过去7天高分动态(85+)、最新访谈与精选研报
    API->>LLM: 提示词汇总内参要点与金句提炼
    LLM-->>API: 返回结构化期数初稿
    API-->>Web: 渲染 Markdown 正文与飞书卡片初稿
    Admin->>Web: 在线修改、调优排版
    Web->>Web: 实时预览右侧飞书卡片视觉效果
    Admin->>Web: 点击【发送测试消息】
    Web->>API: POST /api/admin/pro/test-push
    API->>Feishu: 推送卡片至管理员私人群验证
    Admin->>Web: 确认无误，点击【正式发布并推送】
    Web->>API: POST /api/admin/pro/issues/:id/publish
    API->>DB: 更新状态为 published，生成发布时间
    API->>Feishu: 批量异步推送到官方群及所有订阅群
    API-->>Web: 发布成功，前台即刻可见归档
```

---

## 三、飞书富文本交互卡片规范

飞书交互式卡片不仅可以在移动端与桌面端呈现清晰的层次，更是将读者引流回站内的关键载体。

### 3.1 卡片结构拆解
- **顶部横幅（Header）**：
  - 色彩主题：`blue`（专业稳重蓝）或 `turquoise`（Quantara 经典青绿）
  - 标题：`【Quantara PRO 内参】第 01 期 · 本周技术变量与核心认知`
- **导读区（Lead Note）**：
  - 简短 1~2 句话点出本周最具颠覆性的行业变量，过滤掉噪音。
- **正文模块（Elements）**：
  - 📌 **重大突破与模型演进**：提取 2~3 条 85 分以上核心动态要点。
  - 🎙️ **深度访谈与高光观点**：从收录的 YouTube 访谈中提炼 1~2 位嘉宾的核心认知（如 Andrej Karpathy 或 Dwarkesh Patel 对话金句）。
  - 📖 **深度研读推荐**：文章库精选研报导读。
- **操作交互区（Action Buttons）**：
  - 主按钮（Primary，高亮醒目）：`📖 打开网页阅读完整版`（直达 `https://mysite.com/pro/01`）
  - 次按钮（Default）：`🌐 探索 Quantara 官网`

### 3.2 典型卡片 Payload 模板
```json
{
  "header": {
    "title": {
      "tag": "plain_text",
      "content": "【Quantara PRO 内参】第 01 期 · 本周重大演进与深度对话"
    },
    "template": "blue"
  },
  "elements": [
    {
      "tag": "div",
      "text": {
        "tag": "lark_md",
        "content": "**本期导读**：大模型上下文技术迎来全新拐点，Agent 系统的落地边界与安全挑战成为行业最新焦点。本期内参为您梳理过去 7 天最不可错过的技术事实与专家见解。"
      }
    },
    {
      "tag": "hr"
    },
    {
      "tag": "div",
      "text": {
        "tag": "lark_md",
        "content": "### 📌 关键动态与模型演进\n• **OpenAI / Anthropic 最新路线公布**：推理能力进一步向工程落地倾斜。\n• **上下文扩展的真实成本分析**：百万级上下文在工业界的实际延迟与显存吞吐评测。"
      }
    },
    {
      "tag": "div",
      "text": {
        "tag": "lark_md",
        "content": "### 🎙️ 深度访谈精粹\n• **Andrej Karpathy**：*“下一代开发范式不是提示词工程，而是智能体自主纠错闭环。”*\n• **Dwarkesh Patel 对话前沿科学家**：探讨通用人工智能的真实工程墙。"
      }
    },
    {
      "tag": "hr"
    },
    {
      "tag": "action",
      "actions": [
        {
          "tag": "button",
          "text": {
            "tag": "plain_text",
            "content": "📖 打开网页阅读完整版"
          },
          "type": "primary",
          "url": "http://localhost:3000/pro/issue-01"
        },
        {
          "tag": "button",
          "text": {
            "tag": "plain_text",
            "content": "🌐 Quantara 官网"
          },
          "type": "default",
          "url": "http://localhost:3000"
        }
      ]
    }
  ]
}
```

---

## 四、数据库模型与迁移设计

后续实施时对应的数据库迁移文件为 `database/migrations/0041_pro_newsletter.sql`：

```sql
-- Migration 0041: PRO Newsletter Module (Feishu-focused)

-- 1. PRO 通讯期刊表（用于前台归档与后台管理）
CREATE TABLE IF NOT EXISTS pro_issues (
  id                  text PRIMARY KEY,                   -- 唯一标识，如 "issue-001" 或 slug
  issue_no            integer NOT NULL UNIQUE,            -- 期数编号，如 1, 2, 3
  title               text NOT NULL,                      -- 期刊主标题
  summary             text NOT NULL DEFAULT '',           -- 核心导读与摘要
  content_markdown    text NOT NULL DEFAULT '',           -- 完整的 Markdown 图文正文
  feishu_card         jsonb,                              -- 对应的飞书卡片 JSON Payload
  status              text NOT NULL DEFAULT 'draft'       -- 状态：draft（草稿）、scheduled（排期）、published（已发布）
                        CHECK (status IN ('draft', 'scheduled', 'published')),
  cover_url           text,                               -- 封面图（可选）
  metadata            jsonb NOT NULL DEFAULT '{}'::jsonb, -- 包含关联的文章 ID、访谈 ID、精选 ID
  published_at        timestamptz,                        -- 正式发布时间
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS pro_issues_published_idx ON pro_issues (published_at DESC) WHERE status = 'published';
CREATE INDEX IF NOT EXISTS pro_issues_issue_no_idx ON pro_issues (issue_no DESC);

-- 2. 外部团队/用户自主填写的 Webhook 订阅登记表（可选支持）
CREATE TABLE IF NOT EXISTS pro_subscriptions (
  id                  text PRIMARY KEY,                   -- 订阅 ID，如 "sub-xxxxxxxx"
  target_kind         text NOT NULL DEFAULT 'feishu_webhook' CHECK (target_kind IN ('feishu_webhook')),
  webhook_url         text NOT NULL UNIQUE,               -- 飞书群机器人的 Webhook 地址
  name                text NOT NULL DEFAULT '读者飞书群',  -- 订阅者群名称备注
  status              text NOT NULL DEFAULT 'active'      -- 状态：active（正常）、disabled（已停用）、failed（多次投递失败）
                        CHECK (status IN ('active', 'disabled', 'failed')),
  fail_count          integer NOT NULL DEFAULT 0,         -- 连续发送失败计数
  last_delivered_at   timestamptz,                        -- 上次成功投递时间
  last_error          text,                               -- 上次投递错误信息
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS pro_subscriptions_active_idx ON pro_subscriptions (status);

-- 3. 期刊投递日志表（记录每期向各个群的投递结果）
CREATE TABLE IF NOT EXISTS pro_deliveries (
  id                  bigserial PRIMARY KEY,
  issue_id            text NOT NULL REFERENCES pro_issues (id) ON DELETE CASCADE,
  target_url          text NOT NULL,                      -- 投递目标 Webhook
  target_name         text NOT NULL DEFAULT '',           -- 目标群名称
  status              text NOT NULL DEFAULT 'pending'     -- pending, sending, sent, failed
                        CHECK (status IN ('pending', 'sending', 'sent', 'failed')),
  attempts            integer NOT NULL DEFAULT 0,
  response            text,                               -- 飞书接口返回结果
  sent_at             timestamptz,
  created_at          timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS pro_deliveries_issue_idx ON pro_deliveries (issue_id);
```

---

## 五、AI 智能汇编（内参提炼）机制

管理员可以手动编辑内容，也可以一键让大模型为本期内参自动生成高质量初稿。

### 5.1 提示词模板设计 (`industry/prompts/pro-newsletter-digest.md`)
```markdown
# 角色
你是 Quantara 资深行业内参主编。你的读者是 AI 领域的资深技术专家、产品决策者与投资人。

# 任务
基于过去 7 天系统筛选的高分动态（85+）、最新收录的优质专家访谈与长篇研报，为《Quantara PRO 内参》第 {{issueNo}} 期撰写一份结构严谨、去营销化、洞察深刻的周刊初稿。

# 输入数据
- 本周高分精选动态：{{selectedArticlesJson}}
- 本周深度访谈高光：{{interviewsJson}}
- 本周精选长篇研报：{{libraryArticlesJson}}

# 写作要求
1. **导语**：80~120 字，提炼本周技术或商业的最核心主线，拒绝客套空话。
2. **板块一：技术与模型演进 (2~3 条)**：指出最硬核的架构突破、模型更新或评测异动。
3. **板块二：深度对话与认知金句 (1~2 条)**：提炼访谈嘉宾的独到观点，必须保留核心引语。
4. **板块三：必读长文推荐 (1 条)**：提炼一篇精选长文的核心价值与推荐理由。
5. **格式规范**：输出标准 JSON 格式，包含标题、导语、Markdown 正文以及预生成的飞书卡片要素。
```

### 5.2 自动组装飞书卡片
模型返回结构化 JSON 后，后端方法 `buildFeishuCardFromDigest(data)` 自动构建符合飞书规范的卡片结构，并在后台直接呈现给管理员预览。

---

## 六、API 接口契约规范

### 6.1 类型契约 (`packages/contracts/src/pro.ts`)
```typescript
export interface ProIssueSummary {
  id: string;
  issueNo: number;
  title: string;
  summary: string;
  coverUrl?: string | null;
  publishedAt: string;
  readingMinutes: number;
}

export interface ProIssueDetail extends ProIssueSummary {
  contentMarkdown: string;
  feishuCard?: unknown;
  metadata: {
    featuredArticleIds?: string[];
    featuredInterviewIds?: string[];
  };
}

export interface ProSubscribeRequest {
  webhookUrl: string;
  name?: string;
}
```

### 6.2 接口路由清单
#### 读者公开接口（Site API）
- `GET /api/site/pro/issues`：获取往期通讯列表（分页，默认按 `issue_no DESC`）
- `GET /api/site/pro/issues/:id`：获取单期通讯详情（包含 Markdown 正文、阅读时长、关联条目）
- `POST /api/site/pro/subscribe`：外部团队提交飞书 Webhook 订阅（校验合法性后入库）

#### 管理端接口（Admin API）
- `GET /api/admin/pro/issues`：获取所有期数（含草稿）
- `GET /api/admin/pro/issues/:id`：获取编辑详情
- `POST /api/admin/pro/issues`：新建通讯期数
- `PUT /api/admin/pro/issues/:id`：更新通讯内容与飞书卡片 JSON
- `POST /api/admin/pro/generate`：触发大模型汇编生成初稿草稿
- `POST /api/admin/pro/test-push`：向管理员测试群发送单条飞书卡片预览
- `POST /api/admin/pro/issues/:id/publish`：正式发布，同时触发后台队列批量推送到所有群
- `GET /api/admin/pro/subscriptions`：查看自建 Webhook 订阅列表及投递健康度

---

## 七、前端界面与组件设计

风格严格与目前读者站统一（Noto Serif SC 衬线标题、奶油色/纸质底、弱灰分割线、暗色主题兼容）。

### 7.1 读者端主页 (`/pro`)
1. **Hero 刊头区**：
   - 刊头小标：`Quantara PRO · 行业内参`
   - 衬线主标题：“**只留值得看的 AI 深度变量，直达你的飞书**”
   - 副标题：“每周一期，由编辑部与模型协同提炼。汇聚高分动态、顶级访谈实录与深度研报。”
2. **订阅入口卡片**：
   - **主入口（卡片 A）**：【扫码加入官方飞书内参群】
     - 展示群二维码图片（支持在后台或环境变量中配置链接）
     - 按钮：`直接打开飞书加群`
   - **次入口（卡片 B，折叠/并列）**：【企业/团队 Webhook 自定义订阅】
     - 读者输入框：“输入飞书群机器人 Webhook 地址（https://open.feishu.cn/...）”
     - 提交按钮：“订阅到团队群”
3. **往期通讯归档流（Archive Grid/List）**：
   - 期数 Badge：`ISSUE #04`
   - 标题：`模型上下文的真实瓶颈与自主 Agent 范式转移`
   - 元信息：`2026年10月05日` · `约 6 分钟阅读`
   - 导读摘要两行，悬停标题变蓝，支持点击进入详情页。

### 7.2 读者端详情页 (`/pro/:id`)
- 顶部导航面包屑：`PRO 通讯` / `第 04 期`
- 刊头标题与发布日期
- 正文排版：复用文章库的排版系统（支持 Markdown、大字号引言、金句 Callout 块、相关推荐卡片）
- 底部悬浮/侧边：【喜欢这份内参？加入飞书群第一时间接收下一期】

### 7.3 后台管理编辑器 (`/admin/pro/:id`)
- **双栏响应式工作台**：
  - **左栏（编辑区）**：
    - 期数编号、主标题、导读输入框；
    - Markdown 正文编辑器（支持全屏、实时预览）；
    - 顶部快捷按钮：【AI 自动汇编本周初稿】。
  - **右栏（飞书卡片模拟器）**：
    - 采用仿飞书客户端真实尺寸的卡片容器（圆角、阴影、蓝色顶部横幅、Markdown 块、按钮）；
    - 编辑器文字改动时，右侧卡片内容实时联动更新，实现真正的**所见即所得**。
  - **操作控制台**：
    - `保存草稿`
    - `发送测试卡片到测试群`（管理员可在手机飞书上实时点看实际渲染）
    - `正式发布并推送到全员群`

---

## 八、配置项与环境变量清单

在 `.env` 中加入以下配置：

```bash
# ---------------------------------------------------------------------------
# PRO 通讯与飞书内参配置
# ---------------------------------------------------------------------------
# 官方飞书订阅主群 Webhook 地址（必填）
FEISHU_PRO_MAIN_WEBHOOK_URL=https://open.feishu.cn/open-apis/bot/v2/hook/xxxx-xxxx

# 管理员专属测试群 Webhook 地址（用于发刊前预览测试，选填）
FEISHU_PRO_TEST_WEBHOOK_URL=https://open.feishu.cn/open-apis/bot/v2/hook/test-xxxx

# 官方飞书群加群邀请链接或二维码图片地址（展示在前台 /pro 页面）
FEISHU_PRO_GROUP_INVITE_URL=https://applink.feishu.cn/client/chat/chattype/xxx
FEISHU_PRO_GROUP_QRCODE_URL=/assets/brand/feishu-pro-qr.png

# 是否允许外部读者在前台提交团队 Webhook 订阅（默认 true）
PRO_PUBLIC_WEBHOOK_SUBSCRIBE_ENABLED=true
```

---

## 九、后续实施路线图（执行步骤分解）

| 阶段 | 任务目标 | 核心产出物 |
|---|---|---|
| **Phase 1: 数据库与契约** | 定义数据结构与类型定义 | `0041_pro_newsletter.sql`<br>`packages/contracts/src/pro.ts` |
| **Phase 2: 后端业务与推送** | 封装期数 CRUD、飞书卡片生成、测试发送与批量推送 | `packages/backend/src/pro/store.ts`<br>`packages/backend/src/pro/digest.ts`<br>`packages/backend/src/pro/feishu-card.ts` |
| **Phase 3: API 服务路由** | 注册 Site 前台与 Admin 后台接口 | `apps/api/src/routes/pro.ts`<br>挂载至 `apps/api/src/app.ts` |
| **Phase 4: 读者端页面开发** | 实现前台 `/pro` 列表与 `/pro/:id` 阅读详情页 | `apps/web/app/routes/pro.tsx`<br>`apps/web/app/routes/pro-issue.tsx`<br>更新 `routes.ts` |
| **Phase 5: 后台编辑与飞书模拟器** | 实现可视化编辑器、AI 汇编初稿与飞书卡片实时模拟预览 | `apps/web/app/routes/admin/pro.tsx`<br>`apps/web/app/routes/admin/pro-edit.tsx`<br>`apps/web/app/features/admin/FeishuCardPreview.tsx` |
| **Phase 6: 联调与验收** | 测试飞书真实群消息推送、前后台排版一致性验证与端到端测试 | 单元测试、端到端测试与真实飞书群验证 |
