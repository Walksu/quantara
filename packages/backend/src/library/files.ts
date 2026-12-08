// PDF and images live under AIHOT_DATA_DIR/library/<id>. Markdown text stays in Postgres.
import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { config } from "../config.ts";
import { sha256 } from "../lib/ids.ts";
import { bad } from "./errors.ts";

export const PDF_MAX_BYTES = 30 * 1024 * 1024;
export const IMAGE_MAX_BYTES = 8 * 1024 * 1024;
export const IMAGE_MAX_EDGE = 2400;
export const IMAGE_MAX_COUNT = 30;

const ID_RE = /^[a-z][a-z0-9]{24}$/;
const STORED_RE = /^[a-f0-9]{16}\.(png|jpg|webp)$/;

export interface PreparedImage {
  bytes: Buffer;
  contentType: "image/png" | "image/jpeg" | "image/webp";
  ext: "png" | "jpg" | "webp";
  width: number;
  height: number;
  sha256: string;
  storedName: string;
}

export function articleDir(id: string): string {
  if (!ID_RE.test(id)) throw bad("文章编号不正确。");
  return path.join(config.dataDir, "library", id);
}

export function pdfFile(id: string): string {
  return path.join(articleDir(id), "document.pdf");
}

export function imageFile(id: string, storedName: string): string {
  if (!STORED_RE.test(storedName)) throw bad("配图文件名不正确。");
  return path.join(articleDir(id), "images", storedName);
}

export function assertPdf(buf: Buffer): void {
  if (buf.length === 0) throw bad("请上传 PDF 文件。");
  if (buf.length > PDF_MAX_BYTES) throw bad("PDF 最大 30MB。");
  if (buf.length < 5 || buf.subarray(0, 5).toString("latin1") !== "%PDF-") throw bad("这不是 PDF 文件。");
}

/** The upload's own file name, never a path. Chinese names stay as they are. */
export function originalFileName(name: string): string {
  const base = name.split(/[/\\]/).pop()?.trim() ?? "";
  if (!base || base === "." || base === ".." || base.length > 180 || /[\u0000-\u001f\\/]/.test(base)) {
    throw bad("文件名不能包含路径。");
  }
  return base;
}

/**
 * Decode, orient, and re-encode. The new bytes have no camera metadata.
 * The longest edge is at most 2400; a smaller picture is not enlarged.
 */
export async function prepareLibraryImage(buf: Buffer): Promise<PreparedImage> {
  if (buf.length === 0) throw bad("请上传图片。");
  if (buf.length > IMAGE_MAX_BYTES) throw bad("单张配图最大 8MB。");
  const opened = openImage(buf);
  const meta = await opened.metadata().catch(() => null);
  const format = meta?.format;
  if (format !== "png" && format !== "jpeg" && format !== "webp") throw bad("只收 PNG、JPG 或 WebP。");
  const encoded = openImage(buf).resize({ width: IMAGE_MAX_EDGE, height: IMAGE_MAX_EDGE, fit: "inside", withoutEnlargement: true });
  const out = await (format === "png" ? encoded.png() : format === "webp" ? encoded.webp({ quality: 82 }) : encoded.jpeg({ quality: 85, mozjpeg: true }))
    .toBuffer()
    .catch(() => null);
  if (!out) throw bad("这不是 PNG、JPG 或 WebP 图片。");
  if (out.length > IMAGE_MAX_BYTES) throw bad("处理后的图片仍然超过 8MB，请换一张小一点的。");
  const sized = await sharp(out).metadata().catch(() => null);
  const width = sized?.width ?? 0;
  const height = sized?.height ?? 0;
  if (width < 1 || height < 1 || width > IMAGE_MAX_EDGE || height > IMAGE_MAX_EDGE) throw bad("图片尺寸不正确。");
  const ext = format === "jpeg" ? "jpg" : format;
  const contentType = format === "png" ? "image/png" : format === "webp" ? "image/webp" : "image/jpeg";
  const digest = sha256(out);
  return { bytes: out, contentType, ext, width, height, sha256: digest, storedName: `${digest.slice(0, 16)}.${ext}` };
}

function openImage(buf: Buffer): ReturnType<typeof sharp> {
  try {
    return sharp(buf, { failOn: "error", animated: false, limitInputPixels: 40_000_000 }).rotate();
  } catch {
    throw bad("这不是 PNG、JPG 或 WebP 图片。");
  }
}

export async function writePdf(id: string, buf: Buffer): Promise<void> {
  assertPdf(buf);
  const dir = articleDir(id);
  await mkdir(dir, { recursive: true });
  await writeFile(pdfFile(id), buf);
}

export async function writeImage(id: string, storedName: string, buf: Buffer): Promise<void> {
  const file = imageFile(id, storedName);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, buf);
}

export async function removeArticleDir(id: string): Promise<void> {
  await rm(articleDir(id), { recursive: true, force: true });
}
