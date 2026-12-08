import { z } from "zod";
import { chatJson } from "../../providers/llm.ts";
import type { AgentResearchFocusMode } from "@aihot/contracts";

export const ClassifierResultSchema = z.object({
  standaloneQuery: z.string().catch(""),
  recommendedMode: z.enum(["fast", "deep"]).catch("deep"),
  focusMode: z.enum(["all", "interviews", "radar", "products", "reports"]).catch("all"),
  searchKeywords: z.array(z.string()).catch([]),
  parsedParameters: z.object({
    timeframeDays: z.number().catch(60),
    targetCategory: z.string().optional(),
    isEvaluationQuery: z.boolean().catch(true),
    parameterConstraints: z.array(z.string()).catch([]),
  }).default({
    timeframeDays: 60,
    isEvaluationQuery: true,
    parameterConstraints: [],
  }),
}).transform((val) => ({
  standaloneQuery: val.standaloneQuery || "",
  recommendedMode: val.recommendedMode || "deep",
  focusMode: val.focusMode || "all",
  searchKeywords: val.searchKeywords && val.searchKeywords.length > 0 ? val.searchKeywords : [],
  parsedParameters: {
    timeframeDays: val.parsedParameters?.timeframeDays ?? 60,
    targetCategory: val.parsedParameters?.targetCategory,
    isEvaluationQuery: val.parsedParameters?.isEvaluationQuery ?? true,
    parameterConstraints: val.parsedParameters?.parameterConstraints ?? [],
  },
}));

export type ClassifierResult = z.infer<typeof ClassifierResultSchema>;

/**
 * 意图分类与客观参数解构器
 * 融合 Perplexica 的代词消除与 MindSearch 的主观词降维能力
 */
export async function classifyUserQuery(
  rawQuery: string,
  history: Array<{ role: "user" | "assistant"; content: string }> = []
): Promise<ClassifierResult> {
  const systemPrompt = `你是一个垂直 AI 领域的资深技术主编与意图分析器。
请对用户的查询进行分析并输出如下 JSON 格式：
{
  "standaloneQuery": "消除上下文代词后的自包含完整查询语句",
  "recommendedMode": "fast" | "deep",
  "focusMode": "all" | "interviews" | "radar" | "products" | "reports",
  "searchKeywords": ["语音", "speech", "voice", "tts", "audio"],
  "parsedParameters": {
    "timeframeDays": 60,
    "targetCategory": "speech",
    "isEvaluationQuery": true,
    "parameterConstraints": ["<3B", "端到端"]
  }
}
规则：
1. 消除模糊代词，生成独立完整的 standaloneQuery；
2. 如果问题含有“很牛逼”、“好用”、“最新突破”等主观词，必须自动在 parameterConstraints 中解构为可检验的客观技术指标（如参数规模 <3B、端到端低延迟、开源可商用协议、GitHub 活跃星标等）；
3. 在 searchKeywords 中提取 3~5 个中英文核心检索词（用于中英双语数据库精准倒排检索，如语音模型提取 ["语音", "speech", "voice", "tts"]）；
4. 判定该查询最适合的 Quantara 站内切片（focusMode）：
   - 寻找人物一手原话、播客工程经验 -> interviews
   - 寻找开源模型代码、GitHub 仓库、技术栈 -> radar
   - 寻找商业产品架构剖析、竞品推演 -> products
   - 寻找行业白皮书、宏观研报 -> reports
   - 综合横评 -> all
5. 判定模式：简单事实查询选 fast，对比、技术架构、深度调研选 deep。`;

  const historyContext = history.slice(-4).map((h) => `${h.role}: ${h.content}`).join("\n");
  const userPrompt = `${historyContext ? `<history>\n${historyContext}\n</history>\n` : ""}<query>${rawQuery}</query>`;

  try {
    const result = await chatJson({
      model: "default",
      purpose: "query_classification",
      subject: "agent_classifier",
      promptVersion: "2026-11-15.1",
      system: systemPrompt,
      user: userPrompt,
      schema: ClassifierResultSchema,
      temperature: 0.1,
      timeoutMs: 15000,
    });
    return result.data;
  } catch (err) {
    // 降级兜底方案，确保网络或模型偶发异常时不阻断流程
    return {
      standaloneQuery: rawQuery.trim(),
      recommendedMode: "deep",
      focusMode: "all",
      searchKeywords: [],
      parsedParameters: {
        timeframeDays: 90,
        targetCategory: undefined,
        isEvaluationQuery: true,
        parameterConstraints: [],
      },
    };
  }
}
