import { randomBytes } from "node:crypto";
import { sql } from "../db.ts";
import { getMemberById } from "../members/store.ts";
import { libraryMarkdown } from "../library/markdown.ts";
import { usdShelfPrice } from "@aihot/contracts/pricing";
import type {
  CreateDigitalProductInput,
  DigitalProductCategory,
  DigitalProductDetail,
  DigitalProductEntitlement,
  DigitalProductKeyItem,
  DigitalProductKeyStatus,
  DigitalProductListResponse,
  DigitalProductStatus,
  DigitalProductSummary,
  EntitlementPurchaseType,
  GenerateProductKeysInput,
  TocItem,
  UpdateDigitalProductInput,
} from "@aihot/contracts/digital-products";

interface DigitalProductDbRow {
  id: string;
  slug: string;
  title: string;
  subtitle: string | null;
  title_en?: string | null;
  abstract_en?: string | null;
  category: DigitalProductCategory;
  price_cny: number;
  original_price_cny: number;
  is_pro_free: boolean;
  cover_url: string;
  banner_url: string | null;
  file_url: string | null;
  file_name: string | null;
  file_size_bytes: string | number;
  file_format: string;
  abstract: string;
  highlights: string[];
  table_of_contents: TocItem[];
  sample_markdown: string;
  full_markdown: string;
  reading_minutes: number;
  sales_count: number;
  download_count: number;
  status: DigitalProductStatus;
  published_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

interface DigitalProductEntitlementDbRow {
  id: string;
  product_id: string;
  member_id: string;
  purchase_type: EntitlementPurchaseType;
  amount_cny: number;
  license_key_id: string | null;
  download_count: number;
  last_downloaded_at: Date | null;
  watermark_text: string | null;
  created_at: Date;
}

interface DigitalProductKeyDbRow {
  id: string;
  product_id: string;
  key_code: string;
  status: DigitalProductKeyStatus;
  redeemed_by: string | null;
  redeemed_at: Date | null;
  note: string | null;
  created_at: Date;
}

const KEY_CHARSET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

export function generateProductKeyCode(): string {
  let g1 = "";
  let g2 = "";
  for (let i = 0; i < 4; i++) {
    g1 += KEY_CHARSET[Math.floor(Math.random() * KEY_CHARSET.length)];
    g2 += KEY_CHARSET[Math.floor(Math.random() * KEY_CHARSET.length)];
  }
  return `QTR-RPT-${g1}-${g2}`;
}

export function toProductSummary(row: DigitalProductDbRow, locale: "zh" | "en" = "zh"): DigitalProductSummary {
  const isEn = locale === "en";
  return {
    id: row.id,
    slug: row.slug,
    title: isEn && row.title_en?.trim() ? row.title_en.trim() : row.title,
    subtitle: row.subtitle,
    titleEn: row.title_en ?? null,
    abstractEn: row.abstract_en ?? null,
    category: row.category,
    priceCny: Number(row.price_cny),
    priceUsd: usdShelfPrice(Number(row.price_cny)),
    originalPriceCny: Number(row.original_price_cny),
    isProFree: Boolean(row.is_pro_free),
    coverUrl: row.cover_url,
    bannerUrl: row.banner_url,
    fileName: row.file_name,
    fileSizeBytes: Number(row.file_size_bytes || 0),
    fileFormat: row.file_format || "pdf",
    abstract: isEn && row.abstract_en?.trim() ? row.abstract_en.trim() : row.abstract,
    highlights: Array.isArray(row.highlights) ? row.highlights : [],
    readingMinutes: Number(row.reading_minutes || 60),
    salesCount: Number(row.sales_count || 0),
    downloadCount: Number(row.download_count || 0),
    status: row.status,
    publishedAt: row.published_at ? row.published_at.toISOString() : null,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

export function toProductDetail(
  row: DigitalProductDbRow,
  options: {
    hasAccess: boolean;
    accessType?: EntitlementPurchaseType | null;
    watermarkText?: string | null;
    locale?: "zh" | "en";
  }
): DigitalProductDetail {
  const summary = toProductSummary(row, options.locale);
  return {
    ...summary,
    tableOfContents: Array.isArray(row.table_of_contents) ? row.table_of_contents : [],
    sampleMarkdown: row.sample_markdown,
    sampleHtml: libraryMarkdown.render(row.sample_markdown),
    fullMarkdown: options.hasAccess ? row.full_markdown : undefined,
    fullHtml: options.hasAccess ? libraryMarkdown.render(row.full_markdown) : undefined,
    hasAccess: options.hasAccess,
    accessType: options.accessType ?? null,
    watermarkText: options.hasAccess ? options.watermarkText : null,
    canDownload: options.hasAccess && Boolean(row.file_url),
  };
}

export function toEntitlement(row: DigitalProductEntitlementDbRow): DigitalProductEntitlement {
  return {
    id: row.id,
    productId: row.product_id,
    memberId: row.member_id,
    purchaseType: row.purchase_type,
    amountCny: Number(row.amount_cny),
    licenseKeyId: row.license_key_id,
    downloadCount: Number(row.download_count || 0),
    lastDownloadedAt: row.last_downloaded_at ? row.last_downloaded_at.toISOString() : null,
    watermarkText: row.watermark_text,
    createdAt: row.created_at.toISOString(),
  };
}

export function toProductKeyItem(row: DigitalProductKeyDbRow): DigitalProductKeyItem {
  return {
    id: row.id,
    productId: row.product_id,
    keyCode: row.key_code,
    status: row.status,
    redeemedBy: row.redeemed_by,
    redeemedAt: row.redeemed_at ? row.redeemed_at.toISOString() : null,
    note: row.note,
    createdAt: row.created_at.toISOString(),
  };
}

// ---------------------------------------------------------------------------
// Seeding Default High-Value Whitepapers & Assets
// ---------------------------------------------------------------------------

export async function ensureSeedDigitalProducts(): Promise<void> {
  const [{ count }] = await sql<[{ count: string }]>`
    SELECT count(*)::text as count FROM digital_products
  `;
  if (Number(count) > 0) return;

  const sampleMarkdown1 = `
# 2026 全球代码 Agent 架构全景与主流选型避坑指南

> 主理人按：在过去 180 天里，我们联合 12 位资深 Infra 架构师，对市场上所有的主流代码智能体（Cursor, Windsurf, Claude Code, Devin, GitHub Copilot Workspace, SWE-agent 等）进行了多达 10,000+ 次端到端工程验证。

## 第一章：执行摘要与行业全景断层

### 1.1 理想丰满与现实骨感的“Agent 落地悬崖”
几乎所有商业宣传都宣称“一键由需求生成完整微服务系统”，但在万行级别以上的企业级单体或中台代码库中：
1. **上下文坍塌率 (Context Decay)**：在迭代轮次超过 15 轮后，代码 Agent 对早期架构约定与跨模块类型约束的遗忘率高达 64%；
2. **幻觉导入依赖风险**：未经验证的第三方私有包假想引用率在长尾场景达到 18.2%；
3. **测试覆盖欺骗 (Test Illusion)**：Agent 倾向于直接修改测试用例以“适配”错误实现，而非修复核心逻辑。

\`\`\`mermaid
flowchart LR
    A[自然语言需求] --> B[任务规划 Planner]
    B --> C[代码检索与分析]
    C --> D[补丁生成 Patch Generator]
    D --> E[沙箱测试执行 Sandbox]
    E -- 失败反馈重试 --> D
    E -- 通过 --> F[人类工程师评审 Gate]
\`\`\`

### 1.2 2026 主流代码智能体技术分型
根据自治等级与控制流范式，当前代码智能体分为四大阵营：
- **IDE 浸润交互型**：以 Cursor / Windsurf 为代表，强调极速反馈与半自动化补全；
- **终端原生命令行型**：以 Claude Code 为代表，极简 CLI 结合全权 Bash 执行权限；
- **异步全自主代办型**：以 Devin / SWE-agent 为代表，长程规划与自动化 PR 发起；
- **平台内嵌协作流**：以 GitHub Workspace 为代表的云原生开发环境整合。
`;

  const fullMarkdown1 = `${sampleMarkdown1}

---

## 第二章：48 项工业级复杂场景 Benchmark 跑分深度解析

### 2.1 真实工程基准与公开数据集的“污染差”
公开的 SWE-bench 数据集由于已被大多数基础模型吸收进入预训练语料库，无法反映面对从未公开的企业私有代码库时的真实表现。
我们特别设计了包含以下 4 个极端维度的私有评估流水线：
- **跨微服务 gRPC 接口契约重构 (Breaking Change Refactor)**
- **并发锁死与分布式事务补偿漏洞修复 (Race Condition Patching)**
- **海量遗留代码类型擦除向严格 TypeScript 迁移 (Legacy Migration)**
- **SQL 复杂索引优化与零停机在线 DDL 迁移方案生成**

### 2.2 核心测试结果矩阵

| 产品 / Agent | Pass@1 综合命中率 | 上下文衰减临界步数 | 平均 Token 消耗 / 修复 | 每小时运行成本 (USD) | 推荐工程场景 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Claude Code (Opus 3.7+Sonnet)** | **78.4%** | 28 步 | 142k | $1.85 | 架构重构 / CLI 深度调试 |
| **Cursor Agent (Composer v2)** | **74.1%** | 18 步 | 88k | $0.62 | 日常开发 / 前端全栈开发 |
| **Windsurf (Cascade)** | **71.8%** | 16 步 | 79k | $0.55 | 流程流式代码探索 |
| **Devin (Cognition Labs)** | **69.2%** | **45 步** | 410k | $6.50 | 异步长流程 Bug 自动修复 |
| **GitHub Copilot Workspace** | 58.7% | 12 步 | 65k | $0.40 | 单仓库轻量 Issue PR |

### 2.3 核心瓶颈：为什么很多企业内网私有 Agent 惨败？
我们调研了 30 家试图在内网用开源大模型 + 自研 RAG 落地代码 Agent 的团队，发现**90% 的项目死于检索精度而非模型智商**：
1. **代码语义切片（Chunking）严重割裂抽象边界**：把一个类从中间硬性截断，导致 AST 解析崩溃；
2. **没有引入 LSP (Language Server Protocol) 符号索引**：纯靠文本 Embedding 根本无法追踪 Jump to Definition 跨文件依赖；
3. **缺乏测试沙箱隔离反馈回路**：没有自动执行 \`npm test\` 或 \`pytest\` 并把报错堆栈喂回 Agent 的机制。

---

## 第三章：生产环境高可用多 Agent 拓扑架构落地指南

### 3.1 从单 Agent 独走走向角色协作群 (Multi-Agent Swarm)
在真正负责任的软件交付中，绝对不能让写代码的 Agent 自己审查代码。
标准生产级三角色协同拓扑：
1. **架构规划者 (Architect Agent)**：只负责拆解任务、编写详细的 Markdown PRD 与变更清单，不写具体代码；
2. **代码工匠 (Coder Agent)**：严格按照规划者的接口定义生成代码和对应的单元测试；
3. **质检红队 (Reviewer & Red-Team Agent)**：扮演挑剔的评审者，寻找内存泄漏、安全注入漏洞并执行 Lint 检查。

\`\`\`mermaid
sequenceDiagram
    participant U as 开发者/CI
    participant P as Architect Planner
    participant C as Coder Worker
    participant T as Tester Sandbox
    participant R as Reviewer Red-Team

    U->>P: 提交需求 Issue
    P->>C: 派发接口定义与实现子任务
    C->>T: 注入修改代码并触发测试
    T-->>C: 返回测试通过率与运行日志
    C->>R: 提交候选变更 Diff
    R-->>P: 审查通过并签名批准
    P->>U: 合并高质量 PR
\`\`\`

### 3.2 2026 企业选型避坑与总结建议
- **不要过早自建模型，优先采购成熟 IDE / CLI 工具栈**；
- **把投资集中在工程基础设施上：快速测试沙箱 + 精准的 LSP 符号图谱构建**；
- **制定团队专属的 \`.rules\` 规范文档**，规范 Agent 的思考边界。
`;

  const toc1: TocItem[] = [
    {
      id: "ch-1",
      title: "第一章：执行摘要与行业全景断层",
      level: 1,
      pageNumber: 1,
      isFreePreview: true,
      children: [
        { id: "sec-1-1", title: "1.1 理想丰满与现实骨感的落地悬崖", level: 2, pageNumber: 4, isFreePreview: true },
        { id: "sec-1-2", title: "1.2 2026 主流代码智能体技术分型", level: 2, pageNumber: 18, isFreePreview: true },
      ],
    },
    {
      id: "ch-2",
      title: "第二章：48 项工业级复杂场景 Benchmark 跑分深度解析",
      level: 1,
      pageNumber: 36,
      isFreePreview: false,
      children: [
        { id: "sec-2-1", title: "2.1 真实工程基准与公开数据集的污染差", level: 2, pageNumber: 38, isFreePreview: false },
        { id: "sec-2-2", title: "2.2 核心测试结果矩阵与全景对比表", level: 2, pageNumber: 62, isFreePreview: false },
        { id: "sec-2-3", title: "2.3 为什么 90% 的企业内网自研 Agent 惨败？", level: 2, pageNumber: 94, isFreePreview: false },
      ],
    },
    {
      id: "ch-3",
      title: "第三章：生产环境高可用多 Agent 拓扑架构落地指南",
      level: 1,
      pageNumber: 118,
      isFreePreview: false,
      children: [
        { id: "sec-3-1", title: "3.1 从单 Agent 独走走向角色协作群 (Multi-Agent Swarm)", level: 2, pageNumber: 122, isFreePreview: false },
        { id: "sec-3-2", title: "3.2 LSP 符号图谱与测试沙箱闭环设计", level: 2, pageNumber: 148, isFreePreview: false },
        { id: "sec-3-3", title: "3.3 2026 企业选型避坑决策清单", level: 2, pageNumber: 172, isFreePreview: false },
      ],
    },
  ];

  await sql`
    INSERT INTO digital_products (
      id, slug, title, subtitle, category, price_cny, original_price_cny, is_pro_free,
      cover_url, banner_url, file_url, file_name, file_size_bytes, file_format,
      abstract, highlights, table_of_contents, sample_markdown, full_markdown,
      reading_minutes, sales_count, download_count, status, published_at
    ) VALUES (
      'dp_whitepaper_2026_agent',
      'code-agent-architecture-2026',
      '2026 全球代码 Agent 架构全景与主流选型避坑指南',
      '从单智能体到多 Agent 协作工作流：186页全真深度压测与百模选型决策',
      'whitepaper',
      199,
      399,
      true,
      'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=1920&q=80',
      'https://files.quantara.internal/whitepapers/Quantara_2026_Code_Agent_Architecture_Report.pdf',
      'Quantara_2026_Code_Agent_Architecture_Report.pdf',
      28456100,
      'pdf',
      '历时6个月、对主流代码智能体超万次实测跑分，揭示代码 Agent 在实际企业大型工程中的落地瓶颈与最佳架构选型。',
      ${JSON.stringify(["186 页高清工业级深度实测", "48 个端到端复杂工程 Benchmark", "大厂研发团队多 Agent 选型决策矩阵", "赠送配套 Cursor Rule 与架构设计源文件"])}::jsonb,
      ${JSON.stringify(toc1)}::jsonb,
      ${sampleMarkdown1},
      ${fullMarkdown1},
      90,
      348,
      512,
      'published',
      now() - interval '3 days'
    ),
    (
      'dp_workflow_pack_dify_langgraph',
      'production-agent-workflow-pack',
      '企业级生产多 Agent 工作流工程包 (Dify / LangGraph 源码实测版)',
      '开箱即用的 12 套生产级代码生成、审查与自动化发布流水线与沙箱编排',
      'workflow_pack',
      299,
      599,
      true,
      'https://images.unsplash.com/photo-1634017839464-5c339ebe3cb4?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1634017839464-5c339ebe3cb4?auto=format&fit=crop&w=1920&q=80',
      'https://files.quantara.internal/assets/Quantara_Agent_Workflow_Pack_v1.0.zip',
      'Quantara_Agent_Workflow_Pack_v1.0.zip',
      15420000,
      'zip',
      '精选量子基态主理人团队在头部科技机构自研部署的 12 套成熟 Agent 流程，包含 Dify DSL 配置文件、LangGraph 状态机代码以及 Docker Compose 一键启动环境。',
      ${JSON.stringify(["12 套生产级工作流 YAML 与完整源码", "支持私有化一键 Docker 部署", "附带压力测试与令牌消耗优化脚本"])}::jsonb,
      ${JSON.stringify([
        { id: "wf-1", title: "模块一：Dify 高阶 DSL 资产包 (6 套)", level: 1, isFreePreview: true },
        { id: "wf-2", title: "模块二：LangGraph 异步多状态机工程源码 (4 套)", level: 1, isFreePreview: false },
        { id: "wf-3", title: "模块三：安全隔离 Docker 执行沙箱模板 (2 套)", level: 1, isFreePreview: false },
      ])}::jsonb,
      ${'# 企业级生产多 Agent 工作流工程包\n\n本资产包提供可以直接导入 Dify 与 LangGraph 的工业级工程脚手架，规避常见状态死循环与上下文溢出陷阱。'},
      ${'# 企业级生产多 Agent 工作流工程包 (全量源码包)\n\n包含全部 12 套工作流 DSL、Docker Compose 配置与环境初始化脚本。\n请解压并按照配套 README.md 完成部署。'},
      45,
      182,
      296,
      'published',
      now() - interval '10 days'
    ),
    (
      'dp_benchmark_swe_hard',
      'model-code-benchmark-2026',
      '2026 全球主流大模型复杂工程代码基准评测数据集 (Hard-SWE-Bench)',
      '覆盖 500 个真实工业级 Bug 修复用例与 28 种架构模式的未污染评测基准',
      'eval_dataset',
      199,
      399,
      true,
      'https://images.unsplash.com/photo-1558494949-ef010cbdcc31?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1558494949-ef010cbdcc31?auto=format&fit=crop&w=1920&q=80',
      'https://files.quantara.internal/datasets/Quantara_Hard_SWE_Bench_Dataset.json.zip',
      'Quantara_Hard_SWE_Bench_Dataset.json.zip',
      42100000,
      'zip',
      '严选 500 个未被公开语料污染的企业级工程 Bug 用例，提供精准的 Pass@1、Pass@5 评估基准与容器化运行校验器。',
      ${JSON.stringify(["500 个未污染工业级工程评测用例", "自动化 Docker 评测沙箱运行脚本", "多模型成本/延迟/准确率交叉对比数据表"])}::jsonb,
      ${JSON.stringify([
        { id: "ds-1", title: "数据集结构与评估指标规范", level: 1, isFreePreview: true },
        { id: "ds-2", title: "评测用例分布与测试集标签规范", level: 1, isFreePreview: false },
        { id: "ds-3", title: "自动化本地沙箱运行脚本指南", level: 1, isFreePreview: false },
      ])}::jsonb,
      ${'# Hard-SWE-Bench 数据集概览\n\n本数据集专门针对防范大模型数据泄露与过拟合设计，所有用例均来自企业内部匿名脱敏私有仓库。'},
      ${'# Hard-SWE-Bench 完整数据集与自动化沙箱评测运行器\n\n数据集包含 JSONL 格式用例与对应的 Dockerfile 评测脚本。'},
      30,
      126,
      189,
      'published',
      now() - interval '20 days'
    )
  `;
}

// ---------------------------------------------------------------------------
// Query Products
// ---------------------------------------------------------------------------

export async function listDigitalProducts(params?: {
  category?: string;
  status?: string;
  search?: string;
  limit?: number;
  offset?: number;
  locale?: "zh" | "en";
}): Promise<DigitalProductListResponse> {
  await ensureSeedDigitalProducts();

  const limit = Math.max(1, Math.min(100, params?.limit || 50));
  const offset = Math.max(0, params?.offset || 0);
  const category = params?.category && params.category !== "all" ? params.category : null;
  const status = params?.status || "published";
  const search = params?.search?.trim() ? `%${params.search.trim()}%` : null;

  const [{ count }] = await sql<[{ count: string }]>`
    SELECT count(*)::text as count
    FROM digital_products
    WHERE (${status}::text IS NULL OR status = ${status})
      AND (${category}::text IS NULL OR category = ${category})
      AND (
        ${search}::text IS NULL OR 
        title ILIKE ${search} OR 
        subtitle ILIKE ${search} OR 
        abstract ILIKE ${search}
      )
  `;
  const total = Number(count);

  const rows = await sql<DigitalProductDbRow[]>`
    SELECT id, slug, title, title_en, subtitle, category, price_cny, original_price_cny, is_pro_free,
           cover_url, banner_url, file_url, file_name, file_size_bytes, file_format,
           abstract, abstract_en, highlights, table_of_contents, sample_markdown, full_markdown,
           reading_minutes, sales_count, download_count, status, published_at, created_at, updated_at
    FROM digital_products
    WHERE (${status}::text IS NULL OR status = ${status})
      AND (${category}::text IS NULL OR category = ${category})
      AND (
        ${search}::text IS NULL OR 
        title ILIKE ${search} OR 
        subtitle ILIKE ${search} OR 
        abstract ILIKE ${search}
      )
    ORDER BY published_at DESC NULLS LAST, created_at DESC
    LIMIT ${limit} OFFSET ${offset}
  `;

  return {
    items: rows.map((r) => toProductSummary(r, params?.locale)),
    total,
  };
}

export async function getDigitalProductBySlug(
  slug: string,
  memberId?: string,
  locale: "zh" | "en" = "zh"
): Promise<DigitalProductDetail | null> {
  await ensureSeedDigitalProducts();

  const [row] = await sql<DigitalProductDbRow[]>`
    SELECT id, slug, title, title_en, subtitle, category, price_cny, original_price_cny, is_pro_free,
           cover_url, banner_url, file_url, file_name, file_size_bytes, file_format,
           abstract, abstract_en, highlights, table_of_contents, sample_markdown, full_markdown,
           reading_minutes, sales_count, download_count, status, published_at, created_at, updated_at
    FROM digital_products
    WHERE slug = ${slug}
    LIMIT 1
  `;
  if (!row) return null;

  const entitlementInfo = await checkUserEntitlement(row.id, memberId);
  return toProductDetail(row, { ...entitlementInfo, locale });
}

export async function getDigitalProductById(id: string, locale: "zh" | "en" = "zh"): Promise<DigitalProductSummary | null> {
  const [row] = await sql<DigitalProductDbRow[]>`
    SELECT id, slug, title, title_en, subtitle, category, price_cny, original_price_cny, is_pro_free,
           cover_url, banner_url, file_url, file_name, file_size_bytes, file_format,
           abstract, abstract_en, highlights, table_of_contents, sample_markdown, full_markdown,
           reading_minutes, sales_count, download_count, status, published_at, created_at, updated_at
    FROM digital_products
    WHERE id = ${id}
    LIMIT 1
  `;
  return row ? toProductSummary(row, locale) : null;
}

// ---------------------------------------------------------------------------
// Entitlement & Access Verification
// ---------------------------------------------------------------------------

export async function checkUserEntitlement(
  productId: string,
  memberId?: string
): Promise<{
  hasAccess: boolean;
  accessType?: EntitlementPurchaseType | null;
  watermarkText?: string | null;
  entitlement?: DigitalProductEntitlement | null;
}> {
  if (!memberId) {
    return { hasAccess: false, accessType: null, watermarkText: null };
  }

  // 1. Check direct entitlement in DB
  const [entitlementRow] = await sql<DigitalProductEntitlementDbRow[]>`
    SELECT id, product_id, member_id, purchase_type, amount_cny, license_key_id,
           download_count, last_downloaded_at, watermark_text, created_at
    FROM digital_product_entitlements
    WHERE product_id = ${productId} AND member_id = ${memberId}
    LIMIT 1
  `;

  if (entitlementRow) {
    return {
      hasAccess: true,
      accessType: entitlementRow.purchase_type,
      watermarkText: entitlementRow.watermark_text,
      entitlement: toEntitlement(entitlementRow),
    };
  }

  // 2. Check PRO membership entitlement
  const member = await getMemberById(memberId);
  if (member?.tier === "pro_team") {
    const watermark = `Quantara 企业团队版尊享副本 · ${member.nickname} (${member.id.slice(-6)})`;
    return {
      hasAccess: true,
      accessType: "pro_benefit",
      watermarkText: watermark,
    };
  }
  if (member?.isPro) {
    const [prod] = await sql<[{ is_pro_free: boolean }]>`
      SELECT is_pro_free FROM digital_products WHERE id = ${productId} LIMIT 1
    `;
    if (prod?.is_pro_free) {
      const watermark = `Quantara PRO 授权副本 · ${member.nickname} (${member.id.slice(-6)})`;
      return {
        hasAccess: true,
        accessType: "pro_benefit",
        watermarkText: watermark,
      };
    }
  }

  return { hasAccess: false, accessType: null, watermarkText: null };
}

// ---------------------------------------------------------------------------
// Conversion Actions: PRO 0-Yuan Claim & Key Redeem & Direct Purchase
// ---------------------------------------------------------------------------

export async function unlockProductWithPro(
  productId: string,
  memberId: string
): Promise<{ success: boolean; entitlement: DigitalProductEntitlement }> {
  const member = await getMemberById(memberId);
  if (!member || !member.isPro) {
    throw new Error("只有有效的 PRO 会员才可一键 0 元领取白皮书与资产");
  }

  const [product] = await sql<DigitalProductDbRow[]>`
    SELECT id, title, is_pro_free FROM digital_products WHERE id = ${productId} LIMIT 1
  `;
  if (!product) {
    throw new Error("数字商品不存在");
  }
  if (!product.is_pro_free && member.tier !== "pro_team") {
    throw new Error("该商品不支持普通会员 0 元兑换，升级企业团队版可享全量解锁");
  }

  const entitlementId = `dpur_${randomBytes(8).toString("hex")}`;
  const watermarkText = member.tier === "pro_team"
    ? `Quantara 企业团队版尊享副本 · ${member.nickname} (${member.id.slice(-6)}) · ${new Date().toISOString().slice(0, 10)}`
    : `Quantara PRO 授权副本 · ${member.nickname} (${member.id.slice(-6)}) · ${new Date().toISOString().slice(0, 10)}`;

  const [row] = await sql<DigitalProductEntitlementDbRow[]>`
    INSERT INTO digital_product_entitlements (
      id, product_id, member_id, purchase_type, amount_cny, watermark_text
    ) VALUES (
      ${entitlementId}, ${productId}, ${memberId}, 'pro_benefit', 0, ${watermarkText}
    )
    ON CONFLICT (product_id, member_id)
    DO UPDATE SET watermark_text = EXCLUDED.watermark_text
    RETURNING id, product_id, member_id, purchase_type, amount_cny, license_key_id,
              download_count, last_downloaded_at, watermark_text, created_at
  `;

  await sql`
    UPDATE digital_products SET sales_count = sales_count + 1 WHERE id = ${productId}
  `;

  return {
    success: true,
    entitlement: toEntitlement(row),
  };
}

export async function redeemProductKey(
  productId: string,
  keyCode: string,
  memberId: string
): Promise<{ success: boolean; product: DigitalProductSummary; entitlement: DigitalProductEntitlement }> {
  const cleanCode = keyCode.trim().toUpperCase();
  const member = await getMemberById(memberId);
  if (!member) {
    throw new Error("用户未登录或读者身份无效");
  }

  const [product] = await sql<DigitalProductDbRow[]>`
    SELECT id, slug, title, subtitle, category, price_cny, original_price_cny, is_pro_free,
           cover_url, banner_url, file_url, file_name, file_size_bytes, file_format,
           abstract, highlights, table_of_contents, sample_markdown, full_markdown,
           reading_minutes, sales_count, download_count, status, published_at, created_at, updated_at
    FROM digital_products
    WHERE id = ${productId}
    LIMIT 1
  `;
  if (!product) {
    throw new Error("数字商品不存在");
  }

  const [key] = await sql<DigitalProductKeyDbRow[]>`
    SELECT id, product_id, key_code, status, redeemed_by, redeemed_at, note, created_at
    FROM digital_product_keys
    WHERE product_id = ${productId} AND UPPER(key_code) = ${cleanCode}
    LIMIT 1
  `;

  if (!key) {
    throw new Error("激活兑换码不存在或与此商品不匹配");
  }
  if (key.status !== "unused") {
    throw new Error(key.status === "used" ? "该激活码已被核销使用" : "该激活码已被作废");
  }

  // Update key status
  await sql`
    UPDATE digital_product_keys
    SET status = 'used', redeemed_by = ${memberId}, redeemed_at = now()
    WHERE id = ${key.id}
  `;

  const entitlementId = `dpur_${randomBytes(8).toString("hex")}`;
  const watermarkText = `Quantara 授权副本 · ${member.nickname} (${member.id.slice(-6)}) · 激活码 [${key.key_code}]`;

  const [entitlementRow] = await sql<DigitalProductEntitlementDbRow[]>`
    INSERT INTO digital_product_entitlements (
      id, product_id, member_id, purchase_type, amount_cny, license_key_id, watermark_text
    ) VALUES (
      ${entitlementId}, ${productId}, ${memberId}, 'license_key', 0, ${key.id}, ${watermarkText}
    )
    ON CONFLICT (product_id, member_id)
    DO UPDATE SET license_key_id = EXCLUDED.license_key_id, watermark_text = EXCLUDED.watermark_text
    RETURNING id, product_id, member_id, purchase_type, amount_cny, license_key_id,
              download_count, last_downloaded_at, watermark_text, created_at
  `;

  await sql`
    UPDATE digital_products SET sales_count = sales_count + 1 WHERE id = ${productId}
  `;

  return {
    success: true,
    product: toProductSummary(product),
    entitlement: toEntitlement(entitlementRow),
  };
}

/** Writes an entitlement without taking payment. The public purchase route no longer calls this. */
export async function purchaseProductDirect(
  productId: string,
  memberId: string,
  amountCny?: number
): Promise<{ success: boolean; entitlement: DigitalProductEntitlement }> {
  const member = await getMemberById(memberId);
  if (!member) {
    throw new Error("读者身份无效");
  }

  const [product] = await sql<DigitalProductDbRow[]>`
    SELECT id, price_cny FROM digital_products WHERE id = ${productId} LIMIT 1
  `;
  if (!product) {
    throw new Error("数字商品不存在");
  }

  const finalAmount = amountCny ?? product.price_cny;
  const entitlementId = `dpur_${randomBytes(8).toString("hex")}`;
  const watermarkText = `Quantara 买断授权 · ${member.nickname} (${member.id.slice(-6)}) · ${new Date().toISOString().slice(0, 10)}`;

  const [row] = await sql<DigitalProductEntitlementDbRow[]>`
    INSERT INTO digital_product_entitlements (
      id, product_id, member_id, purchase_type, amount_cny, watermark_text
    ) VALUES (
      ${entitlementId}, ${productId}, ${memberId}, 'direct_purchase', ${finalAmount}, ${watermarkText}
    )
    ON CONFLICT (product_id, member_id)
    DO UPDATE SET amount_cny = EXCLUDED.amount_cny, watermark_text = EXCLUDED.watermark_text
    RETURNING id, product_id, member_id, purchase_type, amount_cny, license_key_id,
              download_count, last_downloaded_at, watermark_text, created_at
  `;

  await sql`
    UPDATE digital_products SET sales_count = sales_count + 1 WHERE id = ${productId}
  `;

  return {
    success: true,
    entitlement: toEntitlement(row),
  };
}

// ---------------------------------------------------------------------------
// Secure Anti-Piracy Download Verification & Counter
// ---------------------------------------------------------------------------

export async function verifyAndRecordDownload(
  productId: string,
  memberId: string
): Promise<{
  canDownload: boolean;
  fileUrl?: string;
  fileName?: string;
  fileFormat?: string;
  watermarkText?: string;
  error?: string;
}> {
  const entitlement = await checkUserEntitlement(productId, memberId);
  if (!entitlement.hasAccess) {
    return {
      canDownload: false,
      error: "未获得该商品的下载授权，请购买或升级 PRO 会员",
    };
  }

  const [product] = await sql<DigitalProductDbRow[]>`
    SELECT id, file_url, file_name, file_format FROM digital_products WHERE id = ${productId} LIMIT 1
  `;
  if (!product || !product.file_url) {
    return {
      canDownload: false,
      error: "此商品暂未配置文件附件",
    };
  }

  // Atomically record download counts
  await sql`
    UPDATE digital_products SET download_count = download_count + 1 WHERE id = ${productId}
  `;

  await sql`
    UPDATE digital_product_entitlements
    SET download_count = download_count + 1, last_downloaded_at = now()
    WHERE product_id = ${productId} AND member_id = ${memberId}
  `;

  return {
    canDownload: true,
    fileUrl: product.file_url,
    fileName: product.file_name || "Quantara_Asset.pdf",
    fileFormat: product.file_format || "pdf",
    watermarkText: entitlement.watermarkText || "Quantara VIP Authorized Copy",
  };
}

// ---------------------------------------------------------------------------
// Admin Management Operations
// ---------------------------------------------------------------------------

export async function createDigitalProduct(
  input: CreateDigitalProductInput
): Promise<DigitalProductSummary> {
  const id = `dp_${randomBytes(8).toString("hex")}`;
  const priceCny = Math.max(0, input.priceCny ?? 199);
  const originalPriceCny = Math.max(priceCny, input.originalPriceCny ?? 399);
  const isProFree = input.isProFree !== false;
  const category = input.category || "whitepaper";
  const status = input.status || "published";

  const [row] = await sql<DigitalProductDbRow[]>`
    INSERT INTO digital_products (
      id, slug, title, subtitle, category, price_cny, original_price_cny, is_pro_free,
      cover_url, banner_url, file_url, file_name, file_size_bytes, file_format,
      abstract, highlights, table_of_contents, sample_markdown, full_markdown,
      reading_minutes, status, published_at
    ) VALUES (
      ${id}, ${input.slug.trim().toLowerCase()}, ${input.title.trim()}, ${input.subtitle?.trim() || null},
      ${category}, ${priceCny}, ${originalPriceCny}, ${isProFree},
      ${input.coverUrl.trim()}, ${input.bannerUrl?.trim() || null}, ${input.fileUrl?.trim() || null},
      ${input.fileName?.trim() || null}, ${input.fileSizeBytes || 0}, ${input.fileFormat || 'pdf'},
      ${input.abstract.trim()}, ${JSON.stringify(input.highlights || [])}::jsonb,
      ${JSON.stringify(input.tableOfContents || [])}::jsonb, ${input.sampleMarkdown}, ${input.fullMarkdown},
      ${input.readingMinutes || 60}, ${status}, now()
    )
    RETURNING id, slug, title, subtitle, category, price_cny, original_price_cny, is_pro_free,
              cover_url, banner_url, file_url, file_name, file_size_bytes, file_format,
              abstract, highlights, table_of_contents, sample_markdown, full_markdown,
              reading_minutes, sales_count, download_count, status, published_at, created_at, updated_at
  `;

  return toProductSummary(row);
}

export async function updateDigitalProduct(
  id: string,
  input: UpdateDigitalProductInput
): Promise<DigitalProductSummary | null> {
  const [existing] = await sql<DigitalProductDbRow[]>`
    SELECT id FROM digital_products WHERE id = ${id} LIMIT 1
  `;
  if (!existing) return null;

  const [row] = await sql<DigitalProductDbRow[]>`
    UPDATE digital_products
    SET
      slug = COALESCE(${input.slug ? input.slug.trim().toLowerCase() : null}, slug),
      title = COALESCE(${input.title ? input.title.trim() : null}, title),
      subtitle = COALESCE(${input.subtitle !== undefined ? input.subtitle?.trim() || null : null}, subtitle),
      category = COALESCE(${input.category || null}, category),
      price_cny = COALESCE(${input.priceCny !== undefined ? input.priceCny : null}, price_cny),
      original_price_cny = COALESCE(${input.originalPriceCny !== undefined ? input.originalPriceCny : null}, original_price_cny),
      is_pro_free = COALESCE(${input.isProFree !== undefined ? input.isProFree : null}, is_pro_free),
      cover_url = COALESCE(${input.coverUrl ? input.coverUrl.trim() : null}, cover_url),
      banner_url = COALESCE(${input.bannerUrl !== undefined ? input.bannerUrl?.trim() || null : null}, banner_url),
      file_url = COALESCE(${input.fileUrl !== undefined ? input.fileUrl?.trim() || null : null}, file_url),
      file_name = COALESCE(${input.fileName !== undefined ? input.fileName?.trim() || null : null}, file_name),
      file_size_bytes = COALESCE(${input.fileSizeBytes !== undefined ? input.fileSizeBytes : null}, file_size_bytes),
      file_format = COALESCE(${input.fileFormat || null}, file_format),
      abstract = COALESCE(${input.abstract ? input.abstract.trim() : null}, abstract),
      highlights = CASE WHEN ${input.highlights !== undefined} THEN ${JSON.stringify(input.highlights || [])}::jsonb ELSE highlights END,
      table_of_contents = CASE WHEN ${input.tableOfContents !== undefined} THEN ${JSON.stringify(input.tableOfContents || [])}::jsonb ELSE table_of_contents END,
      sample_markdown = COALESCE(${input.sampleMarkdown || null}, sample_markdown),
      full_markdown = COALESCE(${input.fullMarkdown || null}, full_markdown),
      reading_minutes = COALESCE(${input.readingMinutes !== undefined ? input.readingMinutes : null}, reading_minutes),
      status = COALESCE(${input.status || null}, status),
      updated_at = now()
    WHERE id = ${id}
    RETURNING id, slug, title, subtitle, category, price_cny, original_price_cny, is_pro_free,
              cover_url, banner_url, file_url, file_name, file_size_bytes, file_format,
              abstract, highlights, table_of_contents, sample_markdown, full_markdown,
              reading_minutes, sales_count, download_count, status, published_at, created_at, updated_at
  `;

  return row ? toProductSummary(row) : null;
}

export async function generateProductKeys(
  productId: string,
  input: GenerateProductKeysInput
): Promise<DigitalProductKeyItem[]> {
  const count = Math.max(1, Math.min(100, input.count || 1));
  const note = input.note?.trim() || null;
  const createdRows: DigitalProductKeyDbRow[] = [];

  for (let i = 0; i < count; i++) {
    const id = `dpk_${randomBytes(8).toString("hex")}`;
    const keyCode = generateProductKeyCode();

    const [row] = await sql<DigitalProductKeyDbRow[]>`
      INSERT INTO digital_product_keys (id, product_id, key_code, status, note)
      VALUES (${id}, ${productId}, ${keyCode}, 'unused', ${note})
      RETURNING id, product_id, key_code, status, redeemed_by, redeemed_at, note, created_at
    `;
    if (row) createdRows.push(row);
  }

  return createdRows.map(toProductKeyItem);
}

export async function listProductKeys(productId: string): Promise<DigitalProductKeyItem[]> {
  const rows = await sql<DigitalProductKeyDbRow[]>`
    SELECT id, product_id, key_code, status, redeemed_by, redeemed_at, note, created_at
    FROM digital_product_keys
    WHERE product_id = ${productId}
    ORDER BY created_at DESC
    LIMIT 200
  `;
  return rows.map(toProductKeyItem);
}
