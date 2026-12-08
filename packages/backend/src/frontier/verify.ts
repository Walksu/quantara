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

  const system = `You are a strict AI Fact-Checker auditing a Chinese/English research briefing against source paper text.
Check ONLY for factual errors or hallucinations:
1. Does the briefing misattribute the institution/affiliation (must match Verified Affiliations or stay neutral)?
2. Is every percentage, speedup multiplier, parameter count, or named baseline score actually supported by the paper text?
3. Are baseline comparisons accurately attributed?

If everything is factually consistent, return {"status": "passed", "issues": []}.
If there is a clear numerical mismatch, misattributed institution, or hallucinated claim, return {"status": "flagged", "issues": [{"claim": "...", "problem": "...", "quote_from_paper": "..."}]}.`;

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
Experiments: ${sections.experiments.slice(0, 2800)}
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

  await sql`
    UPDATE frontier_candidates
    SET fact_check_status = ${res.data.status},
        fact_check_notes = ${sql.json({ issues: res.data.issues } as never)},
        updated_at = now()
    WHERE id = ${c.id}
  `;

  return res.data;
}
