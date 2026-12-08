import { z } from "zod";
import { runAgentLoop } from "../kernel/loop.ts";
import type { AgentExecutionResult } from "../kernel/types.ts";
import { webSearchTool } from "../tools/web-search.ts";
import { webFetchTool } from "../tools/web-fetch.ts";
import { dbLookupTool } from "../tools/db-lookup.ts";
import type { CandidateSignal } from "../radar/sensors/types.ts";

export interface TopicInvestigationDossier {
  topicId: string;
  headlineZh: string;               // 破局点标题 (无低俗震惊体，冷静专业)
  breakthroughCore: string;          // 核心技术突破剖析
  whyNow: string;                   // 为什么在今天突然爆发 (社区溯源)
  benchmarkClaims: string | null;   // 真实性能与跑分指标
  industryImpact: string;           // 行业上下游冲击与技术选型建议
  relatedRepositories: string[];    // 核心源码仓库与参考链接
  tags: string[];                   // 技术标签
  summaryZh: string;                // 200 字高浓度摘要
  markdownDossier: string;          // 完整的万字级/千字级结构化研报正文
  confidence: number;               // 置信度 (0~1)
}

export interface RadarInvestigationResult extends AgentExecutionResult<string> {
  dossier: TopicInvestigationDossier;
}

const DossierSchema = z.object({
  headline_zh: z.string().describe("严肃专业的中文研报标题，提炼破局点，禁止使用震惊体或花哨符号"),
  summary_zh: z.string().describe("200字以内的高浓度核心技术摘要"),
  breakthrough_core: z.string().describe("核心技术突破与架构设计剖析 (300~600字)"),
  why_now: z.string().describe("该项目为什么在今天突然爆发？(社区传播、大佬点名或论文发表溯源)"),
  benchmark_claims: z.string().nullable().describe("官方或第三方测算的真实性能指标与硬件跑分"),
  industry_impact: z.string().describe("对现有主流架构、开源生态及工程选型的真实影响与建议"),
  related_repositories: z.array(z.string()).describe("关联的核心 GitHub 仓库或论文链接"),
  tags: z.array(z.string()).describe("3~6个规范英文/中文技术标签，如 vLLM, CUDA, Inference, KV-Cache"),
  confidence: z.number().min(0).max(1).describe("研报技术可信度评分 0.0 ~ 1.0"),
});

export async function runRadarHunterAgent(
  signal: CandidateSignal
): Promise<RadarInvestigationResult> {
  const taskId = `radar_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  const systemPrompt = `你是一名顶级科技内参智库的【全网雷达首席情报特工】（Autonomous Topic Hunter）。
你的使命：针对全网嗅探到的一手技术突破信号（GitHub 异动仓库、HN 热门争论或前沿黑马论文），实施多轮深度侦查，并产出一份具备极高商业与工程决策价值的《重大技术变量调查通报》。

【工作准则】
1. 深入源码与文档：必须优先调用 web_fetch 抓取项目 README、代码目录或主干逻辑，拒绝仅靠标题脑补。
2. 社区溯源：调用 web_search 检索推特、Reddit 或开发者社区，查明该项目今天突然蹿红的真实诱因（被谁转发？解决了谁的痛点？）。
3. 历史查重：调用 db_lookup 检索本地数据库，确认我们过去是否报道过该作者或类似架构，对比其增量价值。
4. 真实客观，拒绝炒作：警惕作者夸大跑分或刷星包装。如果发现噱头大于实质，在 industry_impact 中客观指出其局限。
5. 排版审美：中文严谨专业，符合高客单价科技智库的审美品味。禁止在标题中使用任何浮夸的 emoji 图标（如 🚀、🔥 等）。

【工具链说明】
- web_fetch: 抓取项目主页、README 与源码
- web_search: 全网搜索传播源头与社区评价
- db_lookup: 检索量子基态本地技术知识库

【最终输出】
完成所有调查后，在最终回答中输出严谨的 JSON 结构，字段严格符合要求：
{
  "headline_zh": "中文标题",
  "summary_zh": "高浓度摘要",
  "breakthrough_core": "技术创新点剖析",
  "why_now": "爆发诱因溯源",
  "benchmark_claims": "真实跑分或测试指标 (若无则为 null)",
  "industry_impact": "行业冲击与选型建议",
  "related_repositories": ["url1", "url2"],
  "tags": ["Tag1", "Tag2"],
  "confidence": 0.95
}`;

  const userGoal = `【待调查异动信号】
类型: ${signal.type}
标题: ${signal.title}
目标地址: ${signal.url}
初始指标: ${signal.metrics}
信号简介: ${signal.description}

请立即启动 ReAct 自主探查，调用必要工具查明源码核心突破与全网爆发真相，并产出结构化调查通报。`;

  // 遵循正常 Agent 标准预算：8 轮循环，不作人为微限制
  const result = await runAgentLoop<string>(
    systemPrompt,
    userGoal,
    [webFetchTool, webSearchTool, dbLookupTool],
    {
      taskId,
      model: "default",
      maxSteps: 8,
      temperature: 0.2,
    }
  );

  // 解析 Agent 产出的最终结构化 JSON
  let parsed = {
    headline_zh: signal.title,
    summary_zh: signal.description,
    breakthrough_core: signal.description,
    why_now: "全网异动自发传播",
    benchmark_claims: null as string | null,
    industry_impact: "值得持续跟进技术发展。",
    related_repositories: [signal.url],
    tags: ["开源突破", "技术变量"],
    confidence: 0.85,
  };

  try {
    const rawContent = result.finalContent || "";
    const jsonMatch = rawContent.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsedJson = JSON.parse(jsonMatch[0]);
      const valid = DossierSchema.safeParse(parsedJson);
      if (valid.success) {
        parsed = valid.data;
      }
    }
  } catch (err) {
    console.warn("[radar-hunter] Failed to parse strict json, falling back gracefully:", err);
  }

  // 组装完整的精编长篇 Markdown 研报正文
  const markdownDossier = `## 一、 核心技术突破剖析

${parsed.breakthrough_core}

---

## 二、 为什么在今天突然爆发？

${parsed.why_now}

${parsed.benchmark_claims ? `---

## 三、 真实跑分与硬件测试指标

${parsed.benchmark_claims}
` : ""}

---

## 四、 行业上下游冲击与技术选型建议

${parsed.industry_impact}

---

## 五、 关联源码与延伸参考

- **首发信号源**：[${signal.title}](${signal.url}) (${signal.metrics})
${parsed.related_repositories.filter(u => u !== signal.url).map(u => `- **关联参考**：[${u}](${u})`).join("\n")}
`;

  const dossier: TopicInvestigationDossier = {
    topicId: taskId,
    headlineZh: parsed.headline_zh,
    breakthroughCore: parsed.breakthrough_core,
    whyNow: parsed.why_now,
    benchmarkClaims: parsed.benchmark_claims,
    industryImpact: parsed.industry_impact,
    relatedRepositories: parsed.related_repositories,
    tags: parsed.tags,
    summaryZh: parsed.summary_zh,
    markdownDossier,
    confidence: parsed.confidence,
  };

  return {
    ...result,
    dossier,
  };
}
