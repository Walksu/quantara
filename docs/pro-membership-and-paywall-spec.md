# 《Quantara PRO 会员体系、内容付费墙与双通道认证技术实现规范》
> **版本**：v1.0.0 · 工程实现与交互架构规范  
> **编写日期**：2026-10-05  
> **核心定位**：构建极轻量、高转化、具备精英质感的会员与内容商业化体系。采用**“行业产品自然渗透 + PRO 内参升格会员大本营”的双轨制**，并支持**“微信扫码 + 16位授权码 (License Key)”双通道认证**。

---

## 一、 顶层架构设计与核心决策

### 1. 架构总览与“双轨制”航道设计
为避免传统“单设付费导航项”带来的心理防线机制、导航臃肿与内容孤岛问题，系统遵循**黄金双轨制**原则：

```
                    ┌────────────────────────────────────────────────────────┐
                    │               顶部导航保持纯粹与克制                    │
                    │   精选  ·  全部动态  ·  访谈  ·  行业产品  ·  PRO 内参  │
                    └───────────────────────────┬────────────────────────────┘
                                                │
                 ┌──────────────────────────────┴──────────────────────────────┐
                 ▼                                                             ▼
┌─────────────────────────────────────────┐   ┌─────────────────────────────────────────┐
│ 轨道一：在【行业产品】中自然渗透 (吸引流量) │   │ 轨道二：将【PRO 内参】升格为会员大本营  │
│                                         │   │                                         │
│ • 文章列表打上专属金色徽标：            │   │ • Tab 1: ⭐️ 飞书周报与每日晨报 (推送)    │
│   [⭐️ PRO 独家拆解 🔒]                   │   │ • Tab 2: 💎 独家深度研报库 (专栏汇总)   │
│ • 顶部过滤药丸增加 [PRO 独家] 快速筛选  │   │ • Tab 3: 🔑 会员中心与激活 (微信/授权码) │
│ • 读者点击进入：试读 20% + 毛玻璃付费墙 │   │                                         │
│   (Hook & Paywall 优雅转化)             │   │ (付费用户的资产沉淀与权益中心)          │
└─────────────────────────────────────────┘   └─────────────────────────────────────────┘
```

### 2. 双通道身份认证决策
* **通道 A：微信扫码一键登录 (WeChat OAuth QR)**：国内主流读者首选，扫码即同步，手机与桌面端无缝共享状态；
* **通道 B：16 位专属授权码激活 (License Key Redemption)**：
  * **极客/企业/免注册首选**：无需微信，输入 `QTR-PRO-XXXX-XXXX` 即刻激活当前设备；
  * **主理人运营杀手锏**：主理人可在后台随时批量生成 1 个月、1 年、企业永久等多规格激活码，用于私下转账收款、朋友赠送、社群抽奖或企业对公合同交付；
  * **无缝打通**：使用激活码解锁后，用户可自选“绑定微信”，实现跨端免激活漫游。

---

## 二、 信息架构与路由交互规范

### 1. 轨道一：行业产品专区 (`/products` 与 `/products/:id`)

#### 1.1 列表页筛选与视觉规范 (`apps/web/app/routes/products.tsx`)
* **分类过滤条增加快捷项**：
  ```tsx
  [全部]  [💎 PRO 独家]  [原创拆解]  [精选视频]  [好文收录]  [动态速递]
  ```
* **卡片视觉增强**：
  * 若文章属性 `isProExclusive === true`：
  * 列表卡片左上角显示金色精致角标：`⭐️ PRO 独家 · 深度架构拆解 🔒`；
  * 悬浮微动效：边框微发金光，暗示高价值稀缺内容。

#### 1.2 详情页 Hook & Paywall 机制 (`apps/web/app/routes/product-detail.tsx`)
* **防破解服务端截断 (Server-side Gated SSR)**：
  * **严禁纯前端 CSS 隐藏**（避免被“审查元素”删除遮罩白嫖）；
  * 后端/SSR Loader 阶段：若当前请求 Cookie/Header 中未携带合法且未过期的 PRO 会员凭证，服务端**仅返回前 25%~30% 的 HTML 正文**；
* **付费墙视觉呈现 (`<PaywallCard />`)**：
  * 正文末端自然呈现 **毛玻璃渐变模糊遮罩 (Gradient Fade-out)**；
  * 遮罩正下方呈现典雅的暖金质感卡片：
    ```text
    ┌──────────────────────────────────────────────────────────────────┐
    │ 🔒 本篇为 Quantara PRO 独家专享深度架构拆解                       │
    │                                                                  │
    │ 包含底层影子分支演进机制、完整基准评测数据集与生产级避坑指南。   │
    │                                                                  │
    │ [⚡ 开通 PRO 个人专业版 · ¥299/年]   [🔑 已有激活码？点击输入兑换]   │
    │                                                                  │
    │ 💬 需企业团队多席位开票采购？联系主理人微信：[QuantaraCurator]    │
    └──────────────────────────────────────────────────────────────────┘
    ```

---

### 2. 轨道二：PRO 内参升格为会员权益专区 (`/pro`)

现有的 `/pro` 页面直接升级为具备 3 个轻量 Tab 的一站式大本营：

```tsx
<PillTabs
  items={[
    { key: "digest", label: "📰 飞书决策内参", to: "/pro" },
    { key: "exclusive", label: "💎 独家专栏智库", to: "/pro?tab=exclusive" },
    { key: "member", label: "🔑 会员中心与激活", to: "/pro?tab=member" },
  ]}
/>
```

#### 2.1 Tab 1：📰 飞书决策内参 (现存逻辑平滑保留)
* 往期飞书周报卡片归档；
* 官方飞书读者群加入入口；
* 团队/企业自定义 Webhook 绑定表单（绑定时自动验证当前账号的席位与有效期）。

#### 2.2 Tab 2：💎 独家专栏智库 (Exclusive Library)
* 按时间倒序陈列所有已发布的 PRO 独家重磅拆解与行业研报；
* 付费读者享有清晰的阅读进度感知与“已解锁”标识，产生“私人技术藏经阁”的沉甸感。

#### 2.3 Tab 3：🔑 会员中心与激活 (Account & License)
* **未登录/未激活用户**：
  * 显示套餐对比卡片（个人版 ¥299/年 vs 企业版 ¥3,999/年）；
  * 激活码直接兑换框（输入 16 位码即刻点亮）；
  * 微信扫码快捷登录卡片。
* **已激活会员用户**：
  * 头部展示：用户头像、昵称（或匿名极客标识）、金色 `[PRO 专业版]` 或 `[PRO 团队企业版]` 徽章；
  * 有效期卡片：`会员到期时间：2027年10月05日（剩余 365 天）`；
  * 绑定的飞书推送目标管理（修改 Webhook、测试一键发卡）；
  * 专属技术支持主理人直连通道。

---

## 三、 数据模型与数据库架构扩展 (Schema Migrations)

在现有的 `0041_pro_newsletter.sql` 和 `0042_product_insights.sql` 之上，设计全新的迁移文件 `0044_pro_members_and_paywall.sql`：

```sql
-- Migration 0044: PRO Membership, License Keys and Paywall Gating

-- 1. 会员主表（支持微信绑定与匿名极客模式）
CREATE TABLE IF NOT EXISTS members (
  id                  text PRIMARY KEY,                   -- 统一 member_id (如 mem_xxx)
  wechat_openid       text UNIQUE,                        -- 微信 OpenID
  wechat_unionid      text UNIQUE,                        -- 微信 UnionID (跨公众号/小程序)
  nickname            text NOT NULL DEFAULT 'Quantara 读者',
  avatar_url          text,
  tier                text NOT NULL DEFAULT 'free'        -- 'free' | 'pro_personal' | 'pro_team'
                        CHECK (tier IN ('free', 'pro_personal', 'pro_team')),
  valid_until         timestamptz,                        -- PRO 到期时间，NULL 表示免费或已过期
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS members_valid_idx ON members (valid_until) WHERE valid_until IS NOT NULL;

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
```

---

## 四、 双通道认证流程与客户端状态流转 (Auth Architecture)

```mermaid
sequenceDiagram
    autonumber
    actor 读者 as 读者客户端
    participant 弹窗 as 登录/会员弹窗组件
    participant API as Quantara 后端 API
    participant 微信 as 微信开放平台接口

    读者->>弹窗: 点击【会员登录】或付费墙【兑换/开通】
    Note over 弹窗: 展示极简 Tab: [微信扫码登录] / [授权码激活]

    alt 模式 A：微信扫码登录 (大众推荐)
        弹窗->>API: 请求微信带参登录二维码 (GET /api/site/auth/wechat/qrcode)
        API->>微信: 创建场景二维码
        API-->>弹窗: 返回二维码图片 URL 与临时 ticket
        弹窗->>弹窗: 轮询查询扫码状态 (GET /api/site/auth/wechat/poll?ticket=...)
        读者->>微信: 微信手机端扫描并确认登录
        微信->>API: Webhook 回调扫码事件
        API->>API: 查找或创建 member 记录，生成 sessionToken
        弹窗->>API: 轮询探测成功，获得 sessionToken 与会员信息
        弹窗-->>读者: 写入 HttpOnly Cookie，点亮金色【PRO】头像
    else 模式 B：16位授权码即时激活 (极客/免注册/企业对公)
        读者->>弹窗: 输入授权码 (如 QTR-PRO-8F2A-99E1)
        弹窗->>API: POST /api/site/auth/redeem { keyCode }
        API->>API: 校验 license_keys (未过期、unused 或有空余席位)
        API->>API: 创建轻量匿名 Member 或绑定当前 Member，更新 valid_until
        API-->>弹窗: 激活成功！返回 sessionToken 与权益详情
        弹窗-->>读者: 客户端即刻解锁付费墙，全站畅读生效
    end
```

### 1. 客户端状态感知 Hook (`useMember()`)
在前端通过轻量 Context 或全局 Hook 暴露统一的身份上下文：
```ts
export interface MemberContextState {
  member: {
    id: string;
    nickname: string;
    avatarUrl: string | null;
    tier: "free" | "pro_personal" | "pro_team";
    validUntil: string | null;
    isPro: boolean;            // 计算属性：tier !== 'free' && validUntil > now()
    remainingDays: number;
  } | null;
  isLoading: boolean;
  openLoginModal: (options?: { defaultTab?: "wechat" | "redeem" }) => void;
  logout: () => Promise<void>;
  redeemKey: (keyCode: string) => Promise<{ success: boolean; message: string }>;
}
```

---

## 五、 内容付费墙服务端截断与渲染规范 (Paywall Implementation)

### 1. 后端安全截断逻辑 (`packages/backend/src/products/store.ts` & API)
为确保绝对安全，深度专栏在接口吐出数据时执行权限把关：
```ts
export function sanitizeContentForPaywall(detail: ProductInsightDetail, isPro: boolean): ProductInsightDetail {
  if (!detail.isProExclusive || isPro) {
    return detail; // 付费会员或非独家文章，吐出完整正文
  }

  // 非会员拦截：仅提取正文前 25%~30% 的文字或前 2 个 HTML 段落
  const truncatedHtml = truncateHtmlSafely(detail.contentHtml, {
    maxParagraphs: 2,
    maxCharacters: 600,
  });

  return {
    ...detail,
    contentHtml: truncatedHtml,
    contentMarkdown: "", // 清空 Markdown，防止从接口直接嗅探
  };
}
```

### 2. 前端高质感渐变遮罩渲染 (`apps/web/app/routes/product-detail.tsx`)
```tsx
{item.isProExclusive && !member?.isPro && (
  <div className="relative mt-2">
    {/* 1. 毛玻璃淡出渐变遮罩 */}
    <div 
      className="pointer-events-none absolute inset-x-0 -top-24 h-24 bg-gradient-to-t from-bg to-transparent" 
      aria-hidden="true" 
    />
    
    {/* 2. 典雅暖金质感付费卡片 */}
    <div className="rounded-2xl border border-gold-deep/25 bg-cream/70 p-6 text-center shadow-sm backdrop-blur-md dark:bg-amber-950/20 sm:p-8">
      <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-amber-soft text-[22px] text-gold-deep">
        🔒
      </div>
      <h3 className="mt-3.5 font-serif text-[20px] font-bold text-ink">
        本篇为 Quantara PRO 独家专享深度拆解
      </h3>
      <p className="mx-auto mt-2 max-w-lg text-[13.5px] leading-relaxed text-ink-3">
        包含完整的核心架构图解推演、选型避坑指南与生产级代码复盘。开通会员即可立享全站深度研报畅读及每日飞书决策内参。
      </p>
      
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => openLoginModal({ defaultTab: "wechat" })}
          className="inline-flex items-center gap-1.5 rounded-full bg-accent px-6 py-2.5 text-[13.5px] font-medium text-accent-contrast shadow-sm transition-opacity hover:opacity-90"
        >
          <span>⚡ 立即开通 PRO 会员 (¥299/年)</span>
        </button>
        <button
          type="button"
          onClick={() => openLoginModal({ defaultTab: "redeem" })}
          className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-5 py-2.5 text-[13px] font-medium text-ink transition-colors hover:bg-surface-2"
        >
          <span>🔑 已有激活码？点击兑换</span>
        </button>
      </div>

      <div className="mt-4 text-[12px] text-ink-4">
        企业团队采购（对公打款/增值税专票）请联系主理人微信：<span className="font-mono text-ink-3">QuantaraCurator</span>
      </div>
    </div>
  </div>
)}
```

---

## 六、 飞书周报推送的到期保护机制 (Scheduler Safeguard)

在调度分发脚本 [`packages/backend/src/pro/feishu-card.ts`](file:///d:/JINGNI/QUANTARA/quantara/packages/backend/src/pro/feishu-card.ts) 中增加商业生命周期保护：

1. **推送目标有效性过滤**：
   ```sql
   SELECT * FROM pro_subscriptions
   WHERE status = 'active'
     AND (valid_until IS NULL OR valid_until > now());
   ```
2. **临期温馨预警**：
   * 当群席位的 `valid_until` 剩余天数在 1~7 天之间时，在飞书卡片底部动态注入温和提示区块：
     > *💡 温馨提醒：您的企业 Quantara 内参席位将于 5 天后到期，请及时联系主理人续费，以确保全员晨报持续更新。*
3. **到期自动暂停与告警**：
   * 超过到期时间后，状态自动置为 `disabled`，停止发送；
   * 发送最后一条归档卡片：“*席位已到期，感谢过去一年的相伴，随时欢迎重新归队*”。

---

## 七、 实施推进步骤与分期路线图 (Phased Implementation)

遵循敏捷渐进、小步验证原则：

| 阶段里程碑 | 核心建设任务 | 交付标志与成效 |
| :--- | :--- | :--- |
| **Milestone 1**<br>数据表与授权码底座 | • 执行 `0044_pro_members_and_paywall.sql` 数据库迁移；<br>• 在后台 CMS (`/admin`) 增加批量生成 16 位 License Key 的小工具；<br>• 实现授权码兑换与鉴权 API (`/api/site/auth/redeem`)。 | 主理人拥有发码和调控会员期限的能力，可立即私下开启预售。 |
| **Milestone 2**<br>客户端弹窗与会员感知 | • 实现 `<MemberModal />`（登录/兑换双 Tab 弹窗）；<br>• 顶部右上角常驻【会员登录】/【PRO 尊贵标识】；<br>• 接入 `useMember()` 状态存储。 | 读者可直接在网页输入兑换码，瞬间点亮全站 PRO 会员状态。 |
| **Milestone 3**<br>专栏付费墙与服务端截断 | • 在后台新增/编辑产品文章时支持勾选 `isProExclusive`；<br>• 行业产品详情页挂载安全截断与渐变 `<PaywallCard />`。 | 核心独家好文正式受到保护，产生强烈的付费动力。 |
| **Milestone 4**<br>`/pro` 升格为会员权益专区 | • 重构 `/pro` 路由，增加三 Tab（飞书内参、专栏智库、会员中心）；<br>• 接入团队 Webhook 的有效期鉴权。 | 形成高大上的会员私人智库与资产大本营。 |
| **Milestone 5**<br>微信扫码登录打通 | • 接入微信公众号/开放平台扫码登录协议；<br>• 扫码与 License Key 账号自动合并。 | 达到国内一线消费级产品的丝滑登录水准。 |

---

*本文档已作为 Quantara 会员体系与商业化落地的系统级指导规范归档。当您准备好启动具体开发时，我们只需按照上述里程碑逐步执行即可！*
