import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { createHash } from "node:crypto";
import { classifyUserQuery } from "@aihot/backend/agent/research/classifier";
import { runDeepResearch, runFastResearch } from "@aihot/backend/agent/research/engine";
import {
  createResearchSession,
  saveResearchMessage,
  listRecentResearchSessions,
  getResearchSessionReport,
} from "@aihot/backend/agent/research/store";
import {
  scoutUnified,
  scoutInterviews,
  scoutRadar,
  scoutArticles,
  scoutProductsAndReports,
  extractSearchTerms,
} from "@aihot/backend/agent/research/scouts";
import { parseCookies } from "@aihot/backend/admin/auth";
import { MEMBER_COOKIE, getMemberByToken } from "@aihot/backend/members/index";
import {
  verifyApiKey,
  getTodayKeyUsage,
  recordKeyUsage,
  checkRateLimit,
} from "@aihot/backend/daas/index";
import { MCP_TOOL_NAMES } from "@aihot/contracts/mcp";
import type {
  AgentResearchFocusMode,
  AgentResearchMode,
  AgentResearchApiRequest,
  AgentResearchApiResponse,
  ScoutSearchRequest,
  ScoutSearchResponse,
  ScoutEvidence,
  ScoutSourceType,
} from "@aihot/contracts";

async function resolveMemberFromReq(req: FastifyRequest) {
  const headerToken = req.headers["x-member-token"];
  const cookies = parseCookies(req.headers.cookie);
  const token = typeof headerToken === "string" && headerToken.trim() ? headerToken.trim() : cookies[MEMBER_COOKIE];
  if (!token) return null;
  return getMemberByToken(token);
}

async function resolveApiKeyFromReq(req: FastifyRequest) {
  const authHeader = req.headers.authorization;
  let rawKey = "";
  if (authHeader && /^Bearer\s+/i.test(authHeader)) {
    rawKey = authHeader.replace(/^Bearer\s+/i, "").trim();
  } else if (typeof req.headers["x-api-key"] === "string") {
    rawKey = (req.headers["x-api-key"] as string).trim();
  }
  if (!rawKey) return null;
  return verifyApiKey(rawKey);
}

export function registerAgentResearch(app: FastifyInstance) {
  /**
   * SSE 流式深度探索调研接口
   */
  app.post("/api/site/agent/research/stream", async (req: FastifyRequest, reply: FastifyReply) => {
    const member = await resolveMemberFromReq(req);
    if (!member) {
      return reply.code(401).send({
        error: "login_required",
        code: "UNAUTHORIZED",
        message: "基态探索知识库 Agent 为 PRO 会员专享功能，请先登录账号。",
      });
    }

    if (!member.isPro) {
      return reply.code(403).send({
        error: "pro_required",
        code: "FORBIDDEN",
        message: "基态探索知识库 Agent 为 PRO 独家专享能力，普通免费用户暂无调用权限，请升级 PRO 会员解锁。",
      });
    }

    const body = (req.body || {}) as {
      query?: string;
      focusMode?: AgentResearchFocusMode;
      mode?: AgentResearchMode;
      history?: Array<{ role: "user" | "assistant"; content: string }>;
    };

    const query = (body.query || "").trim();
    if (!query) {
      return reply.code(400).send({ error: "Query is required" });
    }

    // 设置 SSE Header
    reply.raw.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    });

    const sendEvent = (event: string, data: unknown) => {
      reply.raw.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    try {
      sendEvent("step", { message: "正在解析课题意图与解构客观参数指标..." });

      // 1. 意图分类与参数解构
      const classification = await classifyUserQuery(query, body.history || []);
      const effectiveFocus = body.focusMode && body.focusMode !== "all" ? body.focusMode : classification.focusMode;
      const effectiveMode: "fast" | "deep" = body.mode && body.mode !== "auto" ? (body.mode as "fast" | "deep") : classification.recommendedMode;

      sendEvent("classified", {
        classification,
        effectiveFocus,
        effectiveMode,
      });

      // 2. 建立持久化探索会话 (绑定 PRO 会员 ID 与等级)
      const sessionId = await createResearchSession({
        userId: member.id,
        title: query.slice(0, 80),
        focusMode: effectiveFocus,
        tier: member.tier === "pro_team" ? "team" : "pro",
      }).catch(() => "temp_session");

      await saveResearchMessage({
        sessionId,
        role: "user",
        content: query,
        mode: effectiveMode,
      }).catch(() => null);

      // 3. 执行调研
      let result;
      if (effectiveMode === "fast") {
        sendEvent("step", { message: "正在启动快轨探针，秒级检索库内高匹配实体..." });
        result = await runFastResearch(classification.standaloneQuery, {
          focusMode: effectiveFocus,
          timeframeDays: classification.parsedParameters.timeframeDays,
          keywords: classification.searchKeywords,
        });
      } else {
        result = await runDeepResearch(
          classification.standaloneQuery,
          {
            focusMode: effectiveFocus,
            breadth: 3,
            depth: 2,
            timeframeDays: classification.parsedParameters.timeframeDays,
            parameterConstraints: classification.parsedParameters.parameterConstraints,
            keywords: classification.searchKeywords,
          },
          (progress) => {
            sendEvent("progress", progress);
          }
        );
      }

      // 4. 持久化存储结果
      await saveResearchMessage({
        sessionId,
        role: "assistant",
        content: result.markdown,
        citations: result.citations,
        mode: effectiveMode,
        structuredData: { title: result.title },
      }).catch(() => null);

      // 5. 推送最终研报与引证
      sendEvent("report", {
        sessionId,
        title: result.title,
        markdown: result.markdown,
        citations: result.citations,
      });

      sendEvent("finish", { status: "ok", sessionId });
    } catch (err: any) {
      sendEvent("error", { message: err?.message || "Research failed" });
    } finally {
      reply.raw.end();
    }
  });

  /**
   * 普通同步 JSON 调研接口
   */
  app.post("/api/site/agent/research", async (req: FastifyRequest, reply: FastifyReply) => {
    const member = await resolveMemberFromReq(req);
    if (!member) {
      return reply.code(401).send({
        error: "login_required",
        code: "UNAUTHORIZED",
        message: "基态探索知识库 Agent 为 PRO 会员专享功能，请先登录账号。",
      });
    }

    if (!member.isPro) {
      return reply.code(403).send({
        error: "pro_required",
        code: "FORBIDDEN",
        message: "基态探索知识库 Agent 为 PRO 独家专享能力，普通免费用户暂无调用权限，请升级 PRO 会员解锁。",
      });
    }

    const body = (req.body || {}) as {
      query?: string;
      focusMode?: AgentResearchFocusMode;
      mode?: AgentResearchMode;
    };

    const query = (body.query || "").trim();
    if (!query) {
      return reply.code(400).send({ error: "Query is required" });
    }

    const classification = await classifyUserQuery(query);
    const effectiveFocus = body.focusMode && body.focusMode !== "all" ? body.focusMode : classification.focusMode;
    const effectiveMode = body.mode && body.mode !== "auto" ? body.mode : classification.recommendedMode;

    const result = effectiveMode === "fast"
      ? await runFastResearch(classification.standaloneQuery, {
          focusMode: effectiveFocus,
          timeframeDays: classification.parsedParameters.timeframeDays,
          keywords: classification.searchKeywords,
        })
      : await runDeepResearch(classification.standaloneQuery, {
          focusMode: effectiveFocus,
          timeframeDays: classification.parsedParameters.timeframeDays,
          parameterConstraints: classification.parsedParameters.parameterConstraints,
          keywords: classification.searchKeywords,
        });

    return reply.send({
      title: result.title,
      markdown: result.markdown,
      citations: result.citations,
      classification,
    });
  });

  /**
   * 获取最近探索会话历史
   */
  app.get("/api/site/agent/research/sessions", async (req: FastifyRequest, reply: FastifyReply) => {
    const member = await resolveMemberFromReq(req);
    if (!member || !member.isPro) {
      return reply.send({ items: [] });
    }
    const list = await listRecentResearchSessions({ userId: member.id, limit: 20 });
    return reply.send({ items: list });
  });

  /**
   * 获取指定会话的历史报告
   */
  app.get("/api/site/agent/research/sessions/:id", async (req: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) => {
    const report = await getResearchSessionReport(req.params.id);
    if (!report) {
      return reply.code(404).send({ error: "Session report not found" });
    }
    return reply.send(report);
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 商业开放 REST & SSE 接口 (面向外部 Agent、IDE 插件及团队开发者凭据调用)
  // 仅限 Developer (PRO) 与 Team 等级 API Key
  // ─────────────────────────────────────────────────────────────────────────────

  const handleCorsOptions = async (_req: FastifyRequest, reply: FastifyReply) => {
    reply.header("Access-Control-Allow-Origin", "*");
    reply.header("Access-Control-Allow-Methods", "POST, OPTIONS");
    reply.header("Access-Control-Allow-Headers", "Content-Type, Authorization, X-API-Key");
    reply.header("Access-Control-Max-Age", "86400");
    return reply.code(204).send();
  };

  app.options("/api/v1/agent/research", handleCorsOptions);
  app.options("/api/v1/agent/research/stream", handleCorsOptions);

  /**
   * 商业开放 REST API: 同步知识库智能体调研 (API Key 鉴权)
   * 专供个人 PRO 会员 (Developer Plan) 与企业团队版 (Team Plan)
   */
  app.post("/api/v1/agent/research", async (req: FastifyRequest, reply: FastifyReply) => {
    reply.header("Access-Control-Allow-Origin", "*");
    reply.header("Access-Control-Allow-Headers", "Content-Type, Authorization, X-API-Key");
    reply.header("Cache-Control", "no-store");

    const startTime = Date.now();
    const clientIp = String(req.headers["x-forwarded-for"] || req.ip || "127.0.0.1").split(",")[0]!.trim();
    const clientIpHash = createHash("sha256").update(clientIp).digest("hex").slice(0, 16);
    const userAgent = String(req.headers["user-agent"] || "");

    const authHeader = req.headers.authorization;
    let rawKey = "";
    if (authHeader && /^Bearer\s+/i.test(authHeader)) {
      rawKey = authHeader.replace(/^Bearer\s+/i, "").trim();
    } else if (typeof req.headers["x-api-key"] === "string") {
      rawKey = (req.headers["x-api-key"] as string).trim();
    }

    if (!rawKey) {
      await recordKeyUsage({
        keyId: null,
        toolName: MCP_TOOL_NAMES.agentResearch,
        status: "unauthorized",
        durationMs: Date.now() - startTime,
        ipHash: clientIpHash,
        userAgent,
        errorCode: "UNAUTHORIZED",
      });
      return reply.code(401).send({
        code: "error",
        error: {
          code: "UNAUTHORIZED",
          message: "API Key required. Pass Authorization: Bearer <key> or X-API-Key header. Manage keys at https://www.xinghehuimeng.com.cn/developer",
        },
      });
    }

    const apiKey = await verifyApiKey(rawKey);
    if (!apiKey) {
      await recordKeyUsage({
        keyId: null,
        toolName: MCP_TOOL_NAMES.agentResearch,
        status: "unauthorized",
        durationMs: Date.now() - startTime,
        ipHash: clientIpHash,
        userAgent,
        errorCode: "INVALID_API_KEY",
      });
      return reply.code(401).send({
        code: "error",
        error: {
          code: "INVALID_API_KEY",
          message: "The provided API Key is invalid, inactive or expired. Check your credentials at https://www.xinghehuimeng.com.cn/developer",
        },
      });
    }

    // 严格限制免费 Key 权限：仅允许 developer (PRO) 与 team 等级
    if (apiKey.planTier === "free") {
      await recordKeyUsage({
        keyId: apiKey.id,
        toolName: MCP_TOOL_NAMES.agentResearch,
        status: "unauthorized",
        durationMs: Date.now() - startTime,
        ipHash: clientIpHash,
        userAgent,
        errorCode: "PLAN_UPGRADE_REQUIRED",
      });
      return reply.code(403).send({
        code: "error",
        error: {
          code: "PLAN_UPGRADE_REQUIRED",
          message: "Agent Research API is an exclusive commercial capability reserved for Developer (PRO) and Team plans. Your key tier is 'free'. Please upgrade your plan at https://www.xinghehuimeng.com.cn/developer or /sponsor.",
        },
      });
    }

    // 速率流控检查
    const rateCheck = checkRateLimit(apiKey.id, apiKey.rateLimitPerMin);
    if (!rateCheck.allowed) {
      reply.header("Retry-After", String(rateCheck.retryAfterSeconds));
      await recordKeyUsage({
        keyId: apiKey.id,
        toolName: MCP_TOOL_NAMES.agentResearch,
        status: "rate_limited",
        durationMs: Date.now() - startTime,
        ipHash: clientIpHash,
        userAgent,
        errorCode: "RATE_LIMIT_EXCEEDED",
      });
      return reply.code(429).send({
        code: "error",
        error: {
          code: "RATE_LIMIT_EXCEEDED",
          message: `Rate limit of ${apiKey.rateLimitPerMin} RPM exceeded. Retry after ${rateCheck.retryAfterSeconds}s.`,
        },
      });
    }

    // 每日配额检查
    const usage = await getTodayKeyUsage(apiKey.id);
    if (usage.callCount >= apiKey.dailyQuota) {
      await recordKeyUsage({
        keyId: apiKey.id,
        toolName: MCP_TOOL_NAMES.agentResearch,
        status: "quota_exceeded",
        durationMs: Date.now() - startTime,
        ipHash: clientIpHash,
        userAgent,
        errorCode: "QUOTA_EXCEEDED",
      });
      return reply.code(429).send({
        code: "error",
        error: {
          code: "QUOTA_EXCEEDED",
          message: `Daily quota of ${apiKey.dailyQuota} requests reached. Quota resets at UTC 00:00. Upgrade at https://www.xinghehuimeng.com.cn/sponsor.`,
        },
      });
    }

    const body = (req.body || {}) as AgentResearchApiRequest;
    const query = (body.query || "").trim();
    if (!query) {
      return reply.code(400).send({
        code: "error",
        error: { code: "BAD_REQUEST", message: "Field 'query' is required and must not be empty." },
      });
    }

    try {
      const classification = await classifyUserQuery(query);
      const effectiveFocus = body.focusMode && body.focusMode !== "all" ? body.focusMode : classification.focusMode;
      const effectiveMode: "fast" | "deep" = body.mode && body.mode !== "auto" ? (body.mode as "fast" | "deep") : classification.recommendedMode;

      const sessionId = await createResearchSession({
        userId: apiKey.memberId || apiKey.id,
        title: query.slice(0, 80),
        focusMode: effectiveFocus,
        tier: apiKey.planTier === "team" ? "team" : "pro",
      }).catch(() => "api_session");

      await saveResearchMessage({
        sessionId,
        role: "user",
        content: query,
        mode: effectiveMode,
      }).catch(() => null);

      let result;
      if (effectiveMode === "fast") {
        result = await runFastResearch(classification.standaloneQuery, {
          focusMode: effectiveFocus,
          timeframeDays: body.timeframeDays || classification.parsedParameters.timeframeDays,
          keywords: classification.searchKeywords,
        });
      } else {
        result = await runDeepResearch(classification.standaloneQuery, {
          focusMode: effectiveFocus,
          depth: 2,
          breadth: 3,
          timeframeDays: body.timeframeDays || classification.parsedParameters.timeframeDays,
          parameterConstraints: classification.parsedParameters.parameterConstraints,
          keywords: classification.searchKeywords,
        });
      }

      await saveResearchMessage({
        sessionId,
        role: "assistant",
        content: result.markdown,
        citations: result.citations,
        mode: effectiveMode,
        structuredData: { title: result.title },
      }).catch(() => null);

      const durationMs = Date.now() - startTime;
      await recordKeyUsage({
        keyId: apiKey.id,
        toolName: MCP_TOOL_NAMES.agentResearch,
        status: "ok",
        durationMs,
        ipHash: clientIpHash,
        userAgent,
      });

      const remainingQuota = Math.max(0, apiKey.dailyQuota - (usage.callCount + 1));

      const responseData: AgentResearchApiResponse = {
        code: "success",
        data: {
          sessionId,
          title: result.title,
          mode: effectiveMode,
          focusMode: effectiveFocus,
          markdown: result.markdown,
          citations: result.citations,
          classification: classification as unknown as Record<string, unknown>,
          usage: {
            callCountToday: usage.callCount + 1,
            dailyQuota: apiKey.dailyQuota,
            remainingQuota,
          },
        },
      };

      return reply.code(200).send(responseData);
    } catch (err: any) {
      const durationMs = Date.now() - startTime;
      await recordKeyUsage({
        keyId: apiKey.id,
        toolName: MCP_TOOL_NAMES.agentResearch,
        status: "error",
        durationMs,
        ipHash: clientIpHash,
        userAgent,
        errorCode: err?.message?.slice(0, 50) || "INTERNAL_ERROR",
      });
      return reply.code(500).send({
        code: "error",
        error: {
          code: "INTERNAL_ERROR",
          message: err?.message || "Internal agent research processing failed.",
        },
      });
    }
  });

  /**
   * 商业开放 SSE 流式 API: 流式返回思考过程与研报 (API Key 鉴权)
   */
  app.post("/api/v1/agent/research/stream", async (req: FastifyRequest, reply: FastifyReply) => {
    reply.header("Access-Control-Allow-Origin", "*");
    reply.header("Access-Control-Allow-Headers", "Content-Type, Authorization, X-API-Key");
    reply.header("Cache-Control", "no-store");

    const startTime = Date.now();
    const clientIp = String(req.headers["x-forwarded-for"] || req.ip || "127.0.0.1").split(",")[0]!.trim();
    const clientIpHash = createHash("sha256").update(clientIp).digest("hex").slice(0, 16);
    const userAgent = String(req.headers["user-agent"] || "");

    const authHeader = req.headers.authorization;
    let rawKey = "";
    if (authHeader && /^Bearer\s+/i.test(authHeader)) {
      rawKey = authHeader.replace(/^Bearer\s+/i, "").trim();
    } else if (typeof req.headers["x-api-key"] === "string") {
      rawKey = (req.headers["x-api-key"] as string).trim();
    }

    if (!rawKey) {
      return reply.code(401).send({
        code: "error",
        error: {
          code: "UNAUTHORIZED",
          message: "API Key required. Pass Authorization: Bearer <key> or X-API-Key header.",
        },
      });
    }

    const apiKey = await verifyApiKey(rawKey);
    if (!apiKey) {
      return reply.code(401).send({
        code: "error",
        error: {
          code: "INVALID_API_KEY",
          message: "The provided API Key is invalid or expired.",
        },
      });
    }

    if (apiKey.planTier === "free") {
      return reply.code(403).send({
        code: "error",
        error: {
          code: "PLAN_UPGRADE_REQUIRED",
          message: "Agent Research Stream API is reserved for Developer (PRO) and Team plans. Please upgrade at /developer.",
        },
      });
    }

    const rateCheck = checkRateLimit(apiKey.id, apiKey.rateLimitPerMin);
    if (!rateCheck.allowed) {
      reply.header("Retry-After", String(rateCheck.retryAfterSeconds));
      return reply.code(429).send({
        code: "error",
        error: {
          code: "RATE_LIMIT_EXCEEDED",
          message: `Rate limit of ${apiKey.rateLimitPerMin} RPM exceeded.`,
        },
      });
    }

    const usage = await getTodayKeyUsage(apiKey.id);
    if (usage.callCount >= apiKey.dailyQuota) {
      return reply.code(429).send({
        code: "error",
        error: {
          code: "QUOTA_EXCEEDED",
          message: `Daily quota of ${apiKey.dailyQuota} requests reached.`,
        },
      });
    }

    const body = (req.body || {}) as AgentResearchApiRequest;
    const query = (body.query || "").trim();
    if (!query) {
      return reply.code(400).send({
        code: "error",
        error: { code: "BAD_REQUEST", message: "Field 'query' is required." },
      });
    }

    // 设置 SSE Header
    reply.raw.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
      "Access-Control-Allow-Origin": "*",
    });

    const sendEvent = (event: string, data: unknown) => {
      reply.raw.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    try {
      sendEvent("step", { message: "Intent classification & parameter decomposition..." });
      const classification = await classifyUserQuery(query);
      const effectiveFocus = body.focusMode && body.focusMode !== "all" ? body.focusMode : classification.focusMode;
      const effectiveMode: "fast" | "deep" = body.mode && body.mode !== "auto" ? (body.mode as "fast" | "deep") : classification.recommendedMode;

      sendEvent("classified", { classification, effectiveFocus, effectiveMode });

      const sessionId = await createResearchSession({
        userId: apiKey.memberId || apiKey.id,
        title: query.slice(0, 80),
        focusMode: effectiveFocus,
        tier: apiKey.planTier === "team" ? "team" : "pro",
      }).catch(() => "stream_session");

      await saveResearchMessage({
        sessionId,
        role: "user",
        content: query,
        mode: effectiveMode,
      }).catch(() => null);

      let result;
      if (effectiveMode === "fast") {
        sendEvent("step", { message: "Launching fast scout probe..." });
        result = await runFastResearch(classification.standaloneQuery, {
          focusMode: effectiveFocus,
          timeframeDays: body.timeframeDays || classification.parsedParameters.timeframeDays,
          keywords: classification.searchKeywords,
        });
      } else {
        result = await runDeepResearch(
          classification.standaloneQuery,
          {
            focusMode: effectiveFocus,
            breadth: 3,
            depth: 2,
            timeframeDays: body.timeframeDays || classification.parsedParameters.timeframeDays,
            parameterConstraints: classification.parsedParameters.parameterConstraints,
            keywords: classification.searchKeywords,
          },
          (progress) => {
            sendEvent("progress", progress);
          }
        );
      }

      await saveResearchMessage({
        sessionId,
        role: "assistant",
        content: result.markdown,
        citations: result.citations,
        mode: effectiveMode,
        structuredData: { title: result.title },
      }).catch(() => null);

      sendEvent("report", {
        sessionId,
        title: result.title,
        markdown: result.markdown,
        citations: result.citations,
      });

      const durationMs = Date.now() - startTime;
      await recordKeyUsage({
        keyId: apiKey.id,
        toolName: MCP_TOOL_NAMES.agentResearch,
        status: "ok",
        durationMs,
        ipHash: clientIpHash,
        userAgent,
      });

      const remainingQuota = Math.max(0, apiKey.dailyQuota - (usage.callCount + 1));
      sendEvent("usage", {
        callCountToday: usage.callCount + 1,
        dailyQuota: apiKey.dailyQuota,
        remainingQuota,
      });

      sendEvent("finish", { status: "ok", sessionId });
    } catch (err: any) {
      sendEvent("error", { message: err?.message || "Agent research streaming failed" });
    } finally {
      reply.raw.end();
    }
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 商业底层工蜂检索探针开放 API (Scout Retrieval & RAG Primitive APIs)
  // 赋能外部自建 Agent / 企业 RAG 管道直接调用底层客观事实与切片知识库
  // ─────────────────────────────────────────────────────────────────────────────

  app.options("/api/v1/search/scout", handleCorsOptions);
  app.options("/api/v1/search/scout/*", handleCorsOptions);

  /**
   * 鉴权与流控验证辅助函数 (供各底层探针复用)
   */
  async function authCommercialKey(req: FastifyRequest, reply: FastifyReply, toolName: string) {
    const startTime = Date.now();
    const clientIp = String(req.headers["x-forwarded-for"] || req.ip || "127.0.0.1").split(",")[0]!.trim();
    const clientIpHash = createHash("sha256").update(clientIp).digest("hex").slice(0, 16);
    const userAgent = String(req.headers["user-agent"] || "");

    const authHeader = req.headers.authorization;
    let rawKey = "";
    if (authHeader && /^Bearer\s+/i.test(authHeader)) {
      rawKey = authHeader.replace(/^Bearer\s+/i, "").trim();
    } else if (typeof req.headers["x-api-key"] === "string") {
      rawKey = (req.headers["x-api-key"] as string).trim();
    }

    if (!rawKey) {
      await recordKeyUsage({
        keyId: null,
        toolName,
        status: "unauthorized",
        durationMs: Date.now() - startTime,
        ipHash: clientIpHash,
        userAgent,
        errorCode: "UNAUTHORIZED",
      });
      reply.code(401).send({
        code: "error",
        error: {
          code: "UNAUTHORIZED",
          message: "API Key required. Pass Authorization: Bearer <key> or X-API-Key header. Manage keys at https://www.xinghehuimeng.com.cn/developer",
        },
      });
      return null;
    }

    const apiKey = await verifyApiKey(rawKey);
    if (!apiKey) {
      await recordKeyUsage({
        keyId: null,
        toolName,
        status: "unauthorized",
        durationMs: Date.now() - startTime,
        ipHash: clientIpHash,
        userAgent,
        errorCode: "INVALID_API_KEY",
      });
      reply.code(401).send({
        code: "error",
        error: {
          code: "INVALID_API_KEY",
          message: "The provided API Key is invalid, inactive or expired. Check your credentials at https://www.xinghehuimeng.com.cn/developer",
        },
      });
      return null;
    }

    if (apiKey.planTier === "free") {
      await recordKeyUsage({
        keyId: apiKey.id,
        toolName,
        status: "unauthorized",
        durationMs: Date.now() - startTime,
        ipHash: clientIpHash,
        userAgent,
        errorCode: "PLAN_UPGRADE_REQUIRED",
      });
      reply.code(403).send({
        code: "error",
        error: {
          code: "PLAN_UPGRADE_REQUIRED",
          message: "Knowledge Scout Retrieval API is an exclusive commercial capability reserved for Developer (PRO) and Team plans. Your key tier is 'free'. Please upgrade your plan at https://www.xinghehuimeng.com.cn/developer or /sponsor.",
        },
      });
      return null;
    }

    const rateCheck = checkRateLimit(apiKey.id, apiKey.rateLimitPerMin);
    if (!rateCheck.allowed) {
      reply.header("Retry-After", String(rateCheck.retryAfterSeconds));
      await recordKeyUsage({
        keyId: apiKey.id,
        toolName,
        status: "rate_limited",
        durationMs: Date.now() - startTime,
        ipHash: clientIpHash,
        userAgent,
        errorCode: "RATE_LIMIT_EXCEEDED",
      });
      reply.code(429).send({
        code: "error",
        error: {
          code: "RATE_LIMIT_EXCEEDED",
          message: `Rate limit of ${apiKey.rateLimitPerMin} RPM exceeded. Retry after ${rateCheck.retryAfterSeconds}s.`,
        },
      });
      return null;
    }

    const usage = await getTodayKeyUsage(apiKey.id);
    if (usage.callCount >= apiKey.dailyQuota) {
      await recordKeyUsage({
        keyId: apiKey.id,
        toolName,
        status: "quota_exceeded",
        durationMs: Date.now() - startTime,
        ipHash: clientIpHash,
        userAgent,
        errorCode: "QUOTA_EXCEEDED",
      });
      reply.code(429).send({
        code: "error",
        error: {
          code: "QUOTA_EXCEEDED",
          message: `Daily quota of ${apiKey.dailyQuota} requests reached. Quota resets at UTC 00:00. Upgrade at https://www.xinghehuimeng.com.cn/sponsor.`,
        },
      });
      return null;
    }

    return { apiKey, usage, clientIpHash, userAgent, startTime };
  }

  /**
   * 1. 跨域联合工蜂检索探针 (Universal Multi-Field Scout Search)
   */
  app.post("/api/v1/search/scout", async (req: FastifyRequest, reply: FastifyReply) => {
    reply.header("Access-Control-Allow-Origin", "*");
    reply.header("Access-Control-Allow-Headers", "Content-Type, Authorization, X-API-Key");
    reply.header("Cache-Control", "no-store");

    const auth = await authCommercialKey(req, reply, MCP_TOOL_NAMES.scoutSearch);
    if (!auth) return;

    const body = (req.body || {}) as ScoutSearchRequest;
    const query = (body.query || "").trim();
    if (!query) {
      return reply.code(400).send({
        code: "error",
        error: { code: "BAD_REQUEST", message: "Field 'query' is required and must not be empty." },
      });
    }

    try {
      const terms = extractSearchTerms(query, body.keywords);
      const evidences = await scoutUnified({
        query,
        keywords: body.keywords,
        limit: Math.min(30, Math.max(1, body.limit ?? 10)),
        timeframeDays: body.timeframeDays ?? 90,
        sourceTypes: body.sourceTypes,
      });

      const durationMs = Date.now() - auth.startTime;
      await recordKeyUsage({
        keyId: auth.apiKey.id,
        toolName: MCP_TOOL_NAMES.scoutSearch,
        status: "ok",
        durationMs,
        ipHash: auth.clientIpHash,
        userAgent: auth.userAgent,
      });

      const remainingQuota = Math.max(0, auth.apiKey.dailyQuota - (auth.usage.callCount + 1));
      const res: ScoutSearchResponse = {
        code: "success",
        data: {
          query,
          keywords: terms,
          totalResults: evidences.length,
          evidences,
          usage: {
            callCountToday: auth.usage.callCount + 1,
            dailyQuota: auth.apiKey.dailyQuota,
            remainingQuota,
          },
        },
      };

      return reply.code(200).send(res);
    } catch (err: any) {
      return reply.code(500).send({
        code: "error",
        error: { code: "INTERNAL_ERROR", message: err?.message || "Scout search execution failed" },
      });
    }
  });

  /**
   * 2. 闭门技术访谈与高管对话定向检索探针 (Interviews Scout API)
   */
  app.post("/api/v1/search/scout/interviews", async (req: FastifyRequest, reply: FastifyReply) => {
    reply.header("Access-Control-Allow-Origin", "*");
    reply.header("Access-Control-Allow-Headers", "Content-Type, Authorization, X-API-Key");
    reply.header("Cache-Control", "no-store");

    const auth = await authCommercialKey(req, reply, MCP_TOOL_NAMES.scoutInterviews);
    if (!auth) return;

    const body = (req.body || {}) as ScoutSearchRequest;
    const query = (body.query || "").trim();
    if (!query) {
      return reply.code(400).send({
        code: "error",
        error: { code: "BAD_REQUEST", message: "Field 'query' is required." },
      });
    }

    try {
      const terms = extractSearchTerms(query, body.keywords);
      const items = await scoutInterviews({
        query,
        keywords: body.keywords,
        limit: Math.min(20, Math.max(1, body.limit ?? 5)),
      });

      const durationMs = Date.now() - auth.startTime;
      await recordKeyUsage({
        keyId: auth.apiKey.id,
        toolName: MCP_TOOL_NAMES.scoutInterviews,
        status: "ok",
        durationMs,
        ipHash: auth.clientIpHash,
        userAgent: auth.userAgent,
      });

      const remainingQuota = Math.max(0, auth.apiKey.dailyQuota - (auth.usage.callCount + 1));
      return reply.code(200).send({
        code: "success",
        data: {
          query,
          keywords: terms,
          totalResults: items.length,
          evidences: items,
          usage: {
            callCountToday: auth.usage.callCount + 1,
            dailyQuota: auth.apiKey.dailyQuota,
            remainingQuota,
          },
        },
      });
    } catch (err: any) {
      return reply.code(500).send({
        code: "error",
        error: { code: "INTERNAL_ERROR", message: err?.message || "Interview scout failed" },
      });
    }
  });

  /**
   * 3. 开源动能、GitHub 黑马与算法异动定向探针 (Radar Scout API)
   */
  app.post("/api/v1/search/scout/radar", async (req: FastifyRequest, reply: FastifyReply) => {
    reply.header("Access-Control-Allow-Origin", "*");
    reply.header("Access-Control-Allow-Headers", "Content-Type, Authorization, X-API-Key");
    reply.header("Cache-Control", "no-store");

    const auth = await authCommercialKey(req, reply, MCP_TOOL_NAMES.scoutRadar);
    if (!auth) return;

    const body = (req.body || {}) as ScoutSearchRequest;
    const query = (body.query || "").trim();
    if (!query) {
      return reply.code(400).send({
        code: "error",
        error: { code: "BAD_REQUEST", message: "Field 'query' is required." },
      });
    }

    try {
      const terms = extractSearchTerms(query, body.keywords);
      const items = await scoutRadar({
        query,
        keywords: body.keywords,
        limit: Math.min(20, Math.max(1, body.limit ?? 5)),
      });

      const durationMs = Date.now() - auth.startTime;
      await recordKeyUsage({
        keyId: auth.apiKey.id,
        toolName: MCP_TOOL_NAMES.scoutRadar,
        status: "ok",
        durationMs,
        ipHash: auth.clientIpHash,
        userAgent: auth.userAgent,
      });

      const remainingQuota = Math.max(0, auth.apiKey.dailyQuota - (auth.usage.callCount + 1));
      return reply.code(200).send({
        code: "success",
        data: {
          query,
          keywords: terms,
          totalResults: items.length,
          evidences: items,
          usage: {
            callCountToday: auth.usage.callCount + 1,
            dailyQuota: auth.apiKey.dailyQuota,
            remainingQuota,
          },
        },
      });
    } catch (err: any) {
      return reply.code(500).send({
        code: "error",
        error: { code: "INTERNAL_ERROR", message: err?.message || "Radar scout failed" },
      });
    }
  });

  /**
   * 4. 深度技术博客与架构演进定向探针 (Articles Scout API)
   */
  app.post("/api/v1/search/scout/articles", async (req: FastifyRequest, reply: FastifyReply) => {
    reply.header("Access-Control-Allow-Origin", "*");
    reply.header("Access-Control-Allow-Headers", "Content-Type, Authorization, X-API-Key");
    reply.header("Cache-Control", "no-store");

    const auth = await authCommercialKey(req, reply, MCP_TOOL_NAMES.scoutArticles);
    if (!auth) return;

    const body = (req.body || {}) as ScoutSearchRequest;
    const query = (body.query || "").trim();
    if (!query) {
      return reply.code(400).send({
        code: "error",
        error: { code: "BAD_REQUEST", message: "Field 'query' is required." },
      });
    }

    try {
      const terms = extractSearchTerms(query, body.keywords);
      const items = await scoutArticles({
        query,
        keywords: body.keywords,
        timeframeDays: body.timeframeDays ?? 90,
        limit: Math.min(20, Math.max(1, body.limit ?? 5)),
      });

      const durationMs = Date.now() - auth.startTime;
      await recordKeyUsage({
        keyId: auth.apiKey.id,
        toolName: MCP_TOOL_NAMES.scoutArticles,
        status: "ok",
        durationMs,
        ipHash: auth.clientIpHash,
        userAgent: auth.userAgent,
      });

      const remainingQuota = Math.max(0, auth.apiKey.dailyQuota - (auth.usage.callCount + 1));
      return reply.code(200).send({
        code: "success",
        data: {
          query,
          keywords: terms,
          totalResults: items.length,
          evidences: items,
          usage: {
            callCountToday: auth.usage.callCount + 1,
            dailyQuota: auth.apiKey.dailyQuota,
            remainingQuota,
          },
        },
      });
    } catch (err: any) {
      return reply.code(500).send({
        code: "error",
        error: { code: "INTERNAL_ERROR", message: err?.message || "Articles scout failed" },
      });
    }
  });

  /**
   * 5. 智库专栏与评测研报定向探针 (Products & Reports Scout API)
   */
  app.post("/api/v1/search/scout/products", async (req: FastifyRequest, reply: FastifyReply) => {
    reply.header("Access-Control-Allow-Origin", "*");
    reply.header("Access-Control-Allow-Headers", "Content-Type, Authorization, X-API-Key");
    reply.header("Cache-Control", "no-store");

    const auth = await authCommercialKey(req, reply, MCP_TOOL_NAMES.benchmark);
    if (!auth) return;

    const body = (req.body || {}) as ScoutSearchRequest;
    const query = (body.query || "").trim();
    if (!query) {
      return reply.code(400).send({
        code: "error",
        error: { code: "BAD_REQUEST", message: "Field 'query' is required." },
      });
    }

    try {
      const terms = extractSearchTerms(query, body.keywords);
      const items = await scoutProductsAndReports({
        query,
        keywords: body.keywords,
        limit: Math.min(20, Math.max(1, body.limit ?? 5)),
      });

      const durationMs = Date.now() - auth.startTime;
      await recordKeyUsage({
        keyId: auth.apiKey.id,
        toolName: MCP_TOOL_NAMES.benchmark,
        status: "ok",
        durationMs,
        ipHash: auth.clientIpHash,
        userAgent: auth.userAgent,
      });

      const remainingQuota = Math.max(0, auth.apiKey.dailyQuota - (auth.usage.callCount + 1));
      return reply.code(200).send({
        code: "success",
        data: {
          query,
          keywords: terms,
          totalResults: items.length,
          evidences: items,
          usage: {
            callCountToday: auth.usage.callCount + 1,
            dailyQuota: auth.apiKey.dailyQuota,
            remainingQuota,
          },
        },
      });
    } catch (err: any) {
      return reply.code(500).send({
        code: "error",
        error: { code: "INTERNAL_ERROR", message: err?.message || "Products scout failed" },
      });
    }
  });
}
