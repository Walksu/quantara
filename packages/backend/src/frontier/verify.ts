import { z } from "zod";
import { sql } from "../db.ts";
import { chatJson, markReceiptsCompleted } from "../providers/llm.ts";
import { modelFor } from "../editorial/models.ts";
import type { ExtractedSections } from "./arxiv-text.ts";
import type { FrontierDraftPayloadV2 } from "./write.ts";

const FactCheckIssueSchema = z.object({
  claim: z.string(),
  problem: z.string(),
  quote_from_paper: z.string().default(""),
});

const FactCheckOutputSchema = z.object({
  status: z.preprocess(
    (v) => (typeof v === "string" ? v.trim().toLowerCase() : v),
    z.enum(["passed", "flagged"]),
  ),
  issues: z.array(FactCheckIssueSchema).default([]),
});

export type FactCheckResult = z.infer<typeof FactCheckOutputSchema>;

const PLACEHOLDER_RE = /用简洁中文|说明具体错误|具体错误描述|placeholder|待核实|待填写|^\.\.\.$/i;
const NITPICK_MISSING_DETAIL_RE = /未明确指出|没有提及具体|未提供具体|未列出(?:所有|全部)|未说明具体|未提及所有|未完整列举|未给出具体|未写明所有|并未列出/;

function extractNormalizedNumericTokens(text: string): string[] {
  const matches = text.match(/\d+(?:,\d{3})*(?:\.\d+)?%?/g) ?? [];
  return matches.map((m) => m.replace(/,/g, ""));
}

function isSelfContradictorySameNumber(claim: string, problem: string): boolean {
  // Pattern 1: "是 58.8%，而不是 58.8%" / "为 X 而非 X"
  const pairRe = /(?:是|为|声称|写作|应该是|实为)\s*([\d.,]+%?)\s*[，,、\s]*(?:而不是|而非|并非|instead of|not)\s*([\d.,]+%?)/gi;
  for (const m of problem.matchAll(pairRe)) {
    const a = (m[1] ?? "").replace(/[,%]/g, "");
    const b = (m[2] ?? "").replace(/[,%]/g, "");
    if (a && a === b) return true;
  }

  // Pattern 2: every numeric token cited in `problem` already appears verbatim in `claim`
  // (e.g. claim="2.42-5.43", problem="得分范围与论文中提到的2.42到5.43不符")
  const pNums = extractNormalizedNumericTokens(problem).map((n) => n.replace(/%$/, ""));
  const cNums = extractNormalizedNumericTokens(claim).map((n) => n.replace(/%$/, ""));
  if (pNums.length >= 1 && cNums.length >= 1 && pNums.every((n) => cNums.includes(n))) {
    if (!/相反|方向|下降|上升|降低|提高|机构|作者/.test(problem)) {
      return true;
    }
  }
  return false;
}

/**
 * Strips model-leaked template placeholder issues, nitpicky missing-detail complaints,
 * and self-contradictory identical-number hallucinations, then flips status to "passed" if empty.
 */
export function sanitizeFactCheckResult(raw: FactCheckResult): FactCheckResult {
  const cleanedIssues = (raw.issues ?? []).filter((item) => {
    const p = item.problem?.trim() ?? "";
    const cText = item.claim?.trim() ?? "";
    if (p.length < 6 || PLACEHOLDER_RE.test(p) || PLACEHOLDER_RE.test(cText)) return false;
    if (NITPICK_MISSING_DETAIL_RE.test(p)) return false;
    if (isSelfContradictorySameNumber(cText, p)) return false;
    return true;
  });
  return {
    status: cleanedIssues.length > 0 ? "flagged" : "passed",
    issues: cleanedIssues,
  };
}

/**
 * Independent AI Claim & Fact Checker (v2.0 Stage 5 verify.ts).
 * Cross-checks generated curator_take & key_points strictly against verified affiliations & extracted_sections.
 */
export async function verifyCandidateFactuality(candidateId: number): Promise<FactCheckResult | null> {
  const [c] = await sql<{
    id: number;
    arxiv_id: string | null;
    title: string;
    affiliations: string | null;
    abstract: string | null;
    extracted_sections: ExtractedSections | null;
    draft_payload: FrontierDraftPayloadV2 | null;
  }[]>`
    SELECT id, arxiv_id, title, affiliations, abstract, extracted_sections, draft_payload
    FROM frontier_candidates
    WHERE id = ${candidateId}
  `;
  if (!c || !c.draft_payload) return null;

  const model = await modelFor("frontierVerify");
  const sections: ExtractedSections = c.extracted_sections ?? {
    intro: (c.abstract ?? "").slice(0, 2400),
    method: "",
    experiments: "",
    limitations: "",
  };

  const system = `You are a pragmatic AI Research Fact-Checker auditing a Chinese/English briefing against the paper excerpts and Verified Affiliations.

FLAG ("status": "flagged") ONLY for concrete substantive factual conflicts:
1. Explicitly unequal numbers / multipliers / dataset sizes / metric ranges (verify both numbers genuinely differ before flagging; NEVER flag two identical numbers like "58.8% vs 58.8%" or a range that already matches the claim).
2. Wrong institution attribution contradicting Verified Affiliations and absent from the paper.
3. Reversed conclusion direction or misattributed baseline model/dataset.

DO NOT FLAG (must return "passed") for:
- One-liner summaryZh (or curatorTakeZh) omitting specific baseline names, sub-datasets, or minor implementation details when those are neutral summaries or covered elsewhere in Key Points. Never complain "未明确指出哪些/未列出具体...".
- Normal Chinese-English translation or phrasing nuances (e.g. "streamlined" -> "简化", "competitive with" -> "接近/相当").
- Verified Affiliations being "Unknown" when the briefing stays neutral (uses "研究团队" / "本文" / model name without inventing an institution).

Return strictly valid JSON:
- If there are NO substantive factual conflicts, return {"status": "passed", "issues": []}.
- Only when there is a verified numeric inequality, reversed conclusion, or wrong institution, return {"status": "flagged", "issues": [{"claim": "<exact quote from briefing>", "problem": "<concise Chinese description naming BOTH the conflicting values or institutions>", "quote_from_paper": "<exact supporting sentence from paper>"}]}.`;

  const draft = c.draft_payload;
  const user = `Paper: arXiv:${c.arxiv_id ?? c.id} — ${c.title}
Verified Affiliations: ${c.affiliations || "Unknown"}

[Generated Briefing to Audit]
Title (ZH): ${draft.titleZh}
One-liner (ZH): ${draft.summaryZh}
Curator Take (ZH): ${draft.curatorTakeZh}
Key Points:
${draft.keyPoints.map((k) => `- ${k.index} ${k.leadZh} ${k.bodyZh}`).join("\n")}

[Paper Ground Truth Excerpts]
Abstract: ${(c.abstract ?? "").slice(0, 1500)}
Intro: ${sections.intro.slice(0, 2000)}
Method: ${sections.method.slice(0, 1800)}
Experiments: ${sections.experiments.slice(0, 5200)}
Limitations: ${sections.limitations.slice(0, 1000)}`;

  const res = await chatJson({
    model,
    purpose: "frontier_verify",
    subject: `frontier:verify:${c.arxiv_id ?? c.id}`,
    promptVersion: "frontier-verify-v2",
    system,
    user,
    schema: FactCheckOutputSchema,
    temperature: 0.1,
    attemptTag: "verify-v2",
  });
  await markReceiptsCompleted([res.receiptId]);
  const sanitized = sanitizeFactCheckResult(res.data);

  await sql`
    UPDATE frontier_candidates
    SET fact_check_status = ${sanitized.status},
        fact_check_notes = ${sql.json({ issues: sanitized.issues } as never)},
        updated_at = now()
    WHERE id = ${c.id}
  `;

  return sanitized;
}
