import { sql } from "../../db.ts";
import { runAgentLoop } from "../kernel/loop.ts";
import type { StepTrace } from "../kernel/types.ts";
import { dbLookupTool } from "../tools/db-lookup.ts";
import { webFetchTool } from "../tools/web-fetch.ts";
import { webSearchTool } from "../tools/web-search.ts";

export interface FactCheckInput {
  articleId: string;
  title: string;
  bodySnippet?: string;
  sourceName?: string;
  model?: string;
}

export interface FactCheckVerdict {
  status: "CONFIRMED" | "PLAUSIBLE" | "UNVERIFIED" | "DEBUNKED";
  summary: string;
  evidenceSources: Array<{ title: string; url: string }>;
  confidence: number;
}

export interface FactCheckResult {
  verdict: FactCheckVerdict;
  traces: StepTrace[];
  iterations: number;
  totalLatencyMs: number;
  success: boolean;
}

const FACT_CHECKER_SYSTEM_PROMPT = `你是量子基态的高级行业调查核查特工 (Fact-Checker Agent)。
你的核心使命是针对 AI 科技领域的突发短讯、争议传闻、开源变动或重大商业动作，通过主动检索工具寻找第一手证据链，做出严谨、去情绪化的事实研判。

【核心工作法则】
1. 提取核心主语与核心动作声明（例如：某公司团队离职/被收购/模型下线/论文撤稿等）。
2. 调用 web_search 在全网寻找权威科技媒体（如 Bloomberg、Reuters、The Verge、TechCrunch）、官方博客（OpenAI、Anthropic、DeepSeek 官网）或当事人实名声明。
3. 发现权威网页后，可调用 web_fetch 深入抓取正文验证事实与上下文。
4. 调用 db_lookup 比对量子基态库内历史报道，防止将几个月前的旧闻炒作误判为今日突发。
5. 严禁基于常识或脑补编造事实。若全网查不到任何第二方权威印证，必须诚实评定为 UNVERIFIED。

【最终结论输出格式】
在完成事实调查后，请以规范的 JSON 对象输出最终核查报告，严禁夹杂任何 markdown 之外的废话：
{
  "status": "CONFIRMED" | "PLAUSIBLE" | "UNVERIFIED" | "DEBUNKED",
  "summary": "120字左右的中文调查核查事实简报，清晰点明各方反应、真实状态与核心背景",
  "evidenceSources": [
    { "title": "权威来源标题或机构名", "url": "证据页面链接" }
  ],
  "confidence": 85
}

状态释义：
- CONFIRMED: 官方公告或多家权威主流媒体已确证
- PLAUSIBLE: 虽无官方公告，但有多方一手细节印证，大概率属实
- UNVERIFIED: 暂无任何独立第二方信源或官方证据支持，孤证传闻
- DEBUNKED: 官方已出面辟谣，或已被证实为恶搞、虚假信息`;

export async function runFactCheckAgent(input: FactCheckInput): Promise<FactCheckResult> {
  const userGoal = `请对以下动态展开多方事实核查：
- 标题: "${input.title}"
- 来源渠道: "${input.sourceName || "未标明"}"
- 原始简讯/正文片段: "${input.bodySnippet || "暂无正文"}"`;

  const availableTools = [webSearchTool, webFetchTool, dbLookupTool];

  const loopResult = await runAgentLoop<FactCheckVerdict>(
    FACT_CHECKER_SYSTEM_PROMPT,
    userGoal,
    availableTools,
    {
      taskId: input.articleId,
      model: input.model,
      maxSteps: 3,
      temperature: 0.15,
    }
  );

  let verdict: FactCheckVerdict = loopResult.structuredOutput || {
    status: "UNVERIFIED",
    summary: loopResult.finalContent.slice(0, 200) || "已完成多方检索，暂未发现充分的一手印证证据。",
    evidenceSources: [],
    confidence: 50,
  };

  // 记录持久化任务记录到数据库 (如果表存在)
  try {
    const taskInsert = await sql<{ id: number }[]>`
      INSERT INTO agent_tasks (article_id, purpose, status, iterations, verdict)
      VALUES (${input.articleId}, 'fact_check', ${loopResult.success ? 'completed' : 'failed'}, ${loopResult.iterations}, ${sql.json(verdict as never)})
      RETURNING id
    `;
    const taskId = taskInsert[0]?.id;

    if (taskId && loopResult.traces.length > 0) {
      for (const t of loopResult.traces) {
        for (const tc of t.toolCalls) {
          await sql`
            INSERT INTO agent_traces (task_id, step_index, thought, tool_name, tool_input, tool_output, latency_ms)
            VALUES (${taskId}, ${t.step}, ${t.thought || null}, ${tc.name}, ${sql.json(tc.arguments as never)}, ${sql.json(tc.output as never)}, ${tc.latencyMs})
          `;
        }
      }
    }
  } catch {
    // 数据库表若尚未迁移完成，不阻断主流程返回
  }

  return {
    verdict,
    traces: loopResult.traces,
    iterations: loopResult.iterations,
    totalLatencyMs: loopResult.totalLatencyMs,
    success: loopResult.success,
  };
}
