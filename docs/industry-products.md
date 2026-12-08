# 「行业产品」模块架构与实现全景规范设计书 (Industry Products Specification)

> **版本**：v1.0.0  
> **状态**：设计完成 · 已实施落地  
> **所属系统**：Quantara 全栈内容系统  
> **设计目标**：构建兼具「产品动态速递」、「主理人原创深度文章/视频」与「高价值外部精选推荐」的复合型 AI 行业产品智库。

---

## 目录
1. [产品定位与核心价值](#一-产品定位与核心价值)
2. [内容矩阵与形态定义](#二-内容矩阵与形态定义)
3. [数据库与存储架构设计 (PostgreSQL)](#三-数据库与存储架构设计)
4. [类型契约与接口协议 (Contracts)](#四-类型契约与接口协议)
5. [后端服务与 API 规范](#五-后端服务与-api-规范)
6. [前台读者端页面与交互设计 (Web UX/UI)](#六-前台读者端页面与交互设计)
7. [后台管理系统与发布工作台 (Admin CMS)](#七-后台管理系统与发布工作台)
8. [分阶段实施与开发路线图 (Roadmap)](#八-分阶段实施与开发路线图)

---

## 一、 产品定位与核心价值

当前很多资讯站的产品模块往往沦为简单的“爬虫抓取列表”或“冰冷的产品导航黄页”，缺乏观点厚度与深度筛选。

本项目「行业产品」模块的定位是 **带有主理人品味与深度分析的 AI 行业产品观察专栏与智库**：

```mermaid
graph TD
    A["「行业产品」模块 (Hub)"] --> B["1. 原创深度专栏<br/>(站长/编辑独家输出)"]
    A --> C["2. 精选好文/视频推荐<br/>(他山之石 + 主理人点评)"]
    A --> D["3. 行业与产品雷达<br/>(高频发版与商业化风向)"]
    
    B --> B1["深度产品架构拆解长文"]
    B --> B2["实操体验与对比评测视频"]
    
    C --> C1["全网优质深度研报/好文"]
    C --> C2["创始人访谈/海外硬核视频"]
    C --> C3["附带专属「主理人推荐理由」"]
    
    D --> D1["重大产品发布与大版本更新"]
    D --> D2["商业化变现与投融资里程碑"]
```

### 核心亮点：
1. **主客体兼顾**：既有自己的独家原创产出，也包容全网最顶级的行业优质内容。
2. **多模态融合**：同一信息流中自然整合“图文长文”、“内嵌视频/播客”与“高频短讯”。
3. **主理人点评增值**：精选外部内容不是机械转载，而是带有专属的「主理人点评/核心洞察」，构建网站独特的品味护城河。
4. **全端暗色模式原生适配**：严格基于站点 `app.css` 报刊级语义变量，保证极致对比度与美感。

---

## 二、 内容矩阵与形态定义

内容由 **来源属性（Source Type）** 与 **媒体形态（Media Type）** 两大正交维度组成：

| 来源属性 (`source_type`) | 标识文字 | 典型场景 | 核心字段要求 |
| :--- | :--- | :--- | :--- |
| **`original`** (原创出品) | `原创` / `独家` | 站长撰写的深度评测、架构分析、自制实操视频 | 完整 Markdown 正文、作者署名（默认为站长）、置顶推荐权限 |
| **`curated`** (精选收录) | `精选` / `推荐` | 别处发表的高质量长文、海外优质视频、深度访谈 | 原作者与出处、原文外链、**主理人推荐理由（必填）**、核心观点摘要 |
| **`dynamic`** (动态速递) | `动态` / `雷达` | 产品大版本发布（Changelog）、重磅升级、融资事件 | 简洁速递文案、涉及产品名、版本号、外链速达 |

| 媒体形态 (`media_type`) | 表现形式 | 页面交互 |
| :--- | :--- | :--- |
| **`article`** (深度图文) | 标题 + 导读 + 预估阅读耗时 + Markdown 完整排版 | 点击进入标准报刊阅读模式，左侧目录/右侧摘要导读 |
| **`video`** (视频解说) | 标题 + 封面大图 + 播放时长角标 + 视频平台来源 | 详情页无缝内嵌播放（B站/YouTube/本地），下方配图文时间轴 |
| **`brief`** (短讯速递) | 时间轴卡片 + 核心变动要点 + 快捷外链 | 适合快节奏浏览，可直接在列表页展开完整信息 |

---

## 三、 数据库与存储架构设计

采用专有数据表 `product_insights`，不污染爬虫抓取的底层新闻表，保证纯净的管理控制和灵活拓展。

### 1. 表结构迁移定义 (`database/migrations/0042_product_insights.sql`)

```sql
CREATE TABLE IF NOT EXISTS product_insights (
  id                text PRIMARY KEY,
  slug              text UNIQUE NOT NULL,
  title             text NOT NULL CHECK (char_length(title) > 0),
  source_type       text NOT NULL CHECK (source_type IN ('original', 'curated', 'dynamic')),
  media_type        text NOT NULL CHECK (media_type IN ('article', 'video', 'brief')),
  author            text NOT NULL DEFAULT '主理人',
  author_title      text,
  source_name       text,
  original_url      text,
  video_platform    text CHECK (video_platform IS NULL OR video_platform IN ('bilibili', 'youtube', 'local', 'other')),
  video_id          text,
  video_embed_url   text,
  video_duration    text,
  cover_url         text,
  summary           text NOT NULL DEFAULT '',
  curator_comment   text,
  content_markdown  text NOT NULL DEFAULT '',
  content_html      text NOT NULL DEFAULT '',
  reading_minutes   integer NOT NULL DEFAULT 5,
  product_tags      jsonb NOT NULL DEFAULT '[]'::jsonb,
  category          text NOT NULL DEFAULT 'AI应用',
  status            text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  is_featured       boolean NOT NULL DEFAULT false,
  featured_order    integer NOT NULL DEFAULT 0,
  view_count        integer NOT NULL DEFAULT 0,
  published_at      timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS product_insights_pub_idx
  ON product_insights (published_at DESC, id)
  WHERE status = 'published';

CREATE INDEX IF NOT EXISTS product_insights_source_type_idx
  ON product_insights (source_type, published_at DESC)
  WHERE status = 'published';

CREATE INDEX IF NOT EXISTS product_insights_media_type_idx
  ON product_insights (media_type, published_at DESC)
  WHERE status = 'published';

CREATE INDEX IF NOT EXISTS product_insights_featured_idx
  ON product_insights (featured_order DESC, published_at DESC)
  WHERE is_featured = true AND status = 'published';

CREATE INDEX IF NOT EXISTS product_insights_tags_idx
  ON product_insights USING gin (product_tags);
```

---

## 四、 类型契约与接口协议 (Contracts)

在 `packages/contracts/src/products.ts` 中声明共享类型契约：

```typescript
export type ProductSourceType = "original" | "curated" | "dynamic";
export type ProductMediaType = "article" | "video" | "brief";
export type ProductStatus = "draft" | "published" | "archived";
export type VideoPlatform = "bilibili" | "youtube" | "local" | "other";

export interface ProductInsightSummary {
  id: string;
  slug: string;
  title: string;
  sourceType: ProductSourceType;
  mediaType: ProductMediaType;
  author: string;
  authorTitle: string | null;
  sourceName: string | null;
  originalUrl: string | null;
  videoPlatform: VideoPlatform | null;
  videoId: string | null;
  videoDuration: string | null;
  coverUrl: string | null;
  summary: string;
  curatorComment: string | null;
  productTags: string[];
  category: string;
  readingMinutes: number;
  status: ProductStatus;
  isFeatured: boolean;
  featuredOrder: number;
  viewCount: number;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProductInsightDetail extends ProductInsightSummary {
  videoEmbedUrl: string | null;
  contentMarkdown: string;
  contentHtml: string;
}
```

---

## 五、 后端服务与 API 规范

### 1. 服务端模块划分 (`packages/backend/src/products/`)
- `store.ts`: 针对 `product_insights` 的数据库 CRUD 操作、双轴标签过滤与浏览量递增。
- `embed.ts`: 智能解析 Bilibili（BV号/链接）、YouTube（Video ID/链接），自动生成安全内嵌 iframe URL。
- `index.ts`: 聚合导出。

### 2. API 路由规划

| 路径 | 方法 | 权限 | 说明 |
| :--- | :--- | :--- | :--- |
| `/api/site/products` | `GET` | 公开 | 前台分页列表，支持 `sourceType`, `mediaType`, `tag`, `page` 过滤 |
| `/api/site/products/:id` | `GET` | 公开 | 前台详情页数据（根据 ID 或 slug），自增浏览量 |
| `/api/admin/products` | `GET` | 管理员 | 后台全量列表，含草稿与统计 |
| `/api/admin/products` | `POST` | 管理员 | 创建新条目（原创/精选/动态） |
| `/api/admin/products/:id` | `GET` | 管理员 | 获取编辑详情 |
| `/api/admin/products/:id` | `PUT` | 管理员 | 保存/更新条目 |
| `/api/admin/products/:id` | `DELETE` | 管理员 | 删除条目 |

---

## 六、 前台读者端页面与交互设计

前台包含两大核心路由：**主列表专栏枢纽页** 与 **详情阅读/播放页**。

### 1. 主页 `/products` (产品智库枢纽)
- **🌟 重磅置顶 (Hero Featured Focus)**：大卡片展台，展示最新原创拆解或重磅视频。
- **筛选控制台 (Dual-Axis Filter)**：
  - 来源轴：全部 / 原创出品 / 精选收录 / 行业动态
  - 形态轴：全部 / 深度图文 / 视频解说 / 动态短讯
  - 标签流：热门关联产品标签（支持单选或重置）。
- **杂志式卡片瀑布流 (Magazine Grid)**：
  - 视频卡片带有平台来源角标与时长；
  - 精选好文带有主理人金色引语卡片；
  - 动态卡片带有高频雷达要点。

### 2. 详情页 `/products/:id` (沉浸式阅读与视频播放)
- 面包屑导航与元数据。
- 视频播放器嵌入（YouTube / Bilibili 自适应全宽响应式播放器）。
- 主理人导读与推荐理由专属 Callout。
- Markdown 正文排版与原站外链。
- 底部 PRO 订阅转化指引卡。

---

## 七、 后台管理系统与发布工作台 (Admin CMS)

1. **后台列表 `/admin/products`**：表格化管理、置顶状态指示、状态过滤与新建入口。
2. **发布工作台 `/admin/products/new` & `/admin/products/:id`**：
   - 动态表单：在选择原创、精选、视频时自动展开相关字段。
   - 桌面右侧实时卡片模拟器，所见即所得。
