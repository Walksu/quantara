import { closeDb, sql } from "@aihot/backend/db";
import { createProduct, deleteProduct } from "@aihot/backend/products/store";

async function main() {
  console.log("Seeding sample product insights...");

  const cursorMarkdown = [
    "# Cursor Agent 架构全景拆解",
    "",
    "在当今 AI IDE 领域，**Cursor** 凭借其丝滑的代码感知体验与 Agent 模式确立了领先地位。本文将从架构层面深入剖析其工程落地机理。",
    "",
    "## 1. 影子分支隔离机制 (Shadow Workspaces)",
    "",
    "传统代码助手通常采用直接文本插入或单文件 Diff，而 Cursor Agent 在执行多步推演时采用了**影子工作区（Shadow Workspaces）**架构：",
    "",
    "- **变更沙箱化**：所有由 Agent 生成的文件修改首先在一个隐式内存分支上应用，并启动后台 LSP 语法树分析。",
    "- **动态类型检查**：若语法树报错，系统在把变更展示给用户前，将错误栈重新注入 LLM 上下文进行自我修复（Self-Correction）。",
    "- **原子化提交**：用户点击 Accept All 时，影子工作区的 Diff 会一次性原子合并入当前本地 Git 状态。",
    "",
    "## 2. 跨文件上下文检索与 LSP 剪枝",
    "",
    "许多开发者好奇 Cursor 如何精准定位跨模块符号。其核心在于将 LSP 符号表与向量召回做了融合：",
    "",
    "1. **精准引用溯源**：在用户选中一段代码时，后台并发请求语言服务器的 Find References 与 Go to Definition；",
    "2. **上下文折叠与剪枝**：将大文件中无关的实现体替换为 TypeScript 签名或 stub 注释，极大压缩 token 消耗；",
    "3. **推演成本控制**：只向 LLM 喂入调用链路上的核心接口定义，使得即使数万行的大工程也能秒级响应。",
    "",
    "## 3. 总结与启示",
    "",
    "构建高效的 AI Coding Agent，单纯依赖大模型自身的泛化能力是不够的，**必须与编译器、LSP 及沙箱运行时做深度协同绑定**。这不仅是 IDE 的未来，也是所有垂直 Agent 应用落地的必由之路。"
  ].join("\n");

  const sampleItems = [
    {
      id: "cursor-agent-architecture-deep-dive",
      slug: "cursor-agent-architecture-deep-dive",
      title: "Cursor Agent 架构全景拆解：从影子工作区到多文件推演引擎",
      sourceType: "original" as const,
      mediaType: "article" as const,
      author: "站长/Quantara 团队",
      authorTitle: "全栈架构师",
      summary: "全面剖析 Cursor 在 Agent 模式下的底层技术实现，解析影子分支隔离、LSP 上下文剪枝以及预测性补全的核心架构细节与工程实践经验。",
      contentMarkdown: cursorMarkdown,
      coverUrl: "https://images.unsplash.com/photo-1555066931-4365d14bab8c?auto=format&fit=crop&w=1200&q=80",
      productTags: ["Cursor", "AI IDE", "Agent 架构", "源码实战"],
      category: "AI IDE",
      isFeatured: true,
      featuredOrder: 10,
      status: "published" as const,
    },
    {
      id: "andrej-karpathy-software-2-0-intro",
      slug: "andrej-karpathy-software-2-0-intro",
      title: "Andrej Karpathy：从 Software 2.0 到自主智能体工程化思考",
      sourceType: "curated" as const,
      mediaType: "video" as const,
      author: "Andrej Karpathy",
      authorTitle: "前特斯拉 AI 总监 / OpenAI 创始科学家",
      sourceName: "YouTube",
      originalUrl: "https://www.youtube.com/watch?v=zjkBMFhNj_g",
      summary: "前特斯拉 AI 总监 Karpathy 深度演讲精选：为何说 LLM 是操作系统内核，以及未来的交互界面与自主 Agent 是如何重构传统软件工程的。",
      curatorComment: "这是 Karpathy 非常重磅的一场分享。他以极简的哲学模型将大模型比作现代操作系统的 CPU，而 Context Window 是 RAM，Tools 是外设接口。理解这一点对于构建复合 Agent 系统极其关键。强烈推荐产品经理与架构师反复研读。",
      coverUrl: "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=1200&q=80",
      productTags: ["Karpathy", "Software 2.0", "Agent 演进", "前沿讲座"],
      category: "前沿演讲",
      videoDuration: "42:15",
      isFeatured: false,
      featuredOrder: 0,
      status: "published" as const,
    },
    {
      id: "v0-multi-agent-canvas-preview",
      slug: "v0-multi-agent-canvas-preview",
      title: "Vercel v0 推出全新多 Agent 协作画布与实时全栈部署预览",
      sourceType: "dynamic" as const,
      mediaType: "brief" as const,
      author: "Vercel Changelog",
      authorTitle: "官方动态",
      sourceName: "Vercel Blog",
      originalUrl: "https://v0.dev/changelog",
      summary: "Vercel 正式灰度测试 v0 新一代多 Agent 架构，支持前台 UI 渲染 Agent 与后台 API 生成 Agent 并行协作，并可在沙箱环境中直接预览 Postgres 数据绑定。",
      curatorComment: "动态速评：v0 正在从单一组件生成器演进为全栈应用搭建协作台，尤其是与 Neon/Postgres 的直连极大降低了全栈原型验证成本。",
      coverUrl: "https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?auto=format&fit=crop&w=1200&q=80",
      productTags: ["Vercel", "v0", "全栈生成", "多 Agent 协作"],
      category: "行业雷达",
      isFeatured: false,
      featuredOrder: 0,
      status: "published" as const,
    }
  ];

  for (const item of sampleItems) {
    await deleteProduct(item.id);
    const created = await createProduct(item);
    console.log(`Created sample item: ${created.title} (${created.id})`);
  }

  // Update view counts to make them realistic
  await sql`UPDATE product_insights SET view_count = 328 WHERE id = 'cursor-agent-architecture-deep-dive'`;
  await sql`UPDATE product_insights SET view_count = 512 WHERE id = 'andrej-karpathy-software-2-0-intro'`;
  await sql`UPDATE product_insights SET view_count = 189 WHERE id = 'v0-multi-agent-canvas-preview'`;

  console.log("All sample product insights created successfully!");
  await closeDb();
}

main().catch((err) => {
  console.error("Error seeding product insights:", err);
  process.exit(1);
});
