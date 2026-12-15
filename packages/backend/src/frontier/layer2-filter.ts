import { sql } from "../db.ts";
import { detectFlagshipModelLab, detectLabTier, FRONTIER_TOPICS, inferPreliminaryTopic, TOPIC_QUOTAS } from "./taxonomy.ts";
import { loadExcludedArxivIds } from "./recall-sources.ts";

// Non-core vertical domain keywords to drop deterministically (0 LLM cost)
const OFF_TOPIC_VERTICAL_PATTERNS: Array<{ label: string; re: RegExp }> = [
  {
    label: "off_topic_medical",
    re: /\b(radiology|mri\s+segmentation|ct\s+scan|low-dose\s+ct|histopathology|pathology|ecg\s+classification|tumor\s+segmentation|diabetic\s+retinopathy|endoscopy|ultrasound(?:\s+image|\s+video)?|surgical|clinical(?:\s+trial|\s+decision)?|biomedical|cardiopulmonary|\bcpr\b|medical\s+vision-language|medical\s+vlp|\behr\b|electronic\s+health\s+record|drug\s+recommendation|x-ray\s+diagnosis)\b/i,
  },
  {
    label: "off_topic_grid_wireless",
    re: /\b(power\s+grid|smart\s+grid|photovoltaic|microgrid|5g\/6g|6g\s+network|beamforming|massive\s+mimo|wireless\s+channel|antenna\s+array|reconfigurable\s+intelligent\s+surface)\b/i,
  },
  {
    label: "off_topic_civil_agri_traffic",
    re: /\b(traffic\s+flow\s+prediction|pavement\s+crack|concrete\s+strength|soil\s+moisture|crop\s+yield|aquaculture|seismic\s+wave|wind\s+turbine\s+fault|stock\s+price\s+forecasting)\b/i,
  },
];

const ALLOWED_ARXIV_CATEGORIES = new Set([
  "cs.AI", "cs.CL", "cs.LG", "cs.CV", "cs.RO", "cs.MA", "cs.SE", "stat.ML",
]);

const NARROW_NOISE_PATTERNS: Array<{ label: string; re: RegExp }> = [
  { label: "off_topic_watermark", re: /\b(watermark(?:ing|s)?|multi-bit\s+watermark|invisible\s+watermark)\b/i },
  { label: "off_topic_vfx_matting", re: /\b(triangulation\s+matting|talking\s+head|streaming\s+avatar|video\s+reshooting|inverse\s+vfx|quanta\s+video|color-key)\b/i },
  { label: "off_topic_narrow_speech", re: /\b(uzbek\s+speech|audio\s+deepfake|text\s+simplification\s+evaluation|archaeo-ner|bilstm)\b/i },
];

const SURVEY_TITLE_RE = /\b(a\s+survey|comprehensive\s+survey|systematic\s+review|literature\s+review|state\s+of\s+the\s+art\s+survey|survey\s+on|survey\s+of)\b/i;
const CORE_AI_OVERRIDE_RE = /\b(llm|large\s+language\s+model|coding\s+agent|browser\s+agent|gui\s+agent|reward\s+hacking|world\s+model(?:s)?|jepa|i-jepa|v-jepa|vl-jepa|mc-jepa|lejepa|joint[-\s]?embedding\s+predictive)\b/i;

export interface SignalInput {
  sourceTags: string[];
  hfUpvotes: number;
  alphaxivScore: number;
  xMentions: number;
  xHandles?: string[];
  xWeightedScore?: number;
  xSTierHits?: number;
  hasCode: boolean;
  isTopLab: boolean;
  labTier?: 0 | 1 | 2;
  githubStars: number;
}

function normalizeSourceChannel(tag: string): string {
  if (tag.startsWith("arxiv-track:")) return "arxiv_track";
  if (tag.startsWith("lab-blog:")) return "lab_blog";
  if (tag.startsWith("openalex:")) return "openalex";
  return tag;
}

/**
 * Computes Stage 2/3 co-occurrence signal_score:
 * 30 * I(distinct_channels >= 2) + 25 * I(S-tier X hits >= 2) + 25 * I(dair_ai)
 * + 18 * ln(1 + x_weighted) + max(15 * ln(1 + hf_upvotes), 10 * I(hf_daily))
 * + 15 * has_code + labTier(22/6/15) + bounded tie-breakers.
 */
export function computeSignalScore(s: SignalInput): number {
  const cleanTags = s.sourceTags.filter(Boolean);
  const distinctSources = new Set(cleanTags.map(normalizeSourceChannel)).size;
  const multiSourceBonus = distinctSources >= 2 ? 30 : 0;
  const sTierResonanceBonus = (s.xSTierHits ?? 0) >= 2 ? 25 : 0;
  const hasDairCurated =
    cleanTags.some((t) => t === "dair_ai" || t === "dair.ai") ||
    (s.xHandles ?? []).some((h) => ["dair_ai", "omarsar0"].includes(h.toLowerCase()));
  const dairBonus = hasDairCurated ? 25 : 0;
  const xWeight = s.xWeightedScore && s.xWeightedScore > 0 ? s.xWeightedScore : s.xMentions;
  const xTerm = 18 * Math.log1p(Math.max(0, xWeight));
  const rawHfTerm = 15 * Math.log1p(Math.max(0, s.hfUpvotes));
  const hfTerm = cleanTags.includes("hf_daily") ? Math.max(rawHfTerm, 10) : rawHfTerm;
  const codeTerm = s.hasCode ? 15 : 0;
  const labTerm =
    s.labTier === 1
      ? 22
      : s.labTier === 2
        ? 6
        : s.isTopLab
          ? 15
          : 0;
  const extraTieBreaker =
    Math.min(8, Math.log1p(Math.max(0, s.alphaxivScore)) * 1.5) +
    Math.min(6, Math.log1p(Math.max(0, s.githubStars) / 25) * 2);

  return Number((multiSourceBonus + sTierResonanceBonus + dairBonus + xTerm + hfTerm + codeTerm + labTerm + extraTieBreaker).toFixed(2));
}

export function isPureVisionDemoCandidate(title: string, primaryCategory: string | null | undefined): boolean {
  if (!primaryCategory) return false;
  if (primaryCategory !== "cs.CV" && primaryCategory !== "cs.GR") return false;
  return !CORE_AI_OVERRIDE_RE.test(title);
}

export function evaluateDeterministicRule(row: {
  title: string;
  abstract: string | null;
  primaryCategory?: string | null;
  sourceTags: string[];
  arxivId?: string | null;
  hfUpvotes?: number;
  publishedAt?: Date | string | null;
}): { drop: boolean; reason: string | null } {
  if (row.primaryCategory && !ALLOWED_ARXIV_CATEGORIES.has(row.primaryCategory)) {
    return { drop: true, reason: `off_topic_category:${row.primaryCategory}` };
  }

  if (row.arxivId && /^\d{4}\.\d{4,5}$/.test(row.arxivId) && row.arxivId < "2610.00000" && (row.hfUpvotes ?? 0) < 50) {
    return { drop: true, reason: "stale_arxiv_id" };
  }

  // Strict 14-day freshness window (unless HF >= 50 viral delayed hit)
  if (row.publishedAt) {
    const pubMs = new Date(row.publishedAt).getTime();
    if (Number.isFinite(pubMs) && Date.now() - pubMs > 14 * 86_400_000 && (row.hfUpvotes ?? 0) < 50) {
      return { drop: true, reason: "stale_over_14d" };
    }
  } else if (row.arxivId && /^\d{4}\.\d{4,5}$/.test(row.arxivId) && row.arxivId < "2611.00000") {
    return { drop: true, reason: "stale_arxiv_id" };
  }

  const title = row.title || "";
  const hay = `${title}\n${row.abstract ?? ""}`;
  for (const rule of [...OFF_TOPIC_VERTICAL_PATTERNS, ...NARROW_NOISE_PATTERNS]) {
    if (rule.re.test(hay)) {
      return { drop: true, reason: rule.label };
    }
  }

  const distinctSources = new Set(row.sourceTags.filter(Boolean)).size;
  if (SURVEY_TITLE_RE.test(title) && distinctSources < 3) {
    return { drop: true, reason: "survey_below_3_sources" };
  }

  return { drop: false, reason: null };
}

export interface Layer2Result {
  issueDate: string;
  totalEvaluated: number;
  droppedByRule: number;
  cvCappedCount: number;
  topCutCount: number;
  topCandidates: Array<{
    id: number;
    arxivId: string | null;
    title: string;
    primaryCategory: string | null;
    prelimTopic: string;
    signalScore: number;
    sourceTags: string[];
  }>;
}

const MAX_MULTIMODAL_PURE_CV_SEATS = 4;
const MAX_MULTIMODAL_RO_SEATS = 4;

export interface Stage2Selectable {
  id: number;
  prelimTopic: string;
  signalScore: number;
  pureCv: boolean;
  isRo: boolean;
}

export const DEFAULT_STAGE2_TOP_LIMIT = FRONTIER_TOPICS.length * 8;

/**
 * Two-pass Stage 2 selection:
 * Pass 1 preserves independent per-topic bucket quotas (`stage2Max`).
 * Pass 2 reclaims unfilled global slots (`topLimit`) for high-signal overflow candidates (`signalScore >= 25`, topic cap relaxed to 12),
 * while still enforcing pure CV / cs.RO multimodal seat caps.
 */
export function selectStage2TopCut<T extends Stage2Selectable>(
  eligible: T[],
  topLimit = DEFAULT_STAGE2_TOP_LIMIT,
  opts: { overflowMinSignal?: number; overflowPerTopicCap?: number } = {},
): { topSelected: T[]; cvCappedCount: number } {
  const overflowMinSignal = opts.overflowMinSignal ?? 25;
  const overflowPerTopicCap = opts.overflowPerTopicCap ?? 12;

  const sorted = [...eligible].sort((a, b) => b.signalScore - a.signalScore);
  const bucketCounts = new Map<string, number>();
  const topSelected: T[] = [];
  const selectedIds = new Set<number>();
  let multimodalPureCvSeats = 0;
  let multimodalRoSeats = 0;
  let cvCappedCount = 0;

  const trySelect = (item: T, maxPerBucket: number): boolean => {
    const curBucket = bucketCounts.get(item.prelimTopic) ?? 0;
    if (curBucket >= maxPerBucket) return false;

    if (item.prelimTopic === "multimodal") {
      if (item.pureCv && multimodalPureCvSeats >= MAX_MULTIMODAL_PURE_CV_SEATS) {
        cvCappedCount += 1;
        return false;
      }
      if (item.isRo && multimodalRoSeats >= MAX_MULTIMODAL_RO_SEATS) {
        cvCappedCount += 1;
        return false;
      }
      if (item.pureCv) multimodalPureCvSeats += 1;
      if (item.isRo) multimodalRoSeats += 1;
    }

    bucketCounts.set(item.prelimTopic, curBucket + 1);
    topSelected.push(item);
    selectedIds.add(item.id);
    return true;
  };

  // Pass 1: Independent topic bucket guarantee
  for (const item of sorted) {
    if (topSelected.length >= topLimit) break;
    const bucketCap = TOPIC_QUOTAS[item.prelimTopic]?.stage2Max ?? 8;
    trySelect(item, bucketCap);
  }

  // Pass 2: Empty-bucket backfill for high-signal overflow candidates
  if (topSelected.length < topLimit) {
    for (const item of sorted) {
      if (topSelected.length >= topLimit) break;
      if (selectedIds.has(item.id)) continue;
      if (item.signalScore < overflowMinSignal) break;
      const bucketCap = TOPIC_QUOTAS[item.prelimTopic]?.stage2Max ?? 8;
      trySelect(item, Math.max(bucketCap, overflowPerTopicCap));
    }
  }

  return { topSelected, cvCappedCount };
}

/**
 * Stage 2 (Layer 2): Deterministic Negative Rules + Co-Occurrence Scoring + 11-Topic Independent Bucket Cutoff (0 LLM cost).
 */
export async function runLayer2Filter(issueDate: string, topLimit = DEFAULT_STAGE2_TOP_LIMIT): Promise<Layer2Result> {
  const [rows, excludedIds] = await Promise.all([
    sql<{
      id: number;
      arxiv_id: string | null;
      title: string;
      abstract: string | null;
      primary_category: string | null;
      published_at: Date | null;
      affiliations: string | null;
      matched_labs: string[] | null;
      topic_hints: string[] | null;
      source_tags: string[];
      hf_upvotes: number;
      alphaxiv_score: number;
      x_mentions: number;
      x_handles: string[];
      x_weighted_score: number;
      x_s_tier_hits: number;
      has_code: boolean;
      is_top_lab: boolean;
      github_stars: number;
    }[]>`
      SELECT id, arxiv_id, title, abstract, primary_category, published_at,
             affiliations, matched_labs, topic_hints,
             source_tags, hf_upvotes, alphaxiv_score,
             x_mentions, x_handles, x_weighted_score, x_s_tier_hits, has_code, is_top_lab, github_stars
      FROM frontier_candidates
      WHERE issue_date = ${issueDate}::date
    `,
    loadExcludedArxivIds(issueDate),
  ]);

  let droppedByRule = 0;
  const eligible: Array<{
    id: number;
    arxivId: string | null;
    title: string;
    primaryCategory: string | null;
    prelimTopic: string;
    signalScore: number;
    sourceTags: string[];
    pureCv: boolean;
    isRo: boolean;
  }> = [];

  for (const r of rows) {
    const tags = r.source_tags ?? [];
    if (r.arxiv_id && excludedIds.has(r.arxiv_id)) {
      droppedByRule += 1;
      await sql`
        UPDATE frontier_candidates
        SET layer2_status = 'dropped_rule',
            drop_reason = 'already_published_or_rejected',
            updated_at = now()
        WHERE id = ${r.id}
      `;
      continue;
    }

    const verdict = evaluateDeterministicRule({
      title: r.title,
      abstract: r.abstract,
      primaryCategory: r.primary_category,
      sourceTags: tags,
      arxivId: r.arxiv_id,
      hfUpvotes: r.hf_upvotes,
      publishedAt: r.published_at,
    });

    const labDet = detectLabTier([r.affiliations ?? "", ...(r.matched_labs ?? [])].join(" "));
    const flagshipLab = detectFlagshipModelLab(r.title);
    let labTier: 0 | 1 | 2 = labDet.labTier;
    if (flagshipLab) labTier = 1;
    if (labTier === 0) {
      if (tags.some((t) => t.startsWith("openalex:tier1-lab") || t.startsWith("lab-blog:"))) {
        labTier = 1;
      } else if (tags.some((t) => t.startsWith("openalex:tier2-uni"))) {
        labTier = 2;
      }
    }

    const score = computeSignalScore({
      sourceTags: tags,
      hfUpvotes: r.hf_upvotes,
      alphaxivScore: r.alphaxiv_score,
      xMentions: r.x_mentions,
      xHandles: r.x_handles ?? [],
      xWeightedScore: Number(r.x_weighted_score ?? 0),
      xSTierHits: r.x_s_tier_hits ?? 0,
      hasCode: r.has_code,
      isTopLab: r.is_top_lab || labTier > 0,
      labTier,
      githubStars: r.github_stars,
    });

    if (verdict.drop) {
      droppedByRule += 1;
      await sql`
        UPDATE frontier_candidates
        SET layer2_status = 'dropped_rule',
            drop_reason = ${verdict.reason},
            signal_score = ${score},
            updated_at = now()
        WHERE id = ${r.id}
      `;
    } else {
      const prelimTopic = inferPreliminaryTopic({
        title: r.title,
        abstract: r.abstract,
        primaryCategory: r.primary_category,
        topicHints: r.topic_hints,
      });
      eligible.push({
        id: r.id,
        arxivId: r.arxiv_id,
        title: r.title,
        primaryCategory: r.primary_category,
        prelimTopic,
        signalScore: score,
        sourceTags: tags,
        pureCv: isPureVisionDemoCandidate(r.title, r.primary_category),
        isRo: r.primary_category === "cs.RO",
      });
    }
  }

  eligible.sort((a, b) => b.signalScore - a.signalScore);

  // Per-topic independent Stage 2 buckets + empty-bucket high-signal backfill (global hard cap topLimit).
  // Pure CV / RO caps are scoped strictly inside the multimodal bucket so other tracks are untouched.
  const { topSelected, cvCappedCount } = selectStage2TopCut(eligible, topLimit);

  const topSet = new Set(topSelected.map((x) => x.id));
  for (const item of eligible) {
    const status = topSet.has(item.id) ? "top_cut" : "scored";
    await sql`
      UPDATE frontier_candidates
      SET layer2_status = ${status},
          drop_reason = NULL,
          signal_score = ${item.signalScore},
          updated_at = now()
      WHERE id = ${item.id}
    `;
  }

  await sql`
    UPDATE frontier_issues
    SET candidate_count = ${rows.length},
        top15_count = ${topSet.size},
        status = CASE WHEN status = 'collecting' THEN 'screened' ELSE status END,
        updated_at = now()
    WHERE issue_date = ${issueDate}::date
  `;

  return {
    issueDate,
    totalEvaluated: rows.length,
    droppedByRule,
    cvCappedCount,
    topCutCount: topSet.size,
    topCandidates: topSelected.map((x) => ({
      id: x.id,
      arxivId: x.arxivId,
      title: x.title,
      primaryCategory: x.primaryCategory,
      prelimTopic: x.prelimTopic,
      signalScore: x.signalScore,
      sourceTags: x.sourceTags,
    })),
  };
}
