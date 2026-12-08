import { sql } from "../../db.ts";
import type { AgentResearchCitation, ScoutEvidence, ScoutSourceType } from "@aihot/contracts";

export interface ScoutQueryOptions {
  query: string;
  keywords?: string[];
  limit?: number;
  timeframeDays?: number;
  category?: string;
}

export interface UnifiedScoutOptions extends ScoutQueryOptions {
  sourceTypes?: ScoutSourceType[];
}

/**
 * 提取中英文核心检索词，过滤无实际语义的问句停用词
 */
export function extractSearchTerms(query: string, keywords?: string[]): string[] {
  const terms = new Set<string>();

  if (keywords && Array.isArray(keywords)) {
    for (const k of keywords) {
      const clean = k.trim().replace(/[%_']/g, "");
      if (clean.length >= 2) terms.add(clean);
    }
  }

  // 提取中文词组 (2-4字) 和 英文单词 (>=2字符)
  const tokens = query.match(/[\u4e00-\u9fa5]{2,4}|[a-zA-Z0-9_-]{2,}/g) || [];
  const stopWords = new Set(["有没有", "最近", "怎么", "什么", "如何", "这个", "那个", "一下", "一个", "发布", "比较", "介绍", "推荐", "可以", "很多", "一些"]);
  for (const t of tokens) {
    if (!stopWords.has(t)) {
      terms.add(t);
    }
  }

  if (terms.size === 0) {
    const raw = query.trim().slice(0, 10);
    if (raw) terms.add(raw);
  }

  return Array.from(terms).slice(0, 6);
}

/**
 * 资讯与顶级博客探针 (Articles Scout)
 */
export async function scoutArticles(opts: ScoutQueryOptions): Promise<AgentResearchCitation[]> {
  const limit = opts.limit ?? 5;
  const days = Math.min(365, Math.max(7, opts.timeframeDays ?? 90));
  const terms = extractSearchTerms(opts.query, opts.keywords);

  if (terms.length === 0) return [];
  const patterns = terms.map((t) => `%${t}%`);

  const rows = await sql<{
    id: string;
    title: string;
    url: string;
    excerpt: string | null;
    published_at: Date | null;
  }[]>`
    SELECT id, title, url, excerpt, published_at
    FROM articles
    WHERE (
      title ILIKE ANY(${patterns}) 
      OR excerpt ILIKE ANY(${patterns})
    )
    ORDER BY published_at DESC NULLS LAST
    LIMIT ${limit}
  `;

  return rows.map((r) => ({
    sourceType: "article",
    sourceId: r.id,
    title: r.title,
    url: r.url || `/articles/${r.id}`,
    learning: r.excerpt || r.title,
    publishedAt: r.published_at ? r.published_at.toISOString() : undefined,
  }));
}

/**
 * 深度访谈解构探针 (Interviews Scout)
 * 穿透检索 759+ 篇顶尖创始人访谈、逐字稿与中文精读
 */
export async function scoutInterviews(opts: ScoutQueryOptions): Promise<AgentResearchCitation[]> {
  const limit = opts.limit ?? 5;
  const terms = extractSearchTerms(opts.query, opts.keywords);

  if (terms.length === 0) return [];
  const patterns = terms.map((t) => `%${t}%`);

  const rows = await sql<{
    id: string;
    title: string;
    interviewee: string | null;
    interviewee_title: string | null;
    description: string;
    description_zh: string | null;
    video_id: string;
    category: string;
    published_at: Date | null;
  }[]>`
    SELECT id, title, interviewee, interviewee_title, description, description_zh, video_id, category, published_at
    FROM interviews
    WHERE (
      title ILIKE ANY(${patterns}) 
      OR coalesce(description_zh, description) ILIKE ANY(${patterns}) 
      OR coalesce(interviewee, '') ILIKE ANY(${patterns})
    )
    ORDER BY published_at DESC NULLS LAST
    LIMIT ${limit}
  `;

  return rows.map((r) => {
    const intervieweeDisplay = r.interviewee ? `${r.interviewee}` : "";
    const summary = r.description_zh || r.description || `${intervieweeDisplay} 访谈深度见解`;
    return {
      sourceType: "interview",
      sourceId: r.id,
      title: intervieweeDisplay ? `${intervieweeDisplay}: ${r.title}` : r.title,
      url: `/interviews/${r.id}`,
      learning: summary.slice(0, 300),
      publishedAt: r.published_at ? r.published_at.toISOString() : undefined,
    };
  });
}

/**
 * GitHub 与算法雷达探针 (Radar Scout)
 */
export async function scoutRadar(opts: ScoutQueryOptions): Promise<AgentResearchCitation[]> {
  const limit = opts.limit ?? 5;
  const terms = extractSearchTerms(opts.query, opts.keywords);

  if (terms.length === 0) return [];
  const patterns = terms.map((t) => `%${t}%`);

  const rows = await sql<{
    id: string;
    repo: string;
    description: string | null;
    summary_zh: string | null;
    stars: number;
    url: string;
    language: string | null;
  }[]>`
    SELECT id, repo, description, summary_zh, stars, url, language
    FROM github_trending_repos
    WHERE (
      id ILIKE ANY(${patterns}) 
      OR repo ILIKE ANY(${patterns})
      OR coalesce(summary_zh, '') ILIKE ANY(${patterns})
      OR coalesce(description, '') ILIKE ANY(${patterns})
    )
    ORDER BY stars DESC
    LIMIT ${limit}
  `;

  return rows.map((r) => ({
    sourceType: "radar",
    sourceId: r.id,
    title: `${r.id} (⭐${r.stars.toLocaleString()})`,
    url: r.url,
    learning: r.summary_zh || r.description || `${r.id} 开源项目`,
  }));
}

/**
 * 专栏拆解与白皮书研报探针 (Products & Reports Scout)
 */
export async function scoutProductsAndReports(opts: ScoutQueryOptions): Promise<AgentResearchCitation[]> {
  const limit = opts.limit ?? 4;
  const terms = extractSearchTerms(opts.query, opts.keywords);

  if (terms.length === 0) return [];
  const patterns = terms.map((t) => `%${t}%`);

  const results: AgentResearchCitation[] = [];

  try {
    const productRows = await sql<{
      id: string;
      title: string;
      slug: string | null;
      summary: string | null;
    }[]>`
      SELECT id, title, slug, summary
      FROM product_insights
      WHERE (title ILIKE ANY(${patterns}) OR summary ILIKE ANY(${patterns}))
      LIMIT ${limit}
    `;

    for (const p of productRows) {
      results.push({
        sourceType: "product",
        sourceId: p.id,
        title: `[智库专栏] ${p.title}`,
        url: `/products/${p.slug || p.id}`,
        learning: p.summary || p.title,
      });
    }
  } catch {
    // 容错降级
  }

  try {
    const reportRows = await sql<{
      id: string;
      title: string;
      slug: string;
      abstract: string;
    }[]>`
      SELECT id, title, slug, abstract
      FROM digital_products
      WHERE status = 'published'
        AND (title ILIKE ANY(${patterns}) OR abstract ILIKE ANY(${patterns}))
      LIMIT ${limit}
    `;

    for (const rep of reportRows) {
      results.push({
        sourceType: "report",
        sourceId: rep.id,
        title: `[深度研报] ${rep.title}`,
        url: `/reports/${rep.slug || rep.id}`,
        learning: rep.abstract || rep.title,
      });
    }
  } catch {
    // 容错降级
  }

  return results;
}

/**
 * 跨域联合工蜂检索探针 (Unified Scout Retrieval)
 * 并发调度各个垂直领域的探针，去重合并并打分排序
 */
export async function scoutUnified(opts: UnifiedScoutOptions): Promise<ScoutEvidence[]> {
  const sources = new Set<ScoutSourceType>(
    opts.sourceTypes && opts.sourceTypes.length > 0
      ? opts.sourceTypes
      : ["interview", "radar", "article", "product", "report"]
  );

  const tasks: Promise<AgentResearchCitation[]>[] = [];

  if (sources.has("interview")) {
    tasks.push(scoutInterviews(opts).catch(() => []));
  }
  if (sources.has("radar")) {
    tasks.push(scoutRadar(opts).catch(() => []));
  }
  if (sources.has("article")) {
    tasks.push(scoutArticles(opts).catch(() => []));
  }
  if (sources.has("product") || sources.has("report")) {
    tasks.push(scoutProductsAndReports(opts).catch(() => []));
  }

  const chunks = await Promise.all(tasks);
  const flattened = chunks.flat();

  // 去重 (按 sourceType 与 sourceId)
  const seen = new Set<string>();
  const unique: ScoutEvidence[] = [];
  for (const item of flattened) {
    const key = `${item.sourceType}:${item.sourceId}`;
    if (!seen.has(key)) {
      seen.add(key);
      unique.push({
        ...item,
        relevanceScore: 0.95 - (unique.length * 0.03),
      });
    }
  }

  const limit = opts.limit ?? 10;
  return unique.slice(0, limit);
}
