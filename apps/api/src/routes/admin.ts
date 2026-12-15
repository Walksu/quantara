// /api/admin/*: queries are GET, creation POST, edits PATCH, business commands POST.
// Every route goes through adminHandler (session + CSRF); manual changes are audited in the modules.
import { readFile } from "node:fs/promises";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { actorOf } from "@aihot/backend/admin/auth";

import { importSelectBenchRun, listSelectBenchRuns, selectBenchRun } from "@aihot/backend/admin/selectbench";
import { modelsOverview, switchModel } from "@aihot/backend/admin/models";
import { setDynamicModelConfig, testModelConnection } from "@aihot/backend/admin/model-config";

import { contentChain, detachFromFact, mergeStories, overrideFields, rerun, searchContent, setSeoIndexed, setVisibility } from "@aihot/backend/admin/content";
import { banSource, eraseFeedback, feedbackScreenshot, listFeedback, unbanSource, updateFeedback } from "@aihot/backend/admin/feedback";
import { listMonitorEvents, listMonitorPosts, relinkPost, resolveMonitorPost, reviewReceipt, setWithdrawn, updateMonitorEvent } from "@aihot/backend/admin/monitor";
import { releaseReceipt, requeueFailedArticles, resolveDelivery, runsOverview } from "@aihot/backend/admin/runs";
import { getXProviderSettings, listBudgets, listTargets, replaceContactQr, setTargetEnabled, updateBudget, updateXProviderSettings } from "@aihot/backend/admin/settings";
import { createSource, fetchNow, listSources, previewSource, sourceDetail, updateSource } from "@aihot/backend/admin/sources";
import { sql } from "@aihot/backend/db";
import { loadContact } from "@aihot/backend/site/contact";
import { sendProblem } from "../http/respond.ts";
import { adminHandler } from "./admin-auth.ts";
import { registerLibraryAdmin } from "./library.ts";
import { getAdminFrontierOverview, runFrontierPipeline, upsertScholarWatchlist } from "@aihot/backend/frontier/pipeline";
import { enqueueFrontierReviewJob, getFrontierQueueStatus } from "@aihot/backend/jobs/frontier";
import {
  executeRadarScoutRun,
  approveRadarInvestigation,
  rejectRadarInvestigation,
  MCTSHypothesisEngine,
  auditArxivPaper,
  DualBrainOrchestrator,
} from "@aihot/backend/agent/index";
import {
  createControlApiKey,
  listControlApiKeys,
  revokeControlApiKey,
  toggleControlApiKey,
} from "@aihot/backend/control/auth";
import {
  getCommerceKpi,
  listCommerceOrders,
  listCommerceMembers,
  adjustMemberAccess,
  syncCommerceOrder,
} from "@aihot/backend/admin/commerce";
import type { AdjustMemberInput } from "@aihot/contracts";

type Q = Record<string, string | undefined>;
const q = (req: FastifyRequest) => req.query as Q;
const body = <T = Record<string, unknown>>(req: FastifyRequest) => (req.body ?? {}) as T;
const param = (req: FastifyRequest, name: string) => (req.params as Record<string, string>)[name]!;
const notFound = (req: FastifyRequest, reply: FastifyReply) => sendProblem(req, reply, { status: 404, code: "not_found", detail: "Not found." });
const orNotFound = <T>(req: FastifyRequest, reply: FastifyReply, value: T | null) => (value === null || value === undefined ? notFound(req, reply) : value);
const page = (req: FastifyRequest) => Math.max(1, Number(q(req).page) || 1);

function decodeImage(dataUrl: unknown): Buffer {
  const m = /^data:image\/(png|jpeg|webp);base64,(.+)$/s.exec(String(dataUrl ?? ""));
  if (!m) throw Object.assign(new Error("image must be a PNG, JPEG or WebP data URL"), { statusCode: 400 });
  return Buffer.from(m[2]!, "base64");
}

export function registerAdmin(app: FastifyInstance) {
  registerLibraryAdmin(app);

  // Sources (F18)
  app.get("/api/admin/sources", adminHandler(async (req) => {
    const f = q(req);
    return listSources({ q: f.q, kind: f.kind, health: f.health, mode: f.mode, enabled: f.enabled as "true" | "false" | undefined, page: page(req) });
  }));
  app.post("/api/admin/sources", adminHandler(async (req, _reply, admin) => createSource(body(req), actorOf(admin))));
  app.post("/api/admin/sources/preview", adminHandler(async (req) => previewSource(body(req) as never)));
  app.get("/api/admin/sources/:id", adminHandler(async (req, reply) => orNotFound(req, reply, await sourceDetail(param(req, "id")))));
  app.patch("/api/admin/sources/:id", adminHandler(async (req, reply, admin) => {
    const b = body<{ patch: unknown; version: string; reason?: string }>(req);
    return orNotFound(req, reply, await updateSource(param(req, "id"), b, actorOf(admin)));
  }));
  app.post("/api/admin/sources/:id/preview", adminHandler(async (req, reply) => {
    const [s] = await sql`SELECT * FROM sources WHERE id = ${param(req, "id")}`;
    return s ? previewSource(s as never) : notFound(req, reply);
  }));
  app.post("/api/admin/sources/:id/fetch", adminHandler(async (req, reply, admin) => orNotFound(req, reply, await fetchNow(param(req, "id"), actorOf(admin)))));

  // Content and events (F19)
  app.get("/api/admin/content", adminHandler(async (req) => ({ rows: await searchContent(q(req).q ?? "") })));
  app.get("/api/admin/content/:id", adminHandler(async (req, reply) => orNotFound(req, reply, await contentChain(param(req, "id")))));
  app.post("/api/admin/content/:id/visibility", adminHandler(async (req, _reply, admin) => setVisibility(param(req, "id"), body(req) as never, actorOf(admin))));
  app.post("/api/admin/content/:id/seo", adminHandler(async (req, reply, admin) => orNotFound(req, reply, await setSeoIndexed(param(req, "id"), body(req) as never, actorOf(admin)))));
  app.post("/api/admin/content/:id/override", adminHandler(async (req, _reply, admin) => overrideFields(param(req, "id"), body(req) as never, actorOf(admin))));
  app.post("/api/admin/content/:id/rerun", adminHandler(async (req, reply, admin) => {
    const b = body<{ step: "extract" | "analyze" | "group" }>(req);
    const requestId = String(req.headers["idempotency-key"] ?? "");
    return orNotFound(req, reply, await rerun(param(req, "id"), b.step, requestId, actorOf(admin)));
  }));
  app.post("/api/admin/content/:id/detach", adminHandler(async (req, _reply, admin) => detachFromFact(param(req, "id"), String(body(req).reason ?? ""), actorOf(admin))));
  app.post("/api/admin/stories/merge", adminHandler(async (req, _reply, admin) => {
    const b = body<{ from: number; into: number; reason: string }>(req);
    return mergeStories(Number(b.from), Number(b.into), b.reason, actorOf(admin));
  }));

  // Feedback
  app.get("/api/admin/feedback", adminHandler(async (req) => listFeedback({ status: q(req).status, q: q(req).q, page: page(req) })));
  app.patch("/api/admin/feedback/:id", adminHandler(async (req, reply, admin) => orNotFound(req, reply, await updateFeedback(Number(param(req, "id")), body(req) as never, actorOf(admin)))));
  app.post("/api/admin/feedback/:id/erase", adminHandler(async (req, reply, admin) => orNotFound(req, reply, await eraseFeedback(Number(param(req, "id")), String(body(req).reason ?? ""), actorOf(admin)))));
  app.get("/api/admin/feedback/:id/screenshot", adminHandler(async (req, reply) => {
    const file = await feedbackScreenshot(Number(param(req, "id")));
    const data = file ? await readFile(file).catch(() => null) : null;
    if (!data) return notFound(req, reply);
    const ext = file!.split(".").pop();
    return reply.type(ext === "jpeg" || ext === "jpg" ? "image/jpeg" : `image/${ext}`).send(data);
  }));
  app.post("/api/admin/feedback-bans", adminHandler(async (req, reply, admin) => {
    const b = body<{ sourceHash: string; reason: string }>(req);
    await banSource(b.sourceHash, b.reason, actorOf(admin));
    return reply.code(204).send();
  }));
  app.delete("/api/admin/feedback-bans/:hash", adminHandler(async (req, reply, admin) => {
    await unbanSource(param(req, "hash"), actorOf(admin));
    return reply.code(204).send();
  }));

  // Runs (F20)
  app.get("/api/admin/runs", adminHandler(async () => runsOverview()));
  app.post("/api/admin/receipts/:id/release", adminHandler(async (req, reply, admin) => orNotFound(req, reply, await releaseReceipt(Number(param(req, "id")), body(req) as never, actorOf(admin)))));
  app.post("/api/admin/deliveries/:id/resolve", adminHandler(async (req, reply, admin) => orNotFound(req, reply, await resolveDelivery(Number(param(req, "id")), body(req) as never, actorOf(admin)))));
  app.post("/api/admin/processing/requeue", adminHandler(async (req, _reply, admin) => requeueFailedArticles(body(req) as never, actorOf(admin))));

  // Reset monitor corrections (F12)
  app.get("/api/admin/monitor/events", adminHandler(async (req) => listMonitorEvents({ withdrawn: q(req).withdrawn === "1" })));
  app.get("/api/admin/monitor/posts", adminHandler(async (req) => listMonitorPosts({ filter: q(req).filter as never, page: page(req) })));
  app.patch("/api/admin/monitor/events/:id", adminHandler(async (req, reply, admin) => orNotFound(req, reply, await updateMonitorEvent(param(req, "id"), body(req) as never, actorOf(admin)))));
  app.post("/api/admin/monitor/events/:id/receipt-review", adminHandler(async (req, reply, admin) => orNotFound(req, reply, await reviewReceipt(param(req, "id"), body(req) as never, actorOf(admin)))));
  app.post("/api/admin/monitor/events/:id/withdrawn", adminHandler(async (req, reply, admin) => orNotFound(req, reply, await setWithdrawn(param(req, "id"), body(req) as never, actorOf(admin)))));
  app.post("/api/admin/monitor/relink", adminHandler(async (req, _reply, admin) => relinkPost(body(req) as never, actorOf(admin))));
  app.post("/api/admin/monitor/posts/:id/resolve", adminHandler(async (req, reply, admin) => orNotFound(req, reply, await resolveMonitorPost(param(req, "id"), body(req) as never, actorOf(admin)))));

  // Settings
  app.get("/api/admin/settings", adminHandler(async () => ({
    contact: await loadContact(),
    targets: await listTargets(),
    budgets: await listBudgets(),
    xProvider: await getXProviderSettings(),
  })));
  app.post("/api/admin/settings/x-provider", adminHandler(async (req, _reply, admin) => {
    const b = body<{
      activeProvider: "socialdata" | "twitterapi_io";
      socialdataApiKey?: string | null;
      twitterapiIoApiKey?: string | null;
      pollingIntervalMinutes?: number;
      reason: string;
    }>(req);
    return updateXProviderSettings(b, actorOf(admin));
  }));
  app.post("/api/admin/settings/contact-qr", adminHandler(async (req, _reply, admin) => {
    const b = body<{ slot: "wechatQr" | "feishuQr"; image: string }>(req);
    return replaceContactQr({ slot: b.slot, data: decodeImage(b.image) }, actorOf(admin));
  }));
  app.post("/api/admin/notify-targets/:key", adminHandler(async (req, reply, admin) => {
    const b = body<{ enabled: boolean; reason: string }>(req);
    return orNotFound(req, reply, await setTargetEnabled(param(req, "key"), !!b.enabled, b.reason, actorOf(admin)));
  }));
  app.put("/api/admin/budgets/:service", adminHandler(async (req, _reply, admin) => updateBudget(param(req, "service"), body(req) as never, actorOf(admin))));


  // Models and evaluation (F20)
  app.get("/api/admin/models", adminHandler(async (req) => modelsOverview(Math.min(90, Number(q(req).days) || 7))));
  app.put("/api/admin/models/main-config", adminHandler(async (req, _reply, admin) => {
    const b = body<{
      provider?: string;
      baseUrl: string;
      apiKey?: string;
      model: string;
      jsonMode?: boolean;
      extraJson?: string | null;
    }>(req);
    return setDynamicModelConfig(b, actorOf(admin));
  }));
  app.post("/api/admin/models/test-connection", adminHandler(async (req) => {
    const b = body<{
      baseUrl: string;
      apiKey?: string;
      model: string;
      extraJson?: string | null;
    }>(req);
    return testModelConnection(b);
  }));
  app.post("/api/admin/models/:capability", adminHandler(async (req, _reply, admin) => {
    const b = body<{ model: string | null; reason: string }>(req);
    return switchModel(param(req, "capability"), b.model ?? null, String(b.reason ?? ""), actorOf(admin));
  }));

  // SelectBench
  app.get("/api/admin/selectbench", adminHandler(async () => ({ runs: await listSelectBenchRuns() })));
  app.get("/api/admin/selectbench/:id", adminHandler(async (req, reply) => {
    const f = q(req);
    return orNotFound(req, reply, await selectBenchRun(param(req, "id"), { model: f.model, outcome: f.outcome, stratum: f.stratum, disagree: f.disagree === "1" }));
  }));
  app.post("/api/admin/selectbench/import", adminHandler(async (req, _reply, admin) => {
    const b = body<{ label: string; report: unknown }>(req);
    return importSelectBenchRun(b.report, String(b.label || "导入的对比运行"), actorOf(admin));
  }));

  // Attention counts for the navigation.
  app.get("/api/admin/nav-counts", adminHandler(async () => {
    const [c] = await sql<Record<string, number>[]>`
      SELECT (SELECT count(*)::int FROM feedback WHERE status = 'new') AS feedback,
             (SELECT count(*)::int FROM sources WHERE enabled AND health = 'failing') AS sources,
             (SELECT count(*)::int FROM receipts WHERE status = 'unknown') + (SELECT count(*)::int FROM deliveries WHERE status = 'unknown') AS runs,
             (SELECT count(*)::int FROM monitor_posts WHERE (recognition->>'needsReview')::boolean IS TRUE AND (recognition->>'reviewed')::boolean IS NOT TRUE AND processed_at > now() - interval '7 days')
               + (SELECT count(*)::int FROM monitor_posts WHERE processed_at IS NULL AND collected_at < now() - interval '20 minutes') AS monitor`;
    return c;
  }));

  // Radar Topic Hunter (方案三)
  app.get("/api/admin/radar/investigations", adminHandler(async (req) => {
    const f = q(req);
    const status = f.status;
    const rows = await sql`
      SELECT id, signal_type, signal_source_url, title, status, metrics_summary, dossier_json,
             article_id, sync_feishu, reviewed_at, reviewed_by, created_at
      FROM radar_investigations
      WHERE (${status ?? null}::text IS NULL OR status = ${status ?? null})
      ORDER BY created_at DESC LIMIT 50
    `;
    return { rows };
  }));

  app.post("/api/admin/radar/scout-now", adminHandler(async () => {
    const result = await executeRadarScoutRun();
    return result ? { ok: true, investigation: result } : { ok: false, message: "暂无未立项的新信号" };
  }));

  app.post("/api/admin/radar/investigations/:id/approve", adminHandler(async (req, reply, admin) => {
    const id = param(req, "id");
    const b = body<{ syncFeishu?: boolean }>(req);
    const ok = await approveRadarInvestigation(id, actorOf(admin), { syncFeishu: b.syncFeishu ?? true });
    return ok ? { ok: true } : notFound(req, reply);
  }));

  app.post("/api/admin/radar/investigations/:id/reject", adminHandler(async (req, reply, admin) => {
    const id = param(req, "id");
    const ok = await rejectRadarInvestigation(id, actorOf(admin));
    return ok ? { ok: true } : notFound(req, reply);
  }));

  // Agent Cognition: MCTS Tree Search, ArXiv Formula Auditor & Dual-Brain
  app.post("/api/admin/agent/mcts/explore", adminHandler(async (req) => {
    const b = body<{ claim: string; stepBudget?: number; maxDepth?: number }>(req);
    if (!b.claim?.trim()) throw Object.assign(new Error("请提供待推演的核心命题 (claim)"), { statusCode: 400 });
    const engine = new MCTSHypothesisEngine(b.claim.trim(), {
      stepBudget: b.stepBudget ?? 10,
      maxDepth: b.maxDepth ?? 3,
    });
    return engine.runFullSearch();
  }));

  app.post("/api/admin/agent/arxiv/audit", adminHandler(async (req) => {
    const b = body<{ latexContent: string; title?: string; arxivId?: string }>(req);
    if (!b.latexContent?.trim()) throw Object.assign(new Error("请提供 LaTeX 论文源码内容"), { statusCode: 400 });
    return auditArxivPaper({
      latexContent: b.latexContent,
      paperTitle: b.title,
      arxivId: b.arxivId,
    });
  }));

  app.post("/api/admin/agent/dual-brain/purify", adminHandler(async (req) => {
    const b = body<{ topic: string; rawTexts: Array<{ text: string; source: string }>; codeSnippets?: string[] }>(req);
    if (!b.topic?.trim()) throw Object.assign(new Error("请提供调研主题 (topic)"), { statusCode: 400 });
    const orchestrator = new DualBrainOrchestrator();
    return orchestrator.runDualBrainPipeline({
      topic: b.topic.trim(),
      rawTexts: b.rawTexts || [],
      codeSnippets: b.codeSnippets,
    });
  }));

  // Audit trail
  app.get("/api/admin/audit", adminHandler(async (req) => {
    const f = q(req);
    const rows = await sql`
      SELECT id, created_at, actor, action, subject, reason, before, after FROM audit_log
      WHERE (${f.subject ?? null}::text IS NULL OR subject = ${f.subject ?? null}) AND (${f.action ?? null}::text IS NULL OR action LIKE ${`${f.action ?? ""}%`})
      ORDER BY created_at DESC LIMIT 100 OFFSET ${(page(req) - 1) * 100}`;
    return { page: page(req), rows };
  }));

  // Control API Keys for Agents & Automation
  app.get("/api/admin/control-keys", adminHandler(async () => {
    return { keys: await listControlApiKeys() };
  }));

  app.post("/api/admin/control-keys", adminHandler(async (req) => {
    const b = body<{ name?: string; scopes?: any[]; ipWhitelist?: string[]; rateLimitPerMin?: number }>(req);
    if (!b.name || typeof b.name !== "string") {
      throw Object.assign(new Error("Key 'name' is required."), { statusCode: 400 });
    }
    return await createControlApiKey({
      name: b.name.trim(),
      scopes: b.scopes,
      ipWhitelist: b.ipWhitelist,
      rateLimitPerMin: b.rateLimitPerMin,
    });
  }));

  app.delete("/api/admin/control-keys/:keyId", adminHandler(async (req, reply) => {
    const keyId = param(req, "keyId");
    const ok = await revokeControlApiKey(keyId);
    return ok ? { ok: true, revokedKeyId: keyId } : notFound(req, reply);
  }));

  app.patch("/api/admin/control-keys/:keyId", adminHandler(async (req, reply) => {
    const keyId = param(req, "keyId");
    const b = body<{ isActive?: boolean }>(req);
    const isActive = b.isActive !== false;
    const ok = await toggleControlApiKey(keyId, isActive);
    return ok ? { ok: true, keyId, isActive } : notFound(req, reply);
  }));

  // Commerce & Membership Dashboard
  app.get("/api/admin/commerce/kpi", adminHandler(async () => {
    return getCommerceKpi();
  }));

  app.get("/api/admin/commerce/orders", adminHandler(async (req) => {
    const f = q(req);
    return listCommerceOrders({
      q: f.q,
      provider: f.provider,
      status: f.status,
      page: Number(f.page) || 1,
      pageSize: Number(f.pageSize) || 20,
    });
  }));

  app.get("/api/admin/commerce/members", adminHandler(async (req) => {
    const f = q(req);
    return listCommerceMembers({
      q: f.q,
      tier: f.tier,
      page: Number(f.page) || 1,
      pageSize: Number(f.pageSize) || 20,
    });
  }));

  app.post("/api/admin/commerce/members/:id/adjust", adminHandler(async (req, _reply, admin) => {
    const memberId = param(req, "id");
    const b = body<AdjustMemberInput>(req);
    return adjustMemberAccess(memberId, b, actorOf(admin));
  }));

  app.post("/api/admin/commerce/orders/:id/sync", adminHandler(async (req) => {
    const orderId = param(req, "id");
    return syncCommerceOrder(orderId);
  }));

  // Frontier Research 4-Layer Funnel & Review Console
  app.get("/api/admin/frontier/overview", adminHandler(async (req) => {
    const f = q(req);
    return getAdminFrontierOverview({ issueDate: f.issueDate, stage: f.stage });
  }));

  app.get("/api/admin/frontier/queue-status", adminHandler(async (req) => {
    const sinceId = Number(q(req).sinceId ?? 0);
    return getFrontierQueueStatus({ sinceId });
  }));

  app.post("/api/admin/frontier/run", adminHandler(async (req) => {
    const b = body<{ issueDate?: string; topLimit?: number; skipLlm?: boolean }>(req);
    return runFrontierPipeline({ issueDate: b.issueDate, topLimit: b.topLimit, skipLlm: b.skipLlm });
  }));

  app.post("/api/admin/frontier/candidates/:id/approve", adminHandler(async (req, reply, admin) => {
    const id = Number(param(req, "id"));
    const b = body<{ tags?: string[]; note?: string; topicId?: string; readingListIds?: string[]; featured?: boolean }>(req);
    const queued = await enqueueFrontierReviewJob({
      candidateId: id,
      action: "approve",
      actor: actorOf(admin),
      payload: b,
    });
    if (!queued) return orNotFound(req, reply, queued);
    return reply.code(202).send(queued);
  }));

  app.post("/api/admin/frontier/batch-approve", adminHandler(async (req, reply, admin) => {
    const b = body<{
      items?: Array<{ id: number; topicId?: string; readingListIds?: string[]; tags?: string[]; note?: string }>;
    }>(req);
    if (!Array.isArray(b.items) || b.items.length === 0) {
      return sendProblem(req, reply, { status: 400, code: "bad_request", detail: "No candidates provided for batch approval." });
    }
    const queued = await enqueueFrontierReviewJob({
      action: "batch_approve",
      actor: actorOf(admin),
      payload: { items: b.items },
    });
    return reply.code(202).send({ ...queued, count: b.items.length });
  }));

  app.post("/api/admin/frontier/candidates/:id/reject", adminHandler(async (req, reply, admin) => {
    const id = Number(param(req, "id"));
    const b = body<{ tags?: string[]; note?: string }>(req);
    const queued = await enqueueFrontierReviewJob({
      candidateId: id,
      action: "reject",
      actor: actorOf(admin),
      payload: b,
    });
    if (!queued) return orNotFound(req, reply, queued);
    return reply.code(202).send(queued);
  }));

  app.post("/api/admin/frontier/candidates/:id/feature", adminHandler(async (req, reply, admin) => {
    const id = Number(param(req, "id"));
    const queued = await enqueueFrontierReviewJob({
      candidateId: id,
      action: "feature",
      actor: actorOf(admin),
    });
    if (!queued) return orNotFound(req, reply, queued);
    return reply.code(202).send(queued);
  }));

  app.post("/api/admin/frontier/candidates/:id/rescue", adminHandler(async (req, reply, admin) => {
    const id = Number(param(req, "id"));
    const queued = await enqueueFrontierReviewJob({
      candidateId: id,
      action: "rescue",
      actor: actorOf(admin),
    });
    if (!queued) return orNotFound(req, reply, queued);
    return reply.code(202).send(queued);
  }));

  app.patch("/api/admin/frontier/candidates/:id/labels", adminHandler(async (req, reply, admin) => {
    const id = Number(param(req, "id"));
    const b = body<{ topicId?: string; readingListIds?: string[]; tags?: string[]; note?: string }>(req);
    const queued = await enqueueFrontierReviewJob({
      candidateId: id,
      action: "labels",
      actor: actorOf(admin),
      payload: b,
    });
    if (!queued) return orNotFound(req, reply, queued);
    return reply.code(202).send(queued);
  }));

  app.post("/api/admin/frontier/scholars", adminHandler(async (req) => {
    const b = body<{ handle: string; displayName?: string; affiliation?: string; category?: "researcher" | "lab" | "curator"; weight?: number; enabled?: boolean }>(req);
    return upsertScholarWatchlist(b);
  }));
}
