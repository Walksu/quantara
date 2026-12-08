// RSS routes. Unknown query parameters are accepted and never change content.
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { sql } from "@aihot/backend/db";
import { RSS_CACHE_CONTROL } from "@aihot/contracts/http-policy";
import { dailyFeed, isFeedCategory, itemFeed, type ItemFeedKind } from "@aihot/backend/publication/feeds";
import { generateCaspRssFeed } from "@aihot/backend/sources/casp";
import { applyPublicHeaders, sendJsonWithEtag, sendTextWithEtag } from "../http/respond.ts";

async function sendFeed(req: FastifyRequest, reply: FastifyReply, xml: string) {
  applyPublicHeaders(reply, { cors: false });
  return sendTextWithEtag(req, reply, xml, { etagPrefix: "rss", cacheControl: RSS_CACHE_CONTROL, contentType: "application/rss+xml; charset=utf-8" });
}

function feedError(reply: FastifyReply) {
  return reply.code(503).header("Retry-After", "60").header("Cache-Control", "no-store").type("text/plain; charset=utf-8").send("Feed temporarily unavailable");
}

export function registerFeeds(app: FastifyInstance) {
  // A preflight gets 204 and the allowed methods; feeds send no CORS headers.
  for (const url of ["/feed.xml", "/feed/full.xml", "/feed/all.xml", "/feed/daily.xml", "/feed/category/:file", "/feed/full/category/:file"]) {
    app.options(url, async (_req, reply) => reply.code(204).header("Allow", "GET, HEAD, OPTIONS").send());
  }
  const item = (kind: ItemFeedKind) => async (req: FastifyRequest, reply: FastifyReply) => {
    try {
      return await sendFeed(req, reply, await itemFeed(kind, null));
    } catch (error) {
      req.log.error({ err: error }, "feed error");
      return feedError(reply);
    }
  };
  app.get("/feed.xml", item("selected"));
  app.get("/feed/full.xml", item("selected-full"));
  app.get("/feed/all.xml", item("all"));
  app.get("/feed/daily.xml", async (req, reply) => {
    try {
      return await sendFeed(req, reply, await dailyFeed());
    } catch (error) {
      req.log.error({ err: error }, "feed error");
      return feedError(reply);
    }
  });
  for (const full of [false, true]) {
    app.get(full ? "/feed/full/category/:file" : "/feed/category/:file", async (req, reply) => {
      const file = (req.params as { file: string }).file;
      const slug = file.replace(/\.xml$/, "");
      if (!file.endsWith(".xml") || !isFeedCategory(slug)) return reply.code(404).type("text/plain; charset=utf-8").send("Not found");
      try {
        return await sendFeed(req, reply, await itemFeed(full ? "selected-full" : "selected", slug));
      } catch (error) {
        req.log.error({ err: error }, "feed error");
        return feedError(reply);
      }
    });
  }

  app.get("/feeds/casp.xml", async (req, reply) => {
    try {
      const xml = await generateCaspRssFeed();
      reply.header("Content-Type", "application/rss+xml; charset=utf-8");
      reply.header("Cache-Control", "public, max-age=3600");
      return reply.send(xml);
    } catch (err: any) {
      req.log.error({ err }, "casp feed error");
      return feedError(reply);
    }
  });

  // AI Agent Delta Cursor endpoint: ultra-fast incremental polling for LLM agents and scrapers
  app.get("/api/feed/delta", async (req, reply) => {
    const q = (req.query as Record<string, string>) || {};
    let since = q.since ? new Date(isNaN(Number(q.since)) ? q.since : Number(q.since)) : new Date(Date.now() - 3600_000);
    if (isNaN(since.getTime())) since = new Date(Date.now() - 3600_000);
    const limit = Math.min(Math.max(Number(q.limit) || 20, 1), 50);

    const rows = await sql<{
      id: string;
      title: string;
      summary: string | null;
      url: string;
      source_id: string;
      published_at: Date | null;
      updated_at: Date;
      category: string | null;
      score: number | null;
    }[]>`
      SELECT article_id AS id, title, summary, url, source_id, published_at, updated_at, category, score
      FROM publications
      WHERE eligible AND visibility = 'public' AND updated_at > ${since}
      ORDER BY updated_at ASC
      LIMIT ${limit}
    `;

    const latestAt = rows.length > 0 ? rows[rows.length - 1]!.updated_at.getTime() : since.getTime();
    applyPublicHeaders(reply);
    return sendJsonWithEtag(
      req,
      reply,
      {
        success: true,
        since: since.getTime(),
        nextCursor: latestAt,
        count: rows.length,
        items: rows.map((r) => ({
          id: r.id,
          title: r.title,
          summary: r.summary,
          url: r.url,
          sourceId: r.source_id,
          category: r.category,
          score: r.score != null ? Number(r.score) : null,
          publishedAt: r.published_at ? r.published_at.toISOString() : null,
          updatedAt: r.updated_at.toISOString(),
        })),
      },
      {
        etagPrefix: "delta",
        cacheControl: "public, max-age=15, s-maxage=15",
        etagOf: { since: since.getTime(), latestAt, count: rows.length },
      }
    );
  });
}
