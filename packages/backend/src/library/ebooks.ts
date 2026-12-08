import { sql } from "../db.ts";
import type {
  EBookChapter,
  EBookChapterSummary,
  EBookManifest,
  EBookVolume,
  ReadingProgressRecord,
} from "@aihot/contracts/library";
import { renderLibraryMarkdown } from "./render.ts";
import { randomUUID } from "node:crypto";

interface DbChapterRow {
  id: string;
  book_id: string;
  volume_title: string;
  chapter_index: number;
  title: string;
  summary: string | null;
  markdown: string;
  html: string;
  estimated_read_min: number;
  created_at: Date;
  updated_at: Date;
}

function mapChapter(row: DbChapterRow): EBookChapter {
  return {
    id: row.id,
    bookId: row.book_id,
    volumeTitle: row.volume_title,
    chapterIndex: row.chapter_index,
    title: row.title,
    summary: row.summary,
    markdown: row.markdown,
    html: row.html,
    estimatedReadMin: row.estimated_read_min,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

export async function listBookChapters(bookId: string): Promise<EBookChapter[]> {
  const rows = await sql<DbChapterRow[]>`
    SELECT * FROM ebook_chapters
    WHERE book_id = ${bookId}
    ORDER BY chapter_index ASC, created_at ASC
  `;
  return rows.map(mapChapter);
}

export async function getChapterById(chapterId: string): Promise<EBookChapter | null> {
  const rows = await sql<DbChapterRow[]>`
    SELECT * FROM ebook_chapters
    WHERE id = ${chapterId}
    LIMIT 1
  `;
  if (!rows[0]) return null;
  return mapChapter(rows[0]);
}

export async function getBookManifest(
  bookId: string,
  bookTitle: string,
  bookSlug: string,
  bookSummary?: string
): Promise<EBookManifest> {
  const chapters = await listBookChapters(bookId);

  const volumesMap = new Map<string, EBookChapterSummary[]>();
  let totalEstimatedReadMin = 0;

  for (const ch of chapters) {
    const volName = ch.volumeTitle || "正文";
    if (!volumesMap.has(volName)) {
      volumesMap.set(volName, []);
    }
    volumesMap.get(volName)!.push({
      id: ch.id,
      bookId: ch.bookId,
      volumeTitle: ch.volumeTitle,
      chapterIndex: ch.chapterIndex,
      title: ch.title,
      summary: ch.summary,
      estimatedReadMin: ch.estimatedReadMin,
    });
    totalEstimatedReadMin += ch.estimatedReadMin;
  }

  const volumes: EBookVolume[] = Array.from(volumesMap.entries()).map(([volumeTitle, chList]) => ({
    volumeTitle,
    chapters: chList,
  }));

  return {
    bookId,
    bookTitle,
    bookSummary,
    bookSlug,
    volumes,
    totalChapters: chapters.length,
    totalEstimatedReadMin,
  };
}

export async function upsertBookChapter(input: {
  id?: string;
  bookId: string;
  volumeTitle?: string;
  chapterIndex?: number;
  title: string;
  summary?: string | null;
  markdown: string;
  estimatedReadMin?: number;
}): Promise<EBookChapter> {
  const chapterIndex = input.chapterIndex ?? 1;
  let id = input.id;
  if (!id) {
    const existing = await sql<DbChapterRow[]>`
      SELECT id FROM ebook_chapters
      WHERE book_id = ${input.bookId} AND chapter_index = ${chapterIndex}
      LIMIT 1
    `;
    id = existing[0]?.id ?? `ch_${randomUUID().replace(/-/g, "").slice(0, 16)}`;
  }
  const volumeTitle = input.volumeTitle?.trim() || "正文";
  const title = input.title.trim();
  const summary = input.summary?.trim() || null;
  const markdown = input.markdown;
  
  // Render markdown to HTML using Quantara engine
  const rendered = renderLibraryMarkdown(markdown, input.bookId, new Map());
  const html = rendered.html;

  const estimatedReadMin =
    input.estimatedReadMin ?? Math.max(1, Math.ceil(markdown.length / 450));

  const rows = await sql<DbChapterRow[]>`
    INSERT INTO ebook_chapters (
      id, book_id, volume_title, chapter_index, title, summary, markdown, html, estimated_read_min, updated_at
    ) VALUES (
      ${id}, ${input.bookId}, ${volumeTitle}, ${chapterIndex}, ${title}, ${summary}, ${markdown}, ${html}, ${estimatedReadMin}, now()
    )
    ON CONFLICT (id) DO UPDATE SET
      volume_title = EXCLUDED.volume_title,
      chapter_index = EXCLUDED.chapter_index,
      title = EXCLUDED.title,
      summary = EXCLUDED.summary,
      markdown = EXCLUDED.markdown,
      html = EXCLUDED.html,
      estimated_read_min = EXCLUDED.estimated_read_min,
      updated_at = now()
    RETURNING *
  `;

  return mapChapter(rows[0]!);
}

export async function saveReadingProgress(
  memberId: string,
  bookId: string,
  chapterId: string,
  scrollPercentage: number
): Promise<void> {
  const id = `prog_${randomUUID().replace(/-/g, "").slice(0, 16)}`;
  await sql`
    INSERT INTO ebook_reading_progress (id, member_id, book_id, chapter_id, scroll_percentage, updated_at)
    VALUES (${id}, ${memberId}, ${bookId}, ${chapterId}, ${scrollPercentage}, now())
    ON CONFLICT (member_id, book_id) DO UPDATE SET
      chapter_id = EXCLUDED.chapter_id,
      scroll_percentage = EXCLUDED.scroll_percentage,
      updated_at = now()
  `;
}

export async function getReadingProgress(
  memberId: string,
  bookId: string
): Promise<ReadingProgressRecord | null> {
  const rows = await sql<{ chapter_id: string; scroll_percentage: string; updated_at: Date }[]>`
    SELECT chapter_id, scroll_percentage, updated_at
    FROM ebook_reading_progress
    WHERE member_id = ${memberId} AND book_id = ${bookId}
    LIMIT 1
  `;
  if (!rows[0]) return null;
  return {
    chapterId: rows[0].chapter_id,
    scrollPercentage: parseFloat(rows[0].scroll_percentage),
    updatedAt: rows[0].updated_at.toISOString(),
  };
}
