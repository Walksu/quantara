import { z } from "zod";
import { sql } from "../db.ts";
import { chatJson, markReceiptsCompleted } from "../providers/llm.ts";
import { modelFor } from "../editorial/models.ts";
import type { ExtractedSections } from "./arxiv-text.ts";
import { getTopicMeta } from "./taxonomy.ts";
import { validatePaperSummary } from "./write-guard.ts";

const KeyPointSchema = z.preprocess(
  (raw) => {
    if (!raw || typeof raw !== "object") return raw;
    const r = raw as Record<string, unknown>;
    return {
      index: String(r.index ?? "01"),
      leadEn: r.leadEn ?? r.lead_en ?? "",
      leadZh: r.leadZh ?? r.lead_zh ?? "",
      bodyEn: r.bodyEn ?? r.body_en ?? r.body ?? "",
      bodyZh: r.bodyZh ?? r.body_zh ?? r.body ?? "",
    };
  },
  z.object({
    index: z.string(),
    leadEn: z.string(),
    leadZh: z.string(),
    bodyEn: z.string(),
    bodyZh: z.string(),
  }),
);

const WriterDraftSchema = z.preprocess(
  (raw) => {
    if (!raw || typeof raw !== "object") return raw;
    const r = raw as Record<string, unknown>;
    return {
      titleZh: r.titleZh ?? r.title_zh ?? "",
      venueLabel: r.venueLabel ?? r.venue_label ?? "arXiv Preprint",
      summaryEn: r.summaryEn ?? r.summary_en ?? "",
      summaryZh: r.summaryZh ?? r.summary_zh ?? "",
      curatorTakeEn: r.curatorTakeEn ?? r.curator_take_en ?? "",
      curatorTakeZh: r.curatorTakeZh ?? r.curator_take_zh ?? "",
      abstractZh: r.abstractZh ?? r.abstract_zh ?? "",
      keyPoints: r.keyPoints ?? r.key_points ?? [],
    };
  },
  z.object({
    titleZh: z.string(),
    venueLabel: z.string().default("arXiv Preprint"),
    summaryEn: z.string(),
    summaryZh: z.string(),
    curatorTakeEn: z.string(),
    curatorTakeZh: z.string(),
    abstractZh: z.string(),
    keyPoints: z.array(KeyPointSchema).min(3).max(5),
  }),
);

export interface FrontierDraftPayloadV2 {
  titleZh: string;
  affiliations: string;
  venueLabel: string;
  summaryEn: string;
  summaryZh: string;
  curatorTakeEn: string;
  curatorTakeZh: string;
  abstractZh: string;
  readingListIds: string[];
  keyPoints: Array<{ index: string; leadEn: string; leadZh: string; bodyEn: string; bodyZh: string }>;
  guardWarnings?: string[];
}

async function loadCalibrationExamples(): Promise<string> {
  const rows = await sql<{ decision: string; arxiv_id: string; reason_tags: string[]; editor_note: string | null }[]>`
    SELECT decision, arxiv_id, reason_tags, editor_note
    FROM frontier_calibration_feedback
    ORDER BY created_at DESC
    LIMIT 10
  `;
  if (rows.length === 0) return "";
  return [
    "Recent Human Editor Calibration Feedback:",
    ...rows.map(
      (r) => `- [${r.decision.toUpperCase()}] arXiv:${r.arxiv_id} tags=[${r.reason_tags.join(",")}]${r.editor_note ? ` note="${r.editor_note}"` : ""}`,
    ),
  ].join("\n");
}

const STYLE_SPEC_RULES = `Quantara Editorial 12-Rule Hard Style Spec:
1. ZERO FLUFF: Never use "具有重要意义", "标志着重要飞跃", "开辟了新的途径", "宝贵的工具", "带来广泛的影响", "提供了新的可能性", "开启了新篇章", "表现出色".
2. AFFILIATION STRICTNESS: If Verified Affiliations names a real university/lab/company, cite it verbatim in sentence 1 of curatorTakeZh & curatorTakeEn. If Verified Affiliations says Unknown or omits specific institutions, NEVER guess or invent any university or lab name (write "研究团队" / "the authors" instead).
3. QUANTITATIVE DENSITY: At least 2 of the 4 keyPoints MUST cite concrete experimental numbers from the paper (parameter size, GPU count/hours, % gain, speedup x, benchmark scores).
4. NAMED BASELINES: When comparing against prior work, name at least one explicit baseline and its quantitative gap.
5. BOUNDARIES & LIMITS: Key Point 04 MUST focus on applicability boundaries, compute overhead, ablation takeaways, or failure modes (Limitations / Where it stalls).
6. FIXED 4-POINT STRUCTURE: keyPoints MUST have exactly 4 items ("01" to "04"). leadZh must be a concise 2-6 character label (e.g. "核心机制：", "实验规模：", "定量结果：", "局限与边界：").
7. CONCISE LENGTH: summaryZh 45-75 Chinese chars; curatorTakeZh 90-150 chars (2-3 sentences); each keyPoint bodyZh 55-120 chars.
8. TERMINOLOGY (NO MACHINE TRANSLATION):
   - Agentic -> 智能体 / 自主智能体 (NEVER "代理")
   - Zero-Shot -> 零样本 (NEVER "无需样本")
   - Post-Training -> 后训练
   - Reward Hacking -> 奖励作弊 (Reward Hacking)
   - Harness -> Harness / 运行框架
   - Ablation -> 消融实验
   - Rollout -> 采样轨迹 (Rollout)
9. KEEP PROPER NOUNS IN ENGLISH: Model names and benchmarks (SWE-bench, TerminalBench, GRPO, Qwen3.5-9B, FlashAttention, etc.) stay verbatim in English.
10. STRICT GROUNDING: Copy exact numbers, baseline names, and counts verbatim from the provided Experiments excerpt—never round, merge, or fabricate scores.
11. REQUIRED KEYS: Every keyPoint MUST include non-empty strings for all 5 keys: index, leadEn, leadZh, bodyEn, bodyZh.
11. PUNCTUATION RESTRAINT: No exclamation marks or stacked dashes.
12. Return strictly valid JSON.`;

export async function generateStructuredDraftForCandidate(candidateId: number): Promise<FrontierDraftPayloadV2 | null> {
  const [c] = await sql<{
    id: number;
    arxiv_id: string | null;
    title: string;
    authors: string | null;
    affiliations: string | null;
    abstract: string | null;
    extracted_sections: ExtractedSections | null;
    topic_id: string | null;
    reading_list_ids: string[];
    signal_payload: Record<string, any> | null;
  }[]>`
    SELECT id, arxiv_id, title, authors, affiliations, abstract, extracted_sections,
           topic_id, reading_list_ids, signal_payload
    FROM frontier_candidates
    WHERE id = ${candidateId}
  `;
  if (!c) return null;

  const model = await modelFor("frontierWrite");
  const topicMeta = getTopicMeta(c.topic_id);
  const calibrationText = await loadCalibrationExamples();
  const sections: ExtractedSections = c.extracted_sections ?? {
    intro: (c.abstract ?? "").slice(0, 2400),
    method: "",
    experiments: "",
    limitations: "",
  };

  const baseSystem = `You are a Principal Bilingual AI Research Editor writing for Quantara's DAIR.AI-standard Frontier Research issue.
${STYLE_SPEC_RULES}
${calibrationText ? `\n${calibrationText}` : ""}

JSON schema:
{
  "titleZh": "精准中文标题（保留英文专有名词）",
  "venueLabel": "arXiv Preprint or Conference Track if explicitly stated",
  "summaryEn": "2 crisp English sentences summarizing problem, method, and key quantitative result.",
  "summaryZh": "2句精炼中文（45-75字）交代问题、核心方法与关键量化指标。",
  "curatorTakeEn": "2-3 English sentences starting with the verified affiliation/team, explaining core insight & engineering impact.",
  "curatorTakeZh": "2-3句中文策展人锐评（90-140字），第一句点明真实发文机构，点透核心机制与工程价值。",
  "abstractZh": "完整、无翻译腔的中文摘要。",
  "keyPoints": [
    {"index": "01", "leadEn": "Core mechanism:", "leadZh": "核心机制：", "bodyEn": "...", "bodyZh": "..."},
    {"index": "02", "leadEn": "Experimental setup:", "leadZh": "实验规模：", "bodyEn": "...", "bodyZh": "..."},
    {"index": "03", "leadEn": "Quantitative results:", "leadZh": "定量结果：", "bodyEn": "...", "bodyZh": "..."},
    {"index": "04", "leadEn": "Limitations & boundary:", "leadZh": "局限与边界：", "bodyEn": "...", "bodyZh": "..."}
  ]
}`;

  const baseUser = `arXiv:${c.arxiv_id ?? c.id} | Topic: ${topicMeta.labelEn} (${topicMeta.labelZh})
Title: ${c.title}
Authors: ${c.authors ?? "Unknown"}
Verified Affiliations (USE THIS ONLY, NEVER INVENT): ${c.affiliations || "Unknown (原文未公开具体机构署名，严禁猜测或编造机构名)"}
Venue Hint: ${c.signal_payload?.venueHint || "arXiv Preprint"}

[Abstract]
${c.abstract ?? ""}

[Introduction]
${sections.intro.slice(0, 2400)}

[Method]
${sections.method.slice(0, 2200)}

[Experiments & Quantitative Results]
${sections.experiments.slice(0, 3000)}

[Limitations & Conclusion]
${sections.limitations.slice(0, 1200)}`;

  const runAttempt = async (extraFeedback?: string, tag?: string) => {
    const res = await chatJson({
      model,
      purpose: "frontier_write",
      subject: `frontier:write:${c.arxiv_id ?? c.id}`,
      promptVersion: "frontier-write-v2",
      system: baseSystem,
      user: extraFeedback ? `${baseUser}\n\n[CRITICAL CORRECTIONS REQUIRED]\n${extraFeedback}` : baseUser,
      schema: WriterDraftSchema,
      temperature: 0.2,
      attemptTag: tag,
    });
    await markReceiptsCompleted([res.receiptId]);
    return res.data;
  };

  let raw = await runAttempt();
  let normalizedKeyPoints = raw.keyPoints.slice(0, 4).map((kp, i) => ({
    index: String(i + 1).padStart(2, "0"),
    leadEn: kp.leadEn,
    leadZh: kp.leadZh,
    bodyEn: kp.bodyEn,
    bodyZh: kp.bodyZh,
  }));

  let errors = validatePaperSummary({
    titleZh: raw.titleZh,
    summaryZh: raw.summaryZh,
    curatorTakeZh: raw.curatorTakeZh,
    keyPoints: normalizedKeyPoints,
  });

  if (errors.length > 0) {
    raw = await runAttempt(
      `Previous draft failed automated quality gate:\n- ${errors.join("\n- ")}\nFix ALL issues immediately while staying 100% faithful to the paper text.`,
      "guard-retry-1",
    );
    normalizedKeyPoints = raw.keyPoints.slice(0, 4).map((kp, i) => ({
      index: String(i + 1).padStart(2, "0"),
      leadEn: kp.leadEn,
      leadZh: kp.leadZh,
      bodyEn: kp.bodyEn,
      bodyZh: kp.bodyZh,
    }));
    errors = validatePaperSummary({
      titleZh: raw.titleZh,
      summaryZh: raw.summaryZh,
      curatorTakeZh: raw.curatorTakeZh,
      keyPoints: normalizedKeyPoints,
    });
  }

  const payload: FrontierDraftPayloadV2 = {
    titleZh: raw.titleZh,
    affiliations: c.affiliations || "",
    venueLabel: raw.venueLabel || "arXiv Preprint",
    summaryEn: raw.summaryEn,
    summaryZh: raw.summaryZh,
    curatorTakeEn: raw.curatorTakeEn,
    curatorTakeZh: raw.curatorTakeZh,
    abstractZh: raw.abstractZh,
    readingListIds: c.reading_list_ids ?? [],
    keyPoints: normalizedKeyPoints,
    ...(errors.length > 0 ? { guardWarnings: errors } : {}),
  };

  await sql`
    UPDATE frontier_candidates
    SET draft_payload = ${sql.json(payload as never)},
        updated_at = now()
    WHERE id = ${c.id}
  `;

  return payload;
}
