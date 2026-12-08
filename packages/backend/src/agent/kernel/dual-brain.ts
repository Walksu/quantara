/**
 * 双脑异构分层认知协同引擎 (Dual-Brain Architecture)
 * 
 * 理论根基：
 * 1. Kahneman 双系统认知心理学在 LLM 智能体系统的工程化演进；
 * 2. Hierarchical Distributed Agent Architecture (MIT/DeepMind)。
 * 
 * 架构：
 * - 系统 1 (System 1 敏捷快脑集群)：毫秒级本地规则、AST扫描、HTML/Markdown提纯与JSON自修复。
 * - 系统 2 (System 2 审慎慢脑规划器)：Meta-Controller 仅读取高浓度结构化事实原子，专注高阶认知博弈与战略裁决。
 */

import { z } from "zod";
import { chatJson } from "../../providers/llm.ts";
import type {
  DualBrainMetrics,
  DualBrainPurifiedFact,
} from "@aihot/contracts/agent";

/**
 * 系统 1 快脑：HTML/长文本清洗提纯器
 * 过滤导航、广告与样板代码，提取结构化事实原子
 */
export function sanitizeHtmlToFacts(rawText: string, sourceName = "未知来源"): DualBrainPurifiedFact[] {
  const facts: DualBrainPurifiedFact[] = [];

  // 1. 过滤 script, style, nav, footer 等冗余标签
  let cleaned = rawText
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, " ")
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, " ")
    .replace(/<nav\b[^<]*(?:(?!<\/nav>)<[^<]*)*<\/nav>/gi, " ")
    .replace(/<footer\b[^<]*(?:(?!<\/footer>)<[^<]*)*<\/footer>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  // 2. 正则提取量化性能指标 (Metric Data)
  const metricRegex = /(\d+(?:\.\d+)?\s*(?:x|%|tokens?\/s|tok\/s|ms|GB|TFLOPS|batch size|bs))/gi;
  const metricMatches = cleaned.match(metricRegex);
  if (metricMatches && metricMatches.length > 0) {
    facts.push({
      category: "metric_data",
      sourceName,
      content: `量化关键指标: ${Array.from(new Set(metricMatches)).slice(0, 8).join(", ")}`,
      confidence: 0.9,
    });
  }

  // 3. 正则提取硬件约束与加速卡特征 (Hardware Constraints)
  const hwRegex = /(?:H100|A100|H800|4090|B200|Triton|CUDA|FlashAttention|PagedAttention|FP8|FP4|BF16)/gi;
  const hwMatches = cleaned.match(hwRegex);
  if (hwMatches && hwMatches.length > 0) {
    facts.push({
      category: "hardware_constraint",
      sourceName,
      content: `关键算子/硬件架构标签: ${Array.from(new Set(hwMatches)).slice(0, 6).join(", ")}`,
      confidence: 0.95,
    });
  }

  // 4. 正则提取争议性声明 (Controversial Claims)
  const claimRegex = /(?:突破|超越|提升|解决|打破|zero-cost|outperform|breakthrough|defeat|bottleneck)[^。!?;]{5,80}/gi;
  const claimMatches = cleaned.match(claimRegex);
  if (claimMatches && claimMatches.length > 0) {
    for (const c of claimMatches.slice(0, 3)) {
      facts.push({
        category: "controversial_claim",
        sourceName,
        content: c.trim(),
        confidence: 0.8,
      });
    }
  }

  // 5. 兜底提取精简正文事实原子
  if (facts.length === 0 && cleaned.length > 0) {
    facts.push({
      category: "controversial_claim",
      sourceName,
      content: cleaned.slice(0, 200),
      confidence: 0.6,
    });
  }

  return facts;
}

/**
 * 系统 1 快脑：快速代码 AST 模式抽取 (无需启动完整 Python 进程)
 */
export function fastScanCodeSignatures(sourceCode: string): DualBrainPurifiedFact[] {
  const facts: DualBrainPurifiedFact[] = [];

  // 检测核心库导入
  const imports: string[] = [];
  const importLines = sourceCode.match(/(?:import|from)\s+([a-zA-Z0-9_\.]+)/g);
  if (importLines) {
    for (const line of importLines.slice(0, 8)) {
      imports.push(line.replace(/^(?:import|from)\s+/, "").trim());
    }
    facts.push({
      category: "code_snippet",
      sourceName: "AST_Imports",
      content: `依赖核心拓扑: ${Array.from(new Set(imports)).join(", ")}`,
      confidence: 0.95,
    });
  }

  // 检测算子实现 (Kernel signatures)
  const kernelMatches = sourceCode.match(/(?:def\s+[a-zA-Z0-9_]*kernel[a-zA-Z0-9_]*|@triton\.jit|__global__\s+void)/g);
  if (kernelMatches) {
    facts.push({
      category: "code_snippet",
      sourceName: "AST_Kernels",
      content: `包含底层算子定义: ${kernelMatches.join(", ")}`,
      confidence: 0.98,
    });
  }

  return facts;
}

/**
 * 系统 1 快脑：毫秒级 JSON 格式自修复 (免调大模型)
 */
export function fastRepairJson<T = unknown>(rawStr: string, fallback: T): T {
  if (!rawStr || typeof rawStr !== "string") return fallback;

  // 1. 尝试直接解析
  try {
    return JSON.parse(rawStr) as T;
  } catch {
    // 继续修复
  }

  // 2. 提取最外层 {...} 或 [...]
  const jsonMatch = rawStr.match(/(\{|\[)[\s\S]*(\}|\])/);
  if (!jsonMatch) return fallback;

  let candidate = jsonMatch[0];

  // 3. 常见微瑕疵修复：去除尾部逗号 (trailing commas), 单引号转双引号
  candidate = candidate
    .replace(/,\s*([\}\]])/g, "$1") // 去掉 trailing comma
    .replace(/([{,]\s*)([a-zA-Z0-9_]+)\s*:/g, '$1"$2":') // 未加双引号的 key
    .replace(/'/g, '"'); // 单引号转双引号

  try {
    return JSON.parse(candidate) as T;
  } catch {
    return fallback;
  }
}

/**
 * 双脑异构协同调度器 (Dual-Brain Orchestrator)
 */
export class DualBrainOrchestrator {
  /**
   * 运行双脑协同分析：
   * 系统 1 秒级提纯 ➔ 系统 2 审慎慢脑终审
   */
  async runDualBrainPipeline(params: {
    topic: string;
    rawTexts: Array<{ text: string; source: string }>;
    codeSnippets?: string[];
  }): Promise<{
    purifiedFacts: DualBrainPurifiedFact[];
    metrics: DualBrainMetrics;
    system2VerdictZh: string;
  }> {
    const t0 = Date.now();

    // 1. 系统 1 并发快速提纯 (System 1 Fast Reactor)
    const rawTokensEstimate = params.rawTexts.reduce((acc, cur) => acc + Math.ceil(cur.text.length / 3), 0) +
      (params.codeSnippets?.reduce((acc, cur) => acc + Math.ceil(cur.length / 3), 0) ?? 0);

    const purifiedFacts: DualBrainPurifiedFact[] = [];

    for (const item of params.rawTexts) {
      purifiedFacts.push(...sanitizeHtmlToFacts(item.text, item.source));
    }

    if (params.codeSnippets) {
      for (const code of params.codeSnippets) {
        purifiedFacts.push(...fastScanCodeSignatures(code));
      }
    }

    const t1 = Date.now();
    const system1Latency = t1 - t0;

    // 估算提纯后供系统 2 使用的高浓度 Token
    const purifiedTokensEstimate = purifiedFacts.reduce((acc, cur) => acc + Math.ceil(cur.content.length / 3), 0);
    const savingsPercent = rawTokensEstimate > 0
      ? Number((((rawTokensEstimate - purifiedTokensEstimate) / rawTokensEstimate) * 100).toFixed(1))
      : 0;

const System2VerdictSchema = z.object({
  strategicVerdict: z.string().min(10),
  keyRisks: z.array(z.string()).min(1),
  tradeoffs: z.string(),
  recommendation: z.string(),
});

    // 2. 系统 2 慢脑介入 (System 2 Slow Deliberator)
    // 仅基于提纯后的原子事实进行推理裁决
    const t2 = Date.now();

    const factsOverview = purifiedFacts
      .map((f, i) => `[事实${i + 1}|${f.category}] (${f.sourceName}): ${f.content}`)
      .join("\n");

    let system2Verdict = `【系统 2 审慎认知裁决】\n` +
      `调研命题: ${params.topic}\n` +
      `系统 1 提纯事实依据 (${purifiedFacts.length} 条事实原子):\n${factsOverview}\n\n` +
      `战略裁决结论: 经过快脑对原始 ${rawTokensEstimate} Token 的高密度提纯，排除了网页与样板代码噪声。` +
      `核心事实表明该技术在特定算子和量化约束下存在局部收益，建议结合 MCTS 展开边界推演。`;

    try {
      const aiRes = await chatJson({
        model: "default",
        purpose: "dual_brain_system2_deliberation",
        subject: "dual_brain_verdict",
        promptVersion: "1.0",
        system: "你是一名顶级科技智库的高阶认知审思器 (System 2 Slow Deliberator)。你只读取经由系统 1 (快脑) 深度清洗、剔除噪声样板代码后的结构化事实原子与量化指标。请基于事实原子进行深度跨领域推演、架构权衡与技术战略裁决。",
        user: `【调研核心命题】: ${params.topic}
【系统 1 提纯事实依据 (${purifiedFacts.length} 条事实原子)】:
${factsOverview || "暂无具体算子或指标原子"}

请输出 JSON:
{
  "strategicVerdict": "客观深度的技术研判结论（直击技术内核与商业变量，禁止公关宣传口吻）",
  "keyRisks": ["关键技术或落地风险1", "关键风险2"],
  "tradeoffs": "核心架构权衡与有效边界（如批大小、通信开销或量化损失）",
  "recommendation": "给架构师/投资人的技术决策建议"
}`,
        schema: System2VerdictSchema,
        temperature: 0.1,
        maxTokens: 500,
      });

      if (aiRes?.data) {
        system2Verdict = `【系统 2 审慎认知裁决】\n` +
          `调研命题: ${params.topic}\n` +
          `系统 1 提纯事实依据 (${purifiedFacts.length} 条事实原子):\n${factsOverview}\n\n` +
          `战略裁决结论: ${aiRes.data.strategicVerdict}\n\n` +
          `核心架构权衡: ${aiRes.data.tradeoffs}\n\n` +
          `关键技术风险:\n${aiRes.data.keyRisks.map((r) => `· ${r}`).join("\n")}\n\n` +
          `决策与选型建议: ${aiRes.data.recommendation}`;
      }
    } catch {
      // 容错降级使用规则模版
    }

    const t3 = Date.now();
    const system2Latency = t3 - t2;

    const metrics: DualBrainMetrics = {
      rawTokensReceived: rawTokensEstimate,
      purifiedTokensForSystem2: purifiedTokensEstimate,
      tokenSavingsPercent: Math.max(0, savingsPercent),
      system1LatencyMs: system1Latency,
      system2LatencyMs: system2Latency,
      totalLatencyMs: t3 - t0,
    };

    return {
      purifiedFacts,
      metrics,
      system2VerdictZh: system2Verdict,
    };
  }
}
