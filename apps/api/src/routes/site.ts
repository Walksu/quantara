// First-party site API (/api/site/*). Not public, not versioned, never called /api/v2.
// Reads through the same public read layer as v1; no cookies are read or set.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { FEATURES } from "@aihot/industry/features";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { isCategoryKey, isChannelKey, type CategoryKey, type ChannelKey } from "@aihot/contracts/taxonomy";
import { InvalidCursorError } from "@aihot/backend/lib/cursor";
import { exportMarkdown, loadItemDetail, siteItemDetail } from "@aihot/backend/publication/detail";
import { traceArticlePrimarySource } from "@aihot/backend/publication/primary-sources";
import { loadPool, SearchBusyError } from "@aihot/backend/publication/pool";
import { loadTimeline } from "@aihot/backend/publication/timeline";
import { loadStoryFollowups } from "@aihot/backend/publication/followups";
import { loadDevelopments, loadGroupReports } from "@aihot/backend/publication/groups";
import { loadTopicTags } from "@aihot/backend/publication/topics";
import { loadHotStrip } from "@aihot/backend/events/hot-read";
import { loadChangelog, siteMeta } from "@aihot/backend/site/meta";
import { loadContact, loadMakerAvatar } from "@aihot/backend/site/contact";
import { loadSiteStats } from "@aihot/backend/site/stats";
import { loadFrontierStats } from "@aihot/backend/site/frontier-stats";
import { answerFrontierPaperQuestion, loadFrontierFeed, loadFrontierPaperDetail } from "@aihot/backend/frontier/read";
import { frontierPagesDir } from "@aihot/backend/frontier/arxiv-text";
import {
  consumeFrontierQuota,
  formatFrontierPaperMarkdown,
  peekFrontierQuota,
} from "@aihot/backend/frontier/quota";
import { config } from "@aihot/backend/config";
import { parseCookies } from "@aihot/backend/admin/auth";
import { MEMBER_COOKIE, getMemberByToken } from "@aihot/backend/members/index";
import type { FrontierQuotaStatus } from "@aihot/contracts/pro";
import { checkSlidingRateLimit } from "@aihot/backend/security/rate-limiter";
import { itemAvailability } from "@aihot/backend/publication/availability";
import { listTopicSummaries, loadTopicPage } from "@aihot/backend/publication/topics";
import { getEntityDossier, listEntitySummaries, listEntityTimelineEvents } from "@aihot/backend/entities/dossier";
import { listPublished, readPublished, markdownSource } from "@aihot/backend/library/store";
import { submitProbeTicket, listProbesByArticle } from "@aihot/backend/library/probes";
import { runProbeInvestigatorAgent } from "@aihot/backend/agent/probe/investigator";
import { getBookManifest, getChapterById, listBookChapters, upsertBookChapter } from "@aihot/backend/library/ebooks";
import { generateEpub } from "@aihot/backend/library/epub";
import { registerFeedback } from "./feedback.ts";

import { loadHot, loadStoryDetail, resolveStory } from "@aihot/backend/publication/stories";
import { listReports, loadReport, reportNavigation, loadReportNavigation, loadReportMonth, type ReportKind } from "@aihot/backend/publication/reports";
import { loadSiteCodexResetPage, loadSiteCodexResetDay } from "@aihot/backend/publication/monitor";
import { codexResetVersion } from "@aihot/backend/monitor/read";
import { cached } from "@aihot/backend/lib/cache";
import { looseQuery, requestIdOf, sendJsonWithEtag, sendProblem } from "../http/respond.ts";

type Handler = (req: FastifyRequest, reply: FastifyReply) => Promise<unknown>;

const codexVersion = cached(() => codexResetVersion(), { freshMs: 5_000, maxStaleMs: 5_000 });

// In-memory SWR cache with single-flight request coalescing for the default homepage timeline (95%+ of traffic)
const defaultTimelineZh = cached(
  () => Promise.all([
    loadTimeline({ channel: "all", cursor: null, limit: 20, excludeSources: null, includeSources: null, category: null, tag: null, locale: "zh" }),
    loadHotStrip(),
  ]),
  { freshMs: 15_000, maxStaleMs: 30_000 }
);

const defaultTimelineEn = cached(
  () => Promise.all([
    loadTimeline({ channel: "all", cursor: null, limit: 20, excludeSources: null, includeSources: null, category: null, tag: null, locale: "en" }),
    loadHotStrip(),
  ]),
  { freshMs: 15_000, maxStaleMs: 30_000 }
);

class BadRequest extends Error {}

/** Cache until the earliest pending release in scope (an absolute deadline shared with any proxy or CDN in front). */
export function cacheUntil(reply: FastifyReply, defaultSeconds: number, refreshAt: string | null, now = Date.now()) {
  let seconds = defaultSeconds;
  if (refreshAt) seconds = Math.max(0, Math.min(seconds, Math.floor((Date.parse(refreshAt) - now) / 1000)));
  reply.header("Cache-Control", seconds > 0 ? `public, max-age=${seconds}, s-maxage=${seconds}` : "no-cache");
  reply.header("X-Accel-Expires", `@${Math.floor(now / 1000) + seconds}`);
  return `public, max-age=${seconds}, s-maxage=${seconds}`;
}

export function siteHandler(fn: Handler): Handler {
  return async (req, reply) => {
    try {
      return await fn(req, reply);
    } catch (error) {
      if (error instanceof BadRequest) return sendProblem(req, reply, { status: 400, code: "invalid_request", detail: error.message });
      if (error instanceof InvalidCursorError) return sendProblem(req, reply, { status: 400, code: "invalid_cursor", detail: error.message });
      if (error instanceof SearchBusyError) {
        return sendProblem(req, reply, { status: 503, code: "temporarily_unavailable", detail: "search busy", retryAfter: error.retryAfter });
      }
      req.log.error({ err: error, path: req.url.split("?")[0] }, "site api error");
      return sendProblem(req, reply, { status: 503, code: "temporarily_unavailable", detail: "temporarily unavailable", retryAfter: 10 });
    }
  };
}

export interface FilterParams {
  channel: ChannelKey;
  category: CategoryKey | null;
  tag: string | null;
  topic: string | null;
  topicTags: string[] | null;
  minScore?: number | null;
  sinceDays?: number | null;
}

export async function parseFilters(q: Record<string, string>): Promise<FilterParams> {
  const channel = q.channel ?? "all";
  if (!isChannelKey(channel)) throw new BadRequest("invalid channel");
  const category = q.category ?? null;
  if (category !== null && !isCategoryKey(category)) throw new BadRequest("invalid category");
  const tag = q.tag?.trim() ? q.tag.trim().slice(0, 60) : null;
  const topic = q.topic?.trim() || null;
  let topicTags: string[] | null = null;
  if (topic) {
    topicTags = await loadTopicTags(topic);
    if (!topicTags) throw new BadRequest("unknown topic");
  }
  const minScore = q.minScore ? Math.min(Math.max(Number(q.minScore) || 0, 0), 100) : null;
  const sinceDays = q.sinceDays ? Math.min(Math.max(Number(q.sinceDays) || 0, 0), 365) : null;
  return { channel, category: category as CategoryKey | null, tag, topic, topicTags, minScore, sinceDays };
}

function extractLocale(req: FastifyRequest, q?: Record<string, string | undefined>): "zh" | "en" {
  if (q?.locale === "en") return "en";
  if (q?.locale === "zh") return "zh";
  const header = (req.headers["x-aihot-locale"] || req.headers["x-locale"]) as string | undefined;
  if (header?.toLowerCase().startsWith("en")) return "en";
  return "zh";
}

async function resolveSiteMember(req: FastifyRequest) {
  const headerToken = req.headers["x-member-token"];
  const cookies = parseCookies(req.headers.cookie);
  const token = typeof headerToken === "string" && headerToken.trim() ? headerToken.trim() : cookies[MEMBER_COOKIE];
  if (!token) return null;
  return getMemberByToken(token).catch(() => null);
}

function clientIpOf(req: FastifyRequest): string {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.trim()) {
    return forwarded.split(",")[0]!.trim();
  }
  return req.ip || "unknown";
}

function sendProRequired(
  req: FastifyRequest,
  reply: FastifyReply,
  detail: string,
  quota: FrontierQuotaStatus,
) {
  const requestId = requestIdOf(req);
  return reply
    .code(403)
    .header("Content-Type", "application/problem+json; charset=utf-8")
    .header("X-Request-Id", requestId)
    .header("Cache-Control", "no-store")
    .send({
      type: "/problems/pro-required",
      title: "Forbidden",
      status: 403,
      code: "pro_required",
      detail,
      quota,
      requestId,
    });
}

export function registerSite(app: FastifyInstance) {
  app.get("/api/site/meta", siteHandler(async (req, reply) => {
    return sendJsonWithEtag(req, reply, siteMeta(), { etagPrefix: "meta", cacheControl: "public, max-age=60, s-maxage=60" });
  }));

  if (FEATURES.codexResetMonitor) registerCodexReset(app);

  app.get("/api/site/timeline", siteHandler(async (req, reply) => {
    const q = looseQuery(req);
    const locale = extractLocale(req, q);
    const filters = await parseFilters(q);
    const limit = Math.min(Math.max(Number(q.limit) || 20, 1), 40);
    const excludeSources = q.excludeSources
      ? q.excludeSources.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 200)
      : null;
    const includeSources = q.includeSources
      ? q.includeSources.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 200)
      : null;
    const unfiltered = filters.channel === "all" && !filters.category && !filters.tag && !filters.topic && !q.cursor && !excludeSources?.length && !includeSources?.length;
    const isDefault = unfiltered && limit === 20;
    const [data, hot] = isDefault
      ? await (locale === "en" ? defaultTimelineEn.get() : defaultTimelineZh.get())
      : await Promise.all([
          loadTimeline({
            ...filters,
            cursor: q.cursor || null,
            limit,
            excludeSources: excludeSources?.length ? excludeSources : null,
            includeSources: includeSources?.length ? includeSources : null,
            locale,
          }),
          unfiltered ? loadHotStrip() : null,
        ]);
    const body = { ...data, hot, generatedAt: new Date().toISOString() };
    const hasCustomSources = (excludeSources && excludeSources.length > 0) || (includeSources && includeSources.length > 0);
    const cc = hasCustomSources ? "private, no-cache" : cacheUntil(reply, 60, data.refreshAt);
    return sendJsonWithEtag(req, reply, body, { etagPrefix: `tl-${locale}`, cacheControl: cc, etagOf: { ...data, hot } });
  }));

  app.get("/api/site/pool", siteHandler(async (req, reply) => {
    const q = looseQuery(req);
    const locale = extractLocale(req, q);
    const filters = await parseFilters(q);
    const page = Math.min(Math.max(Number(q.page) || 1, 1), 50);
    const search = q.q?.trim() ? q.q.trim().slice(0, 200) : null;
    const tab = q.tab === "relevance" ? "relevance" : "time";
    const excludeSources = q.excludeSources
      ? q.excludeSources.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 200)
      : null;
    const includeSources = q.includeSources
      ? q.includeSources.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 200)
      : null;
    const data = await loadPool({
      ...filters,
      q: search,
      tab,
      page,
      excludeSources: excludeSources?.length ? excludeSources : null,
      includeSources: includeSources?.length ? includeSources : null,
      locale,
    });
    const { generatedAt: _, ...content } = data;
    const hasCustomSources = (excludeSources && excludeSources.length > 0) || (includeSources && includeSources.length > 0);
    const cacheControl = hasCustomSources ? "private, no-cache" : "public, max-age=60, s-maxage=60";
    return sendJsonWithEtag(req, reply, data, { etagPrefix: `pool-${locale}`, cacheControl, etagOf: content });
  }));

  app.get("/api/site/items/:id", siteHandler(async (req, reply) => {
    const id = (req.params as { id: string }).id;
    const q = looseQuery(req);
    const locale = extractLocale(req, q);
    if (!/^[a-zA-Z0-9_-]{1,80}$/.test(id)) return sendProblem(req, reply, { status: 404, code: "not_found", detail: "item not found" });

    // Agent Content Negotiation: Direct pure Markdown output for LLM tools & Agents
    if (req.headers.accept?.includes("text/markdown") || q.format === "markdown") {
      const md = await exportMarkdown(id);
      if (md) {
        return reply
          .header("Content-Type", "text/markdown; charset=utf-8")
          .header("Cache-Control", "public, max-age=300, s-maxage=300")
          .send(md.body);
      }
    }

    const result = await loadItemDetail(id, new Date(), locale);
    if (result.kind === "not_found") return sendProblem(req, reply, { status: 404, code: "not_found", detail: "item not found", cacheControl: "public, max-age=60" });
    return sendJsonWithEtag(req, reply, siteItemDetail(result.detail, false, locale), { etagPrefix: `item-${locale}`, cacheControl: "public, max-age=60, s-maxage=60" });
  }));

  app.get("/api/site/items/:id/original", siteHandler(async (req, reply) => {
    const id = (req.params as { id: string }).id;
    const q = looseQuery(req);
    const locale = extractLocale(req, q);
    if (!/^[a-zA-Z0-9_-]{1,80}$/.test(id)) return sendProblem(req, reply, { status: 404, code: "not_found", detail: "item not found" });
    const result = await loadItemDetail(id, new Date(), locale);
    if (result.kind === "not_found") return sendProblem(req, reply, { status: 404, code: "not_found", detail: "item not found", cacheControl: "public, max-age=60" });
    return sendJsonWithEtag(req, reply, siteItemDetail(result.detail, true, locale), { etagPrefix: `item-original-${locale}`, cacheControl: "public, max-age=60, s-maxage=60" });
  }));

  app.post("/api/site/items/:id/trace", siteHandler(async (req, reply) => {
    const id = (req.params as { id: string }).id;
    if (!/^[a-zA-Z0-9_-]{1,80}$/.test(id)) return sendProblem(req, reply, { status: 404, code: "not_found", detail: "item not found" });
    const trace = await traceArticlePrimarySource(id);
    reply.header("Cache-Control", "no-store");
    return reply.send({ success: true, trace });
  }));

  app.get("/api/site/stories/:publicId/followups", siteHandler(async (req, reply) => {
    const result = await loadStoryFollowups((req.params as { publicId: string }).publicId);
    if (!result) return sendProblem(req, reply, { status: 404, code: "not_found", detail: "story not found" });
    return reply.header("Cache-Control", "no-store").send(result);
  }));

  app.get("/api/site/groups/:factId/reports", siteHandler(async (req, reply) => {
    const q = looseQuery(req);
    const filters = await parseFilters(q);
    const take = Math.min(Math.max(Number(q.take) || 20, 1), 40);
    const data = await loadGroupReports({ factPublicId: (req.params as { factId: string }).factId, ...filters, cursor: q.cursor || null, take, revision: q.revision || null });
    if (data.kind === "not_found") return sendProblem(req, reply, { status: 404, code: "not_found", detail: "reading group unavailable" });
    if (data.kind === "changed") return sendProblem(req, reply, { status: 409, code: "group_changed", detail: "reading group changed; reload it" });
    reply.header("Cache-Control", "no-store");
    return reply.send(data.body);
  }));

  app.get("/api/site/stories/:publicId/developments", siteHandler(async (req, reply) => {
    const q = looseQuery(req);
    const filters = await parseFilters(q);
    const take = Math.min(Math.max(Number(q.take) || 10, 1), 20);
    const data = await loadDevelopments({ storyPublicId: (req.params as { publicId: string }).publicId, ...filters, cursor: q.cursor || null, take, revision: q.revision || null });
    if (data.kind === "not_found") return sendProblem(req, reply, { status: 404, code: "not_found", detail: "reading group unavailable" });
    if (data.kind === "changed") return sendProblem(req, reply, { status: 409, code: "group_changed", detail: "reading group changed; reload it" });
    reply.header("Cache-Control", "no-store");
    return reply.send(data.body);
  }));

  app.get("/api/site/contact", siteHandler(async (req, reply) => {
    const [contact, makerAvatar] = await Promise.all([loadContact(), loadMakerAvatar()]);
    return sendJsonWithEtag(req, reply, { ...contact, makerAvatar }, { etagPrefix: "contact", cacheControl: "public, max-age=300, s-maxage=300" });
  }));

  app.get("/api/site/stats", siteHandler(async (req, reply) => {
    return sendJsonWithEtag(req, reply, await loadSiteStats(), { etagPrefix: "stats", cacheControl: "public, max-age=300, s-maxage=300" });
  }));

  app.get("/api/site/frontier/stats", siteHandler(async (req, reply) => {
    return sendJsonWithEtag(req, reply, await loadFrontierStats(), { etagPrefix: "frontier-stats", cacheControl: "public, max-age=60, s-maxage=60" });
  }));

  app.get("/api/site/frontier/papers", siteHandler(async (req, reply) => {
    const q = looseQuery(req);
    const data = await loadFrontierFeed({
      topic: q.topic ?? null,
      list: q.list ?? null,
      month: q.month ?? null,
      date: q.date ?? null,
      q: q.q ?? null,
      page: Number(q.page) || 1,
      pageSize: Number(q.pageSize) || 24,
    });
    return sendJsonWithEtag(req, reply, data, { etagPrefix: "frontier-papers", cacheControl: "public, max-age=60, s-maxage=60" });
  }));

  app.get("/api/site/frontier/papers/:slug", siteHandler(async (req, reply) => {
    const slug = (req.params as { slug: string }).slug;
    if (!/^[a-zA-Z0-9_-]{1,120}$/.test(slug)) {
      return sendProblem(req, reply, { status: 404, code: "not_found", detail: "frontier paper not found" });
    }
    const detail = await loadFrontierPaperDetail(slug);
    if (!detail) {
      return sendProblem(req, reply, { status: 404, code: "not_found", detail: "frontier paper not found", cacheControl: "public, max-age=60" });
    }
    return sendJsonWithEtag(req, reply, detail, { etagPrefix: `frontier-paper-${slug}`, cacheControl: "public, max-age=60, s-maxage=60" });
  }));

  app.get("/api/site/frontier/pages/:file", async (req, reply) => {
    const file = (req.params as { file: string }).file;
    if (!/^[a-zA-Z0-9._-]{4,80}\.webp$/.test(file)) {
      return reply.code(404).send("Not found");
    }
    const fullPath = path.join(frontierPagesDir(), file);
    try {
      const buf = await readFile(fullPath);
      return reply
        .header("Content-Type", "image/webp")
        .header("Cache-Control", "public, max-age=31536000, immutable")
        .header("X-Content-Type-Options", "nosniff")
        .send(buf);
    } catch {
      return reply.code(404).send("Not found");
    }
  });

  app.post("/api/site/frontier/papers/:slug/ask", siteHandler(async (req, reply) => {
    const slug = (req.params as { slug: string }).slug;
    if (!/^[a-zA-Z0-9_-]{1,120}$/.test(slug)) {
      return sendProblem(req, reply, { status: 404, code: "not_found", detail: "frontier paper not found" });
    }
    const rl = checkSlidingRateLimit(`frontier-ask:${req.ip}`, 10, 10 * 60_000);
    if (!rl.allowed) {
      return sendProblem(req, reply, { status: 429, code: "rate_limited", detail: "提问过于频繁，请稍后再试", retryAfter: rl.retryAfterSeconds });
    }
    const b = (req.body ?? {}) as { question?: string; locale?: string };
    const question = String(b.question ?? "").trim().slice(0, 1000);
    if (!question) throw new BadRequest("question is required");
    const locale = b.locale === "en" ? "en" : "zh";
    const member = await resolveSiteMember(req);
    const ip = clientIpOf(req);
    const check = peekFrontierQuota({ action: "ask", member, ip });
    if (!check.allowed) {
      return sendProRequired(
        req,
        reply,
        locale === "en"
          ? "Free weekly paper Q&A trial limit (3/week) reached. Upgrade to Personal PRO for unlimited AI paper Q&A."
          : "本周免费论文 AI 提问试用次数（3 次/周）已用完，升级 PRO 个人版即可无限次提问。",
        check.quota,
      );
    }
    const ans = await answerFrontierPaperQuestion(slug, question, locale);
    if (!ans) return sendProblem(req, reply, { status: 404, code: "not_found", detail: "frontier paper not found" });
    const consumed = consumeFrontierQuota({ action: "ask", member, ip });
    if (!consumed.allowed) {
      return sendProRequired(
        req,
        reply,
        locale === "en"
          ? "Free weekly paper Q&A trial limit (3/week) reached. Upgrade to Personal PRO for unlimited AI paper Q&A."
          : "本周免费论文 AI 提问试用次数（3 次/周）已用完，升级 PRO 个人版即可无限次提问。",
        consumed.quota,
      );
    }
    return reply.header("Cache-Control", "no-store").send({ answer: ans.answer, quota: consumed.quota });
  }));

  app.get("/api/site/frontier/papers/:slug/export", siteHandler(async (req, reply) => {
    const slug = (req.params as { slug: string }).slug;
    if (!/^[a-zA-Z0-9_-]{1,120}$/.test(slug)) {
      return sendProblem(req, reply, { status: 404, code: "not_found", detail: "frontier paper not found" });
    }
    const q = looseQuery(req);
    const locale = extractLocale(req, q);
    const member = await resolveSiteMember(req);
    const ip = clientIpOf(req);
    const check = peekFrontierQuota({ action: "export", member, ip });
    if (!check.allowed) {
      return sendProRequired(
        req,
        reply,
        locale === "en"
          ? "Free weekly Markdown export trial limit (3/week) reached. Upgrade to Personal PRO for unlimited Obsidian/Notion exports."
          : "本周免费 Markdown / Obsidian 导出试用次数（3 次/周）已用完，升级 PRO 个人版即可无限次一键导出。",
        check.quota,
      );
    }
    const detail = await loadFrontierPaperDetail(slug);
    if (!detail) {
      return sendProblem(req, reply, { status: 404, code: "not_found", detail: "frontier paper not found" });
    }
    const { markdown, filename } = formatFrontierPaperMarkdown(detail.paper, { locale, siteUrl: config.siteUrl });
    const consumed = consumeFrontierQuota({ action: "export", member, ip });
    if (!consumed.allowed) {
      return sendProRequired(
        req,
        reply,
        locale === "en"
          ? "Free weekly Markdown export trial limit (3/week) reached. Upgrade to Personal PRO for unlimited Obsidian/Notion exports."
          : "本周免费 Markdown / Obsidian 导出试用次数（3 次/周）已用完，升级 PRO 个人版即可无限次一键导出。",
        consumed.quota,
      );
    }
    return reply.header("Cache-Control", "no-store").send({ markdown, filename, quota: consumed.quota });
  }));

  app.get("/api/site/changelog", siteHandler(async (req, reply) => {
    return sendJsonWithEtag(req, reply, loadChangelog(), { etagPrefix: "changelog", cacheControl: "public, max-age=300, s-maxage=300" });
  }));

  app.get("/api/site/items/availability", siteHandler(async (req, reply) => {
    const ids = (looseQuery(req).ids ?? "").split(",").filter(Boolean);
    reply.header("Cache-Control", "no-store");
    return reply.send(await itemAvailability(ids));
  }));

  app.get("/api/site/topics", siteHandler(async (req, reply) => {
    return sendJsonWithEtag(req, reply, { topics: await listTopicSummaries() }, { etagPrefix: "topics", cacheControl: "public, max-age=300, s-maxage=300" });
  }));

  app.get("/api/site/topics/:slug", siteHandler(async (req, reply) => {
    const slug = (req.params as { slug: string }).slug;
    const q = looseQuery(req);
    const locale = extractLocale(req, q);
    const page = Number(q.page ?? 1);
    const data = Number.isInteger(page) ? await loadTopicPage(slug, page, new Date(), locale) : null;
    if (!data) return sendProblem(req, reply, { status: 404, code: "not_found", detail: "topic page not found", cacheControl: "public, max-age=60" });
    return sendJsonWithEtag(req, reply, data, { etagPrefix: `topic-${locale}`, cacheControl: "public, max-age=60, s-maxage=60" });
  }));

  app.get("/api/site/entities", siteHandler(async (req, reply) => {
    const summaries = await listEntitySummaries();
    return sendJsonWithEtag(req, reply, { entities: summaries }, { etagPrefix: "entities", cacheControl: "public, max-age=120, s-maxage=120" });
  }));

  app.get("/api/site/entities/:id", siteHandler(async (req, reply) => {
    const entityId = (req.params as { id: string }).id;
    const dossier = await getEntityDossier(entityId);
    if (!dossier) return sendProblem(req, reply, { status: 404, code: "not_found", detail: "entity dossier not found", cacheControl: "public, max-age=60" });
    return sendJsonWithEtag(req, reply, dossier, { etagPrefix: `dossier-${entityId}`, cacheControl: "public, max-age=60, s-maxage=60" });
  }));

  app.get("/api/site/entities/:id/timeline", siteHandler(async (req, reply) => {
    const entityId = (req.params as { id: string }).id;
    const q = looseQuery(req);
    const limit = Math.max(1, Math.min(100, Number(q.limit) || 50));
    const events = await listEntityTimelineEvents(entityId, limit);
    return sendJsonWithEtag(req, reply, { events }, { etagPrefix: `timeline-${entityId}`, cacheControl: "public, max-age=60, s-maxage=60" });
  }));

  registerFeedback(app);

  app.get("/api/site/library", siteHandler(async (req, reply) => {
    const page = Math.max(1, Number(looseQuery(req).page) || 1);
    const locale = (looseQuery(req).locale as string) === "en" ? "en" : "zh";
    return sendJsonWithEtag(req, reply, await listPublished(page, locale), { etagPrefix: `library-${locale}`, cacheControl: "public, max-age=60, s-maxage=60" });
  }));

  app.get("/api/site/library/:slug", siteHandler(async (req, reply) => {
    const article = await readPublished((req.params as { slug: string }).slug);
    if (!article) return sendProblem(req, reply, { status: 404, code: "not_found", detail: "article not found", cacheControl: "public, max-age=60" });
    return sendJsonWithEtag(req, reply, article, { etagPrefix: "library-article", cacheControl: "public, max-age=60, s-maxage=60" });
  }));

  app.post("/api/site/library/:slug/probes", siteHandler(async (req, reply) => {
    const { slug } = req.params as { slug: string };
    const article = await readPublished(slug);
    if (!article) return sendProblem(req, reply, { status: 404, code: "not_found", detail: "article not found" });

    const body = (req.body ?? {}) as {
      highlightedText?: string;
      question?: string;
      guestEmail?: string;
    };

    if (!body.highlightedText?.trim() || !body.question?.trim()) {
      return sendProblem(req, reply, {
        status: 400,
        code: "invalid_request",
        detail: "highlightedText and question are required",
      });
    }

    if (!article.id) return sendProblem(req, reply, { status: 500, code: "internal_error", detail: "article id missing" });

    const ticket = await submitProbeTicket(article.id, {
      highlightedText: body.highlightedText.trim(),
      question: body.question.trim(),
      guestEmail: body.guestEmail?.trim() || undefined,
    });

    // 异步触发特工调查，不阻塞前台返回
    runProbeInvestigatorAgent(ticket.id).catch((err) => {
      req.log.error({ err, ticketId: ticket.id }, "background probe investigator agent failed");
    });

    return reply.code(201).send({ success: true, ticket });
  }));

  app.get("/api/site/library/:slug/probes", siteHandler(async (req, reply) => {
    const { slug } = req.params as { slug: string };
    const article = await readPublished(slug);
    if (!article || !article.id) return sendProblem(req, reply, { status: 404, code: "not_found", detail: "article not found" });

    const probes = await listProbesByArticle(article.id, "answered");
    return reply.send({ probes });
  }));

  app.get("/api/site/library/:slug/manifest", siteHandler(async (req, reply) => {
    const { slug } = req.params as { slug: string };
    const article = await readPublished(slug);
    if (!article || !article.id) return sendProblem(req, reply, { status: 404, code: "not_found", detail: "article not found" });

    let manifest = await getBookManifest(article.id, article.title, article.slug, article.summary);
    if (manifest.totalChapters === 0) {
      const source = await markdownSource(article.id);
      if (source?.markdown) {
        await upsertBookChapter({
          bookId: article.id,
          volumeTitle: "正文卷",
          chapterIndex: 1,
          title: article.title,
          summary: article.summary,
          markdown: source.markdown,
        });
        manifest = await getBookManifest(article.id, article.title, article.slug, article.summary);
      }
    }
    return reply.send(manifest);
  }));

  app.get("/api/site/library/:slug/chapters/:chapterId", siteHandler(async (req, reply) => {
    const { slug, chapterId } = req.params as { slug: string; chapterId: string };
    const article = await readPublished(slug);
    if (!article || !article.id) return sendProblem(req, reply, { status: 404, code: "not_found", detail: "article not found" });

    if (chapterId === "first") {
      const chapters = await listBookChapters(article.id);
      if (chapters[0]) return reply.send(chapters[0]);
      // If none yet, trigger creation from markdown source
      const source = await markdownSource(article.id);
      if (source?.markdown) {
        const created = await upsertBookChapter({
          bookId: article.id,
          volumeTitle: "正文卷",
          chapterIndex: 1,
          title: article.title,
          summary: article.summary,
          markdown: source.markdown,
        });
        return reply.send(created);
      }
      return sendProblem(req, reply, { status: 404, code: "not_found", detail: "chapter not found" });
    }

    const chapter = await getChapterById(chapterId);
    if (!chapter) return sendProblem(req, reply, { status: 404, code: "not_found", detail: "chapter not found" });
    return reply.send(chapter);
  }));

  app.get("/api/site/library/:slug/epub", siteHandler(async (req, reply) => {
    const { slug } = req.params as { slug: string };
    const epubBuffer = await generateEpub(slug);
    if (!epubBuffer) {
      return sendProblem(req, reply, { status: 404, code: "not_found", detail: "eBook or article not found" });
    }
    return reply
      .header("Content-Type", "application/epub+zip")
      .header("Content-Disposition", `attachment; filename="${encodeURIComponent(slug)}.epub"`)
      .header("Cache-Control", "public, max-age=300, s-maxage=300")
      .send(epubBuffer);
  }));


  app.get("/api/site/hot", siteHandler(async (req, reply) => {
    const data = await loadHot();
    return sendJsonWithEtag(req, reply, data, { etagPrefix: "hot", cacheControl: "public, max-age=30, s-maxage=30" });
  }));

  app.get("/api/site/stories/:publicId", siteHandler(async (req, reply) => {
    const publicId = (req.params as { publicId: string }).publicId;
    const found = await resolveStory(publicId);
    if (found.kind === "merged") {
      return reply.code(308).header("Location", `/api/site/stories/${found.target}`).header("Cache-Control", "public, max-age=300").send({ mergedInto: found.target });
    }
    if (found.kind === "not_found") return sendProblem(req, reply, { status: 404, code: "not_found", detail: "story not found", cacheControl: "public, max-age=60" });
    const data = await loadStoryDetail(found.storyId);
    if (!data) return sendProblem(req, reply, { status: 404, code: "not_found", detail: "story not public", cacheControl: "public, max-age=60" });
    return sendJsonWithEtag(req, reply, data, { etagPrefix: "story", cacheControl: "public, max-age=60, s-maxage=60" });
  }));

  app.get("/api/site/reports/:kind", siteHandler(async (req, reply) => {
    const kind = (req.params as { kind: string }).kind;
    if (!["daily", "weekly", "monthly"].includes(kind)) return sendProblem(req, reply, { status: 404, code: "not_found", detail: "unknown report kind" });
    const data = await listReports(kind as ReportKind);
    return sendJsonWithEtag(req, reply, { kind, items: data }, { etagPrefix: "reports", cacheControl: "public, max-age=60, s-maxage=60" });
  }));

  // The latest report page needs its archive selector and the report in one HTTP request.
  app.get("/api/site/reports/:kind/latest-page", siteHandler(async (req, reply) => {
    const kind = (req.params as { kind: string }).kind;
    const q = looseQuery(req);
    const locale = extractLocale(req, q);
    if (!["daily", "weekly", "monthly"].includes(kind)) return sendProblem(req, reply, { status: 404, code: "not_found", detail: "unknown report kind" });
    const index = await listReports(kind as ReportKind);
    const report = index[0] ? await loadReport(kind as ReportKind, index[0].key, locale) : null;
    return sendJsonWithEtag(req, reply, { index: reportNavigation(kind as ReportKind, index, report?.key ?? ""), report }, { etagPrefix: `report-latest-${locale}`, cacheControl: "public, max-age=60, s-maxage=60" });
  }));

  app.get("/api/site/reports/:kind/navigation/:key", siteHandler(async (req, reply) => {
    const { kind, key } = req.params as { kind: string; key: string };
    if (!["daily", "weekly", "monthly"].includes(kind) || !/^\d{4}-(\d{2}(-\d{2})?|W\d{2})$/.test(key)) return sendProblem(req, reply, { status: 404, code: "not_found", detail: "report not found" });
    return sendJsonWithEtag(req, reply, { items: await loadReportNavigation(kind as ReportKind, key) }, { etagPrefix: "report-navigation", cacheControl: "public, max-age=60, s-maxage=60" });
  }));

  app.get("/api/site/reports/daily/months/:month", siteHandler(async (req, reply) => {
    const { month } = req.params as { month: string };
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return sendProblem(req, reply, { status: 404, code: "not_found", detail: "month not found" });
    return sendJsonWithEtag(req, reply, { items: await loadReportMonth("daily", month) }, { etagPrefix: "report-month", cacheControl: "public, max-age=60, s-maxage=60" });
  }));

  app.get("/api/site/reports/:kind/:key", siteHandler(async (req, reply) => {
    const { kind, key } = req.params as { kind: string; key: string };
    const q = looseQuery(req);
    const locale = extractLocale(req, q);
    if (!["daily", "weekly", "monthly"].includes(kind) || !/^\d{4}-(\d{2}(-\d{2})?|W\d{2})$/.test(key)) {
      return sendProblem(req, reply, { status: 404, code: "not_found", detail: "report not found" });
    }
    const data = await loadReport(kind as ReportKind, key, locale);
    if (!data) return sendProblem(req, reply, { status: 404, code: "not_found", detail: "report not found", cacheControl: "public, max-age=60" });
    return sendJsonWithEtag(req, reply, data, { etagPrefix: `report-${locale}`, cacheControl: "public, max-age=120, s-maxage=120" });
  }));

  // Markdown export: attachment, 404 when there is nothing to export (same predicate as the button).
  const markdownExportHandler = siteHandler(async (req, reply) => {
    const id = (req.params as { id: string }).id;
    if (!/^[a-zA-Z0-9_-]{1,80}$/.test(id)) return reply.code(404).type("text/plain; charset=utf-8").send("Not found");
    const md = await exportMarkdown(id);
    if (!md) return reply.code(404).header("Cache-Control", "public, max-age=60").type("text/plain; charset=utf-8").send("Not found");
    return reply
      .header("Content-Type", "text/markdown; charset=utf-8")
      .header("Content-Disposition", `attachment; filename="${md.filename}"`)
      .header("Cache-Control", "public, max-age=300, s-maxage=300")
      .header("X-Robots-Tag", "noindex")
      .send(md.body);
  });
  app.get("/items/:id/markdown", markdownExportHandler);
  app.get("/api/site/items/:id/markdown", markdownExportHandler);
}

/** The Codex reset monitor's page data (an optional module, industry/features.ts). */
function registerCodexReset(app: FastifyInstance) {
  app.get("/api/site/codex-reset", siteHandler(async (req, reply) => {
    return sendJsonWithEtag(req, reply, await loadSiteCodexResetPage(), { etagPrefix: "codex-page", cacheControl: "public, max-age=30, s-maxage=30" });
  }));

  app.get("/api/site/codex-reset/days/:date", siteHandler(async (req, reply) => {
    const { date } = req.params as { date: string };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date) return sendProblem(req, reply, { status: 404, code: "not_found", detail: "date not found" });
    return sendJsonWithEtag(req, reply, await loadSiteCodexResetDay(date), { etagPrefix: "codex-day", cacheControl: "no-store" });
  }));

  // Foreground polling from /codex-reset (every open tab, once a minute): the edge answers the tabs
  // of the same 15 s, and the process reads the database at most every 5 s.
  app.get("/api/site/codex-reset/version", siteHandler(async (req, reply) => {
    return sendJsonWithEtag(req, reply, await codexVersion.get(), { etagPrefix: "codex-version", cacheControl: "public, max-age=0, s-maxage=15" });
  }));
}
