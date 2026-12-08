# Quantara 商业化落地规范（五）：重磅年度白皮书与数字资产电商体系 (Digital Products & Whitepaper Spec)

> **版本**：v1.0.0  
> **状态**：已制定，待实施 (Approved & Ready for Implementation)  
> **定位**：面向技术决策者、架构师、量化投研机构及专业开发者的“单品爆款、高客单价数字资产与权威研究报告”电商化交付体系。  
> **商业定价矩阵**：
> - **单品独立购买 (Pay-per-Product)**：¥199 ~ ¥399 / 份（针对非会员的单期刚需选型与专题突破）
> - **PRO 会员 0 元全量畅读 (PRO Benefit)**：PRO 个人版 (¥299/年) 及企业团队版免费畅读与下载全部历年白皮书（立省 ¥1,200+，成为催化会员订阅的超级价值锚点）
> - **机构企业商用版 (Corporate Multi-Seat License)**：¥1,999 ~ ¥4,999 / 份（含全员无限授权内网分发、原始高清架构图源文件与评测原始 CSV 数据集）

---

## 一、 战略定位与商业价值 (Strategic Positioning & Commercial Value)

### 1. 业务定位：为什么这是极高客单价的单品爆发点？
* **周期性爆款与声量引爆**：在科技领域，泛资讯的传播力往往碎片化，但一份**由主理人亲笔操刀、沉淀数十万字全真压测与架构解析的重磅年度白皮书**（如《2026 全球代码 Agent 架构全景与主流选型避坑指南》《中国大模型 Infra 选型与推理加速实测白皮书》），能够在特定发布节点形成行业级的轰动效应和集中购买狂潮；
* **PRO 会员的“杀手级转化杠杆 (Value Anchor)”**：
  - 纯卖年费会员时，部分读者会犹豫“一年内我是否能读完”；
  - 但当看到单份白皮书售价 ¥199，而全站 PRO 年卡仅需 ¥299 即可**“免费包含该白皮书 + 历年全部研报 + 全年 52 期 PRO 内参 + 赠送 DaaS Key”**时，读者会毫不犹豫直接升级年卡，大幅拉升平台整体 LTV（客户生命周期价值）；
* **高利润数字化资产交付**：数字资产（PDF 研报、Dify 工作流模版、基准数据集）一旦制作完成，边际履约成本为零，销售毛利率高达 98% 以上。

---

## 二、 产品形态与交付标准 (Deliverables Across Surfaces)

```
                                  【数字资产与白皮书端到端交付链路】

      [ 1. 发现展架 /reports ] ────► 历年白皮书陈列、工作流工程资产包、评测数据集分类归档
                                                │
                                                ▼
      [ 2. 沉浸落地页 /reports/:slug ] ──► 3D立体质感封面 + 权威亮点 + 结构化目录索引
                                                │
                                                ▼
      [ 3. 试读付费墙体验 ] ──────► 免密畅读执行摘要与第一章 ──► 渐变虚化拦截卡
                                                │
                          ┌─────────────────────┴─────────────────────┐
                          ▼                                           ▼
             【行动点 A: 单品购买 ¥199】                   【行动点 B (强推): PRO会员0元解锁】
             支持单品买断或激活码兑换                       开通PRO年卡(¥299)免费拥有全部报告
                          │                                           │
                          └─────────────────────┬─────────────────────┘
                                                ▼
      [ 4. 安全分发与防伪交付 ] ──► 鉴权防盗链下载 (/api/site/digital-products/:id/download)
                                 嵌入购买者姓名与 UID 动态数字盲水印，威慑并追溯非法盗印
```

### 1. 落地页交互规范 (`/reports/:slug`)
* **3D 封面与背书首屏**：立体拟物化报告封面微动效、页数（如“186页”）、字数统计（如“12.8万字”）、架构图数量及受众定位；
* **结构化目录索引树 (Interactive TOC)**：
  - 支持收起/展开二级章节；
  - 章节状态角标：明确区分「公开试读」与「付费解锁」；
* **第一章免密试读引擎**：无需登录直接阅读前言、核心结论与行业全景图，读至设定篇幅时平滑渐变模糊；
* **双轨转化行动卡 (Dual Conversion Card)**：
  - 突出对比：“单品买断 ¥199” vs “PRO 会员 0 元全量畅读本份 + 全年内参 (¥299/年)”；
  - 专属兑换码入口：支持企业员工或受赠读者直接输入激活码兑换。

### 2. 安全防盗与动态水印引擎 (Security & Anti-Piracy)
* **鉴权私密下载通道**：
  - 报告 PDF 与资产包不暴露公开 OSS 裸链；
  - 下载请求经由 `/api/site/digital-products/:id/download` 校验用户拥有权（已购单品 OR PRO 有效会员）；
  - 动态下发带有时效签名（10分钟）的防盗链下载流；
* **专属数字防伪水印**：
  - 在网页在线阅读与 PDF 导出中，自动渲染包含购买者昵称、脱敏账号与专属拥有权编号（如 `Quantara VIP 授权副本 · 张工 (mem_8a92) · 2026-10`）的隐形/半透明防伪数字水印，极大增加盗版传播心理门槛。

---

## 三、 数据模型与数据库设计 (Database Schema: Migration 0048)

### 迁移脚本：`0048_digital_products_and_whitepapers.sql`

```sql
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
```

---

## 四、 接口契约与权限判定逻辑 (API Specifications & Auth Logic)

### 1. 资产访问权限判定状态机 (Entitlement State Machine)
当请求获取某一数字资产时：
1. **公开试读态 (Preview Mode)**：返回基本元数据、封面、结构化目录及 `sample_markdown`，`hasAccess = false`；
2. **完全解锁态 (Full Access Mode)**：
   - 检查 `digital_product_entitlements` 是否存在当前用户的记录；
   - 若不存在，检查当前登录用户是否为有效的 PRO 会员（`tier != 'free' && validUntil > now`）且该商品标记了 `is_pro_free = true`；
   - 若满足上述任一条件，返回 `hasAccess = true` 并输出 `full_markdown` 和专属下载令牌。

### 2. 核心 API 端点一览

| 接口地址 | 请求方法 | 权限等级 | 功能说明 |
| :--- | :--- | :--- | :--- |
| `/api/site/digital-products` | GET | 匿名公开 | 查询数字商品展架列表（支持分类与分页） |
| `/api/site/digital-products/:slug` | GET | 匿名/会员 | 查询单份商品详情，自动依据登录态计算 `hasAccess` |
| `/api/site/digital-products/:id/unlock-pro` | POST | 登录 PRO 会员 | PRO 会员一键 0 元领取并入库拥有权 |
| `/api/site/digital-products/:id/redeem` | POST | 登录用户 | 使用单品激活码兑换解锁 |
| `/api/site/digital-products/:id/download` | GET | 拥有者凭证 | 鉴权下载受保护的高清 PDF / 资产包文件 |
| `/api/admin/digital-products` | GET | 管理员 | 后台查询所有数字商品及销售汇总 |
| `/api/admin/digital-products` | POST | 管理员 | 新建数字商品与白皮书 |
| `/api/admin/digital-products/:id` | PATCH | 管理员 | 编辑白皮书元数据、内容与下载文件 |
| `/api/admin/digital-products/:id/generate-keys` | POST | 管理员 | 批量生成专属激活兑换码 |

---

## 五、 前台与管理后台界面规范 (Frontend & Admin UI Specs)

### 1. 前台数字资产展架页 (`/reports` 或 `/whitepapers`)
* **头部分类过滤器**：`全部` | `年度重磅白皮书` | `工程架构资产包` | `评测基准数据集`；
* **商品卡片矩阵**：
  - 高质感封面图悬浮上浮效果；
  - 核心亮点标签（如“186页实测 / 48项跑分”）；
  - 定价呈现：`¥199` 划线价 `¥399`，右上角醒目标注 `PRO 会员免费直通` 金色标识；
  - 交互点击直通详情落地页。

### 2. 白皮书单品沉浸落地页 (`/reports/:slug`)
* **首屏沉浸导读**：大标题、作者团队、发布时间、预估通读时长、执行摘要；
* **交互式目录组件 (TOC Accordion)**：清晰展开各章节大纲；
* **免密试读内容区**：排版精美的 Markdown 渲染，附带架构对比高清图预览；
* **双轨转化拦截墙**：试读完毕后展示转化卡，提供单品购买、PRO 开通和激活码兑换三条路径；
* **解锁后阅读面板**：购买或 PRO 解锁后无缝切换为完整阅读模式，并提供带有防伪签名的「下载高清 PDF 离线报告」悬浮按钮。

### 3. 会员页 `/pro` 权益升级整合
* 在个人与团队 PRO 会员权益首屏，追加顶级价值点：
  * **🌟 免费畅读历年全部重磅白皮书与工程资产包（单品总值超 ¥1,200）**；
  * 直观展示“开通年费会员比单独买两份报告更划算”的性价比心理防线。

### 4. 后台数字资产管控中枢 (`/admin/digital-products`)
* **资产管理表格**：展示封面缩略图、商品名称、分类、单价、累计销售人次、累计下载量、状态；
* **白皮书在线录入/编辑器**：
  - 基础字段（标题、副标题、Slug、价格、原价、预估时长）；
  - 附件上传（PDF / ZIP 文件上传，自动计算字节大小）；
  - 章节目录 JSON 编辑器与亮点配置；
  - 试读 Markdown 与完整全文 Markdown 双输入框；
* **单品激活码管理弹窗**：输入生成数量与商务备注，一键导出 CSV。

---

## 六、 实施路线图与验收测试标准 (Milestones & Acceptance Checklist)

```mermaid
flowchart TD
    M1["阶段一：数据库迁移与模型层<br/>· Migration 0048<br/>· digital_products<br/>· digital_product_entitlements<br/>· digital_product_keys"]
    M2["阶段二：后端存储与安全交付引擎<br/>· store.ts 增删改查与鉴权<br/>· PRO 0元解锁与兑换码核销<br/>· 防盗链安全下载流"]
    M3["阶段三：Fastify API 路由注册<br/>· 前台 /api/site/digital-products/*<br/>· 后台 /api/admin/digital-products/*"]
    M4["阶段四：前台落地页与展架开发<br/>· /reports 资产展架<br/>· /reports/:slug 沉浸落地页<br/>· TOC 目录树与双轨转化墙"]
    M5["阶段五：管理后台与商业矩阵联动<br/>· /admin/digital-products 管控<br/>· /pro 会员页价值锚点整合<br/>· 自动化测试套件验收"]

    M1 --> M2 --> M3 --> M4 --> M5
```

### 验收测试清单 (Acceptance Checklist)
1. **数据模型与 CRUD**：
   - [ ] 正确执行 Migration 0048 并创建 3 张新表；
   - [ ] 管理员可在后台创建、编辑、归档数字资产；
2. **权限判定与试读试看**：
   - [ ] 匿名访客访问 `/reports/:slug` 只能获取 `sample_markdown` 和公开目录；
   - [ ] 拥有单品购买权或有效 PRO 会员访问自动解锁 `full_markdown`；
3. **转化与兑换链路**：
   - [ ] PRO 会员点击「一键0元领取」成功建立拥有权记录；
   - [ ] 使用有效激活码 `QTR-RPT-xxxx` 成功兑换单品，且失效已用激活码；
4. **安全下载与防盗**：
   - [ ] 未授权用户访问下载接口返回 401/403；
   - [ ] 拥有者正常下载文件，原子递增下载计数，并记录最后下载时间；
5. **质量保证**：
   - [ ] `npm run typecheck` 0 报错；
   - [ ] 集成测试 `tests/digital-products.test.ts` 全绿通过。
