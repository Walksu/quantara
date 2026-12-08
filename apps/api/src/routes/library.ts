// Library JSON lives with the other admin and site routes. These routes send the PDF and images,
// which the web process does not own.
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { actorOf } from "@aihot/backend/admin/auth";
import { config } from "@aihot/backend/config";
import { sql } from "@aihot/backend/db";
import { deliverContent } from "@aihot/backend/notify/deliver";
import {
  addImage,
  adminDetail,
  adminImage,
  adminPdf,
  createPeerTranslation,
  deleteDraft,
  deleteImage,
  linkTranslations,
  listAdmin,
  markdownSource,
  previewMarkdown,
  publishArticle,
  publishedImage,
  publishedPdf,
  saveMarkdown,
  savePdf,
  updateMarkdown,
  updatePdf,
  withdrawArticle,
  type MarkdownInput,
  type PdfMetaInput,
} from "@aihot/backend/library/store";
import type { LibraryStatus, ProbeStatus } from "@aihot/contracts/library";
import { inspectLivingDossier, runSentinelBatchSweep } from "@aihot/backend/agent/sentinel/runner";
import { listAdminProbes, getProbeById } from "@aihot/backend/library/probes";
import { runProbeInvestigatorAgent } from "@aihot/backend/agent/probe/investigator";
import { sendProblem } from "../http/respond.ts";
import { adminHandler } from "./admin-auth.ts";

const PDF_LIMIT = 32 * 1024 * 1024;
const IMAGE_LIMIT = 9 * 1024 * 1024;
// Markdown text is at most 5MB. JSON escaping can stretch that, so the text routes allow the same envelope as a PDF.
const MARKDOWN_JSON_LIMIT = 32 * 1024 * 1024;

type Fields = MarkdownInput & PdfMetaInput & { kind?: string; markdown?: string };

const bodyOf = (req: FastifyRequest) => (req.body ?? {}) as Fields;
const param = (req: FastifyRequest, name: string) => (req.params as Record<string, string>)[name] ?? "";
const notFound = (req: FastifyRequest, reply: FastifyReply) => sendProblem(req, reply, { status: 404, code: "not_found", detail: "Not found." });

export function registerLibraryAdmin(app: FastifyInstance) {
  app.get("/api/admin/library", adminHandler(async (req) => {
    const q = req.query as { status?: string; locale?: string };
    const status = q.status ?? "";
    if (status && status !== "draft" && status !== "published" && status !== "withdrawn") {
      throw Object.assign(new Error("状态不正确。"), { statusCode: 400 });
    }
    const locale = q.locale === "zh" || q.locale === "en" ? q.locale : null;
    return { rows: await listAdmin(status ? (status as LibraryStatus) : null, locale) };
  }));

  app.post("/api/admin/library/preview", { bodyLimit: MARKDOWN_JSON_LIMIT }, adminHandler(async (req, reply) => {
    const b = bodyOf(req);
    const preview = await previewMarkdown({ ...b, markdown: String(b.markdown ?? ""), articleId: b.articleId ?? null });
    return preview ?? notFound(req, reply);
  }));

  app.post("/api/admin/library", { bodyLimit: PDF_LIMIT }, adminHandler(async (req, _reply, admin) => {
    if (String(req.headers["content-type"] ?? "").includes("multipart/form-data")) {
      const form = await readForm(req);
      if (field(form, "kind") !== "pdf") throw Object.assign(new Error("文件上传只用于 PDF。"), { statusCode: 400 });
      const file = await fileField(form, "file");
      if (!file) throw Object.assign(new Error("请上传 PDF 文件。"), { statusCode: 400 });
      const rawLocale = field(form, "locale");
      const locale = rawLocale === "en" ? "en" : "zh";
      const translationId = field(form, "translationId") || null;
      return savePdf({
        filename: file.name,
        bytes: file.bytes,
        title: field(form, "title"),
        summary: field(form, "summary"),
        slug: field(form, "slug"),
        date: field(form, "date"),
        author: field(form, "author"),
        locale,
        translationId,
      }, actorOf(admin));
    }
    const b = bodyOf(req);
    if (b.kind === "pdf") throw Object.assign(new Error("PDF 请用文件上传。"), { statusCode: 400 });
    return saveMarkdown({
      ...b,
      markdown: String(b.markdown ?? ""),
      locale: b.locale === "en" ? "en" : "zh",
      translationId: b.translationId ?? null,
    }, actorOf(admin));
  }));

  app.get("/api/admin/library/:id", adminHandler(async (req, reply) => {
    const row = await adminDetail(param(req, "id"));
    return row ?? notFound(req, reply);
  }));

  app.put("/api/admin/library/:id", { bodyLimit: MARKDOWN_JSON_LIMIT }, adminHandler(async (req, reply, admin) => {
    const b = bodyOf(req);
    const actor = actorOf(admin);
    const row = typeof b.markdown === "string"
      ? await updateMarkdown(param(req, "id"), { ...b, markdown: b.markdown }, actor)
      : await updatePdf(param(req, "id"), b, actor);
    return row ?? notFound(req, reply);
  }));

  app.post("/api/admin/library/:id/publish", adminHandler(async (req, reply, admin) => {
    const id = param(req, "id");
    const syncFeishu = (req.query as { syncFeishu?: string }).syncFeishu !== "false";
    const row = await publishArticle(id, actorOf(admin));
    if (!row) return notFound(req, reply);

    if (row.author === "Quantara 雷达猎手") {
      await sql`
        UPDATE radar_investigations
        SET status = 'published', reviewed_at = now(), reviewed_by = ${actorOf(admin)}, sync_feishu = ${syncFeishu}
        WHERE library_article_id = ${id}
      `;

      if (syncFeishu) {
        const cardPayload = {
          config: { wide_screen_mode: true },
          header: {
            template: "turquoise",
            title: {
              tag: "plain_text",
              content: `[雷达探针首发研报] ${row.title}`,
            },
          },
          elements: [
            {
              tag: "div",
              text: {
                tag: "lark_md",
                content: `**研报摘要**：${row.summary}`,
              },
            },
            {
              tag: "action",
              actions: [
                {
                  tag: "button",
                  text: { tag: "plain_text", content: "阅读完整研报" },
                  type: "primary",
                  url: `${config.siteUrl}/library/${row.slug}`,
                },
              ],
            },
          ],
        };

        try {
          await deliverContent({
            subjectKind: "selected",
            subjectId: id,
            dedupeKey: `radar:library:${id}`,
            contentAt: new Date(),
            card: cardPayload,
          });
        } catch (err) {
          req.log.warn({ err }, "[radar-scout] Feishu webhook delivery failed gracefully");
        }
      }
    }

    return row;
  }));

  app.post("/api/admin/library/:id/withdraw", adminHandler(async (req, reply, admin) => {
    const id = param(req, "id");
    const row = await withdrawArticle(id, actorOf(admin));
    if (!row) return notFound(req, reply);
    if (row.author === "Quantara 雷达猎手") {
      await sql`
        UPDATE radar_investigations
        SET status = 'rejected', reviewed_at = now(), reviewed_by = ${actorOf(admin)}
        WHERE library_article_id = ${id}
      `;
    }
    return row;
  }));

  app.delete("/api/admin/library/:id", adminHandler(async (req, reply, admin) => {
    const id = param(req, "id");
    await sql`
      UPDATE radar_investigations
      SET status = 'rejected', reviewed_at = now(), reviewed_by = ${actorOf(admin)}
      WHERE library_article_id = ${id}
    `;
    const removed = await deleteDraft(id, actorOf(admin));
    if (!removed) return notFound(req, reply);
    return reply.code(204).send();
  }));

  app.get("/api/admin/library/:id/markdown", adminHandler(async (req, reply) => {
    const file = await markdownSource(param(req, "id"));
    if (!file) return notFound(req, reply);
    return reply
      .header("Content-Type", "text/markdown; charset=utf-8")
      .header("Content-Disposition", contentDisposition("attachment", file.filename))
      .send(file.markdown);
  }));

  app.get("/api/admin/library/:id/file", adminHandler(async (req, reply) => {
    const file = await adminPdf(param(req, "id"));
    if (!file) return notFound(req, reply);
    return sendFile(req, reply, file.file, { type: "application/pdf", filename: file.name, sha: file.sha256, download: false });
  }));

  app.post("/api/admin/library/:id/images", { bodyLimit: IMAGE_LIMIT }, adminHandler(async (req, reply, admin) => {
    const form = await readForm(req);
    const file = await fileField(form, "file");
    if (!file) throw Object.assign(new Error("请上传图片。"), { statusCode: 400 });
    const image = await addImage(param(req, "id"), file.name, file.bytes, actorOf(admin));
    return image ?? notFound(req, reply);
  }));

  app.delete("/api/admin/library/:id/images/:name", adminHandler(async (req, reply, admin) => {
    const removed = await deleteImage(param(req, "id"), param(req, "name"), actorOf(admin));
    if (!removed) return notFound(req, reply);
    return reply.code(204).send();
  }));

  app.get("/api/admin/library/:id/media/:name", adminHandler(async (req, reply) => {
    const file = await adminImage(param(req, "id"), param(req, "name"));
    if (!file) return notFound(req, reply);
    return sendFile(req, reply, file.file, { type: file.contentType, filename: param(req, "name"), sha: file.sha256, download: false });
  }));

  app.post("/api/admin/library/:id/sentinel/inspect", adminHandler(async (req) => {
    const id = param(req, "id");
    return inspectLivingDossier(id);
  }));

  app.post("/api/admin/library/sentinel/sweep", adminHandler(async () => {
    return { results: await runSentinelBatchSweep() };
  }));

  app.get("/api/admin/library/probes", adminHandler(async (req) => {
    const status = (req.query as { status?: string }).status;
    return { rows: await listAdminProbes(status ? (status as ProbeStatus) : undefined) };
  }));

  app.post("/api/admin/library/probes/:id/investigate", adminHandler(async (req, reply) => {
    const id = param(req, "id");
    const probe = await getProbeById(id);
    if (!probe) return notFound(req, reply);
    return runProbeInvestigatorAgent(id);
  }));

  app.post("/api/admin/library/:id/peer", adminHandler(async (req, reply, admin) => {
    const id = param(req, "id");
    const peer = await createPeerTranslation(id, actorOf(admin));
    return peer ?? notFound(req, reply);
  }));

  app.post("/api/admin/library/:id/link", adminHandler(async (req, reply, admin) => {
    const id = param(req, "id");
    const { peerId } = (req.body ?? {}) as { peerId?: string | null };
    const row = await linkTranslations(id, peerId ?? null, actorOf(admin));
    return row ?? notFound(req, reply);
  }));
}

export function registerLibraryFiles(app: FastifyInstance) {
  const handlePdf = async (req: FastifyRequest, reply: FastifyReply) => {
    const slug = param(req, "slug");
    const file = await publishedPdf(slug);
    if (!file) return reply.code(404).type("text/plain; charset=utf-8").send("Not found");
    const download = (req.query as { download?: string }).download === "1";
    return sendFile(req, reply, file.file, { type: "application/pdf", filename: file.name, sha: file.sha256, download, cache: "public, max-age=3600" });
  };

  const handleMedia = async (req: FastifyRequest, reply: FastifyReply) => {
    const file = await publishedImage(param(req, "slug"), param(req, "name"));
    if (!file) return reply.code(404).type("text/plain; charset=utf-8").send("Not found");
    return sendFile(req, reply, file.file, { type: file.contentType, filename: param(req, "name"), sha: file.sha256, download: false, cache: "public, max-age=3600" });
  };

  app.get("/library/:slug/file", handlePdf);
  app.get("/en/library/:slug/file", handlePdf);
  app.get("/library/:slug/media/:name", handleMedia);
  app.get("/en/library/:slug/media/:name", handleMedia);
}

async function readForm(req: FastifyRequest): Promise<FormData> {
  if (!Buffer.isBuffer(req.body)) throw Object.assign(new Error("请用 multipart 上传文件。"), { statusCode: 400 });
  try {
    return await new Response(req.body as Buffer<ArrayBuffer>, { headers: { "content-type": String(req.headers["content-type"] ?? "") } }).formData();
  } catch {
    throw Object.assign(new Error("上传格式不正确。"), { statusCode: 400 });
  }
}

function field(form: FormData, key: string): string {
  const value = form.get(key);
  if (value == null) return "";
  if (typeof value !== "string") throw Object.assign(new Error("字段格式不正确。"), { statusCode: 400 });
  return value;
}

async function fileField(form: FormData, key: string): Promise<{ name: string; bytes: Buffer } | null> {
  const value = form.get(key);
  if (value == null || value === "") return null;
  if (!(value instanceof File)) throw Object.assign(new Error("请上传文件。"), { statusCode: 400 });
  return { name: value.name, bytes: Buffer.from(await value.arrayBuffer()) };
}

function contentDisposition(kind: "inline" | "attachment", filename: string): string {
  const fallback = filename.replace(/[^\x20-\x7E]/g, "_").replace(/["\\]/g, "_") || "file";
  return `${kind}; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}

function notModified(header: string | undefined, tag: string): boolean {
  if (!header) return false;
  return header.split(",").some((part) => {
    const value = part.trim();
    return value === tag || value === `W/${tag}`;
  });
}

async function sendFile(
  req: FastifyRequest,
  reply: FastifyReply,
  file: string,
  opts: { type: string; filename: string; sha: string; download: boolean; cache?: string },
) {
  let size: number;
  try {
    size = (await stat(file)).size;
  } catch {
    return reply.code(404).type("text/plain; charset=utf-8").send("Not found");
  }
  const tag = `"${opts.sha}"`;
  reply.header("X-Content-Type-Options", "nosniff");
  reply.header("Content-Type", opts.type);
  reply.header("Content-Disposition", contentDisposition(opts.download ? "attachment" : "inline", opts.filename));
  reply.header("Cache-Control", opts.cache ?? "no-store");
  reply.header("ETag", tag);
  reply.header("Content-Length", size);
  if (notModified(req.headers["if-none-match"], tag)) return reply.code(304).send();
  return reply.send(createReadStream(file));
}
