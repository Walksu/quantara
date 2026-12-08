// Which library form value wins when an upload is parsed. The server still parses the text.
// A field the editor has typed in keeps that text. An untouched field takes the parsed one.

export const LIBRARY_AUTHOR_DEFAULT = "Nadia";

/** Same ceiling as MARKDOWN_MAX_BYTES in packages/backend/src/library/parse.ts. */
export const MARKDOWN_MAX_BYTES = 5 * 1024 * 1024;

/** Same ceiling as IMAGE_MAX_BYTES in packages/backend/src/library/files.ts. */
export const IMAGE_MAX_BYTES = 8 * 1024 * 1024;

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const BEIJING_OFFSET_MS = 8 * 3600 * 1000;

/** Beijing YYYYMMDDHHmm. 2026-10-04 19:40 → 202610041940. Same clock as contracts/time.ts. */
export function uploadSlug(instant: Date | number): string {
  const shifted = new Date(new Date(instant).getTime() + BEIJING_OFFSET_MS).toISOString();
  return `${shifted.slice(0, 4)}${shifted.slice(5, 7)}${shifted.slice(8, 10)}${shifted.slice(11, 13)}${shifted.slice(14, 16)}`;
}

export interface UploadMeta {
  title: string;
  summary: string;
  slug: string;
  date: string;
  author: string;
}

export interface ParsedUpload {
  title: string;
  summary: string;
  slug: string | null;
  date: string | null;
  dateError?: string | null;
  author: string | null;
}

export interface FieldTouch {
  title: boolean;
  summary: boolean;
  slug: boolean;
  date: boolean;
  author: boolean;
}

export const UNTOUCHED: FieldTouch = { title: false, summary: false, slug: false, date: false, author: false };

export function isLibrarySlug(value: string): boolean {
  return value.length > 0 && value.length <= 80 && SLUG_RE.test(value);
}

/**
 * Untouched fields take the parsed value. A touched field keeps what the editor typed.
 * With no date anywhere, the fallback is today. With no author anywhere, it is Nadia.
 */
export function resolveMarkdownFields(
  parsed: ParsedUpload,
  current: UploadMeta,
  touch: FieldTouch,
  opts: { slugLocked: boolean; today: string; uploadSlug?: string },
): UploadMeta {
  return {
    title: touch.title ? current.title : (parsed.title || current.title),
    summary: touch.summary ? current.summary : (parsed.summary || current.summary),
    slug: opts.slugLocked || touch.slug ? current.slug : (opts.uploadSlug || current.slug),
    date: touch.date ? current.date : (parsed.dateError ? current.date : (parsed.date || current.date || opts.today)),
    author: touch.author ? current.author : (parsed.author || current.author || LIBRARY_AUTHOR_DEFAULT),
  };
}

/** PDF bytes are not read. The file name supplies the title. The address is the upload minute. */
export function metaFromPdfFilename(filename: string, current: UploadMeta, opts: { slugLocked: boolean; today: string; uploadSlug: string }): UploadMeta {
  const base = filename.split(/[/\\]/).pop()?.replace(/\.pdf$/i, "").trim() ?? "";
  return {
    title: base || current.title,
    summary: current.summary,
    slug: opts.slugLocked ? current.slug : opts.uploadSlug,
    date: current.date || opts.today,
    author: current.author.trim() || LIBRARY_AUTHOR_DEFAULT,
  };
}
