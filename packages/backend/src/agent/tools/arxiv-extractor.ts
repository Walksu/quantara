/**
 * ArXiv 论文 LaTeX 源码公式与隐藏假设审计器 (arxiv_formula_extractor)
 * 
 * 机制：
 * 直达 ArXiv 论文 LaTeX 源码与数学定理证明，提取作者在摘要或公关中淡化、
 * 但在理论证明中必须依赖的苛刻假设（Assumption 块）与大 O 符号背后隐藏的高阶常数项。
 */

import type { ArxivAuditReport } from "@aihot/contracts/agent";

/**
 * 提取 LaTeX 正文中的 \begin{assumption} ... \end{assumption} 块与假定条件
 */
export function extractLatexAssumptions(latexContent: string): Array<{
  assumption: string;
  severity: "critical" | "moderate" | "minor";
  locationHint?: string;
}> {
  const assumptions: Array<{
    assumption: string;
    severity: "critical" | "moderate" | "minor";
    locationHint?: string;
  }> = [];

  // 1. 匹配标准 LaTeX assumption 环境
  const envRegex = /\\begin\{assumption\}(?:\[([^\]]+)\])?([\s\S]*?)\\end\{assumption\}/gi;
  let match: RegExpExecArray | null;

  while ((match = envRegex.exec(latexContent)) !== null) {
    const titleHint = match[1]?.trim();
    const body = cleanLatexText(match[2]);
    const severity = assessAssumptionSeverity(body);

    assumptions.push({
      assumption: titleHint ? `[${titleHint}] ${body}` : body,
      severity,
      locationHint: "\\begin{assumption}",
    });
  }

  // 2. 匹配文本段落中的假设模式 ("We assume that ...", "Under the assumption of ...")
  const textPatternRegex = /(?:We assume that|Under the assumption that|Assuming that|Suppose that)\s+([^.\n]{15,200}\.)/gi;
  while ((match = textPatternRegex.exec(latexContent)) !== null) {
    const text = cleanLatexText(match[1]);
    if (!assumptions.some((a) => a.assumption.includes(text.slice(0, 30)))) {
      assumptions.push({
        assumption: text,
        severity: assessAssumptionSeverity(text),
        locationHint: "textual_claim",
      });
    }
  }

  return assumptions;
}

/**
 * 提取渐进复杂度大 O 符号并排查隐藏常数项与网络开销
 */
export function extractAsymptoticComplexities(latexContent: string): Array<{
  rawLatex: string;
  bigONotation: string;
  hiddenOverhead: string;
}> {
  const results: Array<{
    rawLatex: string;
    bigONotation: string;
    hiddenOverhead: string;
  }> = [];

  const bigORegex = /(?:\\mathcal\{O\}|O)\s*\(([^)]+)\)/g;
  let match: RegExpExecArray | null;

  while ((match = bigORegex.exec(latexContent)) !== null) {
    const inner = match[1].trim();
    const rawLatex = match[0];

    let hiddenOverhead = "常规算力常数项";
    if (inner.includes("N") || inner.includes("n")) {
      if (!inner.includes("d") && !inner.includes("comm")) {
        hiddenOverhead = "注意：标称线性复杂度未显式体现特征维度 d 与分布式多机 AllReduce 通信延迟。";
      }
    } else if (inner.includes("1")) {
      hiddenOverhead = "标称 O(1) 访问通常依赖非阻塞并发哈希或显存预分配，在显存碎片化时会回退。";
    }

    results.push({
      rawLatex,
      bigONotation: `O(${inner})`,
      hiddenOverhead,
    });
  }

  return results.slice(0, 5); // 取最具代表性的前 5 个公式项
}

/**
 * 提取实验测试中的限定条件 (如限定单机、受限批大小、未经优化Baseline)
 */
export function extractRestrictedConditions(latexContent: string): string[] {
  const conditions: string[] = [];

  const patterns = [
    { regex: /batch\s*size\s*=\s*(\d+)/i, desc: "显式限定 Batch Size = $1" },
    { regex: /single\s*(?:GPU|node|machine)/i, desc: "实验仅在单卡/单节点验证，未证明多机扩展性" },
    { regex: /synthetic\s*(?:dataset|data|benchmark)/i, desc: "使用了合成数据集评测，缺乏真实工业生产分布验证" },
    { regex: /without\s*(?:quantization|speculative|flash\s*attention)/i, desc: "基线对比可能缺少行业标准加速组件" },
  ];

  for (const p of patterns) {
    const m = latexContent.match(p.regex);
    if (m) {
      conditions.push(p.desc.replace("$1", m[1] || ""));
    }
  }

  return conditions;
}

/**
 * 清洗 LaTeX 控制符为可读纯文本
 */
function cleanLatexText(raw: string): string {
  return raw
    .replace(/\\(?:text|textbf|textit|emph)\{([^}]+)\}/g, "$1")
    .replace(/\$([^$]+)\$/g, "[$1]")
    .replace(/\\[a-zA-Z]+/g, "")
    .replace(/[{}]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * 评估假定条件的破坏性严重度
 */
function assessAssumptionSeverity(text: string): "critical" | "moderate" | "minor" {
  const lower = text.toLowerCase();
  if (
    lower.includes("lossless") ||
    lower.includes("zero latency") ||
    lower.includes("no communication") ||
    lower.includes("infinite bandwidth") ||
    (lower.includes("latency") && lower.includes("zero")) ||
    (lower.includes("bandwidth") && lower.includes("infinite")) ||
    lower.includes("ideal") ||
    lower.includes("independent and identically distributed") ||
    lower.includes("i.i.d")
  ) {
    return "critical";
  }
  if (
    lower.includes("convex") ||
    lower.includes("bounded") ||
    lower.includes("synchronous") ||
    lower.includes("static graph") ||
    lower.includes("fixed length") ||
    lower.includes("noise-free")
  ) {
    return "moderate";
  }
  return "minor";
}

/**
 * 针对 ArXiv 论文源码执行学术级完整审计
 */
export function auditArxivPaper(params: {
  arxivId?: string;
  latexContent: string;
  paperTitle?: string;
}): ArxivAuditReport {
  const { arxivId, latexContent, paperTitle = "未命名论文" } = params;

  const hiddenAssumptions = extractLatexAssumptions(latexContent);
  const asymptoticFormulas = extractAsymptoticComplexities(latexContent);
  const restrictedConditions = extractRestrictedConditions(latexContent);

  // 计算认识论风险得分 (Epistemic Risk Score: 0 ~ 100)
  // 存在 critical 假设 +30分，存在限制条件每个 +10分
  let riskScore = 20;
  for (const a of hiddenAssumptions) {
    if (a.severity === "critical") riskScore += 25;
    else if (a.severity === "moderate") riskScore += 12;
    else riskScore += 5;
  }
  riskScore += restrictedConditions.length * 10;
  riskScore = Math.min(100, Math.max(0, riskScore));

  const summaryLines: string[] = [];
  summaryLines.push(`【ArXiv 论文源码与隐藏假设审计报告】针对论文《${paperTitle}》${arxivId ? `(ID: ${arxivId})` : ""}`);
  summaryLines.push(`认识论隐性风险指数: ${riskScore} / 100 (${riskScore > 60 ? "高风险 · 存在苛刻前提" : "中低风险 · 前提相对稳健"})`);

  if (hiddenAssumptions.length > 0) {
    summaryLines.push(`\n发现 ${hiddenAssumptions.length} 处隐性理论假设:`);
    for (const a of hiddenAssumptions.slice(0, 4)) {
      summaryLines.push(`· [${a.severity.toUpperCase()}] ${a.assumption}`);
    }
  }

  if (restrictedConditions.length > 0) {
    summaryLines.push(`\n工程实验生效边界限定:`);
    for (const c of restrictedConditions) {
      summaryLines.push(`· ${c}`);
    }
  }

  if (asymptoticFormulas.length > 0) {
    summaryLines.push(`\n大 O 渐近复杂度隐藏常数审计:`);
    for (const f of asymptoticFormulas) {
      summaryLines.push(`· ${f.bigONotation}: ${f.hiddenOverhead}`);
    }
  }

  return {
    arxivId,
    paperTitle,
    hiddenAssumptions,
    asymptoticFormulas,
    restrictedConditions,
    epistemicRiskScore: riskScore,
    auditSummaryZh: summaryLines.join("\n"),
  };
}
