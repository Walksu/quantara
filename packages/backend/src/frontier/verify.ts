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

/**
 * Strips model-leaked template placeholder issues and flips status to "passed" if no real issues remain.
 */
export function sanitizeFactCheckResult(raw: FactCheckResult): FactCheckResult {
  const cleanedIssues = (raw.issues ?? []).filter((item) => {
    const p = item.problem?.trim() ?? "";
    const cText = item.claim?.trim() ?? "";
    return p.length >= 6 && !PLACEHOLDER_RE.test(p) && !PLACEHOLDER_RE.test(cText);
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

FLAG ("status": "flagged") ONLY for concrete factual errors:
1. Fabricated or wrong numbers (e.g. wrong %, wrong speedup multiplier, wrong parameter count, or claiming a metric gain that does not exist in the paper).
2. Wrong baseline attribution (crediting a score to the wrong model or dataset).
3. Fabricating a specific university/company/lab name that contradicts Verified Affiliations and is absent from the paper.

DO NOT FLAG (must return "passed") for:
- Normal Chinese-English translation or phrasing nuances (e.g. "streamlined" -> "简化", "introduced" -> "推出", "competitive with" -> "接近/相当", "addresses" -> "解决").
- Verified Affiliations being "Unknown" when the briefing stays neutral (uses "研究团队" / "本文" / model name without inventing an institution).
- Omitting minor qualifiers (like "using rule-based verifiers") in a short summary as long as no false claim is made.

Return strictly valid JSON:
- If there are NO concrete factual errors, return {"status": "passed", "issues": []}.
- Only when there is an explicit numeric mismatch, misattributed institution, or unsupported claim, return {"status": "flagged", "issues": [{"claim": "<exact quote from briefing>", "problem": "<concise Chinese description of the specific numeric or institutional discrepancy; never output template wording>", "quote_from_paper": "<exact supporting sentence from paper>"}]}.`;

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
