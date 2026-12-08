import { sql } from "../db.ts";

// Non-core vertical domain keywords to drop deterministically (0 LLM cost)
const OFF_TOPIC_VERTICAL_PATTERNS: Array<{ label: string; re: RegExp }> = [
  {
    label: "off_topic_medical",
    re: /\b(radiology|mri\s+segmentation|ct\s+scan|histopathology|ecg\s+classification|tumor\s+segmentation|diabetic\s+retinopathy|endoscopy|ultrasound\s+image|x-ray\s+diagnosis|clinical\s+trial)\b/i,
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
  { label: "off_topic_narrow_speech", re: /\b(uzbek\s+speech|audio\s+deepfake|text\s+simplification\s+evaluation|archaeo-ner)\b/i },
];

const SURVEY_TITLE_RE = /\b(a\s+survey|comprehensive\s+survey|systematic\s+review|literature\s+review|state\s+of\s+the\s+art\s+survey|survey\s+on|survey\s+of)\b/i;
const CORE_AI_OVERRIDE_RE = /\b(llm|large\s+language\s+model|coding\s+agent|browser\s+agent|gui\s+agent|reward\s+hacking|world\s+model)\b/i;

export interface SignalInput {
  sourceTags: string[];
  hfUpvotes: number;
  alphaxivScore: number;
  xMentions: number;
  xWeightedScore?: number;
  xSTierHits?: number;
  hasCode: boolean;
  isTopLab: boolean;
  githubStars: number;
}

/**
 * Computes Stage 2 co-occurrence signal_score:
 * 30 * I(sources >= 2) + 25 * I(S-tier X hits >= 2) + 18 * ln(1 + x_weighted)
 * + 15 * ln(1 + hf_upvotes) + 15 * has_code + 15 * is_top_lab + bounded tie-breakers.
 */
export function computeSignalScore(s: SignalInput): number {
  const distinctSources = new Set(s.sourceTags.filter(Boolean)).size;
  const multiSourceBonus = distinctSources >= 2 ? 30 : 0;
  const sTierResonanceBonus = (s.xSTierHits ?? 0) >= 2 ? 25 : 0;
  const xWeight = s.xWeightedScore && s.xWeightedScore > 0 ? s.xWeightedScore : s.xMentions;
  const xTerm = 18 * Math.log1p(Math.max(0, xWeight));
  const hfTerm = 15 * Math.log1p(Math.max(0, s.hfUpvotes));
  const codeTerm = s.hasCode ? 15 : 0;
  const labTerm = s.isTopLab ? 15 : 0;
  const extraTieBreaker =
    Math.min(8, Math.log1p(Math.max(0, s.alphaxivScore)) * 1.5) +
    Math.min(6, Math.log1p(Math.max(0, s.githubStars) / 25) * 2);

  return Number((multiSourceBonus + sTierResonanceBonus + xTerm + hfTerm + codeTerm + labTerm + extraTieBreaker).toFixed(2));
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
  topCandidates: Array<{ id: number; arxivId: string | null; title: string; primaryCategory: string | null; signalScore: number; sourceTags: string[] }>;
}

const MAX_PURE_CV_SEATS = 3;
const MAX_RO_SEATS = 3;
const MAX_CV_PLUS_RO_SEATS = 6;

/**
 * Stage 2 (Layer 2): Deterministic Negative Rules + Co-Occurrence Scoring + Domain-Capped Top 20 Cutoff (0 LLM cost).
 */
export async function runLayer2Filter(issueDate: string, topLimit = 20): Promise<Layer2Result> {
  const rows = await sql<{
    id: number;
    arxiv_id: string | null;
    title: string;
    abstract: string | null;
    primary_category: string | null;
    published_at: Date | null;
    source_tags: string[];
    hf_upvotes: number;
    alphaxiv_score: number;
    x_mentions: number;
    x_weighted_score: number;
    x_s_tier_hits: number;
    has_code: boolean;
    is_top_lab: boolean;
    github_stars: number;
  }[]>`
    SELECT id, arxiv_id, title, abstract, primary_category, published_at,
           source_tags, hf_upvotes, alphaxiv_score,
           x_mentions, x_weighted_score, x_s_tier_hits, has_code, is_top_lab, github_stars
    FROM frontier_candidates
    WHERE issue_date = ${issueDate}::date
  `;

  let droppedByRule = 0;
  const eligible: Array<{
    id: number;
    arxivId: string | null;
    title: string;
    primaryCategory: string | null;
    signalScore: number;
    sourceTags: string[];
    pureCv: boolean;
    isCvOrGr: boolean;
    isRo: boolean;
  }> = [];

  for (const r of rows) {
    const verdict = evaluateDeterministicRule({
      title: r.title,
      abstract: r.abstract,
      primaryCategory: r.primary_category,
      sourceTags: r.source_tags ?? [],
      arxivId: r.arxiv_id,
      hfUpvotes: r.hf_upvotes,
      publishedAt: r.published_at,
    });

    const score = computeSignalScore({
      sourceTags: r.source_tags ?? [],
      hfUpvotes: r.hf_upvotes,
      alphaxivScore: r.alphaxiv_score,
      xMentions: r.x_mentions,
      xWeightedScore: Number(r.x_weighted_score ?? 0),
      xSTierHits: r.x_s_tier_hits ?? 0,
      hasCode: r.has_code,
      isTopLab: r.is_top_lab,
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
      eligible.push({
        id: r.id,
        arxivId: r.arxiv_id,
        title: r.title,
        primaryCategory: r.primary_category,
        signalScore: score,
        sourceTags: r.source_tags ?? [],
        pureCv: isPureVisionDemoCandidate(r.title, r.primary_category),
        isCvOrGr: r.primary_category === "cs.CV" || r.primary_category === "cs.GR",
        isRo: r.primary_category === "cs.RO",
      });
    }
  }

  eligible.sort((a, b) => b.signalScore - a.signalScore);

  // Domain Cap: max 3 pure CV seats, max 3 cs.RO seats, and max 6 combined CV/GR/RO seats in Top 20
  // so >= 14 seats remain for cs.AI / cs.CL / cs.LG / cs.MA / cs.SE / stat.ML.
  const topSelected: typeof eligible = [];
  let pureCvSeats = 0;
  let roSeats = 0;
  let cvPlusRoSeats = 0;
  let cvCappedCount = 0;

  for (const item of eligible) {
    if (topSelected.length >= topLimit) break;
    if (item.pureCv && pureCvSeats >= MAX_PURE_CV_SEATS) {
      cvCappedCount += 1;
      continue;
    }
    if (item.isRo && roSeats >= MAX_RO_SEATS) {
      cvCappedCount += 1;
      continue;
    }
    if ((item.isCvOrGr || item.isRo) && cvPlusRoSeats >= MAX_CV_PLUS_RO_SEATS) {
      cvCappedCount += 1;
      continue;
    }
    if (item.pureCv) pureCvSeats += 1;
    if (item.isRo) roSeats += 1;
    if (item.isCvOrGr || item.isRo) cvPlusRoSeats += 1;
    topSelected.push(item);
  }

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
      signalScore: x.signalScore,
      sourceTags: x.sourceTags,
    })),
  };
}
