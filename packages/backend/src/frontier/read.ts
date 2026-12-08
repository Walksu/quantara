import { sql } from "../db.ts";
import { chatCompletion, markReceiptsCompleted } from "../providers/llm.ts";
import { modelFor } from "../editorial/models.ts";
import type { FrontierStats } from "../site/frontier-stats.ts";
import { loadFrontierStats } from "../site/frontier-stats.ts";
import type { ExtractedSections } from "./arxiv-text.ts";
import { FRONTIER_READING_LISTS, FRONTIER_TOPICS } from "./taxonomy.ts";

export interface FrontierPaperDto {
  slug: string;
  issueDate: string;
  issueNumber: number | null;
  issueOrder: string;
  topicId: string;
  topicLabelEn: string;
  topicLabelZh: string;
  readingListIds: string[];
  featured: boolean;
  titleEn: string;
  titleZh: string;
  authors: string;
  affiliations: string;
  publishedEn: string;
  publishedZh: string;
  venueLabel: string;
  arxivId: string;
  arxivUrl: string;
  pdfUrl: string;
  githubUrl: string | null;
  hfModelUrl: string | null;
  projectUrl: string | null;
  firstPageImageUrl: string | null;
  primaryCategory: string | null;
  factCheckStatus: string;
  summaryEn: string;
  summaryZh: string;
  curatorTakeEn: string;
  curatorTakeZh: string;
  keyPoints: Array<{ index: string; leadEn: string; leadZh: string; bodyEn: string; bodyZh: string }>;
  abstractEn: string;
  abstractZh: string;
  introSnippetEn: string;
}

function mapRow(r: Record<string, any>): FrontierPaperDto {
  return {
    slug: String(r.slug),
    issueDate: String(r.issue_date),
    issueNumber: r.issue_number == null ? null : Number(r.issue_number),
    issueOrder: String(r.issue_order ?? "01"),
    topicId: String(r.topic_id),
    topicLabelEn: String(r.topic_label_en),
    topicLabelZh: String(r.topic_label_zh),
    readingListIds: Array.isArray(r.reading_list_ids) ? r.reading_list_ids : [],
    featured: Boolean(r.featured),
    titleEn: String(r.title_en),
    titleZh: String(r.title_zh),
    authors: String(r.authors),
    affiliations: String(r.affiliations ?? ""),
    publishedEn: String(r.published_en),
    publishedZh: String(r.published_zh),
    venueLabel: String(r.venue_label ?? "arXiv Preprint"),
    arxivId: String(r.arxiv_id),
    arxivUrl: String(r.arxiv_url),
    pdfUrl: String(r.pdf_url),
    githubUrl: r.github_url ? String(r.github_url) : null,
    hfModelUrl: r.hf_model_url ? String(r.hf_model_url) : null,
    projectUrl: r.project_url ? String(r.project_url) : null,
    firstPageImageUrl: r.first_page_image_url ? String(r.first_page_image_url) : null,
    primaryCategory: r.primary_category ? String(r.primary_category) : null,
    factCheckStatus: String(r.fact_check_status ?? "pending"),
    summaryEn: String(r.summary_en),
    summaryZh: String(r.summary_zh),
    curatorTakeEn: String(r.curator_take_en),
    curatorTakeZh: String(r.curator_take_zh),
    keyPoints: Array.isArray(r.key_points) ? r.key_points : [],
    abstractEn: String(r.abstract_en),
    abstractZh: String(r.abstract_zh),
    introSnippetEn: String(r.intro_snippet_en ?? ""),
  };
}

export interface FrontierFeedResult {
  stats: FrontierStats;
  topics: Array<{ index: string; id: string; labelEn: string; labelZh: string; count: number }>;
  readingLists: Array<{
    id: string;
    labelEn: string;
    labelZh: string;
    shortLabelEn: string;
    shortLabelZh: string;
    eyebrowEn: string;
    eyebrowZh: string;
    descriptionEn: string;
    descriptionZh: string;
    count: number;
  }>;
  papers: FrontierPaperDto[];
  total: number;
  page: number;
  pageSize: number;
  activeIssueNumber: number | null;
  activeIssueDate: string | null;
}

export async function loadFrontierFeed(opts: {
  topic?: string | null;
  list?: string | null;
  month?: string | null;
  date?: string | null;
  q?: string | null;
  page?: number;
  pageSize?: number;
} = {}): Promise<FrontierFeedResult> {
  const page = Math.max(1, opts.page ?? 1);
  const pageSize = Math.min(30, Math.max(1, opts.pageSize ?? 24));
  const offset = (page - 1) * pageSize;

  const topicFilter = opts.topic?.trim() || null;
  const listFilter = opts.list?.trim() || null;
  const rawMonth = opts.month?.trim() || "";
  const yearFilter = /^\d{4}$/.test(rawMonth) ? rawMonth : null;
  const monthFilter = /^\d{4}-\d{2}$/.test(rawMonth) ? rawMonth : null;
  const dateFilter = opts.date?.trim() && /^\d{4}-\d{2}-\d{2}$/.test(opts.date.trim()) ? opts.date.trim() : null;
  const qFilter = opts.q?.trim() ? `%${opts.q.trim()}%` : null;

  const [stats, topicCountRows, readingListCountRows, rows, countRow] = await Promise.all([
    loadFrontierStats(),
    sql<{ topic_id: string; cnt: number }[]>`
      SELECT topic_id, count(*)::int AS cnt
      FROM frontier_papers
      WHERE status = 'published'
      GROUP BY topic_id
    `,
    sql<{ list_id: string; cnt: number }[]>`
      SELECT list_id, count(*)::int AS cnt
      FROM frontier_papers, unnest(reading_list_ids) AS list_id
      WHERE status = 'published'
      GROUP BY list_id
    `,
    sql<Record<string, any>[]>`
      SELECT p.slug, to_char(p.issue_date, 'YYYY-MM-DD') AS issue_date, i.issue_number,
             p.issue_order, p.topic_id, p.topic_label_en, p.topic_label_zh, p.reading_list_ids,
             p.featured, p.title_en, p.title_zh, p.authors, p.affiliations,
             p.published_en, p.published_zh, p.venue_label,
             p.arxiv_id, p.arxiv_url, p.pdf_url, p.github_url, p.hf_model_url, p.project_url,
             p.first_page_image_url, p.primary_category, p.fact_check_status,
             p.summary_en, p.summary_zh, p.curator_take_en, p.curator_take_zh,
             p.key_points, p.abstract_en, p.abstract_zh, p.intro_snippet_en
      FROM frontier_papers p
      LEFT JOIN frontier_issues i ON i.issue_date = p.issue_date
      WHERE p.status = 'published'
        AND (${topicFilter}::text IS NULL OR p.topic_id = ${topicFilter})
        AND (${listFilter}::text IS NULL OR ${listFilter} = ANY(p.reading_list_ids))
        AND (${yearFilter}::text IS NULL OR to_char(p.issue_date, 'YYYY') = ${yearFilter})
        AND (${monthFilter}::text IS NULL OR to_char(p.issue_date, 'YYYY-MM') = ${monthFilter})
        AND (${dateFilter}::text IS NULL OR p.issue_date = ${dateFilter}::date)
        AND (
          ${qFilter}::text IS NULL
          OR p.title_en ILIKE ${qFilter}
          OR p.title_zh ILIKE ${qFilter}
          OR p.authors ILIKE ${qFilter}
          OR p.affiliations ILIKE ${qFilter}
          OR p.summary_en ILIKE ${qFilter}
          OR p.summary_zh ILIKE ${qFilter}
          OR p.arxiv_id ILIKE ${qFilter}
        )
      ORDER BY p.issue_date DESC, p.featured DESC, p.issue_order ASC
      LIMIT ${pageSize} OFFSET ${offset}
    `,
    sql<{ total: number }[]>`
      SELECT count(*)::int AS total
      FROM frontier_papers p
      WHERE p.status = 'published'
        AND (${topicFilter}::text IS NULL OR p.topic_id = ${topicFilter})
        AND (${listFilter}::text IS NULL OR ${listFilter} = ANY(p.reading_list_ids))
        AND (${yearFilter}::text IS NULL OR to_char(p.issue_date, 'YYYY') = ${yearFilter})
        AND (${monthFilter}::text IS NULL OR to_char(p.issue_date, 'YYYY-MM') = ${monthFilter})
        AND (${dateFilter}::text IS NULL OR p.issue_date = ${dateFilter}::date)
        AND (
          ${qFilter}::text IS NULL
          OR p.title_en ILIKE ${qFilter}
          OR p.title_zh ILIKE ${qFilter}
          OR p.authors ILIKE ${qFilter}
          OR p.affiliations ILIKE ${qFilter}
          OR p.summary_en ILIKE ${qFilter}
          OR p.summary_zh ILIKE ${qFilter}
          OR p.arxiv_id ILIKE ${qFilter}
        )
    `,
  ]);

  const countMap = new Map(topicCountRows.map((r) => [r.topic_id, r.cnt]));
  const listCountMap = new Map(readingListCountRows.map((r) => [r.list_id, r.cnt]));
  const papers = rows.map(mapRow);
  const activeIssueNumber = papers[0]?.issueNumber ?? (stats.totalIssues || null);
  const activeIssueDate = papers[0]?.issueDate ?? stats.latestDate;

  return {
    stats,
    topics: FRONTIER_TOPICS.map((t) => ({
      index: t.index,
      id: t.id,
      labelEn: t.labelEn,
      labelZh: t.labelZh,
      count: countMap.get(t.id) ?? 0,
    })),
    readingLists: FRONTIER_READING_LISTS.map((r) => ({
      ...r,
      count: listCountMap.get(r.id) ?? 0,
    })),
    papers,
    total: countRow[0]?.total ?? 0,
    page,
    pageSize,
    activeIssueNumber,
    activeIssueDate,
  };
}

export async function loadFrontierPaperDetail(slug: string): Promise<{
  paper: FrontierPaperDto;
  sameIssuePapers: FrontierPaperDto[];
  relatedPapers: FrontierPaperDto[];
  issueTotalPapers: number;
} | null> {
  const [row] = await sql<Record<string, any>[]>`
    SELECT p.slug, to_char(p.issue_date, 'YYYY-MM-DD') AS issue_date, i.issue_number,
           p.issue_order, p.topic_id, p.topic_label_en, p.topic_label_zh, p.reading_list_ids,
           p.featured, p.title_en, p.title_zh, p.authors, p.affiliations,
           p.published_en, p.published_zh, p.venue_label,
           p.arxiv_id, p.arxiv_url, p.pdf_url, p.github_url, p.hf_model_url, p.project_url,
           p.first_page_image_url, p.primary_category, p.fact_check_status,
           p.summary_en, p.summary_zh, p.curator_take_en, p.curator_take_zh,
           p.key_points, p.abstract_en, p.abstract_zh, p.intro_snippet_en
    FROM frontier_papers p
    LEFT JOIN frontier_issues i ON i.issue_date = p.issue_date
    WHERE p.slug = ${slug} AND p.status = 'published'
    LIMIT 1
  `;
  if (!row) return null;
  const paper = mapRow(row);

  const [sameRows, relatedRows, issueCntRows] = await Promise.all([
    sql<Record<string, any>[]>`
      SELECT p.slug, to_char(p.issue_date, 'YYYY-MM-DD') AS issue_date, i.issue_number,
             p.issue_order, p.topic_id, p.topic_label_en, p.topic_label_zh, p.reading_list_ids,
             p.featured, p.title_en, p.title_zh, p.authors, p.affiliations,
             p.published_en, p.published_zh, p.venue_label,
             p.arxiv_id, p.arxiv_url, p.pdf_url, p.github_url, p.hf_model_url, p.project_url,
             p.first_page_image_url, p.primary_category, p.fact_check_status,
             p.summary_en, p.summary_zh, p.curator_take_en, p.curator_take_zh,
             p.key_points, p.abstract_en, p.abstract_zh, p.intro_snippet_en
      FROM frontier_papers p
      LEFT JOIN frontier_issues i ON i.issue_date = p.issue_date
      WHERE p.status = 'published'
        AND p.issue_date = ${paper.issueDate}::date
        AND p.slug <> ${paper.slug}
      ORDER BY p.issue_order ASC
      LIMIT 6
    `,
    sql<Record<string, any>[]>`
      SELECT p.slug, to_char(p.issue_date, 'YYYY-MM-DD') AS issue_date, i.issue_number,
             p.issue_order, p.topic_id, p.topic_label_en, p.topic_label_zh, p.reading_list_ids,
             p.featured, p.title_en, p.title_zh, p.authors, p.affiliations,
             p.published_en, p.published_zh, p.venue_label,
             p.arxiv_id, p.arxiv_url, p.pdf_url, p.github_url, p.hf_model_url, p.project_url,
             p.first_page_image_url, p.primary_category, p.fact_check_status,
             p.summary_en, p.summary_zh, p.curator_take_en, p.curator_take_zh,
             p.key_points, p.abstract_en, p.abstract_zh, p.intro_snippet_en
      FROM frontier_papers p
      LEFT JOIN frontier_issues i ON i.issue_date = p.issue_date
      WHERE p.status = 'published'
        AND p.slug <> ${paper.slug}
      ORDER BY (p.topic_id = ${paper.topicId}) DESC, p.signal_score DESC, p.issue_date DESC
      LIMIT 4
    `,
    sql<{ cnt: number }[]>`
      SELECT count(*)::int AS cnt
      FROM frontier_papers
      WHERE status = 'published' AND issue_date = ${paper.issueDate}::date
    `,
  ]);

  return {
    paper,
    sameIssuePapers: sameRows.map(mapRow),
    relatedPapers: relatedRows.map(mapRow),
    issueTotalPapers: issueCntRows[0]?.cnt ?? 1,
  };
}

/**
 * Answers a reader's question on a published paper grounded strictly in extracted_sections + abstract + key_points.
 */
export async function answerFrontierPaperQuestion(slug: string, question: string, locale: "zh" | "en" = "zh"): Promise<{ answer: string } | null> {
  const [p] = await sql<{
    arxiv_id: string;
    title_en: string;
    affiliations: string;
    abstract_en: string;
    extracted_sections: ExtractedSections | null;
    key_points: Array<{ leadZh: string; bodyZh: string; leadEn: string; bodyEn: string }> | null;
  }[]>`
    SELECT arxiv_id, title_en, affiliations, abstract_en, extracted_sections, key_points
    FROM frontier_papers
    WHERE slug = ${slug} AND status = 'published'
    LIMIT 1
  `;
  if (!p) return null;

  const model = await modelFor("understand");
  const sec = p.extracted_sections;
  const context = [
    `Title: ${p.title_en} (arXiv:${p.arxiv_id})`,
    `Affiliations: ${p.affiliations || "Unknown"}`,
    `Abstract:\n${p.abstract_en}`,
    sec?.intro ? `Introduction:\n${sec.intro.slice(0, 2200)}` : "",
    sec?.method ? `Method:\n${sec.method.slice(0, 2200)}` : "",
    sec?.experiments ? `Experiments:\n${sec.experiments.slice(0, 2800)}` : "",
    sec?.limitations ? `Limitations:\n${sec.limitations.slice(0, 1200)}` : "",
    p.key_points?.length
      ? `Editorial Key Points:\n${p.key_points.map((k) => `- ${k.leadEn} ${k.bodyEn}`).join("\n")}`
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  const system = locale === "en"
    ? "You are a technical AI research assistant answering questions about the given paper. Answer concisely and rigorously using ONLY facts present in the provided paper excerpts. If a specific figure/ablation detail is not in the excerpt, explicitly say so."
    : "你是专业的 AI 前沿论文精读助手。请严格基于下文提供的论文原文切片（摘要/方法/实验/局限）回答读者提问，保持准确、量化、无套话；若片段中未提及某个具体数字，请明确说明原文片段未包含该细节。";

  const res = await chatCompletion({
    model,
    purpose: "frontier_ask",
    subject: `frontier:ask:${p.arxiv_id}`,
    messages: [
      { role: "system", content: system },
      { role: "user", content: `${context}\n\nReader Question: ${question}` },
    ],
    temperature: 0.2,
    maxTokens: 1200,
    attemptTag: String(Date.now()),
  });
  await markReceiptsCompleted([res.receiptId]);
  return { answer: res.message.content };
}
