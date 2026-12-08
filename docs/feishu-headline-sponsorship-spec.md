# Quantara 商业化落地规范（三）：飞书周报 Headline 独家冠名体系 (Feishu Newsletter Headline Exclusive Sponsorship Spec)

> **版本**：v1.0.0  
> **状态**：已批准，待实施 (Approved & Ready for Implementation)  
> **定位**：面向顶级 B2B AI 基础设施、云厂商与开发者工具的“最高曝光权重、最高信噪比、企业决策群直达”独家品牌冠名体系。  
> **刊例基准**：月度独家冠名（4期）¥20,000 ~ ¥35,000 / 月；季度战略独家冠名（12~13期）¥50,000 ~ ¥80,000 / 季。

---

## 一、 战略定位与商业价值 (Strategic Positioning & Commercial Value)

### 1. 业务定位：为什么这是极高毛利的现金流支柱？
* **传统广告的噪音灾难**：在泛信息流、自媒体推文中，赞助商的内容淹没在数十条碎片信息中，读者甚至不会多停留 2 秒；
* **Quantara 飞书周报的场景稀缺性**：
  1. **直达高管与决策群**：每周一早上，精选内参通过企业 Webhook 直接投递到 **3,500+ 企业飞书晨会群、技术专家组群、CTO 与产研决策者桌面**；
  2. **第一视觉黄金落点 (First Fold Attention)**：飞书交互卡片（Lark Interactive Card）的最上方（Headline 席位）是 100% 毫无遮挡的第一视觉焦点；
  3. **单月绝对排他性 (Exclusive Monopoly)**：**每个自然月或自然季度全站仅限 1 家独家合作伙伴**。售出即锁定，绝无并列或轮播竞价，给予客户无与伦比的尊贵感与技术心智壁垒。
* **高毛利与轻交付交付优势**：不同于需要数天部署代码写实测的长篇拆解，Headline 冠名一旦签约，交付主要依靠飞书周报推送的常态化自动化流水线，边际边际成本几乎为 0。

---

## 二、 产品形态与跨终端交付标准 (Deliverables Across Surfaces)

```
                              【Headline 独家冠名跨终端视觉矩阵】

        【飞书群内交互卡片 Lark Card】                       【Web 网页内参详情页】
   ┌─────────────────────────────────────┐            ┌──────────────────────────────────────────────┐
   │ ⭐️【Quantara PRO 内参】第 42 期       │            │  ⚡ [独家冠名] 本月由 Supabase 联合呈现       │
   │ 🌟 本月独家冠名 · Supabase          │            │  下一代高性能 Postgres 全栈开发云 · 了解详情 ↗ │
   ├─────────────────────────────────────┤            ├──────────────────────────────────────────────┤
   │ 💡 Supabase：下一代 Postgres 全栈云 │            │  Quantara PRO 内参第 42 期：从推理到工程落地...│
   │ 感谢 Supabase 支持前沿技术客观内参  │            │  正文与深度剖析...                           │
   │ [ 体验 Supabase ↗ ] [ 读完整版 ]    │            │                                              │
   ├─────────────────────────────────────┤            └──────────────────────────────────────────────┘
   │ 📌 本周核心看点：                   │
   │ · Claude 3.7 上下文路由架构解析...  │
   └─────────────────────────────────────┘
```

### 1. 终端一：飞书交互卡片 (Lark Interactive Card) 首屏黄金冠名模块
* **卡片 Header 尊贵质感定制**：
  * 卡片主题由常规普通蓝色升级为暗金/尊贵品牌配色（如 Lark 卡片主题 `wathet`、`carmine`、`turquoise`）；
  * Header 标题带上品牌标识：`【Quantara PRO 内参】第 42 期 · 联合呈现 · [品牌名]`；
* **首屏第一视觉模块 (Fold-1 Headline Sponsor Block)**：
  * 在「本期导读」上方，强制渲染黄金冠名卡：
    * 品牌联合标语：“🌟 本期内参由 **[品牌名]** 独家冠名支持”
    * 技术定位：“[品牌名] · 为全球 AI 团队提供 [硬核口号]”
    * 读者专属问候与价值背书：“感谢 [品牌名] 对技术决策者高信噪比内参的持续支持”
  * 按钮区首位放置直达行动点：`[ 🛠️ 体验 [品牌名] 控制台 ↗ ]`，点击直接通过追踪跳转到客户落地页。

### 2. 终端二：Web 网页端详情页顶奢常驻横幅 (Persistent Top Banner)
* 读者从飞书点击跳转至 `/pro/:id` 或 `/weekly/:key` 网页版时，网页最上方挂载全屏尊享横幅：
  * 展示客户高清透明 Logo；
  * 展示“本月独家联合呈现”金色徽章；
  * 展示一句话硬核口号与外链直达。

### 3. 终端三：飞书端独立点击归因与防刷量重定向 (Attribution Engine)
* 外链不直接在飞书暴露裸链接，而是通过 `/api/site/pro/headline-click/:issueId` 重定向；
* **识别客户端环境**：通过 User-Agent 智能判断是来自 `Feishu/Lark` 客户端内点击，还是普通浏览器点击；
* 记录去重 IP 散列、时间、User-Agent，并原子递增点击量；
* 自动补齐 UTM 参数：`utm_source=quantara_feishu&utm_medium=newsletter_headline&utm_campaign=issue_{no}`。

### 4. 终端四：月度结案报告自动生成 (Monthly Wrap-up Report)
* 月度履约完毕后，后台一键生成排版精美的 Markdown / PDF 报告，向品牌方市场总监汇报：
  * 4 期周报实际覆盖的飞书企业群总数与触达次数；
  * 飞书端点击数、网页端点击数、总点击量 (Total Clicks)；
  * 综合转化率 (CTR %) 与各期趋势曲线。

---

## 三、 数据模型与数据库迁移设计 (Database Architecture)

### 迁移脚本：`0046_feishu_headline_sponsorships.sql`

```sql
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
  slot_key              text UNIQUE NOT NULL,               -- 排期唯一标识（如 "2026-10", "2026-Q4"）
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
```

---

## 四、 共享契约定义 (`packages/contracts/src/pro.ts`)

```typescript
export type HeadlineSlotPeriod = "monthly" | "quarterly";
export type HeadlineSlotStatus = "available" | "reserved" | "active" | "completed";

export interface HeadlineSponsorSummary {
  id: string;
  name: string;
  logoUrl: string;
  websiteUrl: string;
  defaultTagline: string;
  defaultCtaText: string;
  defaultCtaUrl: string;
}

export interface HeadlineSponsorDetail extends HeadlineSponsorSummary {
  contactName?: string | null;
  contactEmail?: string | null;
  contactWechat?: string | null;
  internalNotes?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface HeadlineSponsorSlotItem {
  id: string;
  slotKey: string; // e.g. "2026-10", "2026-Q4"
  periodType: HeadlineSlotPeriod;
  status: HeadlineSlotStatus;
  priceCny: number;
  startDate: string;
  endDate: string;
  sponsor?: HeadlineSponsorSummary | null;
  customTagline?: string | null;
  customCtaText?: string | null;
  customCtaUrl?: string | null;
}

export interface IssueHeadlineMetadata {
  sponsorId: string;
  sponsorName: string;
  sponsorLogoUrl: string;
  tagline: string;
  ctaText: string;
  ctaUrl: string;
  clicksFeishu: number;
  clicksWeb: number;
  totalClicks: number;
}

export interface HeadlineMonthlyReportSummary {
  slotKey: string;
  sponsorName: string;
  periodRange: string;
  totalIssuesPushed: number;
  totalFeishuGroupsDelivered: number;
  estimatedReach: number;
  totalClicksFeishu: number;
  totalClicksWeb: number;
  totalClicks: number;
  overallCtr: number;
  issues: Array<{
    issueNo: number;
    title: string;
    publishedAt: string;
    clicksFeishu: number;
    clicksWeb: number;
    totalClicks: number;
  }>;
}
```

---

## 五、 飞书交互卡片生成引擎升级 (`feishu-card.ts`)

在 `packages/backend/src/pro/feishu-card.ts` 中增强 `buildFeishuCard`：

```typescript
export interface BuildCardOptions {
  issueNo: number;
  title: string;
  summary: string;
  bullets?: string[];
  issueId: string;
  featuredProduct?: FeaturedProductSlot | null;
  headlineSponsor?: {
    name: string;
    tagline: string;
    ctaText: string;
    ctaUrl: string;
  } | null;
}
```

### 渲染结构与代码规范：
1. **Header 动态主题**：
   * 若存在 `headlineSponsor`，卡片 Header 主题设为 `carmine` 或 `wathet`（高光），标题为：
     `【Quantara PRO 内参】第 ${opts.issueNo} 期 · 独家呈现 · ${opts.headlineSponsor.name}`；
2. **首屏黄金冠名模块 (Elements Index 0)**：
   * 置于卡片第一元素：
     ```json
     {
       "tag": "div",
       "text": {
         "tag": "lark_md",
         "content": "🌟 **【本期内参独家冠名 · " + opts.headlineSponsor.name + "】**\n> 💡 *" + opts.headlineSponsor.tagline + "*\n*感谢 " + opts.headlineSponsor.name + " 联合呈现。本内参直推 3,500+ 企业决策群。*"
       }
     },
     {
       "tag": "action",
       "actions": [
         {
           "tag": "button",
           "text": { "tag": "plain_text", "content": "🛠️ " + opts.headlineSponsor.ctaText + " ↗" },
           "type": "primary",
           "url": clickTrackingUrl
         }
       ]
     },
     { "tag": "hr" }
     ```

---

## 六、 专属外链点击归因系统 (`API Routes`)

### 1. 点击跳转重定向路由：`GET /api/site/pro/headline-click/:issueId`
* **逻辑**：
  1. 根据 `issueId` 查出本期周报的 `headline_cta_url` 与 `headline_sponsor_id`；
  2. 获取请求的 `User-Agent` 与 `Referer`；
  3. 判断渠道来源：若 `ua.includes("Feishu") || ua.includes("Lark")`，则 `source_channel = 'feishu'`，否则为 `'web'`；
  4. 数据库原子递增：
     * 若来源为飞书：`headline_clicks_feishu = headline_clicks_feishu + 1`；
     * 若来源为网页：`headline_clicks_web = headline_clicks_web + 1`；
  5. 记录 `headline_click_events` 审计流水（记录匿名 IP 散列、时间戳、渠道）；
  6. 自动拼接完整 UTM 标签（若客户原链接未携带）：
     * `utm_source=quantara_feishu`
     * `utm_medium=newsletter_headline`
     * `utm_campaign=issue_${issue.issueNo}`
  7. 返回 `302 Found` 重定向至最终落地页。

---

## 七、 Web 前台顶奢冠名体验组件

### 1. 组件 `<FeishuHeadlineBanner />`
* 挂载在 `apps/web/app/routes/pro-issue.tsx` 页面文首：
  * **视觉质感**：暗金渐变边框，优雅微光微动效，深色模式完美适配；
  * **核心内容**：
    * 客户透明 Logo + 品牌名称；
    * 金色角标：`🌟 飞书周报 Headline 独家冠名合作伙伴`；
    * 标语：客户硬核技术定位；
    * 转化直达按钮：直连 `/api/site/pro/headline-click/:issueId?from=web`。

### 2. 合作手册页面 `/sponsor` 席位升级
* 在 `apps/web/app/routes/sponsor.tsx` 媒体手册中：
  * 新增 **“飞书周报 Headline 独家冠名专区”**；
  * 突出其**极度稀缺性与排他性**；
  * 动态展示**未来 3 个月席位状态**（例如：“10月席位：已锁定（Supabase）”、“11月席位：开放预定中”、“12月席位：开放预订中”），营造高紧迫感。

---

## 八、 后台 CMS 排期工作台与月度结案报告 (`/admin/headline-sponsors`)

### 1. 排期管理与客户资料库
* **月度排期日历 (Slots Calendar)**：直观查看每个自然月的席位占用情况，支持添加新预订；
* **赞助商档案库 (Sponsors Directory)**：维护常驻品牌客户（Logo、官方网站、默认标语、商务联系方式）；
* **在周报编辑页 `/admin/pro-edit.tsx` 一键绑定**：
  * 支持下拉选择“本期绑定 Headline 冠名商”；
  * 自动带入品牌标语与落地页链接；
  * 右侧卡片实时模拟器同步渲染带冠名的飞书卡片效果。

### 2. 自动化月度结案报告 (One-Click Monthly Wrap-up Report)
* 针对已履约完毕的月份，系统一键生成格式化 Markdown 数据报告，主理人可直接发送客户：
  ```markdown
  ### 《Quantara 飞书周报 Headline 独家冠名》月度交付结案报告
  * **合作企业**：Supabase
  * **合作档期**：2026 年 10 月独家冠名（共 4 期）
  * **推送覆盖**：累计直推 3,500+ 个企业飞书晨会群
  * **总触达估算**：约 140,000 人次企业产研团队曝光
  * **外链点击总量**：1,248 Clicks
    - 飞书卡片首屏直接点击：936 Clicks (占比 75.0%)
    - 网页版详情页顶栏点击：312 Clicks (占比 25.0%)
  * **平均点击转化率 (CTR)**：0.89%
  * **报告生成时间**：2026-10-31
  *(数据由 Quantara 独立审计中心去重统计)*
  ```

---

## 九、 研发实施路线图 (Implementation Roadmap)

1. **Step 1：数据库与契约层**
   * 编写并应用迁移 `0046_feishu_headline_sponsorships.sql`；
   * 在 `@aihot/contracts/pro` 导出相关接口。
2. **Step 2：后端存储与卡片引擎**
   * 在 `packages/backend/src/pro/store.ts` 实现排期管理、点击审计与月度报表汇总；
   * 在 `packages/backend/src/pro/feishu-card.ts` 升级 `buildFeishuCard()`，加入首屏黄金冠名插槽。
3. **Step 3：API 路由与归因系统**
   * 在 `apps/api/src/routes/pro.ts` 增加点击重定向路由与 Admin 排期 API。
4. **Step 4：前台 Web 呈现与媒体手册**
   * 创建 `<FeishuHeadlineBanner />` 并在 `/pro/:id` 挂载；
   * 更新 `/sponsor` 合作页，展示 Headline 独家月度排期。
5. **Step 5：后台 CMS 排期工作台**
   * 升级 `/admin/pro-edit.tsx` 冠名商绑定；
   * 创建 `/admin/headline-sponsors.tsx` 排期管理与一键结案面板。
6. **Step 6：自动化测试与构建校验**
   * 编写 `tests/headline-sponsor.test.ts` 确保全链路覆盖；
   * 运行 `npm run typecheck` 与前端构建验证。
