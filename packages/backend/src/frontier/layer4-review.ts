import { sql } from "../db.ts";
import { invalidateFrontierCache } from "../site/frontier-stats.ts";
import type { ExtractedSections } from "./arxiv-text.ts";
import { mapWithConcurrency } from "./concurrency.ts";
import { buildPaperSlug, FRONTIER_READING_LISTS, getTopicMeta } from "./taxonomy.ts";
import { verifyCandidateFactuality } from "./verify.ts";
import { generateStructuredDraftForCandidate, type FrontierDraftPayloadV2 } from "./write.ts";

function formatDates(d: Date | string | null): { en: string; zh: string } {
  const date = d ? new Date(d) : new Date();
  const safe = Number.isNaN(date.getTime()) ? new Date() : date;
  const en = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Shanghai",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(safe);
  const parts = new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(safe);
  const y = parts.find((p) => p.type === "year")?.value ?? "2026";
  const m = parts.find((p) => p.type === "month")?.value ?? "1";
  const day = parts.find((p) => p.type === "day")?.value ?? "1";
  return { en, zh: `${y}年${m}月${day}日` };
}

async function recomputeIssueState(issueDate: string): Promise<void> {
  const publishedRows = await sql<{ id: number; featured: boolean; final_score: number; signal_score: number }[]>`
    SELECT p.id, p.featured, COALESCE(c.final_score, p.signal_score) AS final_score, p.signal_score
    FROM frontier_papers p
    LEFT JOIN frontier_candidates c ON c.id = p.candidate_id
    WHERE p.issue_date = ${issueDate}::date AND p.status = 'published'
    ORDER BY p.featured DESC, final_score DESC, p.id ASC
  `;

  if (publishedRows.length === 0) {
    await sql`
      UPDATE frontier_issues
      SET published_count = 0,
          headline_paper_id = NULL,
          status = CASE WHEN shortlist_count > 0 THEN 'ready_for_review' ELSE 'screened' END,
          updated_at = now()
      WHERE issue_date = ${issueDate}::date
    `;
    return;
  }

  const hasFeatured = publishedRows.some((r) => r.featured);
  const headlineId = hasFeatured ? publishedRows.find((r) => r.featured)!.id : publishedRows[0]!.id;

  for (let i = 0; i < publishedRows.length; i++) {
    const r = publishedRows[i]!;
    const order = String(i + 1).padStart(2, "0");
    await sql`
      UPDATE frontier_papers
      SET issue_order = ${order},
          featured = ${r.id === headlineId},
          updated_at = now()
      WHERE id = ${r.id}
    `;
  }

  const [{ max_num }] = await sql<{ max_num: number | null }[]>`
    SELECT max(issue_number)::int AS max_num FROM frontier_issues WHERE issue_number IS NOT NULL
  `;
  const [existingIssue] = await sql<{ issue_number: number | null }[]>`
    SELECT issue_number FROM frontier_issues WHERE issue_date = ${issueDate}::date
  `;
  const issueNumber = existingIssue?.issue_number ?? ((max_num ?? 0) + 1);

  await sql`
    UPDATE frontier_issues
    SET issue_number = ${issueNumber},
        published_count = ${publishedRows.length},
        headline_paper_id = ${headlineId},
        status = 'published',
        published_at = COALESCE(published_at, now()),
        updated_at = now()
    WHERE issue_date = ${issueDate}::date
  `;
}

/**
 * Rescues a reserve (B-tier) paper by promoting it to shortlist and generating its DAIR-spec briefing + fact-check.
 */
export async function rescueAndDraftCandidate(candidateId: number) {
  const [c] = await sql<{ id: number }[]>`SELECT id FROM frontier_candidates WHERE id = ${candidateId}`;
  if (!c) return null;

  await sql`
    UPDATE frontier_candidates
    SET tier_bucket = 'shortlist',
        layer2_status = 'top_cut',
        layer3_status = 'shortlisted',
        updated_at = now()
    WHERE id = ${candidateId}
  `;
  const draft = await generateStructuredDraftForCandidate(candidateId);
  const factCheck = await verifyCandidateFactuality(candidateId);
  return { ok: true, candidateId, draft, factCheck };
}

export async function approveCandidate(
  candidateId: number,
  opts: {
    actor: string;
    tags?: string[];
    note?: string;
    topicId?: string;
    readingListIds?: string[];
    featured?: boolean;
  },
  internal?: { skipRecompute?: boolean },
) {
  let [cand] = await sql<{
    id: number;
    arxiv_id: string | null;
    issue_date: string;
    title: string;
    authors: string | null;
    affiliations: string | null;
    primary_category: string | null;
    published_at: Date | null;
    arxiv_url: string | null;
    pdf_url: string | null;
    github_url: string | null;
    code_url: string | null;
    hf_model_url: string | null;
    project_url: string | null;
    first_page_image_url: string | null;
    abstract: string | null;
    intro_text: string | null;
    extracted_sections: ExtractedSections | null;
    rubric_checks: Record<string, unknown> | null;
    fact_check_status: string;
    fact_check_notes: Record<string, unknown> | null;
    topic_id: string | null;
    reading_list_ids: string[];
    signal_score: number;
    final_score: number;
    signal_payload: Record<string, any> | null;
    draft_payload: FrontierDraftPayloadV2 | null;
  }[]>`
    SELECT id, arxiv_id, to_char(issue_date, 'YYYY-MM-DD') AS issue_date, title, authors, affiliations, primary_category,
           published_at, arxiv_url, pdf_url, github_url, code_url, hf_model_url, project_url, first_page_image_url,
           abstract, intro_text, extracted_sections, rubric_checks, fact_check_status, fact_check_notes,
           topic_id, reading_list_ids, signal_score, final_score, signal_payload, draft_payload
    FROM frontier_candidates
    WHERE id = ${candidateId}
  `;
  if (!cand) return null;

  // If a rescue job for this candidate is currently queued/running, wait briefly so we reuse its draft instead of duplicating LLM calls
  if (!cand.draft_payload) {
    try {
      for (let i = 0; i < 45; i++) {
        const [activeRescue] = await sql<{ id: number }[]>`
          SELECT id FROM frontier_review_jobs
          WHERE candidate_id = ${candidateId} AND action = 'rescue' AND status IN ('queued', 'running')
          LIMIT 1
        `;
        if (!activeRescue) break;
        await new Promise((r) => setTimeout(r, 1000));
      }
      const [reloaded] = await sql<typeof cand[]>`
        SELECT id, arxiv_id, to_char(issue_date, 'YYYY-MM-DD') AS issue_date, title, authors, affiliations, primary_category,
               published_at, arxiv_url, pdf_url, github_url, code_url, hf_model_url, project_url, first_page_image_url,
               abstract, intro_text, extracted_sections, rubric_checks, fact_check_status, fact_check_notes,
               topic_id, reading_list_ids, signal_score, final_score, signal_payload, draft_payload
        FROM frontier_candidates
        WHERE id = ${candidateId}
      `;
      if (reloaded) cand = reloaded;
    } catch {
      // Ignore if queue table isn't initialized in isolated contexts
    }
  }

  // If rescuing directly from Reserve without an AI briefing yet, generate it cleanly on the spot
  if (!cand.draft_payload) {
    try {
      await generateStructuredDraftForCandidate(cand.id);
      await verifyCandidateFactuality(cand.id);
      const [reloaded] = await sql<typeof cand[]>`
        SELECT id, arxiv_id, to_char(issue_date, 'YYYY-MM-DD') AS issue_date, title, authors, affiliations, primary_category,
               published_at, arxiv_url, pdf_url, github_url, code_url, hf_model_url, project_url, first_page_image_url,
               abstract, intro_text, extracted_sections, rubric_checks, fact_check_status, fact_check_notes,
               topic_id, reading_list_ids, signal_score, final_score, signal_payload, draft_payload
        FROM frontier_candidates
        WHERE id = ${candidateId}
      `;
      if (reloaded) cand = reloaded;
    } catch {
      // Fallback to abstract fields
    }
  }

  const topicMeta = getTopicMeta(opts.topicId ?? cand.topic_id);
  const readingLists = opts.readingListIds ?? cand.reading_list_ids ?? [];
  const tags = (opts.tags ?? []).map((t) => t.trim()).filter(Boolean);
  const note = opts.note?.trim() || null;

  await sql`
    UPDATE frontier_candidates
    SET review_status = 'approved',
        tier_bucket = CASE WHEN tier_bucket = 'reserve' THEN 'shortlist' ELSE tier_bucket END,
        review_tags = ${tags},
        review_note = ${note},
        topic_id = ${topicMeta.id},
        reading_list_ids = ${readingLists},
        reviewed_by = ${opts.actor},
        reviewed_at = now(),
        updated_at = now()
    WHERE id = ${candidateId}
  `;

  const arxivId = cand.arxiv_id ?? `paper-${cand.id}`;
  await sql`
    INSERT INTO frontier_calibration_feedback (candidate_id, arxiv_id, decision, reason_tags, editor_note)
    VALUES (${cand.id}, ${arxivId}, 'approved', ${tags}, ${note})
  `;

  const draft = cand.draft_payload;
  const slug = buildPaperSlug(cand.title, arxivId);
  const pubDates = formatDates(cand.published_at ?? cand.issue_date);
  const fallbackKeyPoints = [
    {
      index: "01",
      leadEn: "Core Contribution:",
      leadZh: "核心机制：",
      bodyEn: draft?.summaryEn || (cand.abstract ?? "").slice(0, 260),
      bodyZh: draft?.summaryZh || "系统性提出了新的机制与实证验证，详情见正文。",
    },
  ];

  const [paper] = await sql<{ id: number; slug: string }[]>`
    INSERT INTO frontier_papers (
      slug, candidate_id, issue_date, featured, primary_category,
      topic_id, topic_label_en, topic_label_zh, reading_list_ids,
      title_en, title_zh, authors, affiliations,
      published_en, published_zh, venue_label,
      arxiv_id, arxiv_url, pdf_url, github_url, hf_model_url, project_url, first_page_image_url,
      summary_en, summary_zh, curator_take_en, curator_take_zh,
      key_points, abstract_en, abstract_zh, intro_snippet_en,
      extracted_sections, rubric_checks, fact_check_status, fact_check_notes,
      signal_score, status, published_at
    )
    VALUES (
      ${slug}, ${cand.id}, ${cand.issue_date}::date, ${Boolean(opts.featured)}, ${cand.primary_category},
      ${topicMeta.id}, ${topicMeta.labelEn.toUpperCase()}, ${topicMeta.labelZh}, ${readingLists},
      ${cand.title}, ${draft?.titleZh || cand.title}, ${cand.authors || "Research Authors"}, ${cand.affiliations || draft?.affiliations || ""},
      ${pubDates.en}, ${pubDates.zh}, ${draft?.venueLabel || cand.signal_payload?.venueHint || "arXiv Preprint"},
      ${arxivId}, ${cand.arxiv_url || `https://arxiv.org/abs/${arxivId}`}, ${cand.pdf_url || `https://arxiv.org/pdf/${arxivId}`},
      ${cand.code_url || cand.github_url}, ${cand.hf_model_url}, ${cand.project_url}, ${cand.first_page_image_url},
      ${draft?.summaryEn || (cand.abstract ?? "").slice(0, 360)}, ${draft?.summaryZh || draft?.curatorTakeZh || cand.title},
      ${draft?.curatorTakeEn || draft?.summaryEn || (cand.abstract ?? "").slice(0, 420)}, ${draft?.curatorTakeZh || draft?.summaryZh || cand.title},
      ${sql.json((draft?.keyPoints?.length ? draft.keyPoints : fallbackKeyPoints) as never)},
      ${cand.abstract || ""}, ${draft?.abstractZh || cand.abstract || ""}, ${(cand.extracted_sections?.intro ?? cand.intro_text ?? "").slice(0, 600)},
      ${sql.json((cand.extracted_sections ?? null) as never)}, ${sql.json((cand.rubric_checks ?? null) as never)},
      ${cand.fact_check_status || "pending"}, ${sql.json((cand.fact_check_notes ?? null) as never)},
      ${cand.final_score || cand.signal_score}, 'published', now()
    )
    ON CONFLICT (candidate_id) DO UPDATE SET
      topic_id = EXCLUDED.topic_id,
      topic_label_en = EXCLUDED.topic_label_en,
      topic_label_zh = EXCLUDED.topic_label_zh,
      reading_list_ids = EXCLUDED.reading_list_ids,
      first_page_image_url = COALESCE(EXCLUDED.first_page_image_url, frontier_papers.first_page_image_url),
      github_url = COALESCE(EXCLUDED.github_url, frontier_papers.github_url),
      hf_model_url = COALESCE(EXCLUDED.hf_model_url, frontier_papers.hf_model_url),
      project_url = COALESCE(EXCLUDED.project_url, frontier_papers.project_url),
      extracted_sections = COALESCE(EXCLUDED.extracted_sections, frontier_papers.extracted_sections),
      fact_check_status = EXCLUDED.fact_check_status,
      featured = CASE WHEN ${Boolean(opts.featured)} THEN true ELSE frontier_papers.featured END,
      status = 'published',
      updated_at = now()
    RETURNING id, slug
  `;

  if (opts.featured && paper && !internal?.skipRecompute) {
    await sql`
      UPDATE frontier_papers
      SET featured = (id = ${paper.id})
      WHERE issue_date = ${cand.issue_date}::date AND status = 'published'
    `;
  }

  if (!internal?.skipRecompute) {
    await recomputeIssueState(cand.issue_date);
    invalidateFrontierCache();
  }
  return { ok: true, candidateId, paperId: paper?.id, slug: paper?.slug, issueDate: cand.issue_date };
}

export interface BatchApproveItemInput {
  id: number;
  topicId?: string;
  readingListIds?: string[];
  tags?: string[];
  note?: string;
}

/**
 * Batch-approves & publishes eligible candidates while strictly skipping any rejected or already-approved rows.
 */
export async function batchApproveCandidates(opts: {
  actor: string;
  items: BatchApproveItemInput[];
}) {
  const uniqueMap = new Map<number, BatchApproveItemInput>();
  for (const item of opts.items) {
    if (Number.isInteger(item.id) && item.id > 0 && !uniqueMap.has(item.id)) {
      uniqueMap.set(item.id, item);
    }
  }
  const uniqueItems = [...uniqueMap.values()];
  if (uniqueItems.length === 0) {
    return {
      ok: true,
      approvedCount: 0,
      skippedRejectedCount: 0,
      skippedApprovedCount: 0,
      failedCount: 0,
      approvedIds: [] as number[],
    };
  }

  const ids = uniqueItems.map((x) => x.id);
  const statusRows = await sql<{ id: number; review_status: string; tier_bucket: string | null }[]>`
    SELECT id, review_status, tier_bucket
    FROM frontier_candidates
    WHERE id = ANY(${ids}::bigint[])
  `;
  const rowMap = new Map(statusRows.map((r) => [Number(r.id), r]));

  let skippedRejectedCount = 0;
  let skippedApprovedCount = 0;
  const eligible: BatchApproveItemInput[] = [];

  for (const item of uniqueItems) {
    const row = rowMap.get(item.id);
    if (!row) continue;
    if (row.review_status === "rejected" || row.tier_bucket === "rejected") {
      skippedRejectedCount += 1;
      continue;
    }
    if (row.review_status === "approved") {
      skippedApprovedCount += 1;
      continue;
    }
    eligible.push(item);
  }

  const results = await mapWithConcurrency(eligible, 3, async (item) => {
    try {
      const res = await approveCandidate(
        item.id,
        {
          actor: opts.actor,
          topicId: item.topicId,
          readingListIds: item.readingListIds,
          tags: item.tags,
          note: item.note,
          featured: false,
        },
        { skipRecompute: true },
      );
      return res ? { ok: true as const, id: item.id, issueDate: res.issueDate } : { ok: false as const, id: item.id, issueDate: null };
    } catch (err) {
      console.warn("[frontier-v2] batch approve failed for candidate", item.id, err);
      return { ok: false as const, id: item.id, issueDate: null };
    }
  });

  const approvedIds = results.filter((r) => r.ok).map((r) => r.id);
  const failedCount = results.filter((r) => !r.ok).length;
  const issueDates = [...new Set(results.map((r) => r.issueDate).filter((d): d is string => Boolean(d)))];

  for (const issueDate of issueDates) {
    await recomputeIssueState(issueDate);
  }
  if (approvedIds.length > 0) {
    invalidateFrontierCache();
  }

  return {
    ok: true,
    approvedCount: approvedIds.length,
    skippedRejectedCount,
    skippedApprovedCount,
    failedCount,
    approvedIds,
  };
}

export async function rejectCandidate(
  candidateId: number,
  opts: { actor: string; tags?: string[]; note?: string },
) {
  const [cand] = await sql<{ id: number; arxiv_id: string | null; issue_date: string }[]>`
    SELECT id, arxiv_id, to_char(issue_date, 'YYYY-MM-DD') AS issue_date
    FROM frontier_candidates
    WHERE id = ${candidateId}
  `;
  if (!cand) return null;

  const tags = (opts.tags ?? []).map((t) => t.trim()).filter(Boolean);
  const note = opts.note?.trim() || null;

  await sql`
    UPDATE frontier_candidates
    SET review_status = 'rejected',
        tier_bucket = 'rejected',
        review_tags = ${tags},
        review_note = ${note},
        reviewed_by = ${opts.actor},
        reviewed_at = now(),
        updated_at = now()
    WHERE id = ${candidateId}
  `;

  await sql`
    INSERT INTO frontier_calibration_feedback (candidate_id, arxiv_id, decision, reason_tags, editor_note)
    VALUES (${cand.id}, ${cand.arxiv_id ?? `paper-${cand.id}`}, 'rejected', ${tags}, ${note})
  `;

  await sql`
    UPDATE frontier_papers
    SET status = 'archived', featured = false, updated_at = now()
    WHERE candidate_id = ${candidateId}
  `;

  await recomputeIssueState(cand.issue_date);
  invalidateFrontierCache();
  return { ok: true, candidateId, issueDate: cand.issue_date };
}

export async function setHeadlinePaper(candidateId: number) {
  const [paper] = await sql<{ id: number; issue_date: string }[]>`
    SELECT id, to_char(issue_date, 'YYYY-MM-DD') AS issue_date
    FROM frontier_papers
    WHERE candidate_id = ${candidateId} AND status = 'published'
  `;
  if (!paper) return null;

  await sql`
    UPDATE frontier_papers
    SET featured = (id = ${paper.id}), updated_at = now()
    WHERE issue_date = ${paper.issue_date}::date AND status = 'published'
  `;
  await recomputeIssueState(paper.issue_date);
  invalidateFrontierCache();
  return { ok: true, paperId: paper.id };
}

const VALID_READING_LIST_IDS = new Set<string>(FRONTIER_READING_LISTS.map((r) => r.id));

export async function updateCandidateLabels(
  candidateId: number,
  opts: { topicId?: string; readingListIds?: string[]; tags?: string[]; note?: string },
) {
  const [cand] = await sql<{ id: number; topic_id: string | null; reading_list_ids: string[] | null }[]>`
    SELECT id, topic_id, reading_list_ids
    FROM frontier_candidates
    WHERE id = ${candidateId}
  `;
  if (!cand) return null;

  const topicMeta = getTopicMeta(opts.topicId ?? cand.topic_id);
  const rawLists = Array.isArray(opts.readingListIds) ? opts.readingListIds : (cand.reading_list_ids ?? []);
  const readingLists = [...new Set(rawLists.filter((id) => VALID_READING_LIST_IDS.has(id)))];
  const hasTags = Array.isArray(opts.tags);
  const tags = hasTags ? opts.tags!.map((t) => t.trim()).filter(Boolean) : null;
  const hasNote = opts.note !== undefined;
  const note = opts.note?.trim() || null;

  await sql`
    UPDATE frontier_candidates
    SET topic_id = ${topicMeta.id},
        reading_list_ids = ${readingLists},
        review_tags = CASE WHEN ${hasTags} THEN ${tags ?? []} ELSE review_tags END,
        review_note = CASE WHEN ${hasNote} THEN ${note} ELSE review_note END,
        updated_at = now()
    WHERE id = ${candidateId}
  `;

  const updatedPapers = await sql<{ id: number }[]>`
    UPDATE frontier_papers
    SET topic_id = ${topicMeta.id},
        topic_label_en = ${topicMeta.labelEn.toUpperCase()},
        topic_label_zh = ${topicMeta.labelZh},
        reading_list_ids = ${readingLists},
        updated_at = now()
    WHERE candidate_id = ${candidateId}
    RETURNING id
  `;

  if (updatedPapers.length > 0) {
    invalidateFrontierCache();
  }

  return {
    ok: true,
    candidateId,
    topicId: topicMeta.id,
    readingListIds: readingLists,
    updatedPublishedPaper: updatedPapers.length > 0,
  };
}
