import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type { AnnotationStatus, InterviewStatus } from "@aihot/contracts/interviews";
import {
  deleteInterview,
  getAdminById,
  getApprovedById,
  getInterviewTranscript,
  getSimulationById,
  listAdmin,
  listApproved,
  saveInterviewTranscript,
  updateInterviewTranscriptStatus,
  updateMeta,
} from "@aihot/backend/interviews/store";
import { fetchVideoTranscript } from "@aihot/backend/interviews/transcript";
import { enqueue, QUEUES } from "@aihot/backend/jobs/queue";
import {
  approveAnnotation,
  deconstructInterview,
  listInterviewAnnotations,
  listRadarLeads,
  rejectAnnotation,
  scoutRadarLead,
} from "@aihot/backend/agent/interviews/runner";
import { executeInSandbox } from "@aihot/backend/agent/sandbox/executor";
import { actorOf } from "@aihot/backend/admin/auth";
import { looseQuery, sendJsonWithEtag, sendProblem } from "../http/respond.ts";
import { adminHandler } from "./admin-auth.ts";
import { siteHandler } from "./site.ts";

const param = (req: FastifyRequest, name: string) => (req.params as Record<string, string>)[name]!;
const notFound = (req: FastifyRequest, reply: FastifyReply) =>
  sendProblem(req, reply, { status: 404, code: "not_found", detail: "Not found." });
const orNotFound = <T>(req: FastifyRequest, reply: FastifyReply, value: T | null) =>
  value === null || value === undefined ? notFound(req, reply) : value;

export function registerInterviewsSite(app: FastifyInstance) {
  app.get("/api/site/interviews", siteHandler(async (req, reply) => {
    const q = looseQuery(req);
    const locale = (q.locale === "en" || (req.headers["x-aihot-locale"] as string)?.startsWith("en")) ? "en" : "zh";
    const page = Math.max(1, Number(q.page) || 1);
    const category = q.category ? String(q.category).trim() : undefined;
    const data = await listApproved(page, undefined, locale, category);
    return sendJsonWithEtag(req, reply, data, {
      etagPrefix: `interviews-${locale}-${category || "all"}`,
      cacheControl: "public, max-age=60, s-maxage=60",
    });
  }));

  app.get("/api/site/interviews/:id", siteHandler(async (req, reply) => {
    const id = param(req, "id");
    const q = looseQuery(req);
    const locale = (q.locale === "en" || (req.headers["x-aihot-locale"] as string)?.startsWith("en")) ? "en" : "zh";
    const item = await getApprovedById(id, locale);
    if (!item) {
      return sendProblem(req, reply, {
        status: 404,
        code: "not_found",
        detail: "interview not found",
        cacheControl: "public, max-age=60",
      });
    }
    return sendJsonWithEtag(req, reply, item, {
      etagPrefix: `interview-detail-${locale}`,
      cacheControl: "public, max-age=60, s-maxage=60",
    });
  }));

  app.post("/api/site/interviews/simulations/:id/run", siteHandler(async (req, reply) => {
    const id = param(req, "id");
    const simulation = await getSimulationById(id);
    if (!simulation) {
      return sendProblem(req, reply, {
        status: 404,
        code: "not_found",
        detail: "simulation not found",
      });
    }

    const body = (req.body ?? {}) as { parameters?: Record<string, unknown> };
    const mergedParams = {
      ...simulation.defaultParameters,
      ...(body.parameters || {}),
    };

    const execResult = await executeInSandbox({
      code: simulation.codeSnippet,
      language: simulation.language,
      parameters: mergedParams,
      timeoutMs: 3000,
    });

    return {
      simulationId: id,
      success: execResult.success,
      output: execResult.result,
      logs: execResult.logs,
      error: execResult.error,
      executionTimeMs: execResult.executionTimeMs,
      parameters: mergedParams,
    };
  }));

  app.get("/api/site/interviews/:id/transcript", siteHandler(async (req, reply) => {
    const id = param(req, "id");
    const transcript = await getInterviewTranscript(id);
    if (!transcript) {
      return sendProblem(req, reply, {
        status: 404,
        code: "not_found",
        detail: "interview not found",
      });
    }
    return sendJsonWithEtag(req, reply, transcript, {
      etagPrefix: "interview-transcript",
      cacheControl: "public, max-age=120, s-maxage=120",
    });
  }));
}

export function registerInterviewsAdmin(app: FastifyInstance) {
  app.get("/api/admin/interviews", adminHandler(async (req) => {
    const statusQuery = (req.query as { status?: string }).status ?? "";
    const status = statusQuery && ["approved", "pending", "rejected"].includes(statusQuery)
      ? (statusQuery as InterviewStatus)
      : null;
    return { rows: await listAdmin(status) };
  }));

  app.get("/api/admin/interviews/:id", adminHandler(async (req, reply) => {
    const id = param(req, "id");
    const row = await getAdminById(id);
    return orNotFound(req, reply, row);
  }));

  app.patch("/api/admin/interviews/:id", adminHandler(async (req, reply) => {
    const id = param(req, "id");
    const b = (req.body ?? {}) as {
      interviewee?: string | null;
      intervieweeTitle?: string | null;
      topic?: string | null;
      status?: InterviewStatus;
    };
    const ok = await updateMeta(id, b);
    if (!ok) return notFound(req, reply);
    return { ok: true };
  }));

  app.delete("/api/admin/interviews/:id", adminHandler(async (req, reply) => {
    const id = param(req, "id");
    const ok = await deleteInterview(id);
    if (!ok) return notFound(req, reply);
    return reply.code(204).send();
  }));

  // 特工深度穿透解构
  app.post("/api/admin/interviews/:id/deconstruct", adminHandler(async (req, reply) => {
    const id = param(req, "id");
    const b = (req.body ?? {}) as { transcriptText?: string };
    const res = await deconstructInterview(id, b);
    return orNotFound(req, reply, res);
  }));

  // 同步抓取或重新提取访谈字幕 (A+B 双模)
  app.post("/api/admin/interviews/:id/transcript/fetch", adminHandler(async (req, reply) => {
    const id = param(req, "id");
    const row = await getAdminById(id);
    if (!row) return notFound(req, reply);

    const b = (req.body ?? {}) as { forceStrategy?: "innertube" | "ytdlp" };
    await updateInterviewTranscriptStatus(id, "fetching");
    try {
      const transcript = await fetchVideoTranscript(row.videoId, { forceStrategy: b.forceStrategy });
      if (transcript && transcript.segments.length > 0) {
        await saveInterviewTranscript(id, transcript);
        return {
          ok: true,
          videoId: row.videoId,
          segmentCount: transcript.segments.length,
          language: transcript.language,
          isAsr: transcript.isAutoGenerated,
        };
      } else {
        await updateInterviewTranscriptStatus(id, "no_transcript");
        return { ok: false, reason: "no_transcript" };
      }
    } catch (err: any) {
      const errMsg = String(err?.message || err).slice(0, 500);
      await updateInterviewTranscriptStatus(id, "failed", errMsg);
      return sendProblem(req, reply, {
        status: 502,
        code: "transcript_fetch_failed",
        detail: errMsg,
      });
    }
  }));

  // 异步将字幕提取任务推入队列
  app.post("/api/admin/interviews/:id/transcript/enqueue", adminHandler(async (req, reply) => {
    const id = param(req, "id");
    const row = await getAdminById(id);
    if (!row) return notFound(req, reply);
    await enqueue(QUEUES.fetchInterviewTranscript, { interviewId: id, force: true }, { singletonKey: `transcript:${id}` });
    return { ok: true, queued: true };
  }));

  // 访谈批注列表
  app.get("/api/admin/interviews/:id/annotations", adminHandler(async (req) => {
    const id = param(req, "id");
    const status = ((req.query as { status?: string }).status ?? null) as AnnotationStatus | null;
    return { rows: await listInterviewAnnotations(id, status) };
  }));

  // 审核通过批注
  app.post("/api/admin/interviews/annotations/:id/approve", adminHandler(async (req, reply, admin) => {
    const id = param(req, "id");
    const ok = await approveAnnotation(id, actorOf(admin));
    return ok ? { ok: true } : notFound(req, reply);
  }));

  // 驳回批注
  app.post("/api/admin/interviews/annotations/:id/reject", adminHandler(async (req, reply, admin) => {
    const id = param(req, "id");
    const ok = await rejectAnnotation(id, actorOf(admin));
    return ok ? { ok: true } : notFound(req, reply);
  }));

  // 雷达暗线工单列表
  app.get("/api/admin/radar/leads", adminHandler(async (req) => {
    const q = req.query as { status?: "pending" | "investigated" | "dismissed"; interviewId?: string };
    return { rows: await listRadarLeads(q) };
  }));

  // 双核联动：一键派发暗线工单至雷达猎手深挖
  app.post("/api/admin/radar/leads/:id/scout", adminHandler(async (req, reply, admin) => {
    const id = param(req, "id");
    const res = await scoutRadarLead(id, actorOf(admin));
    return orNotFound(req, reply, res);
  }));
}
