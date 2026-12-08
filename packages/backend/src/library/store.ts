// Draft, publish and read for hand-uploaded pieces. Nothing here touches articles or publications.
import { rm, stat } from "node:fs/promises";
import { beijingMidnight, isValidDate } from "@aihot/contracts/time";
import type {
  DossierEventType,
  DossierHealthStatus,
  DossierTimelineEvent,
  LibraryAdminDetail,
  LibraryAdminRow,
  LibraryArticle,
  LibraryImage,
  LibraryKind,
  LibraryListResponse,
  LibraryOutlineItem,
  LibraryPreview,
  LibraryStatus,
  ArticleProbeTicket,
} from "@aihot/contracts/library";
import { audit } from "../admin/auth.ts";
import { sql, type Db } from "../db.ts";
import { newArticleId, sha256 } from "../lib/ids.ts";
import { listProbesByArticle } from "./probes.ts";
import { bad, conflict, isUniqueViolation } from "./errors.ts";
import {
  IMAGE_MAX_COUNT,
  articleDir,
  assertPdf,
  imageFile,
  originalFileName,
  pdfFile,
  prepareLibraryImage,
  removeArticleDir,
  writeImage,
  writePdf,
} from "./files.ts";
import { checkSlug, parseMarkdown, type MarkdownFields, type ParsedMarkdown } from "./parse.ts";
import { referencedImages, renderLibraryMarkdown, type KnownImage } from "./render.ts";

export const LIBRARY_PAGE_SIZE = 20;

const ARTICLE_COLUMNS = sql.unsafe(
  "id, slug, kind, status, title, summary, author, markdown, html, outline, published_at, display_on::text AS display_on, content_sha, pdf_original_name, pdf_bytes, created_by, created_at, updated_at, health_status, sentinel_repo_url, sentinel_last_checked_at, locale, translation_id",
);

interface ArticleRow {
  id: string;
  slug: string;
  kind: LibraryKind;
  status: LibraryStatus;
  title: string;
  summary: string;
  author: string | null;
  markdown: string | null;
  html: string | null;
  outline: unknown;
  published_at: Date | null;
  display_on: string | null;
  content_sha: string;
  pdf_original_name: string | null;
  pdf_bytes: number | null;
  created_by: string;
  created_at: Date;
  updated_at: Date;
  health_status: DossierHealthStatus;
  sentinel_repo_url: string | null;
  sentinel_last_checked_at: Date | null;
  locale: "zh" | "en";
  translation_id: string | null;
}

interface TimelineEventRow {
  id: string;
  library_article_id: string;
  event_type: DossierEventType;
  title: string;
  summary_zh: string;
  source_url: string | null;
  metadata: unknown;
  created_at: Date;
}

interface ImageRow {
  original_name: string;
  content_type: string;
  bytes: number;
  width: number;
  height: number;
  sha256: string;
  created_at: Date;
  stored_name: string;
}

export interface MarkdownInput extends MarkdownFields {
  markdown: string;
  articleId?: string | null;
  locale?: "zh" | "en";
  translationId?: string | null;
}

export interface PdfInput {
  filename: string;
  bytes: Buffer;
  title?: string | null;
  summary?: string | null;
  slug?: string | null;
  date?: string | null;
  author?: string | null;
  locale?: "zh" | "en";
  translationId?: string | null;
}

export interface PdfMetaInput {
  title?: string | null;
  summary?: string | null;
  slug?: string | null;
  date?: string | null;
  author?: string | null;
  locale?: "zh" | "en";
  translationId?: string | null;
}

export async function listPublished(page: number, locale: "zh" | "en" = "zh"): Promise<LibraryListResponse> {
  const requested = Math.min(1000, Math.max(1, Math.floor(page) || 1));
  const [count] = await sql<{ n: number }[]>`SELECT count(*)::int AS n FROM library_articles WHERE status = 'published' AND locale = ${locale}`;
  const total = count?.n ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / LIBRARY_PAGE_SIZE));
  const rows = await sql<{ slug: string; kind: LibraryKind; title: string; summary: string; author: string | null; published_at: Date; cover: string | null; health_status: DossierHealthStatus; locale: "zh" | "en"; translation_slug: string | null }[]>`
    SELECT a.slug, a.kind, a.title, a.summary, a.author, a.published_at, a.health_status, a.locale,
           COALESCE(trans.slug, rev.slug) AS translation_slug, img.original_name AS cover
    FROM library_articles a
    LEFT JOIN library_articles trans ON trans.id = a.translation_id AND trans.status = 'published'
    LEFT JOIN library_articles rev ON rev.translation_id = a.id AND rev.status = 'published'
    LEFT JOIN LATERAL (
      SELECT original_name
      FROM library_images
      WHERE article_id = a.id
      ORDER BY created_at, original_name
      LIMIT 1
    ) img ON true
    WHERE a.status = 'published' AND a.locale = ${locale}
    ORDER BY a.published_at DESC, a.id DESC
    LIMIT ${LIBRARY_PAGE_SIZE} OFFSET ${(requested - 1) * LIBRARY_PAGE_SIZE}`;
  return {
    page: requested,
    pageCount,
    total,
    items: rows.map((row) => ({
      slug: row.slug,
      kind: row.kind,
      title: row.title,
      summary: row.summary,
      author: row.author,
      publishedAt: new Date(row.published_at).toISOString(),
      cover: row.cover,
      healthStatus: row.health_status || "active",
      locale: row.locale,
      translationSlug: row.translation_slug ?? null,
    })),
  };
}

export async function readPublished(slug: string): Promise<LibraryArticle | null> {
  if (checkSlug(slug)) return null;
  const row = await findBySlug(slug);
  if (!row || row.status !== "published") return null;
  const [events, probes, forwardPeer, reversePeer] = await Promise.all([
    listTimelineEvents(row.id),
    listProbesByArticle(row.id, "answered"),
    row.translation_id ? findById(row.translation_id) : Promise.resolve(null),
    !row.translation_id
      ? sql<ArticleRow[]>`SELECT ${ARTICLE_COLUMNS} FROM library_articles WHERE translation_id = ${row.id} AND status = 'published' LIMIT 1`.then((r) => r[0] ?? null)
      : Promise.resolve(null),
  ]);
  const article = toPublic(row);
  article.timelineEvents = events;
  article.probeTickets = probes;
  const peerRow = forwardPeer ?? reversePeer;
  if (peerRow && peerRow.status === "published") {
    article.translation = {
      id: peerRow.id,
      slug: peerRow.slug,
      title: peerRow.title,
      locale: peerRow.locale,
      status: peerRow.status,
    };
  }
  return article;
}

export async function publishedPdf(slug: string): Promise<{ file: string; name: string; sha256: string } | null> {
  const row = await publishedKind(slug, "pdf");
  if (!row?.pdf_original_name) return null;
  return { file: pdfFile(row.id), name: row.pdf_original_name, sha256: row.content_sha };
}

export async function publishedImage(slug: string, name: string): Promise<{ file: string; contentType: string; sha256: string } | null> {
  const row = await publishedKind(slug, "markdown");
  if (!row) return null;
  return imageOnDisk(row.id, name);
}

export async function librarySitemap(): Promise<Array<{ loc: string; lastmod: Date | null }>> {
  const rows = await sql<{ slug: string; locale: "zh" | "en"; updated_at: Date }[]>`
    SELECT slug, locale, updated_at FROM library_articles WHERE status = 'published' ORDER BY published_at DESC`;
  let latestZh: Date | null = null;
  let latestEn: Date | null = null;
  for (const row of rows) {
    if (row.locale === "en") {
      if (!latestEn || row.updated_at > latestEn) latestEn = row.updated_at;
    } else {
      if (!latestZh || row.updated_at > latestZh) latestZh = row.updated_at;
    }
  }
  return [
    { loc: "/library", lastmod: latestZh },
    { loc: "/en/library", lastmod: latestEn },
    ...rows.map((row) => ({
      loc: row.locale === "en" ? `/en/library/${row.slug}` : `/library/${row.slug}`,
      lastmod: row.updated_at,
    })),
  ];
}

export async function listAdmin(status: LibraryStatus | null, locale?: "zh" | "en" | null): Promise<LibraryAdminRow[]> {
  const rows = await sql<(ArticleRow & { translation_title: string | null; translation_slug: string | null; translation_locale: "zh" | "en" | null; translation_status: LibraryStatus | null })[]>`
    SELECT a.id, a.slug, a.kind, a.status, a.title, a.summary, a.author, a.published_at, a.display_on::text AS display_on, a.updated_at, a.health_status, a.sentinel_repo_url, a.sentinel_last_checked_at, a.locale,
           COALESCE(a.translation_id, rev.id) AS translation_id,
           COALESCE(trans.title, rev.title) AS translation_title,
           COALESCE(trans.slug, rev.slug) AS translation_slug,
           COALESCE(trans.locale, rev.locale) AS translation_locale,
           COALESCE(trans.status, rev.status) AS translation_status
    FROM library_articles a
    LEFT JOIN library_articles trans ON trans.id = a.translation_id
    LEFT JOIN library_articles rev ON rev.translation_id = a.id
    WHERE (${status}::text IS NULL OR a.status = ${status})
      AND (${locale ?? null}::text IS NULL OR a.locale = ${locale ?? null})
    ORDER BY a.updated_at DESC, a.id DESC
    LIMIT 500`;
  return rows.map((r) => ({
    ...toAdminRow(r),
    locale: r.locale,
    translationId: r.translation_id ?? null,
    translationTitle: r.translation_title ?? null,
    translationSlug: r.translation_slug ?? null,
    translationLocale: r.translation_locale ?? null,
    translationStatus: r.translation_status ?? null,
  }));
}

export async function adminDetail(id: string): Promise<LibraryAdminDetail | null> {
  const row = await findById(id);
  if (!row) return null;
  const detail = await toDetail(row);
  let peer = row.translation_id ? await findById(row.translation_id) : null;
  if (!peer) {
    const rev = await sql<ArticleRow[]>`SELECT ${ARTICLE_COLUMNS} FROM library_articles WHERE translation_id = ${row.id} LIMIT 1`;
    peer = rev[0] ?? null;
  }
  if (peer) {
    detail.translation = {
      id: peer.id,
      slug: peer.slug,
      title: peer.title,
      locale: peer.locale,
      status: peer.status,
    };
    detail.translationId = peer.id;
    detail.translationTitle = peer.title;
    detail.translationSlug = peer.slug;
    detail.translationLocale = peer.locale;
    detail.translationStatus = peer.status;
  }
  return detail;
}

export async function previewMarkdown(input: MarkdownInput): Promise<LibraryPreview | null> {
  const current = input.articleId ? await findById(input.articleId) : null;
  if (input.articleId && !current) return null;
  if (current && current.kind !== "markdown") throw bad("PDF 不能预览正文。");
  const parsed = parseMarkdown(input.markdown ?? "", input);
  const known = current ? await knownImages(sql, current.id) : new Map<string, KnownImage>();
  const rendered = renderLibraryMarkdown(parsed.body, parsed.slug ?? current?.slug ?? "preview", known);
  const existing = parsed.slug ? await findBySlug(parsed.slug) : null;
  return {
    title: parsed.title,
    summary: parsed.summary,
    slug: parsed.slug,
    slugError: parsed.slugError,
    date: parsed.date,
    dateError: parsed.dateError,
    author: parsed.author,
    html: rendered.html,
    outline: rendered.outline,
    missingImages: rendered.missingImages,
    externalImages: rendered.externalImages,
    existing: existing ? { id: existing.id, title: existing.title, kind: existing.kind, status: existing.status } : null,
  };
}

/** New draft, or replace the piece that already uses this slug. Status is kept on replace. */
export async function saveMarkdown(input: MarkdownInput, actor: string): Promise<LibraryAdminDetail> {
  const parsed = ready(parseMarkdown(input.markdown, input));
  const existing = await findBySlug(parsed.slug);
  if (existing && existing.kind !== "markdown") throw conflict("这篇文章是 PDF，不能改成 Markdown。");
  const known = existing ? await knownImages(sql, existing.id) : new Map<string, KnownImage>();
  const rendered = renderedOrThrow(parsed, known, !existing || existing.status !== "published");
  const digest = sha256(parsed.markdown);
  const locale = input.locale ?? (existing ? existing.locale : "zh");
  const translationId = input.translationId !== undefined ? (input.translationId?.trim() || null) : (existing ? existing.translation_id : null);
  if (!existing) {
    const id = newArticleId();
    await insertMarkdown(id, parsed, rendered, digest, actor, locale, translationId);
    await audit(actor, "library.create", subject(id), null, null, snap(id, parsed.slug, "markdown", "draft", parsed.title, digest));
    return mustDetail(id);
  }
  await updateMarkdownRow(existing, parsed, rendered, digest, locale, translationId);
  await audit(actor, "library.replace", subject(existing.id), null, snapRow(existing), snap(existing.id, parsed.slug, "markdown", existing.status, parsed.title, digest));
  return mustDetail(existing.id);
}

export async function updateMarkdown(id: string, input: MarkdownInput, actor: string): Promise<LibraryAdminDetail | null> {
  const row = await findById(id);
  if (!row) return null;
  if (row.kind !== "markdown") throw bad("这篇文章是 PDF，不能改成 Markdown。");
  const parsed = ready(parseMarkdown(input.markdown, input));
  assertSlugChange(row, parsed.slug);
  const known = await knownImages(sql, id);
  const rendered = renderedOrThrow(parsed, known, row.status !== "published");
  const digest = sha256(parsed.markdown);
  try {
    const translationId = input.translationId !== undefined ? (input.translationId?.trim() || null) : row.translation_id;
    await updateMarkdownRow(row, parsed, rendered, digest, input.locale, translationId);
  } catch (error) {
    if (isUniqueViolation(error)) throw conflict("这个地址已经有一篇文章。");
    throw error;
  }
  await audit(actor, "library.update", subject(id), null, snapRow(row), snap(id, parsed.slug, "markdown", row.status, parsed.title, digest));
  return mustDetail(id);
}

export async function savePdf(input: PdfInput, actor: string): Promise<LibraryAdminDetail> {
  assertPdf(input.bytes);
  const filename = originalFileName(input.filename);
  const meta = pdfMeta(input);
  const existing = await findBySlug(meta.slug);
  if (existing && existing.kind !== "pdf") throw conflict("这篇文章是 Markdown，不能改成 PDF。");
  if (input.translationId === undefined && existing) {
    meta.translationId = existing.translation_id;
  }
  if (input.locale === undefined && existing) {
    meta.locale = existing.locale;
  }
  const id = existing?.id ?? newArticleId();
  const digest = sha256(input.bytes);
  await writePdf(id, input.bytes);
  if (!existing) {
    await insertPdf(id, meta, filename, input.bytes.length, digest, actor);
    await audit(actor, "library.create", subject(id), null, null, snap(id, meta.slug, "pdf", "draft", meta.title, digest));
    return mustDetail(id);
  }
  await updatePdfRow(existing, meta, { name: filename, bytes: input.bytes.length, sha: digest });
  await audit(actor, "library.replace", subject(existing.id), null, snapRow(existing), snap(existing.id, meta.slug, "pdf", existing.status, meta.title, digest));
  return mustDetail(existing.id);
}

export async function updatePdf(id: string, input: PdfMetaInput, actor: string): Promise<LibraryAdminDetail | null> {
  const row = await findById(id);
  if (!row) return null;
  if (row.kind !== "pdf") throw bad("这篇文章是 Markdown，不能改成 PDF。");
  const meta = pdfMeta(input);
  assertSlugChange(row, meta.slug);
  try {
    await updatePdfRow(row, meta, null);
  } catch (error) {
    if (isUniqueViolation(error)) throw conflict("这个地址已经有一篇文章。");
    throw error;
  }
  await audit(actor, "library.update", subject(id), null, snapRow(row), snap(id, meta.slug, "pdf", row.status, meta.title, row.content_sha));
  return mustDetail(id);
}

export async function publishArticle(id: string, actor: string): Promise<LibraryAdminDetail | null> {
  const row = await findById(id);
  if (!row) return null;
  const when = row.display_on ? beijingMidnight(row.display_on) : (row.published_at ?? new Date());
  if (row.kind === "markdown") {
    const parsed = ready(parseMarkdown(row.markdown ?? "", { title: row.title, summary: row.summary, slug: row.slug, date: row.display_on, author: row.author }));
    const rendered = renderedOrThrow(parsed, await knownImages(sql, id), false);
    await sql`
      UPDATE library_articles
      SET status = 'published', html = ${rendered.html}, outline = ${sql.json(rendered.outline as never)}, published_at = ${when}, updated_at = now()
      WHERE id = ${id}`;
  } else {
    if (!row.pdf_bytes) throw bad("请先上传 PDF。");
    await stat(pdfFile(id)).catch(() => {
      throw bad("PDF 文件不见了，请重新上传。");
    });
    await sql`UPDATE library_articles SET status = 'published', published_at = ${when}, updated_at = now() WHERE id = ${id}`;
  }
  await audit(actor, "library.publish", subject(id), null, snapRow(row), { ...snapRow(row), status: "published" });
  return mustDetail(id);
}

export async function withdrawArticle(id: string, actor: string): Promise<LibraryAdminDetail | null> {
  const row = await findById(id);
  if (!row) return null;
  if (row.status !== "published") throw bad("只有已发布的文章可以撤回。");
  await sql`UPDATE library_articles SET status = 'withdrawn', updated_at = now() WHERE id = ${id}`;
  await audit(actor, "library.withdraw", subject(id), null, snapRow(row), { ...snapRow(row), status: "withdrawn" });
  return mustDetail(id);
}

export async function deleteDraft(id: string, actor: string): Promise<boolean> {
  const removed = await sql.begin(async (tx) => {
    const [row] = await tx<ArticleRow[]>`SELECT ${ARTICLE_COLUMNS} FROM library_articles WHERE id = ${id} FOR UPDATE`;
    if (!row) return null;
    if (row.status !== "draft") throw bad("只有草稿可以删除。");
    await removeArticleDir(id);
    await tx`DELETE FROM library_articles WHERE id = ${id}`;
    return row;
  });
  if (!removed) return false;
  await audit(actor, "library.delete", subject(id), null, snapRow(removed), null);
  return true;
}

export async function linkTranslations(articleId: string, peerId: string | null, actor: string): Promise<LibraryAdminDetail> {
  const row = await findById(articleId);
  if (!row) throw bad("文章不存在。");

  if (!peerId) {
    const oldPeerId = row.translation_id;
    await sql`UPDATE library_articles SET translation_id = NULL, updated_at = now() WHERE id = ${articleId}`;
    if (oldPeerId) {
      await sql`UPDATE library_articles SET translation_id = NULL, updated_at = now() WHERE id = ${oldPeerId} AND translation_id = ${articleId}`;
    }
    await audit(actor, "library.unlink_translation", subject(articleId), null, { peerId: oldPeerId }, null);
    return mustDetail(articleId);
  }

  const peer = await findById(peerId);
  if (!peer) throw bad("关联的目标文章不存在。");
  if (peer.id === row.id) throw bad("不能关联文章自身。");
  if (peer.locale === row.locale) throw bad("只能关联另一种语言版本的文章。");

  await sql`UPDATE library_articles SET translation_id = ${peer.id}, updated_at = now() WHERE id = ${row.id}`;
  await sql`UPDATE library_articles SET translation_id = ${row.id}, updated_at = now() WHERE id = ${peer.id}`;

  await audit(actor, "library.link_translation", subject(articleId), null, null, { peerId: peer.id });
  return mustDetail(articleId);
}

export async function createPeerTranslation(sourceId: string, actor: string): Promise<LibraryAdminDetail> {
  const source = await findById(sourceId);
  if (!source) throw bad("源文章不存在。");
  if (source.translation_id) {
    const existingPeer = await findById(source.translation_id);
    if (existingPeer) {
      return mustDetail(existingPeer.id);
    }
  }

  const targetLocale: "zh" | "en" = source.locale === "zh" ? "en" : "zh";
  const targetSlug = `${source.slug}-${targetLocale}`;
  const targetTitle = targetLocale === "en" ? `[EN] ${source.title}` : `[中文] ${source.title}`;
  const newId = newArticleId();

  if (source.kind === "markdown") {
    const initialMarkdown = `---
title: ${targetTitle}
summary: ${source.summary || ""}
slug: ${targetSlug}
author: ${source.author || ""}
---

# ${targetTitle}

> Original article in ${source.locale.toUpperCase()}: ${source.title}

<!-- Please translate the content here -->
`;
    const parsed = ready(parseMarkdown(initialMarkdown, { title: targetTitle, summary: source.summary, slug: targetSlug, author: source.author }));
    const rendered = renderLibraryMarkdown(parsed.body, parsed.slug, new Map());
    const digest = sha256(initialMarkdown);

    await insertMarkdown(newId, parsed, rendered, digest, actor, targetLocale, source.id);
  } else {
    await sql`
      INSERT INTO library_articles (
        id, slug, kind, status, title, summary, author, markdown, html, outline,
        published_at, display_on, content_sha, pdf_original_name, pdf_bytes, created_by,
        locale, translation_id
      ) VALUES (
        ${newId}, ${targetSlug}, 'pdf', 'draft', ${targetTitle}, ${source.summary}, ${source.author},
        ${null}, ${null}, ${sql.json([])},
        ${null}, ${source.display_on}, ${sha256(newId)}, ${null}, ${null}, ${actor},
        ${targetLocale}, ${source.id}
      )`;
  }

  await sql`UPDATE library_articles SET translation_id = ${newId}, updated_at = now() WHERE id = ${source.id}`;
  await audit(actor, "library.create_peer_translation", subject(newId), null, null, { sourceId: source.id, targetLocale });
  return mustDetail(newId);
}

export async function addImage(id: string, filename: string, bytes: Buffer, actor: string): Promise<LibraryImage | null> {
  const name = originalFileName(filename);
  const prepared = await prepareLibraryImage(bytes);
  const saved = await sql.begin(async (tx) => {
    const [row] = await tx<{ kind: LibraryKind }[]>`SELECT kind FROM library_articles WHERE id = ${id} FOR UPDATE`;
    if (!row) return null;
    if (row.kind !== "markdown") throw bad("PDF 没有配图。");
    const [count] = await tx<{ n: number }[]>`
      SELECT count(*)::int AS n FROM library_images WHERE article_id = ${id} AND original_name <> ${name}`;
    if ((count?.n ?? 0) >= IMAGE_MAX_COUNT) throw bad("一篇文章最多 30 张配图。");
    const [previous] = await tx<{ stored_name: string }[]>`
      SELECT stored_name FROM library_images WHERE article_id = ${id} AND original_name = ${name}`;
    await writeImage(id, prepared.storedName, prepared.bytes);
    const [image] = await tx<ImageRow[]>`
      INSERT INTO library_images (article_id, original_name, stored_name, content_type, bytes, width, height, sha256)
      VALUES (${id}, ${name}, ${prepared.storedName}, ${prepared.contentType}, ${prepared.bytes.length}, ${prepared.width}, ${prepared.height}, ${prepared.sha256})
      ON CONFLICT (article_id, original_name) DO UPDATE
        SET stored_name = EXCLUDED.stored_name, content_type = EXCLUDED.content_type, bytes = EXCLUDED.bytes,
            width = EXCLUDED.width, height = EXCLUDED.height, sha256 = EXCLUDED.sha256
      RETURNING original_name, content_type, bytes, width, height, sha256, created_at, stored_name`;
    if (previous && previous.stored_name !== prepared.storedName) await dropStoredIfUnused(tx, id, previous.stored_name);
    return image!;
  });
  if (!saved) return null;
  await audit(actor, "library.image.upload", subject(id), null, null, { originalName: name, sha256: prepared.sha256 });
  return toImage(saved);
}

export async function deleteImage(id: string, name: string, actor: string): Promise<boolean> {
  let safe: string;
  try {
    safe = originalFileName(name);
  } catch {
    return false;
  }
  const removed = await sql.begin(async (tx) => {
    const [row] = await tx<{ markdown: string | null }[]>`SELECT markdown FROM library_articles WHERE id = ${id} FOR UPDATE`;
    if (!row) return null;
    if (referencedImages(row.markdown ?? "").local.includes(safe)) throw bad("正文还在引用这张配图，请先改掉再删除。");
    const [image] = await tx<{ stored_name: string }[]>`
      DELETE FROM library_images WHERE article_id = ${id} AND original_name = ${safe} RETURNING stored_name`;
    if (!image) return false;
    await dropStoredIfUnused(tx, id, image.stored_name);
    return true;
  });
  if (!removed) return false;
  await audit(actor, "library.image.delete", subject(id), null, { originalName: safe }, null);
  return true;
}

export async function adminPdf(id: string): Promise<{ file: string; name: string; sha256: string } | null> {
  const row = await findById(id);
  if (!row || row.kind !== "pdf" || !row.pdf_original_name) return null;
  return { file: pdfFile(id), name: row.pdf_original_name, sha256: row.content_sha };
}

export async function adminImage(id: string, name: string): Promise<{ file: string; contentType: string; sha256: string } | null> {
  const row = await findById(id);
  if (!row || row.kind !== "markdown") return null;
  return imageOnDisk(id, name);
}

export async function markdownSource(id: string): Promise<{ filename: string; markdown: string } | null> {
  const row = await findById(id);
  if (!row || row.kind !== "markdown" || row.markdown == null) return null;
  return { filename: `${row.slug}.md`, markdown: row.markdown };
}

/** Test helper: the directory of one piece, so a draft delete can be checked on disk. */
export function libraryArticleDir(id: string): string {
  return articleDir(id);
}

function ready(parsed: ParsedMarkdown): ParsedMarkdown & { slug: string } {
  if (!parsed.title.trim()) throw bad("缺少标题。请在文首写 title，或写一个一级标题。");
  if (parsed.dateError) throw bad(parsed.dateError);
  if (parsed.slugError || !parsed.slug) throw bad(parsed.slugError ?? "请填写地址（slug）。");
  return parsed as ParsedMarkdown & { slug: string };
}

function renderedOrThrow(parsed: ParsedMarkdown & { slug: string }, known: ReadonlyMap<string, KnownImage>, allowMissing: boolean) {
  const rendered = renderLibraryMarkdown(parsed.body, parsed.slug, known);
  // A draft may mention pictures that are uploaded with the same save. Publishing, and editing a live piece, may not.
  if (!allowMissing && rendered.missingImages.length) throw bad(`正文引用了还没上传的配图：${rendered.missingImages.join("、")}`);
  if (rendered.externalImages.length) throw bad(`不能使用外链图片：${rendered.externalImages.join("、")}`);
  return rendered;
}

function pdfMeta(input: PdfMetaInput) {
  const title = input.title?.trim() ?? "";
  if (!title) throw bad("请填写标题。");
  const slug = input.slug?.trim() ?? "";
  const slugError = checkSlug(slug);
  if (slugError) throw bad(slugError);
  const date = input.date?.trim() ?? "";
  if (date && !isValidDate(date)) throw bad("日期要写成 YYYY-MM-DD。");
  const locale: "zh" | "en" = input.locale === "en" ? "en" : "zh";
  const translationId = input.translationId?.trim() || null;
  return { title, summary: input.summary?.trim() ?? "", slug, date: date || null, author: input.author?.trim() || null, locale, translationId };
}

function assertSlugChange(row: ArticleRow, slug: string) {
  if (slug === row.slug) return;
  if (row.status !== "draft") throw conflict("发布之后不能修改地址。");
}

/** A published or withdrawn piece keeps its reader time until the editor sends a new day. */
function readerInstant(row: ArticleRow, date: string | null): Date | null {
  if (row.status === "draft") return null;
  if (date) return beijingMidnight(date);
  return row.published_at;
}

async function insertMarkdown(
  id: string,
  parsed: ParsedMarkdown & { slug: string },
  rendered: { html: string; outline: LibraryOutlineItem[] },
  digest: string,
  actor: string,
  locale: "zh" | "en" = "zh",
  translationId: string | null = null,
) {
  try {
    await sql`
      INSERT INTO library_articles (
        id, slug, kind, status, title, summary, author, markdown, html, outline,
        published_at, display_on, content_sha, pdf_original_name, pdf_bytes, created_by,
        sentinel_repo_url, locale, translation_id
      ) VALUES (
        ${id}, ${parsed.slug}, 'markdown', 'draft', ${parsed.title}, ${parsed.summary}, ${parsed.author},
        ${parsed.markdown}, ${rendered.html}, ${sql.json(rendered.outline as never)},
        ${null}, ${parsed.date}, ${digest}, ${null}, ${null}, ${actor},
        ${parsed.repo ?? null}, ${locale}, ${translationId}
      )`;
    if (translationId) {
      await sql`
        UPDATE library_articles
        SET translation_id = ${id}
        WHERE id = ${translationId} AND translation_id IS NULL`;
    }
  } catch (error) {
    if (isUniqueViolation(error)) throw conflict("这个地址已经有一篇文章。");
    throw error;
  }
}

async function updateMarkdownRow(
  row: ArticleRow,
  parsed: ParsedMarkdown & { slug: string },
  rendered: { html: string; outline: LibraryOutlineItem[] },
  digest: string,
  locale?: "zh" | "en",
  translationId?: string | null,
) {
  const targetLocale = locale ?? row.locale ?? "zh";
  const targetTranslationId = translationId !== undefined ? translationId : row.translation_id;
  await sql`
    UPDATE library_articles SET
      slug = ${parsed.slug}, title = ${parsed.title}, summary = ${parsed.summary}, author = ${parsed.author},
      markdown = ${parsed.markdown}, html = ${rendered.html}, outline = ${sql.json(rendered.outline as never)},
      display_on = ${parsed.date}, published_at = ${readerInstant(row, parsed.date)}, content_sha = ${digest},
      sentinel_repo_url = COALESCE(${parsed.repo ?? null}, sentinel_repo_url),
      locale = ${targetLocale},
      translation_id = ${targetTranslationId},
      updated_at = now()
    WHERE id = ${row.id}`;
  if (targetTranslationId) {
    await sql`
      UPDATE library_articles
      SET translation_id = ${row.id}
      WHERE id = ${targetTranslationId} AND translation_id IS NULL`;
  }
}

async function insertPdf(
  id: string,
  meta: ReturnType<typeof pdfMeta>,
  filename: string,
  bytes: number,
  digest: string,
  actor: string,
) {
  try {
    await sql`
      INSERT INTO library_articles (
        id, slug, kind, status, title, summary, author, markdown, html, outline,
        published_at, display_on, content_sha, pdf_original_name, pdf_bytes, created_by,
        locale, translation_id
      ) VALUES (
        ${id}, ${meta.slug}, 'pdf', 'draft', ${meta.title}, ${meta.summary}, ${meta.author},
        ${null}, ${null}, ${sql.json([])},
        ${null}, ${meta.date}, ${digest}, ${filename}, ${bytes}, ${actor},
        ${meta.locale}, ${meta.translationId}
      )`;
    if (meta.translationId) {
      await sql`
        UPDATE library_articles
        SET translation_id = ${id}
        WHERE id = ${meta.translationId} AND translation_id IS NULL`;
    }
  } catch (error) {
    if (isUniqueViolation(error)) throw conflict("这个地址已经有一篇文章。");
    throw error;
  }
}

async function updatePdfRow(
  row: ArticleRow,
  meta: ReturnType<typeof pdfMeta>,
  file: { name: string; bytes: number; sha: string } | null,
) {
  await sql`
    UPDATE library_articles SET
      slug = ${meta.slug}, title = ${meta.title}, summary = ${meta.summary}, author = ${meta.author},
      display_on = ${meta.date}, published_at = ${readerInstant(row, meta.date)},
      content_sha = ${file?.sha ?? row.content_sha},
      pdf_original_name = ${file?.name ?? row.pdf_original_name},
      pdf_bytes = ${file?.bytes ?? row.pdf_bytes},
      locale = ${meta.locale},
      translation_id = ${meta.translationId},
      updated_at = now()
    WHERE id = ${row.id}`;
  if (meta.translationId) {
    await sql`
      UPDATE library_articles
      SET translation_id = ${row.id}
      WHERE id = ${meta.translationId} AND translation_id IS NULL`;
  }
}

async function knownImages(db: Db, id: string): Promise<Map<string, KnownImage>> {
  const rows = await db<{ original_name: string; width: number; height: number }[]>`
    SELECT original_name, width, height FROM library_images WHERE article_id = ${id}`;
  return new Map(rows.map((row) => [row.original_name, { width: row.width, height: row.height }]));
}

async function dropStoredIfUnused(db: Db, id: string, storedName: string) {
  const [still] = await db<{ ok: number }[]>`SELECT 1 AS ok FROM library_images WHERE article_id = ${id} AND stored_name = ${storedName} LIMIT 1`;
  if (!still) await rm(imageFile(id, storedName), { force: true });
}

async function imageOnDisk(id: string, name: string): Promise<{ file: string; contentType: string; sha256: string } | null> {
  let safe: string;
  try {
    safe = originalFileName(name);
  } catch {
    return null;
  }
  const [image] = await sql<{ stored_name: string; content_type: string; sha256: string }[]>`
    SELECT stored_name, content_type, sha256 FROM library_images WHERE article_id = ${id} AND original_name = ${safe}`;
  if (!image) return null;
  return { file: imageFile(id, image.stored_name), contentType: image.content_type, sha256: image.sha256 };
}

async function publishedKind(slug: string, kind: LibraryKind): Promise<ArticleRow | null> {
  if (checkSlug(slug)) return null;
  const row = await findBySlug(slug);
  if (!row || row.status !== "published" || row.kind !== kind) return null;
  return row;
}

async function findBySlug(slug: string): Promise<ArticleRow | null> {
  const [row] = await sql<ArticleRow[]>`SELECT ${ARTICLE_COLUMNS} FROM library_articles WHERE slug = ${slug}`;
  return row ?? null;
}

async function findById(id: string): Promise<ArticleRow | null> {
  if (!/^[a-z][a-z0-9]{24}$/.test(id)) return null;
  const [row] = await sql<ArticleRow[]>`SELECT ${ARTICLE_COLUMNS} FROM library_articles WHERE id = ${id}`;
  return row ?? null;
}

async function mustDetail(id: string): Promise<LibraryAdminDetail> {
  const row = await findById(id);
  if (!row) throw new Error("library article disappeared");
  return toDetail(row);
}

function snap(id: string, slug: string, kind: LibraryKind, status: LibraryStatus, title: string, contentSha: string) {
  return { id, slug, kind, status, title, contentSha };
}

function snapRow(row: ArticleRow) {
  return snap(row.id, row.slug, row.kind, row.status, row.title, row.content_sha);
}

function subject(id: string) {
  return `library:${id}`;
}

function toPublic(row: ArticleRow): LibraryArticle {
  return {
    id: row.id,
    slug: row.slug,
    kind: row.kind,
    title: row.title,
    summary: row.summary,
    author: row.author,
    publishedAt: new Date(row.published_at ?? 0).toISOString(),
    html: row.kind === "markdown" ? row.html : null,
    outline: row.kind === "markdown" ? outlineOf(row.outline) : [],
    pdfOriginalName: row.pdf_original_name,
    pdfBytes: row.pdf_bytes,
    healthStatus: row.health_status || "active",
    sentinelRepoUrl: row.sentinel_repo_url,
    sentinelLastCheckedAt: row.sentinel_last_checked_at ? new Date(row.sentinel_last_checked_at).toISOString() : null,
    timelineEvents: [],
    probeTickets: [],
    locale: row.locale,
    translationId: row.translation_id,
  };
}

function toAdminRow(row: ArticleRow): LibraryAdminRow {
  return {
    id: row.id,
    slug: row.slug,
    kind: row.kind,
    status: row.status,
    title: row.title,
    summary: row.summary,
    author: row.author,
    publishedAt: row.published_at ? new Date(row.published_at).toISOString() : null,
    displayOn: row.display_on,
    healthStatus: row.health_status || "active",
    sentinelRepoUrl: row.sentinel_repo_url,
    sentinelLastCheckedAt: row.sentinel_last_checked_at ? new Date(row.sentinel_last_checked_at).toISOString() : null,
    updatedAt: new Date(row.updated_at).toISOString(),
    locale: row.locale,
    translationId: row.translation_id,
  };
}

async function toDetail(row: ArticleRow): Promise<LibraryAdminDetail> {
  const images = await sql<ImageRow[]>`
    SELECT original_name, content_type, bytes, width, height, sha256, created_at, stored_name
    FROM library_images WHERE article_id = ${row.id} ORDER BY created_at, original_name`;
  const events = await listTimelineEvents(row.id);
  return {
    ...toAdminRow(row),
    markdown: row.markdown,
    html: row.html,
    outline: outlineOf(row.outline),
    pdfOriginalName: row.pdf_original_name,
    pdfBytes: row.pdf_bytes,
    contentSha: row.content_sha,
    images: images.map(toImage),
    createdBy: row.created_by,
    createdAt: new Date(row.created_at).toISOString(),
    timelineEvents: events,
  };
}

function toImage(row: ImageRow): LibraryImage {
  return {
    originalName: row.original_name,
    contentType: row.content_type,
    bytes: row.bytes,
    width: row.width,
    height: row.height,
    sha256: row.sha256,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

function outlineOf(value: unknown): LibraryOutlineItem[] {
  const raw = typeof value === "string" ? JSON.parse(value) : value;
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item) => (item && typeof item.id === "string" && typeof item.text === "string" ? [{ id: item.id, text: item.text }] : []));
}

export async function listTimelineEvents(articleId: string): Promise<DossierTimelineEvent[]> {
  const rows = await sql<TimelineEventRow[]>`
    SELECT id, library_article_id, event_type, title, summary_zh, source_url, metadata, created_at
    FROM dossier_timeline_events
    WHERE library_article_id = ${articleId}
    ORDER BY created_at DESC
  `;
  return rows.map((r) => ({
    id: r.id,
    articleId: r.library_article_id,
    eventType: r.event_type,
    title: r.title,
    summaryZh: r.summary_zh,
    sourceUrl: r.source_url,
    metadata: typeof r.metadata === "string" ? JSON.parse(r.metadata) : (r.metadata as Record<string, unknown>),
    createdAt: new Date(r.created_at).toISOString(),
  }));
}

export async function recordTimelineEvent(input: {
  articleId: string;
  eventType: DossierEventType;
  title: string;
  summaryZh: string;
  sourceUrl?: string | null;
  metadata?: Record<string, unknown>;
}): Promise<DossierTimelineEvent> {
  const id = `dte_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const metadataJson = JSON.stringify(input.metadata || {});
  const [row] = await sql<TimelineEventRow[]>`
    INSERT INTO dossier_timeline_events (
      id, library_article_id, event_type, title, summary_zh, source_url, metadata
    ) VALUES (
      ${id}, ${input.articleId}, ${input.eventType}, ${input.title}, ${input.summaryZh}, ${input.sourceUrl ?? null}, ${metadataJson}::jsonb
    ) RETURNING id, library_article_id, event_type, title, summary_zh, source_url, metadata, created_at
  `;
  return {
    id: row.id,
    articleId: row.library_article_id,
    eventType: row.event_type,
    title: row.title,
    summaryZh: row.summary_zh,
    sourceUrl: row.source_url,
    metadata: typeof row.metadata === "string" ? JSON.parse(row.metadata) : (row.metadata as Record<string, unknown>),
    createdAt: new Date(row.created_at).toISOString(),
  };
}

export async function updateArticleHealth(
  articleId: string,
  healthStatus: DossierHealthStatus,
  sentinelRepoUrl?: string | null
): Promise<void> {
  await sql`
    UPDATE library_articles
    SET 
      health_status = ${healthStatus},
      sentinel_repo_url = COALESCE(${sentinelRepoUrl ?? null}, sentinel_repo_url),
      sentinel_last_checked_at = now(),
      updated_at = now()
    WHERE id = ${articleId}
  `;
}

export async function listSentinelMonitoredArticles(): Promise<Array<{
  id: string;
  slug: string;
  title: string;
  healthStatus: DossierHealthStatus;
  sentinelRepoUrl: string;
  sentinelLastCheckedAt: Date | null;
}>> {
  const rows = await sql<Array<{
    id: string;
    slug: string;
    title: string;
    health_status: DossierHealthStatus;
    sentinel_repo_url: string;
    sentinel_last_checked_at: Date | null;
  }>>`
    SELECT id, slug, title, health_status, sentinel_repo_url, sentinel_last_checked_at
    FROM library_articles
    WHERE status = 'published' AND sentinel_repo_url IS NOT NULL AND sentinel_repo_url <> ''
    ORDER BY sentinel_last_checked_at ASC NULLS FIRST
  `;
  return rows.map((r) => ({
    id: r.id,
    slug: r.slug,
    title: r.title,
    healthStatus: r.health_status,
    sentinelRepoUrl: r.sentinel_repo_url,
    sentinelLastCheckedAt: r.sentinel_last_checked_at,
  }));
}
