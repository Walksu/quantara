import { z } from "zod";
import { sql } from "../db.ts";
import { chatJson, markReceiptsCompleted } from "../providers/llm.ts";
import { modelFor } from "../editorial/models.ts";
import { enrichFrontierPaperAssets, type ExtractedSections } from "./arxiv-text.ts";
import { mapWithConcurrency } from "./concurrency.ts";
import { computeSignalScore } from "./layer2-filter.ts";
import {
  detectFlagshipModelLab,
  detectLabTier,
  FRONTIER_READING_LISTS,
  FRONTIER_TOPICS,
  FRONTIER_TOPIC_MAP,
  OFFICIAL_LAB_X_HANDLES,
  TOPIC_QUOTAS,
} from "./taxonomy.ts";

const coerceBoolean = z.preprocess((val) => {
  if (typeof val === "boolean") return val;
  if (typeof val === "string") {
    const clean = val.trim().toLowerCase();
    if (["true", "yes", "1", "是"].includes(clean)) return true;
    return false;
  }
  if (typeof val === "number") return val !== 0;
  return Boolean(val);
}, z.boolean());

const CheckItemSchema = z.object({
  value: coerceBoolean,
  evidence: z.string().nullable().optional().transform((v) => v ?? ""),
});

export const RubricJudgeSchema = z.object({
  topic: z.string(),
  reading_lists: z.array(z.string()).default([]),
  checks: z.object({
    has_strong_baseline: CheckItemSchema,
    has_ablation: CheckItemSchema,
    has_quantitative_gain: CheckItemSchema,
    has_reproducible_artifact: CheckItemSchema,
    is_pure_survey_or_opinion: CheckItemSchema,
    is_narrow_vertical_cv_or_domain: CheckItemSchema,
  }),
});

export type RubricJudgeOutput = z.infer<typeof RubricJudgeSchema>;

export function computeRubricScore(c: RubricJudgeOutput["checks"]): number {
  let score = 25;
  if (c.has_strong_baseline.value) score += 20;
  if (c.has_ablation.value) score += 15;
  if (c.has_quantitative_gain.value) score += 25;
  if (c.has_reproducible_artifact.value) score += 15;
  if (c.is_pure_survey_or_opinion.value) score -= 40;
  if (c.is_narrow_vertical_cv_or_domain.value) score -= 30;
  return Math.max(0, Math.min(100, score));
}

export function normalizeSignalScore(signalScore: number): number {
  if (signalScore <= 0) return 0;
  return Number(((100 * signalScore) / (signalScore + 55)).toFixed(2));
}

export function computeTrackBonus(topicId: string, readingListIds: string[]): number {
  let bonus = FRONTIER_TOPIC_MAP.has(topicId) ? 10 : 0;
  if (readingListIds.includes("harness-engineering") || readingListIds.includes("self-improving-agents")) {
    bonus += 5;
  }
  return bonus;
}

export function normalizeTopicId(raw: string): string {
  const clean = raw.trim().toLowerCase();
  if (!clean) return "agents";
  const exact = FRONTIER_TOPICS.find(
    (t) => t.id === clean || t.labelEn.toLowerCase() === clean,
  );
  if (exact) return exact.id;
  if (/\b(world[\s-]?model(?:s|ing)?|jepa|joint[\s-]?embedding\s+predictive)\b/.test(clean)) {
    return "world-models";
  }
  if (/\breinforcement[\s-]+learning\b/.test(clean)) {
    return "reinforcement-learning";
  }
  const fuzzy = FRONTIER_TOPICS.find(
    (t) => clean.includes(t.id) || clean.includes(t.labelEn.toLowerCase()),
  );
  return fuzzy?.id ?? "agents";
}

const READING_LIST_ALIASES: Array<{ id: string; aliases: string[] }> = [
  {
    id: "harness-engineering",
    aliases: ["harness-engineering", "harness engineering paper collection", "harness engineering", "agent harness", "harness"],
  },
  {
    id: "self-improving-agents",
    aliases: ["self-improving-agents", "self-improving agents", "self improving agents", "self-improving", "self-evolving"],
  },
  {
    id: "hacker-papers",
    aliases: ["hacker-papers", "hacker papers", "hacker"],
  },
];

export function normalizeReadingListIds(
  raw: string[],
  fallbackContext?: { title?: string | null; abstract?: string | null },
): string[] {
  const out: string[] = [];
  const pushUnique = (id: string) => {
    if (!out.includes(id)) out.push(id);
  };

  for (const item of raw) {
    const clean = item.trim().toLowerCase();
    if (!clean) continue;
    const aliasMatch = READING_LIST_ALIASES.find((entry) =>
      entry.aliases.some((alias) => clean === alias || clean.includes(alias)),
    );
    if (aliasMatch) {
      pushUnique(aliasMatch.id);
      continue;
    }
    const matched = FRONTIER_READING_LISTS.find(
      (r) => clean === r.id || clean.includes(r.labelEn.toLowerCase()) || clean.includes(r.id),
    );
    if (matched) pushUnique(matched.id);
  }

  if (fallbackContext) {
    const hay = `${fallbackContext.title ?? ""}\n${fallbackContext.abstract ?? ""}`;
    if (/\b(?:agent|coding|evaluation|robotic)\s+harness(?:es)?\b|\bharness\s+engineering\b/i.test(hay)) {
      pushUnique("harness-engineering");
    }
    if (/\bself[- ]improv(?:ing|ement)\b|\bself[- ]evolv(?:ing|ution)\b|\brecursive\s+self[- ]improvement\b/i.test(hay)) {
      pushUnique("self-improving-agents");
    }
  }

  return out.slice(0, 2);
}

export function detectFastTrack(c: {
  x_s_tier_hits: number;
  hf_rank: number | null;
  hf_upvotes?: number;
  alphaxiv_score: number;
  x_mentions: number;
  x_handles: string[];
  is_top_lab: boolean;
  source_tags: string[];
}): { isFastTrack: boolean; reason: string | null } {
  if ((c.x_s_tier_hits ?? 0) >= 3) {
    return { isFastTrack: true, reason: `≥3位S级X学者独立提及 (${c.x_s_tier_hits})` };
  }
  if (c.hf_rank !== null && c.hf_rank <= 5 && ((c.alphaxiv_score ?? 0) > 0 || (c.x_mentions ?? 0) > 0)) {
    return { isFastTrack: true, reason: `HF Daily Top ${c.hf_rank} + 跨源共现` };
  }
  // HF community top-3 consensus with >= 35 upvotes bypasses even when X radar misses
  if (c.hf_rank !== null && c.hf_rank <= 3 && (c.hf_upvotes ?? 0) >= 35) {
    return { isFastTrack: true, reason: `HF Daily #${c.hf_rank} 高票共识 (${c.hf_upvotes}↑)` };
  }
  const hasOfficialX = (c.x_handles ?? []).some((h) => OFFICIAL_LAB_X_HANDLES.has(h.toLowerCase()));
  if (hasOfficialX && c.is_top_lab) {
    return { isFastTrack: true, reason: "顶级实验室官方账号一手发布" };
  }
  return { isFastTrack: false, reason: null };
}

interface TopCutCandidate {
  id: number;
  arxiv_id: string | null;
  title: string;
  authors: string | null;
  affiliations: string | null;
  abstract: string | null;
  pdf_url: string | null;
  github_url: string | null;
  code_url: string | null;
  hf_model_url: string | null;
  project_url: string | null;
  first_page_image_url: string | null;
  extracted_sections: ExtractedSections | null;
  source_tags: string[];
  hf_upvotes: number;
  hf_rank: number | null;
  alphaxiv_score: number;
  x_mentions: number;
  x_handles: string[];
  x_weighted_score: number;
  x_s_tier_hits: number;
  topic_hints: string[];
  reading_list_hints: string[];
  has_code: boolean;
  is_top_lab: boolean;
  matched_labs: string[];
  github_stars: number;
  signal_score: number;
  rubric_checks: RubricJudgeOutput["checks"] | null;
  rubric_score: number;
  topic_id: string | null;
  reading_list_ids: string[];
}

async function runSingleChecklistPass(
  c: TopCutCandidate,
  sections: ExtractedSections,
  opts: { model: string; purpose: string; attemptTag?: string },
): Promise<RubricJudgeOutput> {
  const topicsList = FRONTIER_TOPICS.map((t) => `${t.labelEn} (${t.id}): ${t.description}`).join("\n");
  const system = `You are an objective AI research auditor running an atomic 6-item binary fact verification on ONE paper.
Rules:
- Judge strictly from the extracted text below. Never guess.
- "value" MUST always be a JSON boolean (true or false). Put "Not found in excerpt" ONLY in "evidence", NEVER in "value".
- "has_ablation": true ONLY if the paper explicitly ablates/removes a proposed component or compares variants (e.g. "w/o RL", "ablation study", "removing X drops score by Y").
- "is_narrow_vertical_cv_or_domain": true for narrow computer-vision/graphics/domain tasks outside core LLM/Agent/RL/Reasoning/Efficiency research, including: image/video watermarking, video editing/VFX/matting/avatars, 3D reconstruction/novel-view synthesis/stereo disparity, single-language TTS/audio deepfake, pure continual image classification on CLIP, medical/finance/traffic/physics PDEs. Set false ONLY for general foundation models, LLM/VLM training/efficiency/attention, reasoning, memory, safety/alignment, coding/browser/OS/multi-agent systems, world models / JEPA (Joint-Embedding Predictive Architecture), or general embodied VLA foundation models.
- Classify "topic" into the single MOST SPECIFIC id from below using strict mutually-exclusive routing (DO NOT dump specialized papers into "agents" or over-assign "evaluation"):
  * Memory mechanism, KV-cache compression, episodic/long-term agent memory, stateful context -> ALWAYS "memory" (if a paper/benchmark primarily focuses on Agent Memory or Long-Horizon Experience—even if the title contains "Bench"—route to "memory" rather than "evaluation")
  * Safety, alignment, poisoning, jailbreak, red-teaming, privacy, interpretability, subliminal traits, unlearning, guardrails -> ALWAYS "safety" (even for agentic safety/poisoning)
  * Code generation, SWE-agent, repo repair, PR/code review, vulnerability/bug detection, formal code verification -> ALWAYS "code"
  * RL policy optimization / reward training (GRPO, PPO, RLVR, DPO, offline/control RL) -> ALWAYS "reinforcement-learning"
  * Test-time compute, CoT, tree search / MCTS, math/theorem reasoning -> ALWAYS "reasoning"
  * Inference acceleration, sparse attention, quantization, speculative decoding, MoE routing, kernels -> ALWAYS "efficiency" (knowledge distillation, LoRA/Adapter tuning, and model upcycling belong to "training", NOT "efficiency")
  * JEPA (I-JEPA, V-JEPA, VL-JEPA, Joint-Embedding Predictive Architecture), latent world models, predictive world representations, physical simulation world dynamics -> ALWAYS "world-models" (do NOT mark is_narrow_vertical_cv_or_domain=true for core JEPA or world model architectures)
  * Robotics/manipulation/VLA, native video/audio/speech/vision/3D multimodal (including narrow CV/VFX marked is_narrow_vertical_cv_or_domain=true) -> ALWAYS "multimodal"
  * Pretraining/post-training recipes, knowledge distillation, LoRA/Adapter tuning, upcycling, meta-learning, post-training error analysis, scaling laws, optimizers, synthetic training corpora -> ALWAYS "training" (do NOT route these into "efficiency" or "evaluation")
  * ONLY when the paper's PRIMARY contribution is introducing a NEW general benchmark, dataset, leaderboard, or evaluation protocol -> "evaluation". If a paper proposes a new model/method and merely evaluates it on benchmarks (or specifically benchmarks Agent Memory / Long-Horizon Experience), route by its method/domain ("memory", "multimodal", "safety", "training", etc.).
  * ONLY general task planning, tool-use orchestration, OS/browser interaction, or multi-agent collaboration frameworks not covered above -> "agents"
${topicsList}
- Classify "reading_lists" (0-2 slug IDs from below; only assign when strongly aligned, return [] if none fit):
  * "harness-engineering": Agent runtime/sandbox architecture, tool orchestration, context engineering, long-horizon task scaffolding, coding/evaluation/robotic harnesses, multi-agent coordination infrastructure.
  * "self-improving-agents": Agents that self-evolve from past trajectories/experience, reflection/self-correction loops, self-updating memory, automated skill synthesis, or online self-improvement.
  * "hacker-papers": Hardcore systems/CUDA/kernel/inference optimization, ultra-lightweight high-leverage engineering tricks, contrarian empirical insights, or practical drop-in open-source hacker tools.

Return valid JSON matching this schema (replace <bool> with true or false):
{
  "topic": "<one topic id>",
  "reading_lists": [],
  "checks": {
    "has_strong_baseline": { "value": <bool>, "evidence": "..." },
    "has_ablation": { "value": <bool>, "evidence": "..." },
    "has_quantitative_gain": { "value": <bool>, "evidence": "..." },
    "has_reproducible_artifact": { "value": <bool>, "evidence": "..." },
    "is_pure_survey_or_opinion": { "value": <bool>, "evidence": "..." },
    "is_narrow_vertical_cv_or_domain": { "value": <bool>, "evidence": "..." }
  }
}`;

  const user = `Title: ${c.title}
Affiliations: ${c.affiliations || "Unknown"}
Known Code URL: ${c.code_url || c.github_url || "None"} | HF Model: ${c.hf_model_url || "None"}
X Topic Hints: ${(c.topic_hints ?? []).join(", ") || "None"} | List Hints: ${(c.reading_list_hints ?? []).join(", ") || "None"}

[Abstract]
${(c.abstract ?? "").slice(0, 1600)}

[Introduction]
${sections.intro.slice(0, 2200)}

[Method]
${sections.method.slice(0, 2000)}

[Experiments & Results]
${sections.experiments.slice(0, 5200)}

[Limitations / Conclusion]
${sections.limitations.slice(0, 1000)}`;

  const res = await chatJson({
    model: opts.model,
    purpose: opts.purpose,
    subject: `frontier:judge:${c.arxiv_id ?? c.id}`,
    promptVersion: "frontier-checklist-v2",
    system,
    user,
    schema: RubricJudgeSchema,
    temperature: opts.attemptTag ? 0.25 : 0.1,
    attemptTag: opts.attemptTag,
  });
  await markReceiptsCompleted([res.receiptId]);

  // Deterministic override for artifact availability
  if (c.has_code || c.code_url || c.hf_model_url) {
    res.data.checks.has_reproducible_artifact = {
      value: true,
      evidence: c.code_url || c.github_url || c.hf_model_url || "Verified code/model link in Stage 1/3",
    };
  }
  return res.data;
}

export interface Stage3And4Result {
  issueDate: string;
  enrichedCount: number;
  judgedCount: number;
  fastTrackCount: number;
  shortlistCount: number;
  reserveCount: number;
  disagreementCount: number;
}

function refreshCandidateLabAndSignal(c: TopCutCandidate): void {
  const tags = c.source_tags ?? [];
  const labDet = detectLabTier([c.affiliations ?? "", ...(c.matched_labs ?? [])].join(" "));
  const flagshipLab = detectFlagshipModelLab(c.title);
  const mergedLabs = new Set<string>([...(c.matched_labs ?? []), ...labDet.matchedLabs]);
  if (flagshipLab) mergedLabs.add(flagshipLab);
  c.matched_labs = [...mergedLabs];

  let resolvedLabTier: 0 | 1 | 2 = labDet.labTier;
  if (flagshipLab) resolvedLabTier = 1;
  if (resolvedLabTier === 0) {
    if (tags.some((t) => t.startsWith("openalex:tier1-lab") || t.startsWith("lab-blog:"))) resolvedLabTier = 1;
    else if (tags.some((t) => t.startsWith("openalex:tier2-uni"))) resolvedLabTier = 2;
  }
  c.is_top_lab = c.matched_labs.length > 0 || resolvedLabTier > 0;
  c.signal_score = computeSignalScore({
    sourceTags: tags,
    hfUpvotes: c.hf_upvotes ?? 0,
    alphaxivScore: c.alphaxiv_score ?? 0,
    xMentions: c.x_mentions ?? 0,
    xHandles: c.x_handles ?? [],
    xWeightedScore: Number(c.x_weighted_score ?? 0),
    xSTierHits: c.x_s_tier_hits ?? 0,
    hasCode: Boolean(c.has_code),
    isTopLab: c.is_top_lab,
    labTier: resolvedLabTier,
    githubStars: c.github_stars ?? 0,
  });
}

/**
 * Runs Stage 3 (Asset Enrichment: PDF Page 1 WebP + 4-Section Slicing + Strict Affiliations)
 * and Stage 4 (Fast-Track Bypass + 6-Boolean Checklist + Boundary Dual-Model Cross-Check + S/A/B Tiers).
 */
export interface TierAssignmentInput {
  id: number;
  topicId: string;
  finalScore: number;
  signalScore: number;
  hfUpvotes?: number;
  fastTrack: boolean;
  checks: RubricJudgeOutput["checks"];
}

export interface TierAssignmentDecision {
  tierBucket: "fast_track" | "shortlist" | "reserve";
  layer3Status: "shortlisted" | "redline_pass";
  promotedVia?: "fast_track" | "guaranteed_quota" | "high_signal_protection" | "overflow_pool" | "reserve";
}

export function assignFinalTiers<T extends TierAssignmentInput>(
  items: T[],
  opts: {
    shortlistTotalCap?: number;
    overflowMinScore?: number;
    overflowPerTopicCap?: number;
  } = {},
): Map<number, TierAssignmentDecision> {
  const shortlistTotalCap = opts.shortlistTotalCap ?? 40;
  const overflowMinScore = opts.overflowMinScore ?? 58;
  const overflowPerTopicCap = opts.overflowPerTopicCap ?? 10;

  const sorted = [...items].sort((a, b) => b.finalScore - a.finalScore);
  const topicCounts = new Map<string, number>();
  const decisions = new Map<number, TierAssignmentDecision>();
  let shortlistCount = 0;

  const isEligibleForShortlist = (item: T) => {
    const isSurvey = Boolean(item.checks.is_pure_survey_or_opinion?.value);
    const isNarrow = Boolean(item.checks.is_narrow_vertical_cv_or_domain?.value);
    const isHighSignalProtected =
      ((item.hfUpvotes ?? 0) >= 15 || item.signalScore >= 65) && !isSurvey && !isNarrow;
    const isStrongEnough =
      isHighSignalProtected ||
      (item.finalScore >= 45 && !isSurvey && (!isNarrow || item.finalScore >= 75));
    return { isSurvey, isNarrow, isHighSignalProtected, isStrongEnough };
  };

  // Pass 1: Fast-Track S-tier + Guaranteed per-topic shortlistMax floor + High-Signal protection
  for (const item of sorted) {
    if (item.fastTrack) {
      decisions.set(item.id, {
        tierBucket: "fast_track",
        layer3Status: "shortlisted",
        promotedVia: "fast_track",
      });
      continue;
    }

    const topicQuota = TOPIC_QUOTAS[item.topicId]?.shortlistMax ?? 5;
    const curTopicCnt = topicCounts.get(item.topicId) ?? 0;
    const { isHighSignalProtected, isStrongEnough } = isEligibleForShortlist(item);

    if (isStrongEnough && (curTopicCnt < topicQuota || isHighSignalProtected)) {
      decisions.set(item.id, {
        tierBucket: "shortlist",
        layer3Status: "shortlisted",
        promotedVia: curTopicCnt < topicQuota ? "guaranteed_quota" : "high_signal_protection",
      });
      shortlistCount += 1;
      topicCounts.set(item.topicId, curTopicCnt + 1);
    }
  }

  // Pass 2: High-score overflow pool reclaims empty slots from quieter tracks
  for (const item of sorted) {
    if (decisions.has(item.id)) continue;
    if (shortlistCount >= shortlistTotalCap) break;

    const { isSurvey, isNarrow } = isEligibleForShortlist(item);
    if (isSurvey || isNarrow || item.finalScore < overflowMinScore) continue;

    const topicQuota = TOPIC_QUOTAS[item.topicId]?.shortlistMax ?? 5;
    const topicOverflowCap = Math.max(topicQuota, overflowPerTopicCap);
    const curTopicCnt = topicCounts.get(item.topicId) ?? 0;
    if (curTopicCnt >= topicOverflowCap) continue;

    decisions.set(item.id, {
      tierBucket: "shortlist",
      layer3Status: "shortlisted",
      promotedVia: "overflow_pool",
    });
    shortlistCount += 1;
    topicCounts.set(item.topicId, curTopicCnt + 1);
  }

  // Pass 3: Remaining items enter reserve (B-tier)
  for (const item of sorted) {
    if (decisions.has(item.id)) continue;
    decisions.set(item.id, {
      tierBucket: "reserve",
      layer3Status: "redline_pass",
      promotedVia: "reserve",
    });
  }

  return decisions;
}

export async function runStage3And4(issueDate: string): Promise<Stage3And4Result> {
  const rows = await sql<TopCutCandidate[]>`
    SELECT id, arxiv_id, title, authors, affiliations, abstract, pdf_url,
           github_url, code_url, hf_model_url, project_url,
           first_page_image_url, extracted_sections,
           source_tags, hf_upvotes, hf_rank, alphaxiv_score,
           x_mentions, x_handles, x_weighted_score, x_s_tier_hits, topic_hints, reading_list_hints,
           has_code, is_top_lab, matched_labs, github_stars, signal_score,
           rubric_checks, rubric_score, topic_id, reading_list_ids
    FROM frontier_candidates
    WHERE issue_date = ${issueDate}::date AND layer2_status = 'top_cut'
    ORDER BY signal_score DESC
  `;

  if (rows.length === 0) {
    return {
      issueDate,
      enrichedCount: 0,
      judgedCount: 0,
      fastTrackCount: 0,
      shortlistCount: 0,
      reserveCount: 0,
      disagreementCount: 0,
    };
  }

  const enrichFlags = await mapWithConcurrency(rows, 4, async (c): Promise<boolean> => {
    const alreadyEnriched = Boolean(c.extracted_sections && c.first_page_image_url);
    if (!alreadyEnriched && c.arxiv_id) {
      const pdfUrl = c.pdf_url || `https://arxiv.org/pdf/${c.arxiv_id}`;
      try {
        const assets = await enrichFrontierPaperAssets({
          arxivId: c.arxiv_id,
          pdfUrl,
          authors: c.authors,
          existingAbstract: c.abstract,
          existingAffiliations: c.affiliations,
          existingCodeUrl: c.code_url || c.github_url,
        });

        c.extracted_sections = assets.sections;
        c.first_page_image_url = assets.firstPageImageUrl ?? c.first_page_image_url;
        c.affiliations = assets.affiliations ?? c.affiliations;
        c.matched_labs = assets.matchedLabs.length > 0 ? assets.matchedLabs : c.matched_labs;
        c.code_url = assets.codeUrl ?? c.code_url;
        c.hf_model_url = assets.hfModelUrl ?? c.hf_model_url;
        c.project_url = assets.projectUrl ?? c.project_url;
        if (c.code_url) c.has_code = true;

        refreshCandidateLabAndSignal(c);

        await sql`
          UPDATE frontier_candidates
          SET abstract = COALESCE(${assets.abstract}, abstract),
              affiliations = ${c.affiliations},
              matched_labs = ${c.matched_labs},
              is_top_lab = ${c.is_top_lab},
              extracted_sections = ${sql.json(assets.sections as never)},
              intro_text = ${assets.sections.intro.slice(0, 3800)},
              fulltext_source = ${assets.fulltextSource},
              first_page_image_url = ${c.first_page_image_url},
              code_url = ${c.code_url},
              github_url = COALESCE(github_url, ${c.code_url}),
              hf_model_url = ${c.hf_model_url},
              project_url = ${c.project_url},
              has_code = ${c.has_code},
              signal_score = ${c.signal_score},
              updated_at = now()
          WHERE id = ${c.id}
        `;
        return true;
      } catch (err) {
        console.warn("[frontier-v2] stage3 asset enrichment skipped for candidate", c.arxiv_id ?? c.id, err);
      }
    }

    // Even when assets are already enriched on reruns, always refresh lab tier & signal_score
    refreshCandidateLabAndSignal(c);
    await sql`
      UPDATE frontier_candidates
      SET matched_labs = ${c.matched_labs},
          is_top_lab = ${c.is_top_lab},
          signal_score = ${c.signal_score},
          updated_at = now()
      WHERE id = ${c.id}
    `;
    return false;
  });
  const enrichedCount = enrichFlags.filter(Boolean).length;

  const judgeModel = await modelFor("frontierJudge");
  const crossModel = await modelFor("frontierCrossCheck");

  const scoredResults = await mapWithConcurrency(rows, 4, async (c) => {
    const sections: ExtractedSections = c.extracted_sections ?? {
      intro: (c.abstract ?? "").slice(0, 2400),
      method: "",
      experiments: "",
      limitations: "",
    };

    let checks = c.rubric_checks;
    let topicId = c.topic_id ? normalizeTopicId(c.topic_id) : "";
    let readingListIds = c.reading_list_ids ?? [];
    let rubricScore = Number(c.rubric_score ?? 0);
    let ranJudge = false;

    if (!checks) {
      try {
        const out = await runSingleChecklistPass(c, sections, {
          model: judgeModel,
          purpose: "frontier_judge",
        });
        checks = out.checks;
        topicId = normalizeTopicId(out.topic);
        readingListIds = normalizeReadingListIds(
          out.reading_lists.length > 0 ? out.reading_lists : (c.reading_list_hints ?? []),
          { title: c.title, abstract: c.abstract },
        );
        rubricScore = computeRubricScore(checks);
        ranJudge = true;
      } catch (err) {
        console.warn("[frontier-v2] primary checklist failed for candidate", c.arxiv_id ?? c.id, err);
        checks = {
          has_strong_baseline: { value: false, evidence: "Audit fallback" },
          has_ablation: { value: false, evidence: "Audit fallback" },
          has_quantitative_gain: { value: false, evidence: "Audit fallback" },
          has_reproducible_artifact: {
            value: Boolean(c.has_code || c.code_url || c.hf_model_url),
            evidence: c.code_url || c.github_url || c.hf_model_url || "Audit fallback",
          },
          is_pure_survey_or_opinion: { value: false, evidence: "Audit fallback" },
          is_narrow_vertical_cv_or_domain: { value: false, evidence: "Audit fallback" },
        };
        topicId = normalizeTopicId(c.topic_hints?.[0] || "agents");
        readingListIds = normalizeReadingListIds(c.reading_list_hints ?? [], {
          title: c.title,
          abstract: c.abstract,
        });
        rubricScore = computeRubricScore(checks);
      }
    } else {
      readingListIds = normalizeReadingListIds(readingListIds, {
        title: c.title,
        abstract: c.abstract,
      });
    }

    refreshCandidateLabAndSignal(c);

    const ft = detectFastTrack(c);
    const trackBonus = computeTrackBonus(topicId, readingListIds);
    const extNorm = normalizeSignalScore(Number(c.signal_score));
    const finalScore = Number((0.65 * extNorm + 0.35 * rubricScore + trackBonus).toFixed(2));
    return {
      ranJudge,
      entry: {
        cand: c,
        topicId,
        readingListIds,
        rubricScore,
        trackBonus,
        finalScore,
        fastTrack: ft.isFastTrack,
        fastTrackReason: ft.reason,
        disagreement: false,
        checks,
      },
    };
  });

  const judgedCount = scoredResults.filter((r) => r.ranJudge).length;
  const scored: Array<{
    cand: TopCutCandidate;
    topicId: string;
    readingListIds: string[];
    rubricScore: number;
    trackBonus: number;
    finalScore: number;
    fastTrack: boolean;
    fastTrackReason: string | null;
    disagreement: boolean;
    checks: RubricJudgeOutput["checks"];
  }> = scoredResults.map((r) => r.entry);

  // Sort by finalScore DESC, then run dual-model cross-check on boundary papers near the A/B threshold
  scored.sort((a, b) => b.finalScore - a.finalScore);
  const boundarySlice = scored
    .filter((item) => !item.fastTrack && item.finalScore >= 36 && item.finalScore <= 75)
    .slice(0, 24);

  const crossFlags = await mapWithConcurrency(boundarySlice, 4, async (item): Promise<boolean> => {
    const sections: ExtractedSections = item.cand.extracted_sections ?? {
      intro: (item.cand.abstract ?? "").slice(0, 2400),
      method: "",
      experiments: "",
      limitations: "",
    };
    try {
      const cross = await runSingleChecklistPass(item.cand, sections, {
        model: crossModel,
        purpose: "frontier_cross_check",
        attemptTag: crossModel === judgeModel ? "cross-v2" : undefined,
      });
      const scoreB = computeRubricScore(cross.checks);
      let disagreed = false;
      if (Math.abs(scoreB - item.rubricScore) > 25) {
        item.disagreement = true;
        disagreed = true;
      }
      item.rubricScore = Number(((item.rubricScore + scoreB) / 2).toFixed(2));
      const extNorm = normalizeSignalScore(Number(item.cand.signal_score));
      item.finalScore = Number((0.65 * extNorm + 0.35 * item.rubricScore + item.trackBonus).toFixed(2));
      return disagreed;
    } catch {
      return false;
    }
  });
  const disagreementCount = crossFlags.filter(Boolean).length;

  // Final deterministic S / A / B tiering: Pass 1 guaranteed per-topic floor + high-signal protection, Pass 2 overflow pool.
  scored.sort((a, b) => b.finalScore - a.finalScore);
  const tierById = assignFinalTiers(
    scored.map((item) => ({
      id: item.cand.id,
      topicId: item.topicId,
      finalScore: item.finalScore,
      signalScore: Number(item.cand.signal_score),
      hfUpvotes: Number(item.cand.hf_upvotes ?? 0),
      fastTrack: item.fastTrack,
      checks: item.checks,
    })),
  );

  let fastTrackCount = 0;
  let shortlistCount = 0;
  let reserveCount = 0;
  for (const decision of tierById.values()) {
    if (decision.tierBucket === "fast_track") fastTrackCount += 1;
    else if (decision.tierBucket === "shortlist") shortlistCount += 1;
    else reserveCount += 1;
  }

  for (const item of scored) {
    const decision = tierById.get(item.cand.id)!;
    const tierBucket = decision.tierBucket;
    const layer3Status = decision.layer3Status;

    await sql`
      UPDATE frontier_candidates
      SET topic_id = ${item.topicId},
          reading_list_ids = ${item.readingListIds},
          rubric_checks = ${sql.json(item.checks as never)},
          rubric_score = ${item.rubricScore},
          signal_score = ${Number(item.cand.signal_score)},
          track_bonus = ${item.trackBonus},
          final_score = ${item.finalScore},
          is_fast_track = ${item.fastTrack},
          fast_track_reason = ${item.fastTrackReason},
          has_model_disagreement = ${item.disagreement},
          tier_bucket = ${tierBucket},
          layer3_status = ${layer3Status},
          updated_at = now()
      WHERE id = ${item.cand.id}
    `;
  }

  await sql`
    UPDATE frontier_issues
    SET shortlist_count = ${fastTrackCount + shortlistCount},
        status = CASE WHEN status IN ('collecting', 'screened') THEN 'ready_for_review' ELSE status END,
        updated_at = now()
    WHERE issue_date = ${issueDate}::date
  `;

  return {
    issueDate,
    enrichedCount,
    judgedCount,
    fastTrackCount,
    shortlistCount,
    reserveCount,
    disagreementCount,
  };
}
