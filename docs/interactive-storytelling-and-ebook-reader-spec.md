# Quantara 旗舰级交互式叙事组件库与电子书深度阅读系统规范
# (Interactive Storytelling Components & eBook Reader Architecture Spec)

> **设计宗旨**：彻底打破传统科技媒体“干瘪平铺长图文”与“冷硬无交互 PDF”的阅读沉闷感。  
> 汲取 **OpenAI、Google DeepMind、Apple** 旗舰产品发布与顶级工程博客的精髓，将 Quantara 深度研报、大牛专访与行业白皮书全面跃升为**“沉浸式交互沙盘”**与**“出版物级交互电子书”**。

---

## 一、 核心设计哲学与视觉品味

1. **信息分层递进（Progressive Disclosure）**：
   - 拒绝将数万字干瘪技术细节一次性暴力倾倒给读者；
   - 采用“顶层场景 ➔ 特性摘要 ➔ 交互式数据/动态面板”的三级梯次呈现，让读者在探索中保持心流。
2. **克制高级的科技智库美学**：
   - 严格继承 Quantara 的设计语言：极简微光边框、冷调深色背景、克制的翡翠绿/天空蓝主色调；
   - 严禁低俗、花哨无意义的翻转动效，所有交互均服务于**“高密度硬核事实的直观呈现”**。
3. **桌面端震撼沉浸与移动端极致丝滑兼备**：
   - 桌面端具备大开大合的宽幅视差舞台与悬浮导轨；
   - 移动端天然自适应为触屏横向滑动、微胶囊吸顶与折叠抽屉，保证手机端单手阅读无障碍。

---

## 二、 交互组件库矩阵（基于旗舰级参考范式）

```mermaid
flowchart TD
    subgraph 组件矩阵["旗舰级交互组件库矩阵 (Interactive Suite)"]
        A["1. FeatureShowcase<br>沉浸式交互演示台 (OpenAI 范式)"]
        B["2. FloatingStickyToc<br>现代悬浮胶囊目录 (Google 范式)"]
        C["3. MediaCarousel<br>富媒体轮播画廊 (DeepMind 范式)"]
        D["4. EBookReader<br>沉浸式多章节电子书 (出版物级)"]
    end

    subgraph 接入载体["产品级内容载体"]
        Dossier["深度研报 (/library/:slug)"]
        Interview["大牛专访 (/interviews/:slug)"]
        Whitepaper["数字白皮书 (/products/:id)"]
    end

    A --> Dossier & Whitepaper
    B --> Dossier & Interview & Whitepaper
    C --> Dossier & Interview
    D --> Whitepaper & Dossier
```

---

### 2.1 组件 A：沉浸式特性切换演示台 (`FeatureShowcase`)
> **视觉原型**：OpenAI 开发者大会与产品特性交互展示台（参考图 1）

#### 1. 结构拓扑与布局
- **顶部场景胶囊选项卡（Pill Tabs）**：
  横向排列一级业务场景（如：`New ways of working`、`Build with Codex & the API`、`Customize ChatGPT with Plugins`、`Do more with subscription`）。
- **左侧特性垂直列表（Vertical Sub-Feature List）**：
  当前场景下的核心技术点（如：`dots`、`GPT-6.1 Sol`、`超高速`、`隐私智能`）。
  - 支持悬浮（Hover）或点击（Click）切换；
  - 选中项高亮显示，并即时展开 2~3 句浓缩的技术机制解读。
- **右侧宽幅动态卡片舞台（Dynamic Stage Card）**：
  随左侧项联动变换的沉浸式展示区：
  - 天空蓝/深色微光渐变圆角外壳（`rounded-3xl`）；
  - 内部嵌套逼真的交互式 UI 演示卡片、配置数据表格（如零数据保留策略表、AWS S3 验证状态）或微型仿真组件。

#### 2. 数据结构定义
```typescript
export interface FeatureShowcaseTab {
  id: string;
  tabLabel: string;
  badge?: string;
  subFeatures: Array<{
    id: string;
    title: string;
    descriptionZh: string;
    stage: {
      type: "table" | "code" | "metric_card" | "image";
      title?: string;
      caption?: string;
      tableData?: {
        headers: string[];
        rows: Array<Array<{ text: string; status?: "success" | "warning" | "neutral" }>>;
      };
      codeSnippet?: {
        language: string;
        code: string;
      };
      metricData?: Array<{ label: string; value: string; delta?: string }>;
      imageUrl?: string;
    };
  }>;
}
```

---

### 2.2 组件 B：现代悬浮胶囊目录导轨 (`FloatingStickyToc`)
> **视觉原型**：Google Developer Blog / DeepMind 现代博客悬浮目录卡片（参考图 2、图 4）

#### 1. 结构与动态特性
- **微悬浮圆角白底/深色卡片**：
  悬浮在文章正文左侧或右侧黄金视距（`sticky top-24`），独立投影（`shadow-md`），大圆角（`rounded-2xl`），与正文内容互不挤压。
- **动态折叠标题栏（Collapsible Header）**：
  顶部带 `In this article` 与可折叠微箭头 `˄ / ˅`，支持读者一键收缩目录以释放纯净视野。
- **实时视口滚动监听（Scrollspy）**：
  利用 `IntersectionObserver` 实时检测当前正在视口黄金区域的段落小节，精准在目录中亮起**科技蓝/翡翠绿指示文字与微指示条**，让读者在数万字长文中时刻保持“全图掌控”。
- **平滑定位**：点击目录任一项，页面以物理缓动平滑滚动至对应锚点，并自动聚焦。

---

### 2.3 组件 C：富媒体画廊轮播与进度滑块 (`RichMediaCarousel`)
> **视觉原型**：Google DeepMind 案例横向轮播与视频播放进度组件（参考图 3、图 4）

#### 1. 结构与动态特性
- **沉浸式媒体/视频播放卡片**：
  - 支持视频播放器封面或动态 GIF，中央带有醒目的半透明圆形播放按钮及精确时长角标（如 `▶ 1:21`）；
  - 卡片下方配有精炼解读文字，右侧附带精致的 `+` 展开按钮（展开深入代码推导或参数配置）。
- **长条滑动进度指示器（Progress Line Indicator）**：
  - 底部配有 `<` 与 `>` 圆形箭头翻页按钮；
  - 中间带有一条**横向细长动态进度条（Progress Slider）**，随轮播切换平滑填充变长，精准反映当前位置。
- **边缘透卡效果（Card Peek Effect）**：
  - 右侧边缘透出下一张卡片的 15% 边缘，视觉暗示读者“后方还有精彩内容”，极大提升滑动探索欲望。
- **相关推荐卡片流（Related Posts Carousel）**：
  - 带有发光渐变封面图、彩色分类 Tag 胶囊、标题与发布日期，支持横向连续平滑无缝滚动。

---

## 三、 深度电子书与多章节阅读系统架构 (eBook Reader)

### 3.1 架构层级（Book Hierarchy）
将长篇白皮书、年度专著与多卷研报从平铺长文升级为**结构化电子书模型**：
```
  《Quantara: 2026 大模型推理系统工程白皮书》
   ├── 卷一：底层算子与显存调度 (Volume I)
   │    ├── 第 1 章：PagedAttention 与显存碎片化清零
   │    └── 第 2 章：FP4/FP8 混合精度微内核实战
   ├── 卷二：推测解码与系统流水线 (Volume II)
   │    ├── 第 3 章：异步无损投机采样机制
   │    └── 第 4 章：长上下文全双工通信拓扑
   └── 卷三：生产集群落地与基准测评 (Volume III)
```

### 3.2 数据库契约与存储扩展
在现有 `library_articles` / `digital_products` 体系中增加多章节结构支持：
```sql
CREATE TABLE IF NOT EXISTS ebook_chapters (
  id              TEXT PRIMARY KEY,
  book_id         TEXT NOT NULL, -- 关联 library_articles(id) 或 digital_products(id)
  volume_title    TEXT NOT NULL DEFAULT '正文',
  chapter_index   INTEGER NOT NULL DEFAULT 1,
  title           TEXT NOT NULL,
  summary         TEXT,
  markdown        TEXT NOT NULL,
  html            TEXT NOT NULL,
  estimated_read_min INTEGER DEFAULT 5,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ebook_chapters_book_idx ON ebook_chapters(book_id, chapter_index ASC);
```

### 3.3 出版物级沉浸式阅读器界面（Reader Mode）
- **独立沉浸路由**：`/library/:slug/reader` 与 `/products/:id/reader`；
- **排版控制台（Typography Drawer）**：
  - **字体族**：学术衬线体（Georgia, Noto Serif SC） vs 现代非衬线体（Inter, PingFang SC）；
  - **字号阶梯**：14px / 16px / 18px / 20px / 22px；
  - **四色纸张主题**：
    - `深空极夜 (OLED Black)`：`#0a0a0a` 背景 + `#e5e5e5` 文字；
    - `暗夜冷灰 (Dark Slate)`：`#12151a` 背景 + `#d1d5db` 文字；
    - `护眼羊皮纸 (Warm Paper)`：`#fbf0d9` 背景 + `#2c251e` 文字；
    - `纯净晨曦 (Clean White)`：`#ffffff` 背景 + `#1f2937` 文字。
- **章节切换与进度记录**：
  - 左侧滑出全书目录抽屉，支持章节秒级跳转；
  - 自动向 `localStorage` 写入阅读断点（Chapter ID & 滚动百分比），再次打开弹窗提示：“检测到您上次阅读至《第3章》，是否继续？”

---

## 四、 Markdown 内容管道嵌入机制（无侵入语法）

为了让主理人或特工在撰写研报时能够轻松植入这些交互组件，设计轻量统一的自定义扩展块语法：

### 1. 嵌入特性演示台 (`FeatureShowcase`)
在 Markdown 文档中直接写：
````markdown
:::showcase
{
  "tabs": [
    {
      "tabLabel": "主动智能新范式",
      "subFeatures": [
        {
          "title": "隐私智能推理",
          "descriptionZh": "带隐私安全处理的零数据保留功能，支持离线自动安全审查。",
          "stage": {
            "type": "table",
            "tableData": {
              "headers": ["Project", "Retention Policy", "External Storage", "Status"],
              "rows": [
                [
                  { "text": "Production" },
                  { "text": "Zero Data Retention" },
                  { "text": "customer-records-prod" },
                  { "text": "Validated", "status": "success" }
                ]
              ]
            }
          }
        }
      ]
    }
  ]
}
:::
````

### 2. 嵌入富媒体画廊轮播 (`MediaCarousel`)
````markdown
:::carousel
{
  "items": [
    {
      "mediaType": "video",
      "coverUrl": "/media/mini-race.jpg",
      "duration": "1:21",
      "title": "多智能体桌面赛车推演",
      "caption": "通过 Antigravity 多智能体闭环，将真实桌面物体转化为可玩的微缩赛车赛道。"
    }
  ]
}
:::
````

---

## 五、 阶段性落地与开发实施路线图

```
┌────────────────────────────────────────────────────────┐
│ Phase 1: 交互组件库核心实现 (React + Tailwind)          │
│ · FeatureShowcase.tsx: 顶部Tab + 左侧列表 + 右侧舞台   │
│ · FloatingStickyToc.tsx: 浮动胶囊目录 + Scrollspy      │
│ · RichMediaCarousel.tsx: 轮播卡片 + 进度指示条 + Peek  │
└──────────────────────────┬─────────────────────────────┘
                           │
                           ▼
┌────────────────────────────────────────────────────────┐
│ Phase 2: Markdown 管道与研报/专访真实挂载               │
│ · 扩展 library/parse.ts 解析 :::showcase 与 :::carousel │
│ · 在 library-article.tsx 挂载 FloatingStickyToc        │
│ · 在研报示例中实装图 1、图 2、图 3、图 4 级交互内容    │
└──────────────────────────┬─────────────────────────────┘
                           │
                           ▼
┌────────────────────────────────────────────────────────┐
│ Phase 3: 电子书多章节沉浸阅读系统 (eBook Reader)        │
│ · 数据库迁移: ebook_chapters 多章节支持                │
│ · 沉浸式阅读器路由: /library/:slug/reader              │
│ · 字体/字号/四色主题控制台 + 进度断点续读              │
└──────────────────────────┬─────────────────────────────┘
                           │
                           ▼
┌────────────────────────────────────────────────────────┐
│ Phase 4: 全流程自动化测试与验证                        │
│ · 单元测试: tests/ebook-and-interactive-ui.test.ts     │
│ · 全单体 0 报错验证: npm run typecheck                 │
└────────────────────────────────────────────────────────┘
```
