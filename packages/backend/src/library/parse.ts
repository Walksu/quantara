// Front matter for a hand-uploaded Markdown piece. Only five keys, no YAML library.
import { isValidDate } from "@aihot/contracts/time";
import { bad } from "./errors.ts";

export const MARKDOWN_MAX_BYTES = 5 * 1024 * 1024;
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SUMMARY_AUTO = 160;
const KEYS = new Set(["title", "summary", "slug", "date", "author", "repo", "sentinel_repo"]);

export interface MarkdownFields {
  title?: string | null;
  summary?: string | null;
  slug?: string | null;
  date?: string | null;
  author?: string | null;
  repo?: string | null;
  /** Original upload name, used only when the text has no slug. */
  filename?: string | null;
}

export interface ParsedMarkdown {
  /** BOM-stripped source, including front matter. This is what we store. */
  markdown: string;
  title: string;
  summary: string;
  slug: string | null;
  slugError: string | null;
  date: string | null;
  dateError: string | null;
  author: string | null;
  repo: string | null;
  /** Body after a matching first H1 has been removed. Render this, not `markdown`. */
  body: string;
}

export function checkSlug(value: string): string | null {
  if (!value) return "请填写地址（slug）。";
  if (value.length > 80 || !SLUG_RE.test(value)) return "地址只能使用小写字母、数字和连字符，最长 80 个字符。";
  return null;
}

/** A non-empty form field wins over the same key in the text. */
export function parseMarkdown(source: string, fields: MarkdownFields = {}): ParsedMarkdown {
  if (typeof source !== "string") throw bad("正文必须是文本。");
  if (Buffer.byteLength(source, "utf8") > MARKDOWN_MAX_BYTES) throw bad("Markdown 最大 5MB。");
  const markdown = source.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
  const split = splitFrontMatter(markdown);
  const meta = split.meta;
  const title = prefer(fields.title, meta.title) || firstH1(split.body) || "";
  const summary = prefer(fields.summary, meta.summary) || firstParagraph(split.body);
  const slugSource = prefer(fields.slug, meta.slug) || filenameStem(fields.filename) || "";
  const slugError = checkSlug(slugSource);
  const datePick = pickDate(prefer(fields.date, meta.date));
  const author = prefer(fields.author, meta.author) || null;
  const repo = prefer(fields.repo, meta.sentinel_repo || meta.repo) || null;
  return {
    markdown,
    title,
    summary: summary ? cut(summary, prefer(fields.summary, meta.summary) ? summary.length : SUMMARY_AUTO) : "",
    slug: slugError ? null : slugSource,
    slugError,
    date: datePick.date,
    dateError: datePick.dateError,
    author,
    repo,
    body: title ? stripMatchingH1(split.body, title) : split.body,
  };
}

function prefer(form: string | null | undefined, fromText: string | undefined): string {
  const typed = form?.trim();
  if (typed) return typed;
  return fromText?.trim() ?? "";
}

function pickDate(value: string): { date: string | null; dateError: string | null } {
  if (!value) return { date: null, dateError: null };
  if (!isValidDate(value)) return { date: null, dateError: "日期要写成 YYYY-MM-DD。" };
  return { date: value, dateError: null };
}

function cut(text: string, max: number): string {
  const chars = Array.from(text);
  return chars.length <= max ? text : chars.slice(0, max).join("");
}

function filenameStem(filename: string | null | undefined): string {
  if (!filename?.trim()) return "";
  const base = filename.split(/[/\\]/).pop() ?? "";
  return base.replace(/\.md$/i, "").trim();
}

function splitFrontMatter(text: string): { meta: Partial<Record<"title" | "summary" | "slug" | "date" | "author" | "repo" | "sentinel_repo", string>>; body: string } {
  if (!text.startsWith("---\n")) return { meta: {}, body: text };
  const end = text.indexOf("\n---\n", 3);
  const closedAtEof = end < 0 && /\n---\s*$/.test(text);
  if (end < 0 && !closedAtEof) return { meta: {}, body: text };
  const blockEnd = end >= 0 ? end : text.lastIndexOf("\n---");
  const body = end >= 0 ? text.slice(end + "\n---\n".length) : "";
  const meta: Partial<Record<"title" | "summary" | "slug" | "date" | "author" | "repo" | "sentinel_repo", string>> = {};
  for (const line of text.slice(4, blockEnd).split("\n")) {
    const matched = /^([A-Za-z][A-Za-z0-9_-]*):\s*(.*)$/.exec(line);
    if (!matched || !KEYS.has(matched[1]!)) continue;
    let value = matched[2] ?? "";
    if (value.length >= 2 && value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1).replace(/\\"/g, '"');
    meta[matched[1] as "title"] = value.trim();
  }
  return { meta, body };
}

function atx(line: string): { level: number; text: string } | null {
  const matched = /^(#{1,6})[ \t]+(.*)$/.exec(line);
  if (!matched) return null;
  return { level: matched[1]!.length, text: matched[2]!.replace(/\s+#+\s*$/, "").trim() };
}

function firstH1(body: string): string {
  let fence = false;
  for (const line of body.split("\n")) {
    if (/^(?:```|~~~)/.test(line.trim())) {
      fence = !fence;
      continue;
    }
    if (fence) continue;
    const heading = atx(line);
    if (heading?.level === 1) return heading.text;
  }
  return "";
}

function stripMatchingH1(body: string, title: string): string {
  const lines = body.split("\n");
  let fence = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (/^(?:```|~~~)/.test(line.trim())) {
      fence = !fence;
      continue;
    }
    if (fence) continue;
    const heading = atx(line);
    if (heading?.level !== 1) continue;
    if (heading.text === title.trim()) {
      lines.splice(i, 1);
      if (lines[i] === "") lines.splice(i, 1);
    }
    break;
  }
  return lines.join("\n");
}

/** The first paragraph, for a list blurb when the text has no summary. */
function firstParagraph(body: string): string {
  const lines = body.split("\n");
  const buf: string[] = [];
  let fence = false;
  let started = false;
  for (const line of lines) {
    if (/^(?:```|~~~)/.test(line.trim())) {
      if (started) break;
      fence = !fence;
      continue;
    }
    if (fence) continue;
    if (!line.trim()) {
      if (started) break;
      continue;
    }
    if (atx(line) || /^---+$/.test(line.trim()) || /^\*\*\*+$/.test(line.trim())) {
      if (started) break;
      continue;
    }
    started = true;
    buf.push(line.trim().replace(/^(?:[-*+]|\d+[.)])\s+/, ""));
  }
  const text = buf
    .join(" ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[*_`]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return cut(text, SUMMARY_AUTO);
}
