import { beijingDate } from "@aihot/contracts/time";
import { sql } from "../db.ts";
import { runLayer1Recall, runLayer1XRadarOnly, type Layer1Result } from "./layer1-recall.ts";
import { DEFAULT_STAGE2_TOP_LIMIT, runLayer2Filter, type Layer2Result } from "./layer2-filter.ts";
import { runStage3And4, type Stage3And4Result } from "./judge.ts";
import { generateStructuredDraftForCandidate } from "./write.ts";
import { verifyCandidateFactuality } from "./verify.ts";
import { ensureScholarWatchlist } from "./taxonomy.ts";
import { mapWithConcurrency } from "./concurrency.ts";
import { getFrontierQueueStatus } from "../jobs/frontier.ts";

export interface FrontierPipelineResult {
  issueDate: string;
  stage1: Layer1Result;
  stage2: Layer2Result;
  stage3And4: Stage3And4Result;
  stage5: { draftsGenerated: number; verifiedCount: number; flaggedCount: number };
}

/**
 * Full v2.0 Daily Frontier Pipeline:
 * Stage 1: Orthogonal 6-channel recall
 * Stage 2: Deterministic rules + co-occurrence signal_score + CV domain cap (Top 20)
 * Stage 3: PDF p1 WebP rendering + 4-section fulltext slicing + strict affiliations + link check
 * Stage 4: Hard-consensus Fast-Track + 6-boolean Checklist + cross-model check + S/A/B tiering
 * Stage 5: 12-rule Style-Spec bilingual writing + anti-fluff guard + independent Fact-Checker (S/A only)
 */
export async function runFrontierPipeline(opts: { issueDate?: string; topLimit?: number; skipLlm?: boolean } = {}): Promise<FrontierPipelineResult> {
  const issueDate = opts.issueDate || beijingDate(Date.now());
  const topLimit = opts.topLimit ?? DEFAULT_STAGE2_TOP_LIMIT;

  const stage1 = await runLayer1Recall(issueDate);
  const stage2 = await runLayer2Filter(issueDate, topLimit);

  if (opts.skipLlm) {
    return {
      issueDate,
      stage1,
      stage2,
      stage3And4: {
        issueDate,
        enrichedCount: 0,
        judgedCount: 0,
        fastTrackCount: 0,
        shortlistCount: 0,
        reserveCount: 0,
        disagreementCount: 0,
      },
      stage5: { draftsGenerated: 0, verifiedCount: 0, flaggedCount: 0 },
    };
  }

  const stage3And4 = await runStage3And4(issueDate);

  const needWrite = await sql<{ id: number; has_draft: boolean; fact_check_status: string }[]>`
    SELECT id, (draft_payload IS NOT NULL) AS has_draft, fact_check_status
    FROM frontier_candidates
    WHERE issue_date = ${issueDate}::date
      AND layer2_status = 'top_cut'
      AND tier_bucket IN ('fast_track', 'shortlist')
    ORDER BY (tier_bucket = 'fast_track') DESC, final_score DESC
  `;

  const stage5Results = await mapWithConcurrency(needWrite, 4, async (row) => {
    let drafted = 0;
    let verified = 0;
    let flagged = 0;
    try {
      if (!row.has_draft) {
        const d = await generateStructuredDraftForCandidate(row.id);
        if (d) drafted = 1;
      }
      if (row.fact_check_status === "pending") {
        const v = await verifyCandidateFactuality(row.id);
        if (v) {
          verified = 1;
          if (v.status === "flagged") flagged = 1;
        }
      }
    } catch (err) {
      console.warn("[frontier-v2] stage5 write/verify skipped for candidate", row.id, err);
    }
    return { drafted, verified, flagged };
  });

  const stage5 = {
    draftsGenerated: stage5Results.reduce((s, r) => s + r.drafted, 0),
    verifiedCount: stage5Results.reduce((s, r) => s + r.verified, 0),
    flaggedCount: stage5Results.reduce((s, r) => s + r.flagged, 0),
  };

  await sql`
    UPDATE frontier_issues
    SET run_meta = ${sql.json({ stage1, stage2, stage3And4, stage5, ranAt: new Date().toISOString() } as never)},
        updated_at = now()
    WHERE issue_date = ${issueDate}::date
  `;

  return { issueDate, stage1, stage2, stage3And4, stage5 };
}

export async function runFrontierXRadarJob(opts: { issueDate?: string } = {}) {
  const issueDate = opts.issueDate || beijingDate(Date.now());
  const xRadar = await runLayer1XRadarOnly(issueDate);
  const layer2 = await runLayer2Filter(issueDate, DEFAULT_STAGE2_TOP_LIMIT);
  return { issueDate, xRadar, layer2TopCut: layer2.topCutCount };
}

export async function getAdminFrontierOverview(opts: { issueDate?: string; stage?: string } = {}) {
  await ensureScholarWatchlist();

  const issues = await sql<{
    issue_date: string;
    issue_number: number | null;
    status: string;
    candidate_count: number;
    top15_count: number;
    shortlist_count: number;
    published_count: number;
    updated_at: Date;
  }[]>`
    SELECT to_char(issue_date, 'YYYY-MM-DD') AS issue_date, issue_number, status,
           candidate_count, top15_count, shortlist_count, published_count, updated_at
    FROM frontier_issues
    ORDER BY issue_date DESC
    LIMIT 30
  `;

  const activeDate = opts.issueDate || issues[0]?.issue_date || beijingDate(Date.now());
  const stage = opts.stage || "fast_track";

  let candidates: Array<Record<string, unknown>> = [];
  if (stage === "all") {
    candidates = await sql`
      SELECT id, arxiv_id, to_char(issue_date, 'YYYY-MM-DD') AS issue_date, title, authors, affiliations, primary_category,
             arxiv_url, pdf_url, github_url, code_url, hf_model_url, project_url, first_page_image_url, abstract,
             source_tags, hf_upvotes, hf_rank, alphaxiv_score, x_mentions, x_handles, x_weighted_score, x_s_tier_hits,
             github_stars, has_code, is_top_lab, matched_labs,
             layer2_status, drop_reason, signal_score, rubric_checks, rubric_score, track_bonus, final_score,
             is_fast_track, fast_track_reason, has_model_disagreement, tier_bucket,
             topic_id, reading_list_ids, draft_payload, fact_check_status, fact_check_notes,
             review_status, review_tags, review_note, reviewed_by, reviewed_at
      FROM frontier_candidates
      WHERE issue_date = ${activeDate}::date
      ORDER BY (tier_bucket = 'fast_track' OR is_fast_track) DESC, final_score DESC, signal_score DESC, id ASC
    `;
  } else if (stage === "reserve") {
    candidates = await sql`
      SELECT c.id, c.arxiv_id, to_char(c.issue_date, 'YYYY-MM-DD') AS issue_date, c.title, c.authors, c.affiliations, c.primary_category,
             c.arxiv_url, c.pdf_url, c.github_url, c.code_url, c.hf_model_url, c.project_url, c.first_page_image_url, c.abstract,
             c.source_tags, c.hf_upvotes, c.hf_rank, c.x_mentions, c.x_handles, c.x_s_tier_hits,
             c.has_code, c.is_top_lab, c.matched_labs,
             c.layer2_status, c.drop_reason, c.signal_score, c.rubric_checks, c.rubric_score, c.track_bonus, c.final_score,
             c.has_model_disagreement, c.tier_bucket, c.topic_id, c.reading_list_ids,
             c.draft_payload, c.fact_check_status, c.fact_check_notes, c.review_status
      FROM frontier_candidates c
      WHERE c.issue_date = ${activeDate}::date
        AND c.tier_bucket = 'reserve'
        AND c.layer2_status = 'top_cut'
      ORDER BY c.final_score DESC, c.signal_score DESC
      LIMIT 100
    `;
  } else if (stage === "approved") {
    candidates = await sql`
      SELECT c.id, c.arxiv_id, to_char(c.issue_date, 'YYYY-MM-DD') AS issue_date, c.title, c.authors, c.affiliations, c.primary_category,
             c.arxiv_url, c.pdf_url, c.github_url, c.code_url, c.hf_model_url, c.project_url, c.first_page_image_url,
             c.source_tags, c.hf_upvotes, c.hf_rank, c.x_mentions, c.x_handles, c.x_s_tier_hits,
             c.has_code, c.is_top_lab, c.matched_labs, c.signal_score, c.rubric_checks, c.rubric_score, c.final_score,
             c.is_fast_track, c.fast_track_reason, c.tier_bucket, c.topic_id, c.reading_list_ids,
             c.draft_payload, c.fact_check_status, c.fact_check_notes,
             c.review_status, c.review_tags, c.review_note, c.reviewed_at,
             p.slug AS published_slug, p.featured AS is_featured, p.issue_order
      FROM frontier_candidates c
      LEFT JOIN frontier_papers p ON p.candidate_id = c.id
      WHERE c.review_status = 'approved'
      ORDER BY c.reviewed_at DESC NULLS LAST
      LIMIT 60
    `;
  } else if (stage === "rejected") {
    candidates = await sql`
      SELECT id, arxiv_id, to_char(issue_date, 'YYYY-MM-DD') AS issue_date, title, authors, affiliations, primary_category,
             arxiv_url, first_page_image_url, source_tags, hf_upvotes, x_mentions, signal_score, rubric_score, final_score,
             topic_id, review_status, review_tags, review_note, reviewed_at
      FROM frontier_candidates
      WHERE review_status = 'rejected'
      ORDER BY reviewed_at DESC NULLS LAST
      LIMIT 60
    `;
  } else if (stage === "shortlist") {
    candidates = await sql`
      SELECT c.id, c.arxiv_id, to_char(c.issue_date, 'YYYY-MM-DD') AS issue_date, c.title, c.authors, c.affiliations, c.primary_category,
             c.arxiv_url, c.pdf_url, c.github_url, c.code_url, c.hf_model_url, c.project_url, c.first_page_image_url, c.abstract,
             c.source_tags, c.hf_upvotes, c.hf_rank, c.alphaxiv_score, c.x_mentions, c.x_handles, c.x_s_tier_hits,
             c.has_code, c.is_top_lab, c.matched_labs,
             c.signal_score, c.rubric_checks, c.rubric_score, c.track_bonus, c.final_score,
             c.is_fast_track, c.fast_track_reason, c.has_model_disagreement, c.tier_bucket,
             c.topic_id, c.reading_list_ids, c.draft_payload, c.fact_check_status, c.fact_check_notes,
             c.review_status, c.review_tags, c.review_note,
             p.slug AS published_slug, p.featured AS is_featured, p.issue_order
      FROM frontier_candidates c
      LEFT JOIN frontier_papers p ON p.candidate_id = c.id
      WHERE c.issue_date = ${activeDate}::date
        AND c.tier_bucket = 'shortlist'
      ORDER BY c.final_score DESC, c.signal_score DESC
    `;
  } else {
    // default "fast_track": S-tier Fast-Track + A-tier Shortlist review queue together, S-tier on top!
    candidates = await sql`
      SELECT c.id, c.arxiv_id, to_char(c.issue_date, 'YYYY-MM-DD') AS issue_date, c.title, c.authors, c.affiliations, c.primary_category,
             c.arxiv_url, c.pdf_url, c.github_url, c.code_url, c.hf_model_url, c.project_url, c.first_page_image_url, c.abstract,
             c.source_tags, c.hf_upvotes, c.hf_rank, c.alphaxiv_score, c.x_mentions, c.x_handles, c.x_s_tier_hits,
             c.has_code, c.is_top_lab, c.matched_labs,
             c.signal_score, c.rubric_checks, c.rubric_score, c.track_bonus, c.final_score,
             c.is_fast_track, c.fast_track_reason, c.has_model_disagreement, c.tier_bucket,
             c.topic_id, c.reading_list_ids, c.draft_payload, c.fact_check_status, c.fact_check_notes,
             c.review_status, c.review_tags, c.review_note,
             p.slug AS published_slug, p.featured AS is_featured, p.issue_order
      FROM frontier_candidates c
      LEFT JOIN frontier_papers p ON p.candidate_id = c.id
      WHERE c.issue_date = ${activeDate}::date
        AND c.tier_bucket IN ('fast_track', 'shortlist')
      ORDER BY (c.tier_bucket = 'fast_track' OR c.is_fast_track) DESC, c.final_score DESC, c.signal_score DESC
    `;
  }

  const [[counts], [calibration], scholars, queueStatus] = await Promise.all([
    sql<{
      total_l1: number;
      top20_l2: number;
      fast_track_s: number;
      shortlist_a: number;
      reserve_b: number;
      approved_l4: number;
      rejected_l4: number;
    }[]>`
      SELECT
        count(*)::int AS total_l1,
        count(*) FILTER (WHERE layer2_status = 'top_cut')::int AS top20_l2,
        count(*) FILTER (WHERE tier_bucket = 'fast_track')::int AS fast_track_s,
        count(*) FILTER (WHERE tier_bucket = 'shortlist')::int AS shortlist_a,
        count(*) FILTER (WHERE tier_bucket = 'reserve' AND layer2_status = 'top_cut')::int AS reserve_b,
        count(*) FILTER (WHERE review_status = 'approved')::int AS approved_l4,
        count(*) FILTER (WHERE review_status = 'rejected')::int AS rejected_l4
      FROM frontier_candidates
      WHERE issue_date = ${activeDate}::date
    `,
    sql<{ approved_anchors: number; rejected_anchors: number; published_total: number; issue_total: number }[]>`
      SELECT
        (SELECT count(*)::int FROM frontier_calibration_feedback WHERE decision = 'approved') AS approved_anchors,
        (SELECT count(*)::int FROM frontier_calibration_feedback WHERE decision = 'rejected') AS rejected_anchors,
        (SELECT count(*)::int FROM frontier_papers WHERE status = 'published') AS published_total,
        (SELECT count(*)::int FROM frontier_issues WHERE status = 'published' AND published_count > 0) AS issue_total
    `,
    sql<{ handle: string; display_name: string; affiliation: string | null; category: string; tier: string; weight: number; topic_hint: string | null; reading_list_hint: string | null; enabled: boolean; last_checked_at: Date | null }[]>`
      SELECT handle, display_name, affiliation, category, tier, weight, topic_hint, reading_list_hint, enabled, last_checked_at
      FROM frontier_scholar_watchlist
      ORDER BY enabled DESC, weight DESC, handle ASC
    `,
    getFrontierQueueStatus().catch(() => ({
      active: [],
      recent: [],
      summary: { queuedCount: 0, runningCount: 0, activeCount: 0 },
    })),
  ]);

  return {
    activeDate,
    stage,
    counts: counts ?? { total_l1: 0, top20_l2: 0, fast_track_s: 0, shortlist_a: 0, reserve_b: 0, approved_l4: 0, rejected_l4: 0 },
    calibration: calibration ?? { approved_anchors: 0, rejected_anchors: 0, published_total: 0, issue_total: 0 },
    issues,
    candidates,
    scholars,
    queueStatus,
  };
}

export async function upsertScholarWatchlist(input: {
  handle: string;
  displayName?: string;
  affiliation?: string;
  category?: "researcher" | "lab" | "curator";
  tier?: "S" | "A" | "B";
  weight?: number;
  enabled?: boolean;
}) {
  const handle = input.handle.replace(/^@/, "").trim().toLowerCase();
  if (!handle) throw new Error("Invalid X handle");
  const displayName = input.displayName?.trim() || handle;
  const category = input.category ?? "researcher";
  const tier = input.tier ?? "A";
  const weight = Number(input.weight) || (tier === "S" ? 3.0 : tier === "B" ? 1.0 : 1.8);
  const enabled = input.enabled !== false;

  await sql`
    INSERT INTO frontier_scholar_watchlist (handle, display_name, affiliation, category, tier, weight, enabled)
    VALUES (${handle}, ${displayName}, ${input.affiliation?.trim() || null}, ${category}, ${tier}, ${weight}, ${enabled})
    ON CONFLICT (handle) DO UPDATE SET
      display_name = COALESCE(NULLIF(EXCLUDED.display_name, ''), frontier_scholar_watchlist.display_name),
      affiliation = COALESCE(EXCLUDED.affiliation, frontier_scholar_watchlist.affiliation),
      category = EXCLUDED.category,
      tier = EXCLUDED.tier,
      weight = EXCLUDED.weight,
      enabled = EXCLUDED.enabled
  `;
  return { ok: true, handle };
}
