// Public read layer, item level. Every exit (site API, v1, RSS, MCP, sitemap) reads
// items through these functions; visibility, release gate and body licences are applied here.
import type { CategoryKey, ChannelKey } from "@aihot/contracts/taxonomy";
import type { FeedItemSummary, ItemSummary, MediaView, SourceKind, XPostView } from "@aihot/contracts/site";
import { sql, type Db } from "../db.ts";
import { proxiedImage, proxiedImageSet } from "../media/imgproxy.ts";
import type { ProxyMode } from "../media/renditions.ts";
import { listThumbCandidate } from "./list-thumb.ts";
import { displayTags } from "./rules.ts";

export interface ItemRow {
  id: string;
  revision: number;
  title: string;
  original_title: string | null;
  summary: string | null;
  reason: string | null;
  title_en?: string | null;
  summary_en?: string | null;
  reason_en?: string | null;
  category: string | null;
  tags: string[];
  score: number | null;
  selected: boolean;
  eligible: boolean;
  channel: "news" | "x";
  url: string;
  published_at: Date | null;
  discovered_at: Date;
  timeline_at: Date;
  /** Reading-group anchor for a selected item (timeline_at otherwise). */
  sort_at: Date;
  first_party: boolean;
  visibility: string;
  body_mode: "full" | "summary";
  syndicate: boolean;
  indexable: boolean;
  visible_after: Date | null;
  backfill: boolean;
  fact_id: number | null;
  story_id: number | null;
  source_id: string;
  source_name: string;
  source_kind: SourceKind;
  /** Participation mode of the source now (editorial, hot_signal, isolated). */
  source_mode: string;
  source_icon: string | null;
  x_post: Record<string, any> | null;
  author: string | null;
  language: string | null;
  body_text?: string | null;
  story_public_id: string | null;
  story_title: string | null;
  zh_text: string | null;
  /** Chinese translation of the post an X post quotes. */
  quoted_zh: string | null;
  fact_check_status?: string | null;
  fact_check_summary?: string | null;
  evidence_sources?: Array<{ title: string; url: string }> | null;
  aps_archetype?: string | null;
  aps_title?: string | null;
  aps_subtitle?: string | null;
  aps_published_on?: string | null;
  aps_entities?: unknown;
  aps_links?: unknown;
  aps_summary?: string | null;
  aps_status?: string | null;
  aps_confidence_score?: number | null;
  /** Pictures already stored for the article. Absent on rows selected before this column was read. */
  media?: unknown;
}

/** Columns every item listing selects. Internal judgement details never leave this layer. */
export const ITEM_COLUMNS = sql`
  p.article_id AS id, p.revision, p.title, p.original_title, p.summary, p.reason,
  p.title_en, p.summary_en, p.reason_en,
  p.category, p.tags, p.score,
  p.selected, p.eligible, p.channel, p.url, p.published_at, p.discovered_at, p.timeline_at, p.sort_at, p.first_party, p.visibility,
  p.body_mode, p.syndicate, p.indexable, p.visible_after, p.backfill, p.fact_id, p.story_id,
  s.id AS source_id, s.name AS source_name, s.kind AS source_kind, s.participation_mode AS source_mode, s.icon_url AS source_icon,
  a.x_post, a.media, a.author, a.language, a.fact_check_status, a.fact_check_summary, a.evidence_sources,
  aps.archetype AS aps_archetype, aps.title AS aps_title, aps.subtitle AS aps_subtitle,
  aps.published_on AS aps_published_on, aps.entities AS aps_entities, aps.links AS aps_links,
  aps.summary AS aps_summary, aps.status AS aps_status, aps.confidence_score AS aps_confidence_score,
  left(a.body_text, 320) AS body_text,
  st.public_id::text AS story_public_id, st.title AS story_title,
  CASE WHEN p.channel = 'x' THEN tr.body_text END AS zh_text, qt.text_zh AS quoted_zh`;

/** Public API listings never render article bodies, X media or story metadata. */
export type ApiItemRow = Pick<ItemRow, "id" | "title" | "original_title" | "summary" | "source_name" | "url" | "published_at" | "discovered_at" | "category" | "score" | "selected" | "reason"> & {
  title_en?: string | null;
  summary_en?: string | null;
  reason_en?: string | null;
};
export const API_ITEM_COLUMNS = sql`
  p.article_id AS id, p.title, p.original_title, p.summary, s.name AS source_name, p.url,
  p.published_at, p.discovered_at, p.category, p.score, p.selected, p.reason,
  p.title_en, p.summary_en, p.reason_en`;
export const API_ITEM_FROM = sql`FROM publications p JOIN sources s ON s.id = p.source_id`;

/** A translation of an older revision is left out: the original changed after it (the worker translates it again). */
export const ITEM_FROM = sql`
  FROM publications p
  JOIN sources s ON s.id = p.source_id
  JOIN articles a ON a.id = p.article_id
  LEFT JOIN stories st ON st.id = p.story_id AND st.merged_into IS NULL
  LEFT JOIN translations tr ON tr.article_id = p.article_id AND tr.lang = 'zh' AND tr.revision >= a.revision
  LEFT JOIN quote_translations qt ON p.channel = 'x' AND qt.tweet_id = substring(a.x_post->'quoted'->>'url' from '/status/([0-9]+)')
  LEFT JOIN article_primary_sources aps ON aps.article_id = p.article_id`;

/** Listed items: public, and a selected item only after its release gate. */
export function listedCondition(now: Date) {
  return sql`p.visibility = 'public' AND (NOT p.selected OR p.visible_after <= ${now})`;
}

/** Selected set as shown on the home timeline, v1 selected mode and RSS. */
export function selectedCondition(now: Date) {
  return sql`p.visibility = 'public' AND p.selected AND p.visible_after <= ${now}`;
}

export function channelCondition(channel: ChannelKey | null | undefined) {
  if (!channel || channel === "all") return sql``;
  if (channel === "firstParty") return sql`AND p.first_party`;
  return sql`AND p.channel = ${channel}`;
}

export function categoryCondition(category: CategoryKey | null | undefined, v1 = false) {
  if (!category) return sql``;
  // v1 and RSS publish opinion as tip.
  if (v1 && category === "tip") return sql`AND p.category IN ('tip', 'opinion')`;
  if (category === "infra") return sql`AND (p.category = 'infra' OR p.tags && ARRAY['部署/工程', '推理', '数据/训练']::text[])`;
  if (category === "security") return sql`AND (p.category = 'security' OR p.tags && ARRAY['安全/对齐', '政策/监管']::text[])`;
  if (category === "agent") return sql`AND (p.category = 'agent' OR p.tags && ARRAY['Agent', 'MCP/工具调用']::text[])`;
  return sql`AND p.category = ${category}`;
}

export function scoreCondition(minScore: number | null | undefined) {
  if (!minScore || minScore <= 0) return sql``;
  return sql`AND p.score >= ${minScore}`;
}

export function sourceCondition(source: string | null | undefined) {
  if (!source) return sql``;
  const raw = source.trim();
  if (!raw) return sql``;

  const lower = raw.toLowerCase();

  // 别名与常用缩写规范化映射
  let aliasPattern = `%${lower}%`;
  if (lower === "hf" || lower === "huggingface" || lower === "hugging face" || lower === "抱抱脸") {
    aliasPattern = "%hugging face%";
  } else if (lower === "hf daily papers" || lower === "daily papers" || lower === "hf papers" || lower === "huggingface daily papers") {
    aliasPattern = "%hugging face daily papers%";
  } else if (lower === "openai" || lower === "openai blog" || lower === "openai博客") {
    aliasPattern = "%openai%";
  } else if (lower === "anthropic" || lower === "anthropic blog") {
    aliasPattern = "%anthropic%";
  } else if (lower === "deepseek" || lower === "深度求索") {
    aliasPattern = "%deepseek%";
  } else if (lower === "google" || lower === "谷歌") {
    aliasPattern = "%google%";
  } else if (lower === "meta" || lower === "facebook") {
    aliasPattern = "%meta%";
  } else if (lower === "arxiv" || lower === "阿奇夫") {
    aliasPattern = "%arxiv%";
  } else if (lower === "github" || lower === "github trending") {
    aliasPattern = "%github%";
  }

  return sql`AND (
    s.id = ${raw}
    OR lower(s.id) = ${lower}
    OR lower(coalesce(s.owner_entity_id, '')) = ${lower}
    OR lower(s.name) LIKE ${aliasPattern}
    OR lower(s.id) LIKE ${aliasPattern}
  )`;
}

export function sinceCondition(sinceDays: number | null | undefined, now: Date) {
  if (!sinceDays || sinceDays <= 0) return sql``;
  const sinceDate = new Date(now.getTime() - sinceDays * 24 * 60 * 60 * 1000);
  return sql`AND p.timeline_at >= ${sinceDate}`;
}

export function tagCondition(tag: string | null | undefined) {
  if (!tag) return sql``;
  return sql`AND p.tags @> ${[tag]}::text[]`;
}

export function topicCondition(topicTags: string[] | null | undefined) {
  if (!topicTags || topicTags.length === 0) return sql``;
  return sql`AND p.tags && ${topicTags}::text[]`;
}

function mediaView(m: Record<string, any>, mode: "card" | "thumb" | "full" = "thumb", responsive = false): MediaView | null {
  const url = proxiedImage(m.url, mode);
  if (!url) return null;
  return {
    kind: m.kind === "video" ? "video" : "image",
    url,
    ...(responsive && proxiedImageSet(m.poster ?? m.url, mode === "full" ? "body" : "card") ? { srcSet: proxiedImageSet(m.poster ?? m.url, mode === "full" ? "body" : "card")! } : {}),
    width: typeof m.width === "number" ? m.width : null,
    height: typeof m.height === "number" ? m.height : null,
    alt: m.alt ?? null,
    poster: m.poster ? proxiedImage(m.poster, mode === "card" ? "card" : "thumb") : null,
  };
}

export function xView(row: Pick<ItemRow, "x_post" | "zh_text"> & Partial<Pick<ItemRow, "quoted_zh">>, compact = false, responsive = compact): XPostView | null {
  const x = row.x_post;
  if (!x) return null;
  const quoted = x.quoted && typeof x.quoted === "object"
    ? {
      authorName: String(x.quoted.authorName ?? ""), handle: String(x.quoted.handle ?? ""), text: String(x.quoted.text ?? ""), url: String(x.quoted.url ?? ""),
      translation: row.quoted_zh && row.quoted_zh.trim() !== String(x.quoted.text ?? "").trim() ? row.quoted_zh : null,
    }
    : null;
  const media = ((x.media ?? []) as Array<Record<string, any>>)
    .map((raw) => ({ raw, view: mediaView(raw, compact || !responsive ? "thumb" : "full", responsive) }))
    .filter((entry): entry is { raw: Record<string, any>; view: MediaView } => entry.view !== null);
  return {
    authorName: String(x.authorName ?? x.handle ?? ""),
    handle: String(x.handle ?? ""),
    avatarUrl: proxiedImage(x.avatarUrl, "avatar"),
    ...(responsive && proxiedImageSet(x.avatarUrl, "avatar") ? { avatarSrcSet: proxiedImageSet(x.avatarUrl, "avatar")! } : {}),
    text: String(x.text ?? ""),
    translation: row.zh_text && row.zh_text.trim() !== String(x.text ?? "").trim() ? row.zh_text : null,
    quoted,
    // A multi-image list grid is 112 CSS px wide; one image can be 240 px. Keep 3x pixels for both.
    // Detail retains full media for the lightbox; srcSet bounds the displayed image.
    media: media.map(({ raw, view }) => compact && media.length > 1 ? mediaView(raw, "card", responsive)! : view),
  };
}

export function toItemSummary(row: ItemRow, locale: "zh" | "en" = "zh"): ItemSummary {
  const x = row.channel === "x" ? xView(row, true) : null;
  const isEn = locale === "en";
  const hasEnTitle = isEn && row.title_en && !/[一-鿿]/.test(row.title_en);
  const hasEnOrig = isEn && row.original_title && !/[一-鿿]/.test(row.original_title);
  const title = isEn
    ? (hasEnTitle ? row.title_en!.trim() : hasEnOrig ? row.original_title!.trim() : (row.title_en?.trim() || row.original_title?.trim() || row.title))
    : row.title;
  
  let summary = isEn && row.summary_en?.trim()
    ? row.summary_en.trim()
    : isEn && row.channel === "x" && row.x_post?.text
      ? String(row.x_post.text).trim()
      : row.summary;

  // In English mode, if summary_en is missing, avoid falling back to Chinese if the article was in English
  if (isEn && !row.summary_en?.trim() && (row as any).body_text) {
    const bodyText = String((row as any).body_text).trim();
    const isEnBody = row.language === "en" || !/[一-鿿]/.test(bodyText.slice(0, 160));
    if (isEnBody && bodyText.length > 30) {
      const firstPara = bodyText.split(/\r?\n\s*\r?\n/)[0]?.trim() || bodyText;
      summary = firstPara.length > 280 ? firstPara.slice(0, 277).replace(/\s+\S*$/, "") + "..." : firstPara;
    }
  }

  const reason = row.selected ? (isEn && row.reason_en?.trim() ? row.reason_en.trim() : row.reason) : null;

  return {
    id: row.id,
    revision: row.revision,
    title,
    originalTitle: row.original_title,
    summary,
    reason,
    titleEn: row.title_en || row.original_title || null,
    summaryEn: row.summary_en || (isEn && summary !== row.summary ? summary : null),
    reasonEn: row.reason_en || null,
    source: {
      id: row.source_id,
      name: row.source_name,
      kind: row.source_kind,
      firstParty: row.first_party,
      iconUrl: proxiedImage(row.source_icon, "avatar"),
      ...(proxiedImageSet(row.source_icon, "avatar") ? { iconSrcSet: proxiedImageSet(row.source_icon, "avatar")! } : {}),
    },
    links: { aihot: `/items/${row.id}`, original: row.url },
    publishedAt: row.published_at?.toISOString() ?? null,
    discoveredAt: row.discovered_at.toISOString(),
    timelineAt: row.timeline_at.toISOString(),
    category: (row.category as CategoryKey | null) ?? null,
    tags: displayTags(row.tags),
    score: row.score === null ? null : Math.round(Number(row.score)),
    selected: row.selected,
    channel: row.channel,
    story: row.story_public_id ? { publicId: row.story_public_id, title: row.story_title ?? "" } : null,
    x,
    factCheck: row.fact_check_status ? {
      status: row.fact_check_status as any,
      summary: row.fact_check_summary ?? null,
      evidenceSources: row.evidence_sources ?? null,
    } : null,
    primarySource: row.aps_archetype ? {
      archetype: row.aps_archetype as any,
      title: row.aps_title ?? "",
      subtitle: row.aps_subtitle ?? null,
      publishedOn: row.aps_published_on ?? null,
      entities: Array.isArray(row.aps_entities) ? row.aps_entities : (typeof row.aps_entities === "string" ? JSON.parse(row.aps_entities) : []),
      links: Array.isArray(row.aps_links) ? row.aps_links : (typeof row.aps_links === "string" ? JSON.parse(row.aps_links) : []),
      summary: row.aps_summary ?? null,
      status: (row.aps_status as any) || "verified",
      confidenceScore: row.aps_confidence_score ?? null,
    } : null,
  };
}

const THUMB_MODES = ["avatar", "card", "thumb", "full", "og"] as const satisfies readonly ProxyMode[];

/** Every proxy address of one remote image, so the list can drop the copy it already shows on the right. */
function proxyVariants(url: string): Set<string> {
  const out = new Set<string>();
  for (const mode of THUMB_MODES) {
    const proxied = proxiedImage(url, mode);
    if (proxied) out.add(proxied);
  }
  return out;
}

/** Project the shared public article into the exact fields a site card renders. */
export function toFeedItemSummary(row: ItemRow, locale: "zh" | "en" = "zh"): FeedItemSummary {
  const item = toItemSummary(row, locale);
  const stored = row.channel === "x" ? row.x_post?.media : row.media;
  const chosen = listThumbCandidate(stored);
  const thumbUrl = chosen ? proxiedImage(chosen.url, "card") : null;
  const drop = chosen ? proxyVariants(chosen.url) : null;
  const xMedia = item.x?.media.filter((m) => !drop?.has(m.url) && !(m.poster && drop?.has(m.poster))) ?? [];
  return {
    id: item.id, title: item.title, summary: item.summary, reason: item.reason,
    titleEn: item.titleEn, summaryEn: item.summaryEn, reasonEn: item.reasonEn,
    source: { id: item.source.id, name: item.source.name }, publishedAt: item.publishedAt, timelineAt: item.timelineAt,
    category: item.category, tags: item.tags, score: item.score, selected: item.selected, channel: item.channel,
    thumb: thumbUrl && chosen ? { url: thumbUrl, alt: chosen.alt } : null,
    x: item.x ? {
      authorName: item.x.authorName, handle: item.x.handle, avatarUrl: item.x.avatarUrl,
      ...(item.x.avatarSrcSet ? { avatarSrcSet: item.x.avatarSrcSet } : {}), media: xMedia,
      quoted: item.x.quoted ? { authorName: item.x.quoted.authorName, handle: item.x.quoted.handle, text: item.x.quoted.text, translation: item.x.quoted.translation } : null,
    } : null,
    factCheck: item.factCheck,
    primarySource: item.primarySource,
  };
}

export async function fetchItemsByIds(ids: string[], db: Db = sql): Promise<Map<string, ItemRow>> {
  if (ids.length === 0) return new Map();
  const rows = await db<ItemRow[]>`SELECT ${ITEM_COLUMNS} ${ITEM_FROM} WHERE p.article_id IN ${db(ids)}`;
  return new Map(rows.map((r) => [r.id, r]));
}
