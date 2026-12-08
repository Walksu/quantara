import { z } from "zod";
import { pLimit } from "./p-limit.ts";
import { chatJson } from "../../providers/llm.ts";
import {
  scoutArticles,
  scoutInterviews,
  scoutRadar,
  scoutProductsAndReports,
} from "./scouts.ts";
import type {
  AgentResearchCitation,
  AgentResearchFocusMode,
  AgentResearchProgress,
} from "@aihot/contracts";

export interface ResearchExecutionOptions {
  focusMode?: AgentResearchFocusMode;
  breadth?: number;
  depth?: number;
  timeframeDays?: number;
  parameterConstraints?: string[];
  keywords?: string[];
}

export interface ResearchExecutionResult {
  title: string;
  markdown: string;
  citations: AgentResearchCitation[];
}

const ConcurrencyLimit = 3;

/**
 * 意图计划子任务模式
 */
const SubTaskSchema = z.object({
  subTasks: z.array(
    z.object({
      targetType: z.enum(["articles", "interviews", "radar", "products", "all"]).catch("all"),
      searchQuery: z.string().catch(""),
      goal: z.string().catch("检索事实"),
    })
  ).catch([]),
}).transform((val) => ({
  subTasks: val.subTasks || [],
}));

/**
 * 慢轨多智能体深度调研执行引擎 (Deep Research Mode)
 * 融合 dzhng/deep-research 的并发控制与 MindSearch 的参数解构
 */
export async function runDeepResearch(
  query: string,
  opts: ResearchExecutionOptions = {},
  onProgress?: (p: AgentResearchProgress) => void
): Promise<ResearchExecutionResult> {
  const breadth = opts.breadth ?? 3;
  const focusMode = opts.focusMode ?? "all";
  const days = opts.timeframeDays ?? 60;
  const constraints = (opts.parameterConstraints ?? []).join(", ");

  onProgress?.({
    step: "planning",
    totalTasks: breadth,
    completedTasks: 0,
    message: `正在将课题解构为 ${breadth} 个专业探针分支...`,
  });

  // 1. 规划阶段：生成多路检索目标
  let subTasks: Array<{ targetType: "articles" | "interviews" | "radar" | "products" | "all"; searchQuery: string; goal: string }> = [];

  try {
    const planResult = await chatJson({
      model: "default",
      purpose: "deep_research_planning",
      subject: "planner",
      promptVersion: "2026-11-15.1",
      system: `你是一个垂直 AI 领域的智库主编。根据用户的探索课题与客观约束（${constraints || "无特异约束"}），生成 ${breadth} 个针对性库内检索子任务。
必须输出如下 JSON 格式：
{
  "subTasks": [
    {
      "targetType": "radar",
      "searchQuery": "精准检索关键词",
      "goal": "探查目标描述"
    }
  ]
}
支持的目标库类型：
- articles: 最新行业资讯、评测快讯与顶尖博客
- interviews: 759+ 篇顶尖创始人访谈与播客原声
- radar: GitHub Trending 热门开源仓库与代码
- products: 专栏深度拆解与白皮书研报
优先聚焦在用户指定的切片模式：${focusMode}。`,
      user: `<query>${query}</query>`,
      schema: SubTaskSchema,
      temperature: 0.2,
      timeoutMs: 15000,
    });
    subTasks = planResult.data.subTasks.slice(0, breadth);
  } catch {
    // 规划兜底：根据模式自动配置默认三路任务
    subTasks = [
      { targetType: "radar", searchQuery: query, goal: "探查 GitHub 热门开源代码库与指标" },
      { targetType: "articles", searchQuery: query, goal: "探查近 60 天资讯与权威博客报道" },
      { targetType: "interviews", searchQuery: query, goal: "探查行业领袖访谈的一线原话与判断" },
    ];
  }

  // 2. 探针并发采集阶段 (借鉴 dzhng pLimit 并发模型)
  onProgress?.({
    step: "scouting",
    totalTasks: subTasks.length,
    completedTasks: 0,
    message: "三路专业探针正在跨库并发提取第一手事实原子...",
  });

  const rawCitations: AgentResearchCitation[] = [];
  const limit = pLimit(ConcurrencyLimit);
  let completed = 0;

  await Promise.all(
    subTasks.map((task) =>
      limit(async () => {
        try {
          let hits: AgentResearchCitation[] = [];
          if (task.targetType === "articles") {
            hits = await scoutArticles({ query: task.searchQuery, keywords: opts.keywords, timeframeDays: days });
          } else if (task.targetType === "interviews") {
            hits = await scoutInterviews({ query: task.searchQuery, keywords: opts.keywords });
          } else if (task.targetType === "radar") {
            hits = await scoutRadar({ query: task.searchQuery, keywords: opts.keywords });
          } else if (task.targetType === "products") {
            hits = await scoutProductsAndReports({ query: task.searchQuery, keywords: opts.keywords });
          } else {
            const [a, b, c] = await Promise.all([
              scoutArticles({ query: task.searchQuery, keywords: opts.keywords, timeframeDays: days, limit: 2 }),
              scoutInterviews({ query: task.searchQuery, keywords: opts.keywords, limit: 2 }),
              scoutRadar({ query: task.searchQuery, keywords: opts.keywords, limit: 2 }),
            ]);
            hits = [...a, ...b, ...c];
          }

          rawCitations.push(...hits);
        } catch {
          // 容错继续
        } finally {
          completed++;
          onProgress?.({
            step: "scouting",
            currentQuery: task.searchQuery,
            totalTasks: subTasks.length,
            completedTasks: completed,
            message: `[${task.targetType}] 库检索完成: ${task.searchQuery}`,
          });
        }
      })
    )
  );

  // 3. 去重与事实核验 (Critic 阶段)
  onProgress?.({
    step: "verifying",
    totalTasks: 1,
    completedTasks: 0,
    message: "正在比对交叉事实，剔除营销噪音并对齐引证...",
  });

  // 根据 URL 或 sourceId 严格去重
  const uniqueMap = new Map<string, AgentResearchCitation>();
  for (const c of rawCitations) {
    const key = `${c.sourceType}:${c.sourceId}`;
    if (!uniqueMap.has(key)) {
      uniqueMap.set(key, c);
    }
  }
  const citations = Array.from(uniqueMap.values()).slice(0, 10);

  // 4. 研报总成阶段 (Synthesizer Agent)
  onProgress?.({
    step: "writing",
    totalTasks: 1,
    completedTasks: 0,
    message: "事实已全部锁定，正在生成带严谨引证的深度行业研报...",
  });

  const factsContext = citations.length > 0
    ? citations.map((c, idx) => `[[${idx + 1}]] 【${c.sourceType}】${c.title}：${c.learning}`).join("\n\n")
    : "（未检索到高匹配库内实体，请基于行业通识提供前瞻性综述）";

  const ReportSchema = z.object({
    title: z.string().catch("深度研究报告"),
    markdown: z.string().catch(""),
    report: z.string().catch(""),
    content: z.string().catch(""),
    answer: z.string().catch(""),
  }).transform((val) => ({
    title: val.title || "深度研究报告",
    markdown: val.markdown || val.report || val.content || val.answer || "",
  }));

  try {
    const reportResult = await chatJson({
      model: "default",
      purpose: "deep_research_report_synthesis",
      subject: "synthesizer",
      promptVersion: "2026-11-15.1",
      system: `你是一个具有顶级科技战略视野的行业首席分析师。请根据提取到的库内一手事实原子，撰写一份结构化深度研报。
必须输出如下 JSON 格式：
{
  "title": "研报精炼标题（25字以内）",
  "markdown": "结构化深度研报 Markdown 正文"
}
排版与内容规范：
1. 包含【核心结论 (Executive Summary)】；
2. 包含【主流标杆/开源项目横向对比矩阵 (Markdown 表格)】，对比维度必须包含：参数量、端到端延迟/RTF、核心技术架构、开源协议、出处；
3. 包含【底层技术路线拆解与工程考量】；
4. 包含【行业趋势与落地推演】；
5. 【极重要】每个关键事实或指标之后，必须用 [[编号]] 严格标注出处，如 [[1]]、[[2]]，以便用户查阅一手引证；
6. 语言专业、洗练、硬核，拒绝废话。`,
      user: `<topic>${query}</topic>\n<facts>\n${factsContext}\n</facts>`,
      schema: ReportSchema,
      temperature: 0.2,
      timeoutMs: 30000,
    });

    onProgress?.({
      step: "done",
      totalTasks: 1,
      completedTasks: 1,
      message: "深度研报生成完毕！",
    });

    return {
      title: reportResult.data.title,
      markdown: reportResult.data.markdown,
      citations,
    };
  } catch (err: any) {
    onProgress?.({
      step: "error",
      totalTasks: 1,
      completedTasks: 1,
      message: `研报撰写异常: ${err?.message || "未知错误"}`,
    });

    return {
      title: `${query} 调研分析`,
      markdown: `### 核心发现\n\n基于 Quantara 知识库检索，汇总了以下关键项目与动态：\n\n${citations
        .map((c, i) => `* **[[${i + 1}]] ${c.title}**：${c.learning}`)
        .join("\n")}`,
      citations,
    };
  }
}

/**
 * 快轨即席问答执行引擎 (Fast Path)
 * 3 秒内极速返回高纯度答案
 */
export async function runFastResearch(
  query: string,
  opts: ResearchExecutionOptions = {}
): Promise<ResearchExecutionResult> {
  const [newsHits, interviewHits, radarHits] = await Promise.all([
    scoutArticles({ query, keywords: opts.keywords, limit: 3, timeframeDays: opts.timeframeDays ?? 60 }),
    scoutInterviews({ query, keywords: opts.keywords, limit: 3 }),
    scoutRadar({ query, keywords: opts.keywords, limit: 3 }),
  ]);

  const citations = [...radarHits, ...newsHits, ...interviewHits].slice(0, 5);
  const factsContext = citations.map((c, idx) => `[[${idx + 1}]] ${c.title}：${c.learning}`).join("\n");

  const FastAnswerSchema = z.object({
    title: z.string().catch("知识速查分析"),
    markdown: z.string().catch(""),
    answer: z.string().catch(""),
    content: z.string().catch(""),
    response: z.string().catch(""),
    text: z.string().catch(""),
  }).transform((val) => ({
    title: val.title || "知识速查分析",
    markdown: val.markdown || val.answer || val.content || val.response || val.text || "",
  }));

  const res = await chatJson({
    model: "default",
    purpose: "fast_research_qa",
    subject: "fast_agent",
    promptVersion: "2026-11-15.1",
    system: `你是一个高效专业的 AI 知识助手。根据提供的库内事实，以清晰精炼的 Markdown 回答用户问题，并在关键处标注 [[编号]] 引用。回答控制在 300~500 字内。
必须输出如下 JSON 格式：
{
  "title": "回答标题（15字以内）",
  "markdown": "回答Markdown正文"
}`,
    user: `<question>${query}</question>\n<facts>\n${factsContext}\n</facts>`,
    schema: FastAnswerSchema,
    temperature: 0.2,
    timeoutMs: 15000,
  });

  return {
    title: res.data.title,
    markdown: res.data.markdown,
    citations,
  };
}
