// First-party Agentic Control Gateway (/api/control/v1/*).
// Programmatic, Bearer-authenticated headless interface for Grok Bot, Codex, Cursor, and Automation Agents.
import { createHash } from "node:crypto";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { sql } from "@aihot/backend/db";
import {
  createSource,
  fetchNow,
  listSources,
  sourceDetail,
  updateSource,
} from "@aihot/backend/admin/sources";
import {
  adminDetail,
  deleteDraft,
  listAdmin,
  publishArticle,
  readPublished,
  saveMarkdown,
  updateMarkdown,
  withdrawArticle,
} from "@aihot/backend/library/store";
import {
  getBookManifest,
  getChapterById,
  listBookChapters,
  upsertBookChapter,
} from "@aihot/backend/library/ebooks";
import { generateEpub } from "@aihot/backend/library/epub";
import {
  contentChain,
  mergeStories,
  rerun,
  searchContent,
  setVisibility,
} from "@aihot/backend/admin/content";
import { ingestItems } from "@aihot/backend/ingest/items";
import {
  createControlApiKey,
  listControlApiKeys,
  revokeControlApiKey,
} from "@aihot/backend/control/auth";
import type { ControlPrincipal } from "@aihot/contracts/control";
import { sendProblem } from "../http/respond.ts";
import { controlHandler } from "./control-auth.ts";

function actorName(p: ControlPrincipal): string {
  return p.isMaster ? `master:${p.name}` : `bot:${p.name}`;
}

export function registerControlGateway(app: FastifyInstance) {
  // ==========================================
  // 0. System & OpenAPI Specification
  // ==========================================
  app.get("/api/control/v1/ping", async () => ({
    ok: true,
    service: "Quantara Agentic Control Gateway",
    timestamp: new Date().toISOString(),
  }));

  app.get("/api/control/v1/openapi.json", async () => generateControlOpenApiSpec());

  // ==========================================
  // 1. Control API Key Management (Master / Admin Only)
  // ==========================================
  app.get(
    "/api/control/v1/keys",
    controlHandler("admin:full", async () => {
      return { keys: await listControlApiKeys() };
    })
  );

  app.post(
    "/api/control/v1/keys",
    controlHandler("admin:full", async (req) => {
      const b = (req.body ?? {}) as {
        name?: string;
        scopes?: any[];
        ipWhitelist?: string[];
        rateLimitPerMin?: number;
      };
      if (!b.name || typeof b.name !== "string") {
        throw Object.assign(new Error("Key 'name' is required."), { statusCode: 400 });
      }
      return await createControlApiKey({
        name: b.name.trim(),
        scopes: b.scopes,
        ipWhitelist: b.ipWhitelist,
        rateLimitPerMin: b.rateLimitPerMin,
      });
    })
  );

  app.delete(
    "/api/control/v1/keys/:keyId",
    controlHandler("admin:full", async (req, reply) => {
      const { keyId } = req.params as { keyId: string };
      const success = await revokeControlApiKey(keyId);
      if (!success) {
        return sendProblem(req, reply, { status: 404, code: "not_found", detail: "API key not found." });
      }
      return { ok: true, revokedKeyId: keyId };
    })
  );

  // ==========================================
  // 2. Information Sources & Sensors (/sources)
  // ==========================================
  app.get(
    "/api/control/v1/sources",
    controlHandler("sources:read", async (req) => {
      const q = req.query as {
        q?: string;
        kind?: string;
        health?: string;
        mode?: string;
        enabled?: "true" | "false";
        page?: string;
      };
      const page = Math.max(1, Number(q.page) || 1);
      return await listSources({
        q: q.q,
        kind: q.kind,
        health: q.health,
        mode: q.mode,
        enabled: q.enabled,
        page,
      });
    })
  );

  app.post(
    "/api/control/v1/sources",
    controlHandler("sources:write", async (req, _reply, principal) => {
      const b = req.body as any;
      if (!b || !b.name || !b.url) {
        throw Object.assign(new Error("Source 'name' and 'url' are required."), { statusCode: 400 });
      }
      return await createSource(b, actorName(principal));
    })
  );

  app.get(
    "/api/control/v1/sources/:id",
    controlHandler("sources:read", async (req, reply) => {
      const { id } = req.params as { id: string };
      const detail = await sourceDetail(id);
      if (!detail) {
        return sendProblem(req, reply, { status: 404, code: "not_found", detail: "Source not found." });
      }
      return detail;
    })
  );

  app.patch(
    "/api/control/v1/sources/:id",
    controlHandler("sources:write", async (req, reply, principal) => {
      const { id } = req.params as { id: string };
      const b = (req.body ?? {}) as { patch: unknown; version?: string; reason?: string };
      const updated = await updateSource(
        id,
        { patch: b.patch ?? b, version: b.version ?? "control", reason: b.reason },
        actorName(principal)
      );
      if (!updated) {
        return sendProblem(req, reply, { status: 404, code: "not_found", detail: "Source not found." });
      }
      return updated;
    })
  );

  app.post(
    "/api/control/v1/sources/:id/fetch",
    controlHandler("sources:write", async (req, reply, principal) => {
      const { id } = req.params as { id: string };
      const res = await fetchNow(id, actorName(principal));
      if (!res) {
        return sendProblem(req, reply, { status: 404, code: "not_found", detail: "Source not found." });
      }
      return res;
    })
  );

  app.delete(
    "/api/control/v1/sources/:id",
    controlHandler("sources:write", async (req, reply) => {
      const { id } = req.params as { id: string };
      const q = req.query as { hard?: string };
      if (q.hard === "true") {
        const deleted = await sql`DELETE FROM sources WHERE id = ${id}`;
        return { ok: true, deletedCount: deleted.count };
      }
      const updated = await sql`UPDATE sources SET enabled = FALSE WHERE id = ${id}`;
      if (updated.count === 0) {
        return sendProblem(req, reply, { status: 404, code: "not_found", detail: "Source not found." });
      }
      return { ok: true, disabledSourceId: id };
    })
  );

  // ==========================================
  // 3. Articles & Dossiers (/articles)
  // ==========================================
  app.get(
    "/api/control/v1/articles",
    controlHandler("articles:read", async (req) => {
      const q = req.query as { status?: string };
      const status = q.status && ["draft", "published", "withdrawn"].includes(q.status) ? (q.status as any) : null;
      return { rows: await listAdmin(status) };
    })
  );

  app.post(
    "/api/control/v1/articles",
    controlHandler("articles:write", async (req, _reply, principal) => {
      const b = (req.body ?? {}) as any;
      if (!b.title || !b.markdown) {
        throw Object.assign(new Error("Article 'title' and 'markdown' are required."), { statusCode: 400 });
      }
      return await saveMarkdown(
        {
          slug: b.slug,
          title: b.title,
          summary: b.summary,
          author: b.author,
          markdown: String(b.markdown),
        },
        actorName(principal)
      );
    })
  );

  app.get(
    "/api/control/v1/articles/:id",
    controlHandler("articles:read", async (req, reply) => {
      const { id } = req.params as { id: string };
      const row = await adminDetail(id);
      if (!row) {
        return sendProblem(req, reply, { status: 404, code: "not_found", detail: "Article not found." });
      }
      return row;
    })
  );

  app.put(
    "/api/control/v1/articles/:id",
    controlHandler("articles:write", async (req, reply, principal) => {
      const { id } = req.params as { id: string };
      const b = (req.body ?? {}) as any;
      if (!b.markdown) {
        throw Object.assign(new Error("Article 'markdown' is required for update."), { statusCode: 400 });
      }
      const updated = await updateMarkdown(
        id,
        {
          slug: b.slug,
          title: b.title,
          summary: b.summary,
          author: b.author,
          markdown: String(b.markdown),
        },
        actorName(principal)
      );
      if (!updated) {
        return sendProblem(req, reply, { status: 404, code: "not_found", detail: "Article not found." });
      }
      return updated;
    })
  );

  app.post(
    "/api/control/v1/articles/:id/publish",
    controlHandler("articles:publish", async (req, _reply, principal) => {
      const { id } = req.params as { id: string };
      await publishArticle(id, actorName(principal));
      return { ok: true, publishedArticleId: id, status: "published" };
    })
  );

  app.post(
    "/api/control/v1/articles/:id/withdraw",
    controlHandler("articles:publish", async (req, _reply, principal) => {
      const { id } = req.params as { id: string };
      await withdrawArticle(id, actorName(principal));
      return { ok: true, withdrawnArticleId: id, status: "withdrawn" };
    })
  );

  app.delete(
    "/api/control/v1/articles/:id",
    controlHandler("articles:write", async (req, _reply, principal) => {
      const { id } = req.params as { id: string };
      await deleteDraft(id, actorName(principal));
      return { ok: true, deletedArticleId: id };
    })
  );

  // ==========================================
  // 4. Whitepapers & E-Books (/ebooks)
  // ==========================================
  app.get(
    "/api/control/v1/ebooks/:slug/manifest",
    controlHandler("ebooks:read", async (req, reply) => {
      const { slug } = req.params as { slug: string };
      const article = await readPublished(slug);
      if (!article || !article.id) {
        return sendProblem(req, reply, { status: 404, code: "not_found", detail: "eBook or article not found." });
      }
      return await getBookManifest(article.id, article.title, article.slug, article.summary);
    })
  );

  app.get(
    "/api/control/v1/ebooks/:slug/chapters",
    controlHandler("ebooks:read", async (req, reply) => {
      const { slug } = req.params as { slug: string };
      const article = await readPublished(slug);
      if (!article || !article.id) {
        return sendProblem(req, reply, { status: 404, code: "not_found", detail: "eBook or article not found." });
      }
      return { chapters: await listBookChapters(article.id) };
    })
  );

  app.post(
    "/api/control/v1/ebooks/:slug/chapters",
    controlHandler("ebooks:write", async (req, reply) => {
      const { slug } = req.params as { slug: string };
      const article = await readPublished(slug);
      if (!article || !article.id) {
        return sendProblem(req, reply, { status: 404, code: "not_found", detail: "eBook or article not found." });
      }

      const b = (req.body ?? {}) as {
        id?: string;
        volumeTitle?: string;
        chapterIndex?: number;
        title: string;
        summary?: string;
        markdown: string;
      };

      if (!b.title || !b.markdown) {
        throw Object.assign(new Error("Chapter 'title' and 'markdown' are required."), { statusCode: 400 });
      }

      const chapter = await upsertBookChapter({
        id: b.id,
        bookId: article.id,
        volumeTitle: b.volumeTitle,
        chapterIndex: b.chapterIndex,
        title: b.title,
        summary: b.summary,
        markdown: b.markdown,
      });

      return chapter;
    })
  );

  app.get(
    "/api/control/v1/ebooks/:slug/chapters/:chapterId",
    controlHandler("ebooks:read", async (req, reply) => {
      const { chapterId } = req.params as { chapterId: string };
      const chapter = await getChapterById(chapterId);
      if (!chapter) {
        return sendProblem(req, reply, { status: 404, code: "not_found", detail: "Chapter not found." });
      }
      return chapter;
    })
  );

  app.delete(
    "/api/control/v1/ebooks/:slug/chapters/:chapterId",
    controlHandler("ebooks:write", async (req, reply) => {
      const { chapterId } = req.params as { chapterId: string };
      const deleted = await sql`DELETE FROM ebook_chapters WHERE id = ${chapterId}`;
      if (deleted.count === 0) {
        return sendProblem(req, reply, { status: 404, code: "not_found", detail: "Chapter not found." });
      }
      return { ok: true, deletedChapterId: chapterId };
    })
  );

  app.post(
    "/api/control/v1/ebooks/:slug/compile-epub",
    controlHandler("ebooks:compile", async (req, reply) => {
      const { slug } = req.params as { slug: string };
      const epubBuffer = await generateEpub(slug);
      if (!epubBuffer) {
        return sendProblem(req, reply, { status: 404, code: "not_found", detail: "Failed to compile EPUB: book not found." });
      }
      const hash = createHash("sha256").update(epubBuffer).digest("hex");
      return {
        slug,
        status: "valid",
        epubSizeBytes: epubBuffer.length,
        hashSha256: hash,
        downloadUrl: `/api/site/library/${encodeURIComponent(slug)}/epub`,
      };
    })
  );

  // ==========================================
  // 5. News Items & Stories (/news)
  // ==========================================
  app.get(
    "/api/control/v1/news",
    controlHandler("news:read", async (req) => {
      const q = req.query as { q?: string };
      const rows = await searchContent(q.q ?? "");
      return { items: rows };
    })
  );

  app.get(
    "/api/control/v1/news/:id",
    controlHandler("news:read", async (req, reply) => {
      const { id } = req.params as { id: string };
      const chain = await contentChain(id);
      if (!chain) {
        return sendProblem(req, reply, { status: 404, code: "not_found", detail: "News item not found." });
      }
      return chain;
    })
  );

  app.post(
    "/api/control/v1/news",
    controlHandler("news:write", async (req) => {
      const b = (req.body ?? {}) as {
        title: string;
        sourceUrl: string;
        summary?: string;
        category?: string;
      };
      if (!b.title || !b.sourceUrl) {
        throw Object.assign(new Error("News 'title' and 'sourceUrl' are required."), { statusCode: 400 });
      }
      const ingestRes = await ingestItems({
        sourceId: "agent_control_flash",
        sourceName: "Agent Control Flash News",
        participationMode: "editorial",
        tier: "T1",
        items: [
          {
            title: b.title,
            url: b.sourceUrl,
            publishedAt: new Date().toISOString(),
            raw: {
              category: b.category,
              summary: b.summary,
            },
          },
        ],
      });
      return { ok: true, created: ingestRes.created, title: b.title, sourceUrl: b.sourceUrl };
    })
  );

  app.post(
    "/api/control/v1/news/:id/visibility",
    controlHandler("news:write", async (req, _reply, principal) => {
      const { id } = req.params as { id: string };
      const b = (req.body ?? {}) as { visible: boolean; reason?: string };
      return await setVisibility(
        id,
        { visibility: b.visible ? "visible" : "hidden", reason: b.reason || "agent control" } as never,
        actorName(principal)
      );
    })
  );

  app.post(
    "/api/control/v1/news/merge-stories",
    controlHandler("news:admin", async (req, _reply, principal) => {
      const b = (req.body ?? {}) as { fromStoryId: number; intoStoryId: number; reason: string };
      if (!b.fromStoryId || !b.intoStoryId || !b.reason) {
        throw Object.assign(new Error("'fromStoryId', 'intoStoryId', and 'reason' are required."), { statusCode: 400 });
      }
      return await mergeStories(Number(b.fromStoryId), Number(b.intoStoryId), b.reason, actorName(principal));
    })
  );

  app.post(
    "/api/control/v1/news/:id/rerun",
    controlHandler("news:write", async (req, reply, principal) => {
      const { id } = req.params as { id: string };
      const b = (req.body ?? {}) as { step: "extract" | "analyze" | "group" };
      const step = b.step || "analyze";
      const requestId = String(req.headers["idempotency-key"] || req.id || "control_rerun");
      const res = await rerun(id, step, requestId, actorName(principal));
      if (!res) {
        return sendProblem(req, reply, { status: 404, code: "not_found", detail: "News item not found." });
      }
      return res;
    })
  );
}

/**
 * Generates standard OpenAPI 3.0.3 specification for all Control Gateway endpoints.
 * Ready for 1-click import into Grok Actions, Custom GPTs, or Postman.
 */
function generateControlOpenApiSpec() {
  return {
    openapi: "3.0.3",
    info: {
      title: "Quantara Agentic Control Gateway API",
      version: "1.0.0",
      description:
        "Headless machine and agent operational control interface for Quantara. Controls information sources, library articles, whitepaper eBooks, and real-time news pipelines.",
    },
    servers: [{ url: "/api/control/v1", description: "Quantara Control Gateway Base" }],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: "http",
          scheme: "bearer",
          bearerFormat: "JWT/Token",
          description: "Provide 'Authorization: Bearer <CONTROL_API_KEY>'",
        },
      },
    },
    security: [{ bearerAuth: [] }],
    paths: {
      "/sources": {
        get: {
          summary: "List information sources & health",
          parameters: [
            { name: "q", in: "query", schema: { type: "string" }, description: "Filter query" },
            { name: "health", in: "query", schema: { type: "string", enum: ["healthy", "failing", "stale"] } },
            { name: "enabled", in: "query", schema: { type: "string", enum: ["true", "false"] } },
            { name: "page", in: "query", schema: { type: "integer", default: 1 } },
          ],
          responses: { "200": { description: "Sources list" } },
        },
        post: {
          summary: "Create a new information source",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["name", "url"],
                  properties: {
                    name: { type: "string" },
                    url: { type: "string" },
                    kind: { type: "string", enum: ["rss", "atom", "json", "scraper", "github", "arxiv"] },
                    category: { type: "string" },
                    cronExpression: { type: "string" },
                    enabled: { type: "boolean", default: true },
                    weight: { type: "number", default: 1.0 },
                  },
                },
              },
            },
          },
          responses: { "200": { description: "Created source" } },
        },
      },
      "/sources/{id}/fetch": {
        post: {
          summary: "Trigger immediate crawl of a source",
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
          responses: { "200": { description: "Fetch initiated" } },
        },
      },
      "/articles": {
        get: {
          summary: "List library articles and drafts",
          parameters: [
            { name: "status", in: "query", schema: { type: "string", enum: ["draft", "published", "withdrawn"] } },
          ],
          responses: { "200": { description: "Articles list" } },
        },
        post: {
          summary: "Create an article draft (Markdown with interactive widgets)",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["title", "markdown"],
                  properties: {
                    slug: { type: "string" },
                    title: { type: "string" },
                    summary: { type: "string" },
                    author: { type: "string" },
                    markdown: { type: "string" },
                  },
                },
              },
            },
          },
          responses: { "200": { description: "Created article draft" } },
        },
      },
      "/articles/{id}/publish": {
        post: {
          summary: "Publish article draft to production",
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
          responses: { "200": { description: "Article published" } },
        },
      },
      "/articles/{id}/withdraw": {
        post: {
          summary: "Withdraw/unpublish article",
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
          requestBody: {
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: { reason: { type: "string" } },
                },
              },
            },
          },
          responses: { "200": { description: "Article withdrawn" } },
        },
      },
      "/ebooks/{slug}/manifest": {
        get: {
          summary: "Get eBook whitepaper manifest (volumes, chapters, reading time)",
          parameters: [{ name: "slug", in: "path", required: true, schema: { type: "string" } }],
          responses: { "200": { description: "Manifest data" } },
        },
      },
      "/ebooks/{slug}/chapters": {
        post: {
          summary: "Upsert eBook chapter (idempotent by volume & chapter_index)",
          parameters: [{ name: "slug", in: "path", required: true, schema: { type: "string" } }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["title", "markdown"],
                  properties: {
                    volumeTitle: { type: "string" },
                    chapterIndex: { type: "integer" },
                    title: { type: "string" },
                    summary: { type: "string" },
                    markdown: { type: "string" },
                  },
                },
              },
            },
          },
          responses: { "200": { description: "Upserted chapter" } },
        },
      },
      "/ebooks/{slug}/compile-epub": {
        post: {
          summary: "Compile and validate EPUB 3.0 publication",
          parameters: [{ name: "slug", in: "path", required: true, schema: { type: "string" } }],
          responses: { "200": { description: "Compilation result and verification hash" } },
        },
      },
      "/news": {
        get: {
          summary: "Search collected news items and stories",
          parameters: [{ name: "q", in: "query", schema: { type: "string" } }],
          responses: { "200": { description: "Search results" } },
        },
        post: {
          summary: "Insert flash news item into pipeline",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["title", "sourceUrl"],
                  properties: {
                    title: { type: "string" },
                    sourceUrl: { type: "string" },
                    summary: { type: "string" },
                    category: { type: "string" },
                  },
                },
              },
            },
          },
          responses: { "200": { description: "Created news item" } },
        },
      },
      "/news/{id}/visibility": {
        post: {
          summary: "Toggle news item front-end visibility",
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["visible"],
                  properties: {
                    visible: { type: "boolean" },
                    reason: { type: "string" },
                  },
                },
              },
            },
          },
          responses: { "200": { description: "Visibility updated" } },
        },
      },
      "/news/merge-stories": {
        post: {
          summary: "Merge multiple related stories into one consolidated event",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["fromStoryId", "intoStoryId", "reason"],
                  properties: {
                    fromStoryId: { type: "integer" },
                    intoStoryId: { type: "integer" },
                    reason: { type: "string" },
                  },
                },
              },
            },
          },
          responses: { "200": { description: "Stories merged" } },
        },
      },
    },
  };
}
