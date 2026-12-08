import { createHash } from "node:crypto";
import { sql } from "../db.ts";
import { libraryMarkdown } from "../library/markdown.ts";
import { parseVideoUrl } from "./embed.ts";
import type {
  ProductCreateInput,
  ProductInsightDetail,
  ProductInsightSummary,
  ProductListParams,
  ProductListResponse,
  ProductMediaType,
  ProductRelatedInterviewItem,
  ProductRelatedNewsItem,
  ProductSourceType,
  ProductStatus,
  ProductUpdateInput,
  SponsorInquiryBudget,
  SponsorInquiryInput,
  SponsorInquiryItem,
  SponsorInquiryStatus,
  SponsorInquiryUpdateInput,
  SponsorRoiSummary,
  VideoPlatform,
} from "@aihot/contracts/products";

interface ProductDbRow {
  id: string;
  slug: string;
  title: string;
  source_type: ProductSourceType;
  media_type: ProductMediaType;
  author: string;
  author_title: string | null;
  source_name: string | null;
  original_url: string | null;
  video_platform: VideoPlatform | null;
  video_id: string | null;
  video_embed_url: string | null;
  video_duration: string | null;
  cover_url: string | null;
  summary: string;
  curator_comment: string | null;
  content_markdown: string;
  content_html: string;
  reading_minutes: number;
  product_tags: string[];
  category: string;
  status: ProductStatus;
  is_featured: boolean;
  featured_order: number;
  is_pro_exclusive: boolean;
  is_sponsored: boolean;
  sponsor_name: string | null;
  sponsor_logo_url: string | null;
  sponsor_tagline: string | null;
  sponsor_cta_text: string | null;
  sponsor_cta_url: string | null;
  sponsor_disclosure: string | null;
  sponsor_clicks: number;
  view_count: number;
  inspiring_count: number;
  published_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

function calculateReadingMinutes(markdown: string): number {
  return Math.max(1, Math.ceil((markdown || "").length / 400));
}

function toSummary(r: ProductDbRow): ProductInsightSummary {
  return {
    id: r.id,
    slug: r.slug,
    title: r.title,
    sourceType: r.source_type,
    mediaType: r.media_type,
    author: r.author,
    authorTitle: r.author_title,
    sourceName: r.source_name,
    originalUrl: r.original_url,
    videoPlatform: r.video_platform,
    videoId: r.video_id,
    videoDuration: r.video_duration,
    coverUrl: r.cover_url,
    summary: r.summary,
    curatorComment: r.curator_comment,
    productTags: Array.isArray(r.product_tags) ? r.product_tags : [],
    category: r.category,
    readingMinutes: r.reading_minutes || calculateReadingMinutes(r.content_markdown),
    status: r.status,
    isFeatured: r.is_featured,
    featuredOrder: r.featured_order,
    isProExclusive: r.is_pro_exclusive || false,
    isSponsored: r.is_sponsored || false,
    sponsorName: r.sponsor_name || null,
    sponsorLogoUrl: r.sponsor_logo_url || null,
    sponsorTagline: r.sponsor_tagline || null,
    viewCount: r.view_count,
    inspiringCount: r.inspiring_count || 0,
    publishedAt: r.published_at ? r.published_at.toISOString() : null,
    createdAt: r.created_at.toISOString(),
    updatedAt: r.updated_at.toISOString(),
  };
}

function toDetail(r: ProductDbRow): ProductInsightDetail {
  return {
    ...toSummary(r),
    videoEmbedUrl: r.video_embed_url,
    contentMarkdown: r.content_markdown || "",
    contentHtml: r.content_html || (r.content_markdown ? libraryMarkdown.render(r.content_markdown) : ""),
    sponsorCtaText: r.sponsor_cta_text || null,
    sponsorCtaUrl: r.sponsor_cta_url || null,
    sponsorDisclosure: r.sponsor_disclosure || null,
    sponsorClicks: r.sponsor_clicks || 0,
  };
}

/**
 * Public listing with multi-axis filtering: sourceType, mediaType, tag, category, q
 */
export async function listPublicProducts(params: ProductListParams = {}): Promise<ProductListResponse> {
  const page = Math.max(1, params.page || 1);
  const limit = Math.max(1, Math.min(params.limit || 12, 50));
  const offset = (page - 1) * limit;

  const sourceType = params.sourceType && params.sourceType !== "all" ? params.sourceType : null;
  const mediaType = params.mediaType && params.mediaType !== "all" ? params.mediaType : null;
  const tag = params.tag && params.tag.trim() ? params.tag.trim() : null;
  const category = params.category && params.category.trim() ? params.category.trim() : null;
  const q = params.q && params.q.trim() ? `%${params.q.trim()}%` : null;

  const whereClause = sql`
    WHERE status = 'published'
    ${sourceType ? sql`AND source_type = ${sourceType}` : sql``}
    ${mediaType ? sql`AND media_type = ${mediaType}` : sql``}
    ${tag ? sql`AND product_tags ? ${tag}` : sql``}
    ${category ? sql`AND category = ${category}` : sql``}
    ${q ? sql`AND (title ILIKE ${q} OR summary ILIKE ${q})` : sql``}
  `;

  const [{ count }] = await sql<[{ count: string }]>`
    SELECT count(*)::text as count FROM product_insights ${whereClause}
  `;
  const total = Number(count);

  const rows = await sql<ProductDbRow[]>`
    SELECT id, slug, title, source_type, media_type, author, author_title, source_name, original_url,
           video_platform, video_id, video_duration, cover_url, summary, curator_comment,
           content_markdown, content_html, reading_minutes, product_tags, category, status,
           is_featured, featured_order, is_pro_exclusive,
           is_sponsored, sponsor_name, sponsor_logo_url, sponsor_tagline,
           sponsor_cta_text, sponsor_cta_url, sponsor_disclosure, sponsor_clicks,
           view_count, inspiring_count, published_at, created_at, updated_at
    FROM product_insights
    ${whereClause}
    ORDER BY is_featured DESC, featured_order DESC, published_at DESC NULLS LAST, created_at DESC
    LIMIT ${limit} OFFSET ${offset}
  `;

  // Top featured item on page 1 without filters
  let featuredItem: ProductInsightSummary | null = null;
  if (page === 1 && !sourceType && !mediaType && !tag && !category && !q) {
    const [feat] = await sql<ProductDbRow[]>`
      SELECT * FROM product_insights
      WHERE status = 'published' AND is_featured = true
      ORDER BY featured_order DESC, published_at DESC NULLS LAST
      LIMIT 1
    `;
    if (feat) {
      featuredItem = toSummary(feat);
    }
  }

  // Aggregate popular tags safely
  const tagRows = await sql<Array<{ tag: string; count: number }>>`
    SELECT tag, count(*)::int AS count
    FROM product_insights,
         jsonb_array_elements_text(CASE WHEN jsonb_typeof(product_tags) = 'array' THEN product_tags ELSE '[]'::jsonb END) AS tag
    WHERE status = 'published'
    GROUP BY tag
    ORDER BY count DESC
    LIMIT 20
  `;

  return {
    page,
    pageCount: Math.ceil(total / limit) || 1,
    total,
    items: rows.map(toSummary),
    featuredItem,
    availableTags: tagRows,
  };
}

/**
 * Get public single product detail by ID or Slug, auto-incrementing view_count
 */
export async function getPublicProduct(idOrSlug: string): Promise<ProductInsightDetail | null> {
  const [row] = await sql<ProductDbRow[]>`
    UPDATE product_insights
    SET view_count = view_count + 1
    WHERE status = 'published' AND (id = ${idOrSlug} OR slug = ${idOrSlug})
    RETURNING *
  `;
  if (!row) return null;
  return toDetail(row);
}

/**
 * Admin listing with all statuses
 */
export async function listAdminProducts(params: ProductListParams = {}): Promise<{ items: ProductInsightSummary[]; total: number }> {
  const page = Math.max(1, params.page || 1);
  const limit = Math.max(1, Math.min(params.limit || 20, 100));
  const offset = (page - 1) * limit;

  const sourceType = params.sourceType && params.sourceType !== "all" ? params.sourceType : null;
  const mediaType = params.mediaType && params.mediaType !== "all" ? params.mediaType : null;
  const q = params.q && params.q.trim() ? `%${params.q.trim()}%` : null;

  const whereClause = sql`
    WHERE 1=1
    ${sourceType ? sql`AND source_type = ${sourceType}` : sql``}
    ${mediaType ? sql`AND media_type = ${mediaType}` : sql``}
    ${q ? sql`AND (title ILIKE ${q} OR summary ILIKE ${q})` : sql``}
  `;

  const [{ count }] = await sql<[{ count: string }]>`
    SELECT count(*)::text as count FROM product_insights ${whereClause}
  `;
  const total = Number(count);

  const rows = await sql<ProductDbRow[]>`
    SELECT id, slug, title, source_type, media_type, author, author_title, source_name, original_url,
           video_platform, video_id, video_duration, cover_url, summary, curator_comment,
           content_markdown, content_html, reading_minutes, product_tags, category, status,
           is_featured, featured_order, is_pro_exclusive,
           is_sponsored, sponsor_name, sponsor_logo_url, sponsor_tagline,
           sponsor_cta_text, sponsor_cta_url, sponsor_disclosure, sponsor_clicks,
           view_count, inspiring_count, published_at, created_at, updated_at
    FROM product_insights
    ${whereClause}
    ORDER BY is_featured DESC, created_at DESC
    LIMIT ${limit} OFFSET ${offset}
  `;

  return {
    total,
    items: rows.map(toSummary),
  };
}

/**
 * Get admin product by ID (regardless of status)
 */
export async function getAdminProduct(id: string): Promise<ProductInsightDetail | null> {
  const [row] = await sql<ProductDbRow[]>`
    SELECT * FROM product_insights WHERE id = ${id} OR slug = ${id} LIMIT 1
  `;
  return row ? toDetail(row) : null;
}

/**
 * Create a new product entry
 */
export async function createProduct(input: ProductCreateInput): Promise<ProductInsightDetail> {
  const id = input.id || `prod-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const slug = (input.slug && input.slug.trim()) || id;
  const status = input.status || "draft";
  const publishedAt = status === "published" ? new Date() : null;

  const contentMarkdown = input.contentMarkdown || "";
  const contentHtml = contentMarkdown ? libraryMarkdown.render(contentMarkdown) : "";
  const readingMinutes = input.readingMinutes || calculateReadingMinutes(contentMarkdown);

  // If video URL provided, parse platform and embed URL
  let videoPlatform = input.videoPlatform || null;
  let videoId = input.videoId || null;
  let videoEmbedUrl = input.videoEmbedUrl || null;

  if (input.mediaType === "video" && (input.originalUrl || input.videoEmbedUrl)) {
    const parsed = parseVideoUrl(input.videoEmbedUrl || input.originalUrl || "");
    if (parsed) {
      videoPlatform = videoPlatform || parsed.platform;
      videoId = videoId || parsed.videoId;
      videoEmbedUrl = videoEmbedUrl || parsed.embedUrl;
    }
  }

  const tags = Array.isArray(input.productTags) ? input.productTags : [];

  const [row] = await sql<ProductDbRow[]>`
    INSERT INTO product_insights (
      id, slug, title, source_type, media_type, author, author_title, source_name,
      original_url, video_platform, video_id, video_embed_url, video_duration,
      cover_url, summary, curator_comment, content_markdown, content_html,
      reading_minutes, product_tags, category, status, is_featured, featured_order,
      is_pro_exclusive, is_sponsored, sponsor_name, sponsor_logo_url, sponsor_tagline,
      sponsor_cta_text, sponsor_cta_url, sponsor_disclosure, sponsor_clicks,
      published_at, created_at, updated_at
    ) VALUES (
      ${id}, ${slug}, ${input.title}, ${input.sourceType}, ${input.mediaType},
      ${input.author || "主理人"}, ${input.authorTitle || null}, ${input.sourceName || null},
      ${input.originalUrl || null}, ${videoPlatform}, ${videoId}, ${videoEmbedUrl}, ${input.videoDuration || null},
      ${input.coverUrl || null}, ${input.summary || ""}, ${input.curatorComment || null},
      ${contentMarkdown}, ${contentHtml}, ${readingMinutes}, ${sql.json(tags)},
      ${input.category || "AI应用"}, ${status}, ${input.isFeatured ?? false},
      ${input.featuredOrder || 0}, ${input.isProExclusive ?? false},
      ${input.isSponsored ?? false}, ${input.sponsorName || null}, ${input.sponsorLogoUrl || null},
      ${input.sponsorTagline || null}, ${input.sponsorCtaText || null}, ${input.sponsorCtaUrl || null},
      ${input.sponsorDisclosure || null}, 0,
      ${publishedAt}, NOW(), NOW()
    )
    RETURNING *
  `;

  return toDetail(row);
}

/**
 * Update existing product entry
 */
export async function updateProduct(id: string, input: ProductUpdateInput): Promise<ProductInsightDetail | null> {
  const [existing] = await sql<ProductDbRow[]>`
    SELECT * FROM product_insights WHERE id = ${id} LIMIT 1
  `;
  if (!existing) return null;

  const status = input.status !== undefined ? input.status : existing.status;
  let publishedAt = existing.published_at;
  if (status === "published" && !publishedAt) {
    publishedAt = new Date();
  }

  const contentMarkdown = input.contentMarkdown !== undefined ? input.contentMarkdown : existing.content_markdown;
  const contentHtml = contentMarkdown ? libraryMarkdown.render(contentMarkdown) : "";
  const readingMinutes = input.readingMinutes !== undefined ? input.readingMinutes : calculateReadingMinutes(contentMarkdown);

  let videoPlatform = input.videoPlatform !== undefined ? input.videoPlatform : existing.video_platform;
  let videoId = input.videoId !== undefined ? input.videoId : existing.video_id;
  let videoEmbedUrl = input.videoEmbedUrl !== undefined ? input.videoEmbedUrl : existing.video_embed_url;

  if (input.mediaType === "video" && (input.originalUrl || input.videoEmbedUrl)) {
    const parsed = parseVideoUrl(input.videoEmbedUrl || input.originalUrl || "");
    if (parsed) {
      videoPlatform = videoPlatform || parsed.platform;
      videoId = videoId || parsed.videoId;
      videoEmbedUrl = videoEmbedUrl || parsed.embedUrl;
    }
  }

  const rawTags = input.productTags !== undefined ? input.productTags : existing.product_tags;
  const tags = Array.isArray(rawTags) ? rawTags : [];

  const [row] = await sql<ProductDbRow[]>`
    UPDATE product_insights
    SET
      slug = ${input.slug !== undefined ? input.slug : existing.slug},
      title = ${input.title !== undefined ? input.title : existing.title},
      source_type = ${input.sourceType !== undefined ? input.sourceType : existing.source_type},
      media_type = ${input.mediaType !== undefined ? input.mediaType : existing.media_type},
      author = ${input.author !== undefined ? input.author : existing.author},
      author_title = ${input.authorTitle !== undefined ? input.authorTitle : existing.author_title},
      source_name = ${input.sourceName !== undefined ? input.sourceName : existing.source_name},
      original_url = ${input.originalUrl !== undefined ? input.originalUrl : existing.original_url},
      video_platform = ${videoPlatform},
      video_id = ${videoId},
      video_embed_url = ${videoEmbedUrl},
      video_duration = ${input.videoDuration !== undefined ? input.videoDuration : existing.video_duration},
      cover_url = ${input.coverUrl !== undefined ? input.coverUrl : existing.cover_url},
      summary = ${input.summary !== undefined ? input.summary : existing.summary},
      curator_comment = ${input.curatorComment !== undefined ? input.curatorComment : existing.curator_comment},
      content_markdown = ${contentMarkdown},
      content_html = ${contentHtml},
      reading_minutes = ${readingMinutes},
      product_tags = ${sql.json(tags)},
      category = ${input.category !== undefined ? input.category : existing.category},
      status = ${status},
      is_featured = ${input.isFeatured !== undefined ? input.isFeatured : existing.is_featured},
      featured_order = ${input.featuredOrder !== undefined ? input.featuredOrder : existing.featured_order},
      is_pro_exclusive = ${input.isProExclusive !== undefined ? input.isProExclusive : existing.is_pro_exclusive},
      is_sponsored = ${input.isSponsored !== undefined ? input.isSponsored : existing.is_sponsored},
      sponsor_name = ${input.sponsorName !== undefined ? input.sponsorName : existing.sponsor_name},
      sponsor_logo_url = ${input.sponsorLogoUrl !== undefined ? input.sponsorLogoUrl : existing.sponsor_logo_url},
      sponsor_tagline = ${input.sponsorTagline !== undefined ? input.sponsorTagline : existing.sponsor_tagline},
      sponsor_cta_text = ${input.sponsorCtaText !== undefined ? input.sponsorCtaText : existing.sponsor_cta_text},
      sponsor_cta_url = ${input.sponsorCtaUrl !== undefined ? input.sponsorCtaUrl : existing.sponsor_cta_url},
      sponsor_disclosure = ${input.sponsorDisclosure !== undefined ? input.sponsorDisclosure : existing.sponsor_disclosure},
      published_at = ${publishedAt},
      updated_at = NOW()
    WHERE id = ${id}
    RETURNING *
  `;

  return row ? toDetail(row) : null;
}

/**
 * Delete a product entry
 */
export async function deleteProduct(id: string): Promise<boolean> {
  const result = await sql`
    DELETE FROM product_insights WHERE id = ${id}
  `;
  return result.count > 0;
}

/**
 * Toggle featured flag
 */
export async function toggleFeatured(id: string): Promise<ProductInsightDetail | null> {
  const [row] = await sql<ProductDbRow[]>`
    UPDATE product_insights
    SET is_featured = NOT is_featured, updated_at = NOW()
    WHERE id = ${id}
    RETURNING *
  `;
  return row ? toDetail(row) : null;
}

/**
 * Increment inspiring reaction count
 */
export async function incrementInspiring(idOrSlug: string): Promise<number | null> {
  const [row] = await sql<Array<{ inspiring_count: number }>>`
    UPDATE product_insights
    SET inspiring_count = inspiring_count + 1
    WHERE status = 'published' AND (id = ${idOrSlug} OR slug = ${idOrSlug})
    RETURNING inspiring_count
  `;
  return row ? row.inspiring_count : null;
}

/**
 * Find related products for tags, search keyword or general fallbacks
 */
export async function getRelatedProducts(options: {
  tags?: string[];
  q?: string;
  limit?: number;
  excludeId?: string;
} = {}): Promise<ProductInsightSummary[]> {
  const limit = Math.max(1, Math.min(options.limit || 2, 10));
  const excludeId = options.excludeId?.trim();
  const rawTags = (options.tags || []).map((t) => t.trim()).filter(Boolean);
  const q = options.q?.trim();

  // If tags provided, match JSONB tags array
  if (rawTags.length > 0) {
    const rows = await sql<ProductDbRow[]>`
      SELECT *
      FROM product_insights
      WHERE status = 'published'
        ${excludeId ? sql`AND id != ${excludeId} AND slug != ${excludeId}` : sql``}
        AND (
          product_tags ?| ${rawTags}
          ${q ? sql`OR title ILIKE ${'%' + q + '%'}` : sql``}
        )
      ORDER BY is_featured DESC, featured_order DESC, published_at DESC NULLS LAST
      LIMIT ${limit}
    `;
    if (rows.length > 0) {
      return rows.map(toSummary);
    }
  }

  // If search keyword provided
  if (q) {
    const rows = await sql<ProductDbRow[]>`
      SELECT *
      FROM product_insights
      WHERE status = 'published'
        ${excludeId ? sql`AND id != ${excludeId} AND slug != ${excludeId}` : sql``}
        AND (
          title ILIKE ${'%' + q + '%'}
          OR summary ILIKE ${'%' + q + '%'}
          OR author ILIKE ${'%' + q + '%'}
        )
      ORDER BY is_featured DESC, featured_order DESC, published_at DESC NULLS LAST
      LIMIT ${limit}
    `;
    if (rows.length > 0) {
      return rows.map(toSummary);
    }
  }

  // Fallback: top featured published products
  const rows = await sql<ProductDbRow[]>`
    SELECT *
    FROM product_insights
    WHERE status = 'published'
      ${excludeId ? sql`AND id != ${excludeId} AND slug != ${excludeId}` : sql``}
    ORDER BY is_featured DESC, featured_order DESC, published_at DESC NULLS LAST
    LIMIT ${limit}
  `;
  return rows.map(toSummary);
}

/**
 * Fetch recent news/publications related to a product's tags or title
 */
export async function getRelatedNewsForProduct(options: {
  tags?: string[];
  title?: string;
  limit?: number;
}): Promise<ProductRelatedNewsItem[]> {
  const limit = Math.max(1, Math.min(options.limit || 5, 20));
  const rawTags = (options.tags || []).map((t) => t.trim()).filter(Boolean);
  const title = options.title?.trim();

  if (rawTags.length === 0 && !title) {
    return [];
  }

  const rows = await sql<
    Array<{
      id: string;
      title: string;
      summary: string | null;
      published_at: Date | null;
      timeline_at: Date;
      source_name: string;
      original_url: string;
    }>
  >`
    SELECT
      p.article_id AS id,
      p.title,
      p.summary,
      p.published_at,
      p.timeline_at,
      s.name AS source_name,
      p.url AS original_url
    FROM publications p
    JOIN sources s ON s.id = p.source_id
    WHERE p.visibility = 'public'
      ${
        rawTags.length > 0
          ? title
            ? sql`AND (p.tags && ${rawTags}::text[] OR p.title ILIKE ${'%' + title + '%'})`
            : sql`AND p.tags && ${rawTags}::text[]`
          : sql`AND p.title ILIKE ${'%' + title + '%'}`
      }
    ORDER BY p.timeline_at DESC
    LIMIT ${limit}
  `;

  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    summary: r.summary,
    publishedAt: r.published_at ? r.published_at.toISOString() : null,
    timelineAt: r.timeline_at.toISOString(),
    sourceName: r.source_name,
    originalUrl: r.original_url,
  }));
}

/**
 * Fetch related video interviews from the interviews module
 */
export async function getRelatedInterviewsForProduct(options: {
  author?: string | null;
  tags?: string[];
  limit?: number;
}): Promise<ProductRelatedInterviewItem[]> {
  const limit = Math.max(1, Math.min(options.limit || 3, 10));
  const author = options.author?.trim();
  const rawTags = (options.tags || []).map((t) => t.trim()).filter(Boolean);

  const isGeneric = !author || ["主理人", "quantara", "编辑部", "admin", "aihot"].includes(author.toLowerCase());
  const effectiveAuthor = isGeneric ? null : author;

  if (!effectiveAuthor && rawTags.length === 0) {
    return [];
  }

  const rows = await sql<
    Array<{
      id: string;
      video_id: string;
      title: string;
      channel_name: string;
      interviewee: string | null;
      interviewee_title: string | null;
      topic: string | null;
      thumbnail_url: string;
      published_at: Date;
    }>
  >`
    SELECT id, video_id, title, channel_name, interviewee, interviewee_title, topic, thumbnail_url, published_at
    FROM interviews
    WHERE status = 'approved'
      ${
        effectiveAuthor && rawTags.length > 0
          ? sql`AND (interviewee ILIKE ${'%' + effectiveAuthor + '%'} OR interviewee = ANY(${rawTags}) OR title ILIKE ${'%' + effectiveAuthor + '%'})`
          : effectiveAuthor
          ? sql`AND (interviewee ILIKE ${'%' + effectiveAuthor + '%'} OR title ILIKE ${'%' + effectiveAuthor + '%'})`
          : sql`AND (interviewee = ANY(${rawTags}) OR title ILIKE ANY(${rawTags.map((t) => '%' + t + '%')}))`
      }
    ORDER BY published_at DESC
    LIMIT ${limit}
  `;

  return rows.map((r) => ({
    id: r.id,
    videoId: r.video_id,
    title: r.title,
    channelName: r.channel_name,
    interviewee: r.interviewee,
    intervieweeTitle: r.interviewee_title,
    topic: r.topic,
    thumbnailUrl: r.thumbnail_url,
    publishedAt: r.published_at.toISOString(),
  }));
}

/**
 * Click attribution: atomically increments clicks and logs audit event
 */
export async function recordSponsorClick(options: {
  productIdOrSlug: string;
  ip?: string;
  userAgent?: string;
  referrer?: string;
}): Promise<{ targetUrl: string; sponsorName: string } | null> {
  const [row] = await sql<ProductDbRow[]>`
    UPDATE product_insights
    SET sponsor_clicks = sponsor_clicks + 1
    WHERE (id = ${options.productIdOrSlug} OR slug = ${options.productIdOrSlug})
      AND is_sponsored = true
      AND sponsor_cta_url IS NOT NULL
    RETURNING *
  `;

  if (!row || !row.sponsor_cta_url) {
    return null;
  }

  const clickId = `sp_clk_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const ipHash = options.ip ? createHash("sha256").update(options.ip).digest("hex").slice(0, 16) : null;

  try {
    await sql`
      INSERT INTO sponsor_click_events (
        id, product_id, sponsor_name, target_url, ip_hash, user_agent, referrer, created_at
      ) VALUES (
        ${clickId}, ${row.id}, ${row.sponsor_name || "Sponsor"}, ${row.sponsor_cta_url},
        ${ipHash}, ${options.userAgent || null}, ${options.referrer || null}, NOW()
      )
    `;
  } catch (err) {
    console.error("Failed to insert sponsor click event log:", err);
  }

  let redirectUrl = row.sponsor_cta_url;
  try {
    const urlObj = new URL(redirectUrl);
    if (!urlObj.searchParams.has("utm_source")) {
      urlObj.searchParams.set("utm_source", "quantara");
    }
    if (!urlObj.searchParams.has("utm_medium")) {
      urlObj.searchParams.set("utm_medium", "curator_sponsored_deepdive");
    }
    if (!urlObj.searchParams.has("utm_campaign")) {
      urlObj.searchParams.set("utm_campaign", row.slug || row.id);
    }
    redirectUrl = urlObj.toString();
  } catch {
    // Keep original if parsing fails
  }

  return {
    targetUrl: redirectUrl,
    sponsorName: row.sponsor_name || "Sponsor",
  };
}

/**
 * Commercial Media Kit Inbound Lead (Sponsor Inquiry)
 */
interface SponsorInquiryDbRow {
  id: string;
  company_name: string;
  brand_product: string;
  contact_name: string;
  contact_role: string | null;
  contact_wechat: string | null;
  contact_email: string;
  budget_range: SponsorInquiryBudget;
  target_timeline: string | null;
  brief_notes: string | null;
  status: SponsorInquiryStatus;
  internal_notes: string | null;
  created_at: Date;
  updated_at: Date;
}

function toInquiryItem(r: SponsorInquiryDbRow): SponsorInquiryItem {
  return {
    id: r.id,
    companyName: r.company_name,
    brandProduct: r.brand_product,
    contactName: r.contact_name,
    contactRole: r.contact_role,
    contactWechat: r.contact_wechat,
    contactEmail: r.contact_email,
    budgetRange: r.budget_range,
    targetTimeline: r.target_timeline,
    briefNotes: r.brief_notes,
    status: r.status,
    internalNotes: r.internal_notes,
    createdAt: r.created_at.toISOString(),
    updatedAt: r.updated_at.toISOString(),
  };
}

export async function createSponsorInquiry(input: SponsorInquiryInput): Promise<SponsorInquiryItem> {
  const id = `inq_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const budgetRange = input.budgetRange || "single";
  const [row] = await sql<SponsorInquiryDbRow[]>`
    INSERT INTO sponsor_inquiries (
      id, company_name, brand_product, contact_name, contact_role,
      contact_wechat, contact_email, budget_range, target_timeline, brief_notes,
      status, created_at, updated_at
    ) VALUES (
      ${id}, ${input.companyName}, ${input.brandProduct}, ${input.contactName}, ${input.contactRole || null},
      ${input.contactWechat || null}, ${input.contactEmail}, ${budgetRange}, ${input.targetTimeline || null}, ${input.briefNotes || null},
      'pending', NOW(), NOW()
    )
    RETURNING *
  `;
  return toInquiryItem(row);
}

export async function listSponsorInquiries(params: {
  status?: string;
  page?: number;
  limit?: number;
} = {}): Promise<{ items: SponsorInquiryItem[]; total: number }> {
  const page = Math.max(1, params.page || 1);
  const limit = Math.max(1, Math.min(params.limit || 20, 100));
  const offset = (page - 1) * limit;
  const status = params.status && params.status !== "all" ? params.status : null;

  const whereClause = sql`
    WHERE 1=1
    ${status ? sql`AND status = ${status}` : sql``}
  `;

  const [{ count }] = await sql<[{ count: string }]>`
    SELECT count(*)::text as count FROM sponsor_inquiries ${whereClause}
  `;
  const total = Number(count);

  const rows = await sql<SponsorInquiryDbRow[]>`
    SELECT * FROM sponsor_inquiries
    ${whereClause}
    ORDER BY created_at DESC
    LIMIT ${limit} OFFSET ${offset}
  `;

  return {
    total,
    items: rows.map(toInquiryItem),
  };
}

export async function updateSponsorInquiry(
  id: string,
  input: SponsorInquiryUpdateInput
): Promise<SponsorInquiryItem | null> {
  const [row] = await sql<SponsorInquiryDbRow[]>`
    UPDATE sponsor_inquiries
    SET
      status = COALESCE(${input.status ?? null}, status),
      internal_notes = COALESCE(${input.internalNotes ?? null}, internal_notes),
      updated_at = NOW()
    WHERE id = ${id}
    RETURNING *
  `;
  return row ? toInquiryItem(row) : null;
}

export async function getSponsoredRoiSummaries(): Promise<SponsorRoiSummary[]> {
  const rows = await sql<ProductDbRow[]>`
    SELECT *
    FROM product_insights
    WHERE is_sponsored = true
    ORDER BY published_at DESC NULLS LAST, created_at DESC
  `;

  return rows.map((r) => {
    const views = r.view_count || 0;
    const clicks = r.sponsor_clicks || 0;
    const ctr = views > 0 ? Number(((clicks / views) * 100).toFixed(2)) : 0;

    return {
      productId: r.id,
      productSlug: r.slug,
      productTitle: r.title,
      sponsorName: r.sponsor_name || "赞助商",
      sponsorLogoUrl: r.sponsor_logo_url,
      sponsorTagline: r.sponsor_tagline,
      sponsorCtaText: r.sponsor_cta_text,
      sponsorCtaUrl: r.sponsor_cta_url,
      viewCount: views,
      inspiringCount: r.inspiring_count || 0,
      sponsorClicks: clicks,
      ctr,
      publishedAt: r.published_at ? r.published_at.toISOString() : null,
    };
  });
}

