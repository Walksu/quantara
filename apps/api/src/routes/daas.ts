import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import {
  createApiKey,
  getApiKeyById,
  getDaaSOvreviewStats,
  getTodayKeyUsage,
  listApiKeys,
  revokeApiKey,
  updateApiKey,
  verifyApiKey,
} from "@aihot/backend/daas/index";
import { getMemberByToken } from "@aihot/backend/members/index";
import { DAAS_PLANS, type DaasPlanTier } from "@aihot/contracts/daas";
import { MCP_TOOL_NAMES } from "@aihot/contracts/mcp";
import { adminHandler } from "./admin-auth.ts";
import { extractMemberToken } from "./auth-member.ts";
import { sendProblem } from "../http/respond.ts";
import { siteHandler } from "./site.ts";
import { v1Items } from "@aihot/backend/publication/v1";
import { v1HotTopics, v1Story } from "@aihot/backend/publication/stories";
import { v1Daily } from "@aihot/backend/publication/reports";
import { getPublicIssueById, listPublicIssues } from "@aihot/backend/pro/store";
import { loadBoard } from "@aihot/backend/leaderboard/read";
import { getApprovedById, listApproved } from "@aihot/backend/interviews/store";
import { classifyUserQuery } from "@aihot/backend/agent/research/classifier";
import { runDeepResearch, runFastResearch } from "@aihot/backend/agent/research/engine";
import {
  scoutUnified,
  scoutInterviews,
  scoutRadar,
  scoutArticles,
} from "@aihot/backend/agent/research/scouts";
import type { AgentResearchFocusMode, AgentResearchMode } from "@aihot/contracts";

export function registerDaas(app: FastifyInstance) {
  // ─── 开发者前台接口 ─────────────────────────────────────────────────────────

  // 获取当前用户的 API Keys 列表
  app.get(
    "/api/site/developer/keys",
    siteHandler(async (req, reply) => {
      reply.header("Cache-Control", "no-store");
      const token = extractMemberToken(req);
      const member = token ? await getMemberByToken(token) : null;

      // 如果未登录，返回空数组或公测默认信息
      if (!member) {
        return reply.send({ keys: [], member: null });
      }

      let keys = await listApiKeys({ memberId: member.id });
      const isPro = member.tier !== "free" && (!member.validUntil || new Date(member.validUntil).getTime() > Date.now());

      // 团队版账号自动权益同步：如果现有 Key 是 free 或 developer，自动提升至 team 等级
      if (member.tier === "pro_team") {
        for (const k of keys) {
          if (k.planTier === "free" || k.planTier === "developer") {
            await updateApiKey(k.id, {
              planTier: "team",
              rateLimitPerMin: DAAS_PLANS.team.rateLimitPerMin,
              dailyQuota: DAAS_PLANS.team.dailyQuota,
            });
            k.planTier = "team";
            k.rateLimitPerMin = DAAS_PLANS.team.rateLimitPerMin;
            k.dailyQuota = DAAS_PLANS.team.dailyQuota;
          }
        }
      }

      // 如果是付费会员 (团队版或个人专业版) 但尚无任何 Key，自动为用户静默签发首个专属 API Key
      if (keys.length === 0 && (member.tier === "pro_team" || isPro)) {
        const defaultTier: DaasPlanTier = member.tier === "pro_team" ? "team" : "developer";
        const autoKey = await createApiKey({
          memberId: member.id,
          clientName: `${member.nickname || "My"} Agent Key`,
          planTier: defaultTier,
        });
        keys = [autoKey.key];
      }

      return reply.send({ keys, member });
    })
  );

  // 创建新的 API Key
  app.post(
    "/api/site/developer/keys",
    siteHandler(async (req, reply) => {
      reply.header("Cache-Control", "no-store");
      const token = extractMemberToken(req);
      const member = token ? await getMemberByToken(token) : null;

      const body = (req.body as { clientName?: string; planTier?: DaasPlanTier }) || {};
      const clientName = body.clientName?.trim() || "Default Agent Client";

      // 确定 Plan 等级：严格继承会员级别，团队版账号默认签发 team 版
      let tier: DaasPlanTier = "free";
      if (member) {
        const isPro = member.tier !== "free" && (!member.validUntil || new Date(member.validUntil).getTime() > Date.now());
        if (member.tier === "pro_team") {
          tier = (body.planTier === "developer" || body.planTier === "free") ? body.planTier : "team";
        } else if (isPro) {
          tier = body.planTier === "free" ? "free" : "developer";
        }
      }

      const result = await createApiKey({
        memberId: member ? member.id : null,
        clientName,
        planTier: tier,
      });

      return reply.send({
        rawKey: result.rawKey,
        key: result.key,
        plan: DAAS_PLANS[result.key.planTier],
      });
    })
  );

  // 吊销指定的 API Key
  app.delete(
    "/api/site/developer/keys/:id",
    siteHandler(async (req, reply) => {
      reply.header("Cache-Control", "no-store");
      const token = extractMemberToken(req);
      const member = token ? await getMemberByToken(token) : null;
      const { id } = req.params as { id: string };

      const key = await getApiKeyById(id);
      if (!key) {
        return sendProblem(req, reply, { status: 404, code: "not_found", detail: "API Key 不存在" });
      }

      // 如果有绑定 member，只能吊销自己的
      if (member && key.memberId && key.memberId !== member.id) {
        return sendProblem(req, reply, { status: 403, code: "forbidden", detail: "无权操作该凭据" });
      }

      await revokeApiKey(id, member ? member.id : undefined);
      return reply.send({ success: true, id });
    })
  );

  // 查询 Key 的配额与今日用量
  app.get(
    "/api/site/developer/quota",
    siteHandler(async (req, reply) => {
      reply.header("Cache-Control", "no-store");
      const { key_id, raw_key } = req.query as { key_id?: string; raw_key?: string };
      const token = extractMemberToken(req);
      const member = token ? await getMemberByToken(token) : null;

      let key = null;
      if (raw_key) {
        key = await verifyApiKey(raw_key);
      } else if (key_id) {
        key = await getApiKeyById(key_id);
      } else if (member) {
        const memberKeys = await listApiKeys({ memberId: member.id, status: "active" });
        key = memberKeys[0] || null;
      }

      if (!key) {
        const fallbackTier: DaasPlanTier = member?.tier === "pro_team" ? "team" : member?.isPro ? "developer" : "free";
        const fallbackPlan = DAAS_PLANS[fallbackTier] || DAAS_PLANS.free;
        return reply.send({
          plan: fallbackPlan,
          todayCalls: 0,
          dailyQuota: fallbackPlan.dailyQuota,
          remainingQuota: fallbackPlan.dailyQuota,
          rateLimitPerMin: fallbackPlan.rateLimitPerMin,
        });
      }

      const usage = await getTodayKeyUsage(key.id);
      const remainingQuota = Math.max(0, key.dailyQuota - usage.callCount);

      return reply.send({
        key,
        plan: DAAS_PLANS[key.planTier],
        todayCalls: usage.callCount,
        errorCount: usage.errorCount,
        dailyQuota: key.dailyQuota,
        remainingQuota,
        rateLimitPerMin: key.rateLimitPerMin,
      });
    })
  );

  // 在线 MCP Playground 调试接口 (免配置客户端直接测试各 Tool)
  app.post(
    "/api/site/developer/playground",
    siteHandler(async (req, reply) => {
      reply.header("Cache-Control", "no-store");
      const token = extractMemberToken(req);
      const member = token ? await getMemberByToken(token) : null;
      const body = (req.body as { tool: string; args?: Record<string, unknown>; apiKey?: string; keyId?: string }) || { tool: "" };
      const { tool, args = {}, apiKey, keyId } = body;

      let key = apiKey ? await verifyApiKey(apiKey) : null;
      if (!key && keyId) {
        key = await getApiKeyById(keyId);
      }
      if (!key && member) {
        const memberKeys = await listApiKeys({ memberId: member.id, status: "active" });
        key = memberKeys[0] || null;
      }

      let planTier: DaasPlanTier = key ? key.planTier : "free";
      if (planTier === "free" && member) {
        if (member.tier === "pro_team") planTier = "team";
        else if (member.tier === "pro_personal" || member.isPro) planTier = "developer";
      }

      // 检查权限
      const isCommercial = [
        MCP_TOOL_NAMES.proInsight,
        MCP_TOOL_NAMES.benchmark,
        MCP_TOOL_NAMES.interview,
        MCP_TOOL_NAMES.radar,
        MCP_TOOL_NAMES.agentResearch,
        MCP_TOOL_NAMES.scoutSearch,
        MCP_TOOL_NAMES.scoutInterviews,
        MCP_TOOL_NAMES.scoutRadar,
        MCP_TOOL_NAMES.scoutArticles,
      ].includes(tool as never);

      if (isCommercial && planTier === "free") {
        return reply.send({
          success: false,
          error: {
            code: "plan_upgrade_required",
            message: `调用 ${tool} 需要量子基态商业版 API Key（开发者版、团队版或企业版）。`,
            upgradeUrl: "/developer",
          },
        });
      }

      try {
        const locale = (args.locale as "zh" | "en") === "en" ? "en" : "zh";
        let result: unknown = null;
        if (tool === MCP_TOOL_NAMES.latest) {
          result = await v1Items({
            mode: (args.mode as "selected" | "all") || "selected",
            window: (args.window as "24h" | "7d") || "24h",
            by: "timeline",
            category: null,
            q: null,
            limit: Number(args.limit || 5),
            cursor: null,
            locale,
          });
        } else if (tool === MCP_TOOL_NAMES.hot) {
          const hot = await v1HotTopics(locale);
          result = { items: hot.items.slice(0, Number(args.limit || 5)) };
        } else if (tool === MCP_TOOL_NAMES.daily) {
          result = await v1Daily((args.date as string) || "latest", locale);
        } else if (tool === MCP_TOOL_NAMES.proInsight) {
          if (args.issue_no) {
            result = await getPublicIssueById(String(args.issue_no));
          } else {
            const list = await listPublicIssues(1, 1);
            result = list.items[0] ? await getPublicIssueById(list.items[0].id) : null;
          }
        } else if (tool === MCP_TOOL_NAMES.benchmark) {
          const boardKey = (args.board as "overall" | "coding") || "overall";
          const board = await loadBoard(boardKey as never);
          result = board ? { board: board.board, entries: board.entries.slice(0, Number(args.limit || 10)) } : null;
        } else if (tool === MCP_TOOL_NAMES.interview) {
          if (args.id) {
            result = await getApprovedById(String(args.id));
          } else {
            result = await listApproved(1, Number(args.limit || 5));
          }
        } else if (tool === MCP_TOOL_NAMES.radar) {
          const items = await v1Items({
            mode: "selected",
            window: "7d",
            by: "timeline",
            category: null,
            q: null,
            limit: Number(args.limit || 5),
            cursor: null,
            locale,
          });
          result = { signals: items.items };
        } else if (tool === MCP_TOOL_NAMES.agentResearch) {
          const query = String(args.query || "最近有没有很牛逼的小语音模型开源发布了？");
          const mode = (args.mode as AgentResearchMode) || "auto";
          const focusMode = (args.focus_mode as AgentResearchFocusMode) || "all";
          const classification = await classifyUserQuery(query);
          const effectiveFocus = focusMode && focusMode !== "all" ? focusMode : classification.focusMode;
          const effectiveMode = mode && mode !== "auto" ? mode : classification.recommendedMode;

          const res = effectiveMode === "fast"
            ? await runFastResearch(classification.standaloneQuery, {
                focusMode: effectiveFocus,
                timeframeDays: Number(args.timeframe_days) || classification.parsedParameters.timeframeDays,
                keywords: classification.searchKeywords,
              })
            : await runDeepResearch(classification.standaloneQuery, {
                focusMode: effectiveFocus,
                depth: 2,
                breadth: 3,
                timeframeDays: Number(args.timeframe_days) || classification.parsedParameters.timeframeDays,
                parameterConstraints: classification.parsedParameters.parameterConstraints,
                keywords: classification.searchKeywords,
              });

          result = {
            title: res.title,
            mode: effectiveMode,
            focusMode: effectiveFocus,
            markdown: res.markdown,
            citations: res.citations,
          };
        } else if (tool === MCP_TOOL_NAMES.scoutSearch) {
          const query = String(args.query || "端侧语音量化推理");
          const keywords = Array.isArray(args.keywords) ? (args.keywords as string[]) : undefined;
          const evidences = await scoutUnified({
            query,
            keywords,
            limit: Number(args.limit || 10),
            timeframeDays: Number(args.timeframe_days || 90),
          });
          result = { query, count: evidences.length, evidences };
        } else if (tool === MCP_TOOL_NAMES.scoutInterviews) {
          const query = String(args.query || "大模型推理加速");
          const keywords = Array.isArray(args.keywords) ? (args.keywords as string[]) : undefined;
          const items = await scoutInterviews({
            query,
            keywords,
            limit: Number(args.limit || 5),
          });
          result = { query, count: items.length, items };
        } else if (tool === MCP_TOOL_NAMES.scoutRadar) {
          const query = String(args.query || "whisper");
          const keywords = Array.isArray(args.keywords) ? (args.keywords as string[]) : undefined;
          const items = await scoutRadar({
            query,
            keywords,
            limit: Number(args.limit || 5),
          });
          result = { query, count: items.length, items };
        } else if (tool === MCP_TOOL_NAMES.scoutArticles) {
          const query = String(args.query || "量化推理架构");
          const keywords = Array.isArray(args.keywords) ? (args.keywords as string[]) : undefined;
          const items = await scoutArticles({
            query,
            keywords,
            timeframeDays: Number(args.timeframe_days || 90),
            limit: Number(args.limit || 5),
          });
          result = { query, count: items.length, items };
        } else {
          return reply.send({ success: false, error: { message: `未知工具名称: ${tool}` } });
        }

        return reply.send({ success: true, tool, data: result });
      } catch (err) {
        return reply.send({ success: false, error: { message: String(err) } });
      }
    })
  );

  // ─── 管理后台接口 (/api/admin/daas/*) ───────────────────────────────────────

  // 后台概览指标
  app.get(
    "/api/admin/daas/stats",
    adminHandler(async (_req, reply) => {
      const stats = await getDaaSOvreviewStats();
      return reply.send(stats);
    })
  );

  // 后台查询所有 API Keys
  app.get(
    "/api/admin/daas/keys",
    adminHandler(async (req, reply) => {
      const query = req.query as { status?: string; planTier?: string; limit?: string };
      const keys = await listApiKeys({
        status: query.status,
        planTier: query.planTier,
        limit: query.limit ? Number(query.limit) : 100,
      });
      return reply.send({ items: keys });
    })
  );

  // 后台签发企业/大客户 API Key
  app.post(
    "/api/admin/daas/keys",
    adminHandler(async (req, reply) => {
      const body = req.body as {
        clientName: string;
        planTier: DaasPlanTier;
        rateLimitPerMin?: number;
        dailyQuota?: number;
        expiresAt?: string | null;
        notes?: string | null;
      };

      if (!body.clientName || !body.clientName.trim()) {
        return sendProblem(req, reply, { status: 400, code: "invalid_input", detail: "客户端企业标识不能为空" });
      }

      const res = await createApiKey({
        clientName: body.clientName.trim(),
        planTier: body.planTier || "team",
        rateLimitPerMin: body.rateLimitPerMin,
        dailyQuota: body.dailyQuota,
        expiresAt: body.expiresAt ? new Date(body.expiresAt) : null,
        notes: body.notes,
      });

      return reply.send({
        rawKey: res.rawKey,
        key: res.key,
      });
    })
  );

  // 后台更新 API Key
  app.patch(
    "/api/admin/daas/keys/:id",
    adminHandler(async (req, reply) => {
      const { id } = req.params as { id: string };
      const body = req.body as {
        clientName?: string;
        planTier?: DaasPlanTier;
        status?: any;
        rateLimitPerMin?: number;
        dailyQuota?: number;
        expiresAt?: string | null;
        notes?: string | null;
      };

      const updated = await updateApiKey(id, {
        clientName: body.clientName,
        planTier: body.planTier,
        status: body.status,
        rateLimitPerMin: body.rateLimitPerMin,
        dailyQuota: body.dailyQuota,
        expiresAt: body.expiresAt !== undefined ? (body.expiresAt ? new Date(body.expiresAt) : null) : undefined,
        notes: body.notes,
      });

      if (!updated) {
        return sendProblem(req, reply, { status: 404, code: "not_found", detail: "凭据不存在" });
      }

      return reply.send({ key: updated });
    })
  );

  // 后台吊销 API Key
  app.delete(
    "/api/admin/daas/keys/:id",
    adminHandler(async (req, reply) => {
      const { id } = req.params as { id: string };
      await revokeApiKey(id);
      return reply.send({ success: true, id });
    })
  );
}
