# Quantara 商业化落地规范（二）：主理人独家深度拆解赞助与媒体合作体系 (Curator-Led Deep Dive Sponsorship & Media Kit Spec)

> **版本**：v1.0.0  
> **状态**：已批准，待实施 (Approved & Ready for Implementation)  
> **定位**：面向全球顶级 AI 基础设施、GPU算力平台、向量检索与代码智能体工具的公信力背书与高转化技术赞助体系。  
> **客单价基准**：单期深度拆解 ¥18,000 ~ ¥28,000 / 期；季度战略联名套餐 ¥45,000 / 季。

---

## 一、 战略定位与三大核心铁律 (Strategic Positioning & Editorial Integrity)

### 1. 行业痛点与我们的差异化壁垒
* **传统科技公关的溃败**：绝大多数 AI 厂商花费 2~5 万元投放在科技自媒体上的文章，本质是**未经消化的公关通稿搬运**，充满空洞宏大的修辞。硬核工程师和技术决策者（CTO、架构师、技术总监）对这类文章具备天然的心理抗体与信任鄙视，转化率几乎为零。
* **Quantara 的生态位**：我们扮演的是**“技术决策者的前沿侦察兵与硬核试车员”**。我们不卖“吹捧”，我们卖**“在千万级高并发/复杂架构场景下的实测数据、客观取舍与真实技术洞察”**。
* **为什么厂商极度渴望这种合作**：国际顶级开发者媒体（如 *Stratechery*、*The Pragmatic Engineer*、*Latent Space*）已经证明：**越敢写技术短板、实测越客观真实的文章，品牌方获得的行业公信力背书与研发人员的真实认可度就越强百倍**。

### 2. 赞助合作的三大铁律 (The 3 Golden Rules)
```
┌────────────────────────────────────────────────────────────────────────┐
│                       三大商业与编辑铁律                               │
├────────────────────────────────────────────────────────────────────────┤
│ 1. 独立客观实测权 (Editorial Independence & Right to Criticize)        │
│    • 厂商不得要求删除真实存在的工程局限、算力成本短板或竞品对比事实。  │
│    • 主理人必须亲自部署环境、阅读架构源码并运行真实 Benchmark 基准测试│
│                                                                        │
│ 2. 100% 透明公开披露 (100% Transparent Disclosure)                    │
│    • 文首、文末、分享海报、飞书卡片推送均明确醒目标识“商业赞助呈现”。 │
│    • 彻底杜绝软文伪装与暗广欺瞒，捍卫社区赖以生存的信噪比与公信力底座 │
│                                                                        │
│ 3. 开发者专属价值回馈 (Developer-First Value & Perks)                  │
│    • 拒绝无意义的宣传标语，每一次赞助必须为 Quantara 读者争取硬核特权 │
│    • 例如：专属 $50 算力免单券、100M Tokens 免费额度、内测白名单通道等 │
└────────────────────────────────────────────────────────────────────────┘
```

---

## 二、 商业产品线与刊例定价矩阵 (Product Matrix & Rate Card)

| 产品名称 | 定价区间 | 核心交付物 | 目标客群与适用场景 |
| :--- | :--- | :--- | :--- |
| **单期独家深度拆解 (Curator Deep Dive)** | **¥18,000 ~ ¥28,000 / 期** | • 3,500 ~ 6,000 字全景长文<br>• 主理人亲自绘制系统架构图<br>• 文首顶奢赞助披露与文末转化卡<br>• 品牌联合署名报刊分享海报<br>• 飞书周报 Headline 推荐位<br>• 网页端全域永久收录与 SEO 沉淀 | 关键技术发版、新型基建落地、希望在技术决策层树立标杆口碑的技术公司。 |
| **季度战略联名套餐 (Quarterly Enterprise Package)** | **¥45,000 / 季** | • 2 期独家深度拆解（隔月发布）<br>• 1 个月飞书周报顶部独家冠名席位<br>• 品牌 Logo 入驻 `/sponsor` 标杆案例库<br>• 读者专属福利兑换码全域分发 | 需要在 3~6 个月窗口期内持续占领开发者心智的成长期明星企业。 |
| **重大技术首发 Launchpad (Exclusive Launch)** | **¥30,000 / 次** | • 配合厂商开源/重大 2.0 发布当天首发<br>• 主理人首发测评实录 + 视频嵌入解说<br>• 直达所有企业订阅飞书晨会群<br>• 24 小时首页顶置焦点位 (Hero Focus) | 开源大模型、新型 Agent 框架、AI IDE 颠覆性工具的首发造势。 |

---

## 三、 数据模型与数据库迁移设计 (Database Architecture)

### 1. 迁移脚本：`0045_sponsored_insights_and_media_kit.sql`

```sql
-- Migration 0045: Sponsor Metadata, Disclosure, and Inquiry Leads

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
  budget_range        text NOT NULL DEFAULT 'standard'    -- 'single' | 'quarterly' | 'launchpad' | 'custom'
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
```

### 2. 共享契约更新 (`packages/contracts/src/products.ts`)

```typescript
export interface ProductInsightSummary {
  // ... 现有字段 ...
  isSponsored: boolean;
  sponsorName: string | null;
  sponsorLogoUrl: string | null;
  sponsorTagline: string | null;
}

export interface ProductInsightDetail extends ProductInsightSummary {
  // ... 现有字段 ...
  sponsorCtaText: string | null;
  sponsorCtaUrl: string | null;
  sponsorDisclosure: string | null;
  sponsorClicks: number;
}

export interface SponsorInquiryInput {
  companyName: string;
  brandProduct: string;
  contactName: string;
  contactRole?: string;
  contactWechat?: string;
  contactEmail: string;
  budgetRange: "single" | "quarterly" | "launchpad" | "custom";
  targetTimeline?: string;
  briefNotes?: string;
}

export interface SponsorInquiryItem extends SponsorInquiryInput {
  id: string;
  status: "pending" | "contacted" | "negotiating" | "closed" | "rejected";
  internalNotes?: string | null;
  createdAt: string;
}
```

---

## 四、 前台视觉呈现与公信力交互规范 (Frontend UI/UX Specs)

### 1. 文首顶奢独立披露卡片 (`<SponsorHeader />`)
* **挂载位置**：文章详情页（[`apps/web/app/routes/product-detail.tsx`](file:///d:/JINGNI/QUANTARA/quantara/apps/web/app/routes/product-detail.tsx)），紧跟在文章标题与作者信息之后，正文 Markdown 之前。
* **视觉语言**：
  * 金色渐变暗纹边框 (`border border-gold-deep/30 bg-gradient-to-r from-amber-soft/40 via-surface to-surface`)；
  * 品牌 Logo 高度 28px，清晰锐利；
  * 口号标签：`⚡ 联合呈现 · 独家深度架构拆解`；
  * 主理人独立客观声明框（默认展示核心两句，支持点击展开完整声明）；
  * 右侧高转化福利按钮：直达赞助商落地页（带点击追踪）。

```tsx
// 设计原型示范
<div className="my-6 rounded-2xl border border-gold-deep/30 bg-gradient-to-r from-amber-soft/30 via-surface to-surface p-5 shadow-xs">
  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
    <div className="flex items-center gap-3.5">
      {item.sponsorLogoUrl ? (
        <img src={item.sponsorLogoUrl} alt={item.sponsorName} className="h-9 max-w-[120px] object-contain" />
      ) : (
        <div className="grid size-9 place-items-center rounded-lg bg-gold-deep text-white font-bold text-[14px]">
          {item.sponsorName?.[0]}
        </div>
      )}
      <div>
        <div className="flex items-center gap-2">
          <span className="text-[14px] font-bold text-ink">{item.sponsorName}</span>
          <span className="rounded-full bg-gold-deep/10 text-gold-deep px-2 py-0.5 text-[10.5px] font-bold">
            联合呈现 · 独家拆解
          </span>
        </div>
        <p className="mt-0.5 text-[12px] text-ink-3">{item.sponsorTagline}</p>
      </div>
    </div>

    {item.sponsorCtaUrl && (
      <a
        href={`/api/site/sponsor/click/${item.id}`}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-gold-deep px-4 py-2 text-[12.5px] font-semibold text-white shadow-xs hover:opacity-90 transition-opacity"
      >
        <span>{item.sponsorCtaText || "领取专属特权福利"}</span>
        <span>↗</span>
      </a>
    )}
  </div>

  <div className="mt-3.5 pt-3 border-t border-line-soft flex items-start gap-2 text-[11.5px] text-ink-4 leading-relaxed">
    <span className="text-gold-deep">🛡️</span>
    <p>
      {item.sponsorDisclosure ||
        "客观声明：本期拆解由品牌方赞助呈现。Quantara 主理人全程独立部署并进行真实并发/基准测试，赞助方不对评测结论与技术短板披露享有审核修改权。"}
    </p>
  </div>
</div>
```

### 2. 文末技术落地与资源专区 (`<SponsorFooterCard />`)
* **挂载位置**：文章正文结束处、相关推荐模块上方。
* **核心内容**：
  * **“关于 [品牌方] 与开发者上手建议”**；
  * 提供：架构选型建议、官方开发文档直达、产品试用与白皮书下载；
  * 读者专属活动码（如 `QUANTARA2026`）。

### 3. 分享报刊海报 (`PosterSheet`) 的联合署名增强
* 当文章 `item.isSponsored === true` 时，Satori 绘图引擎（`apps/api/src/og/poster.ts`）在海报底部自动渲染联合品牌背书：
  * 优雅呈现：“`💡 本期独家拆解由 [品牌 Logo / 品牌名] 联合呈现`”；
  * 既满足读者的审美，又让品牌方获得高质量的社交群朋友圈自传播。

---

## 五、 商业获客专页：全景媒体合作手册 (`/sponsor`)

为了让外部优质企业能够主动发现合作机会并建立商务连接，我们将设立专门的公开页面 `/sponsor`。

### 1. 页面结构规划
```
/sponsor 页面结构
├── 1. 顶部 Hero Banner
│   ├── 口号："只做有公信力的硬核拆解，连接最具决策力的 AI 产研领袖"
│   └── 核心数据徽章（月度阅读量、付费企业数、高管读者占比）
│
├── 2. 硬核受众画像 (Audience Demographics)
│   ├── 42% 资深算法/全栈/系统架构师
│   ├── 28% 技术合伙人/CTO/工程副总裁 (VP of Eng)
│   ├── 18% 科技风险投资人与产业分析师
│   └── 12% 独立开发者与 AI 产品经理
│
├── 3. 渠道网络分发矩阵 (Distribution Reach)
│   ├── Web 旗舰站（沉淀长期高分搜索与知识库）
│   ├── PRO 飞书晨会群直达（直推企业内部高信噪比交流群）
│   ├── 报刊风高清分享海报（微信群与朋友圈的高审美传播裂变）
│   └── 结构化 DaaS / MCP Feed（直供企业内部私有 Agent）
│
├── 4. 合作模式与刊例矩阵 (Offerings & Pricing)
│   ├── 单期独家拆解 (¥1.8万~2.8万)
│   ├── 季度战略联名 (¥4.5万)
│   └── 技术首发 Launchpad (¥3.0万)
│
├── 5. 往期标杆案例 (Featured Case Studies)
│   └── 展示 2~3 篇过往标杆拆解文章、架构图与读者高度好评截图
│
├── 6. 主理人审核标准与承诺 (The Quantara Pledge)
│   ├── 坚持亲自实机部署验证
│   ├── 坚持保留批评与局限性剖析权
│   └── 拒绝伪装暗广与营销废话
│
└── 7. 在线合作意向咨询表单 (Inbound Inquiry Form)
    ├── 品牌名、产品名、联系人称谓、职务
    ├── 微信号（必填）、工作邮箱
    ├── 意向合作模式（单期 / 季度 / 首发 / 定制）
    ├── 预期发布排期
    └── 【立即提交合作咨询】按钮 + 主理人直通商务微信二维码卡片
```

### 2. 意向提交 API 接口
* `POST /api/site/sponsor/inquiry`：
  * 接收表单参数，执行基本格式校验与防刷限流；
  * 入库 `sponsor_inquiries`；
  * 触发即时飞书机器人通知主理人：“📬 收到新的赞助合作咨询：[XX公司] - [XX产品]，联系微信号：[xxx]”；
  * 返回成功，提示“主理人将在 4 小时内添加您的微信进行技术评估与排期对接”。

---

## 六、 后台 CMS 工作台与 ROI 交付结案报告 (Admin CMS & ROI Dashboard)

### 1. 产品编辑页扩展 (`apps/web/app/routes/admin/product-edit.tsx`)
* 新增【商业赞助配置】抽屉/卡片：
  * 开关：`设为商业合作赞助 (Is Sponsored)`；
  * 赞助商名称 (`sponsor_name`)；
  * 赞助商 Logo 图片 URL (`sponsor_logo_url`)；
  * 赞助商口号 (`sponsor_tagline`)；
  * 福利 CTA 文案 (`sponsor_cta_text`)；
  * 福利落地页链接 (`sponsor_cta_url`)；
  * 自定义独立声明 (`sponsor_disclosure`)；
  * 并在右侧实时预览模拟器中同步展示 `<SponsorHeader />` 渲染效果。

### 2. 赞助商专属点击计数路由 (`apps/api/src/routes/products.ts`)
* `GET /api/site/sponsor/click/:id`：
  * 记录 `sponsor_click_events`（文章 ID、品牌名、客户端 IP 散列、UA）；
  * 原子递增 `product_insights.sponsor_clicks = sponsor_clicks + 1`；
  * 302 临时重定向至赞助商原始落地页（自动追加 `utm_source=quantara&utm_medium=deepdive` 追踪参数）。

### 3. 赞助合作管理与意向线索面板 (`apps/web/app/routes/admin/sponsors.tsx`)
* 路由：`/admin/sponsors`；
* 功能：
  * **Tab 1：合作意向线索 (Inbound Inquiries)**：查看外部企业在 `/sponsor` 提交的表单，标记状态（已跟进、洽谈中、已签单）；
  * **Tab 2：赞助文章监控与结案报表 (Sponsored Deliveries & ROI)**：
    * 列表汇总所有商业赞助文章；
    * 实时查看：**总阅读数**、**赞助外链点击数 (Clicks)**、**点击转化率 (CTR)**、**启发反馈数**、**海报生成数**；
    * 提供“**一键生成交付快报 (Client Report)**”，生成精美的 Markdown 或长图交付卡片，主理人直接发给企业 PR/市场总监结案。

---

## 七、 实施步骤与工程计划 (Step-by-Step Implementation Roadmap)

```mermaid
flowchart LR
    Step1["Step 1: 数据库与契约层<br/>(Migration 0045 & Contracts)"] --> Step2["Step 2: 文章详情页赞助组件<br/>(<SponsorHeader /> & 海报署名)"]
    Step2 --> Step3["Step 3: 商业合作专页与线索<br/>(/sponsor & 飞书通知)"]
    Step3 --> Step4["Step 4: 后台CMS与结案报表<br/>(/admin/sponsors & ROI分析)"]
```

1. **Step 1：数据库与基础服务层**
   - 编写并应用 `database/migrations/0045_sponsored_insights_and_media_kit.sql`；
   - 更新 `packages/contracts/src/products.ts` 与 `packages/backend/src/products/store.ts`；
   - 编写赞助点击追踪 API 与意向提交 API。
2. **Step 2：前台文章详情页与海报增强**
   - 编写 `apps/web/app/components/sponsor/SponsorHeader.tsx` 与 `SponsorFooterCard.tsx`；
   - 在 `apps/web/app/routes/product-detail.tsx` 挂载赞助组件；
   - 在 `apps/api/src/og/poster.ts` 接入赞助商联合署名渲染。
3. **Step 3：对外商业合作媒体包专页 (`/sponsor`)**
   - 编写 `apps/web/app/routes/sponsor.tsx`；
   - 实现高颜值受众画像、合作标准、刊例对比与在线表单；
   - 表单提交与飞书即时提醒。
4. **Step 4：后台赞助线索管理与 ROI 结案工作台**
   - 扩展 `apps/web/app/routes/admin/product-edit.tsx` 增加赞助商录入字段；
   - 编写 `apps/web/app/routes/admin/sponsors.tsx` 管理线索与查看投放 ROI；
   - 编写自动化测试并验证构建。

---

通过这套规范，Quantara 将彻底摆脱传统自媒体粗放、灰暗、低效的广告模式，建立起**“高定价、高公信力、高转化、规范化”**的顶级技术品牌商业服务体系。
