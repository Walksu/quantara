import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type {
  HeadlineSlotUpdateInput,
  HeadlineSponsorCreateInput,
  ProIssueCreateInput,
  ProIssueUpdateInput,
  ProSubscribeInput,
} from "@aihot/contracts/pro";
import {
  createHeadlineSponsor,
  createIssue,
  createSubscription,
  deleteIssue,
  generateHeadlineMonthlyReport,
  generateProNewsletterDraft,
  getAdminIssueById,
  getPublicIssueById,
  listAdminIssues,
  listHeadlineSlots,
  listHeadlineSponsors,
  listPublicIssues,
  listSubscriptions,
  publishIssue,
  pushIssueToFeishu,
  recordHeadlineClick,
  updateHeadlineSlot,
  updateHeadlineSponsor,
  updateIssue,
  getMemberSandboxOverview,
  addMemberSandboxSource,
  fetchSandboxSourceNow,
  deleteMemberSandboxSource,
  generateMemberSandboxDigest,
  updateMemberSandboxWebhook,
  getTeamFeishuSubscription,
  saveTeamFeishuSubscription,
  testTeamFeishuWebhook,
} from "@aihot/backend/pro/index";
import { parseCookies } from "@aihot/backend/admin/auth";
import { MEMBER_COOKIE, getMemberByToken } from "@aihot/backend/members/index";
import type { AddSandboxSourceRequest, UpdateSandboxWebhookRequest } from "@aihot/contracts/sandbox";
import type { SaveTeamFeishuInput, TestTeamFeishuInput } from "@aihot/contracts/team-feishu";
import { looseQuery, sendJsonWithEtag, sendProblem } from "../http/respond.ts";
import { adminHandler } from "./admin-auth.ts";
import { siteHandler } from "./site.ts";

const param = (req: FastifyRequest, name: string) => (req.params as Record<string, string>)[name]!;

async function resolveMemberFromReq(req: FastifyRequest) {
  const headerToken = req.headers["x-member-token"];
  const cookies = parseCookies(req.headers.cookie);
  const token = typeof headerToken === "string" && headerToken.trim() ? headerToken.trim() : cookies[MEMBER_COOKIE];
  if (!token) return null;
  return getMemberByToken(token);
}

export function registerProSite(app: FastifyInstance) {
  app.get(
    "/api/site/pro/issues",
    siteHandler(async (req, reply) => {
      const page = Math.max(1, Number(looseQuery(req).page) || 1);
      const limit = Math.max(1, Math.min(50, Number(looseQuery(req).limit) || 10));
      const data = await listPublicIssues(page, limit);
      return sendJsonWithEtag(req, reply, data, {
        etagPrefix: "pro-issues",
        cacheControl: "public, max-age=60, s-maxage=60",
      });
    })
  );

  app.get(
    "/api/site/pro/issues/:id",
    siteHandler(async (req, reply) => {
      const id = param(req, "id");
      const item = await getPublicIssueById(id);
      if (!item) {
        return sendProblem(req, reply, {
          status: 404,
          code: "not_found",
          detail: "PRO newsletter issue not found",
          cacheControl: "public, max-age=60",
        });
      }
      return sendJsonWithEtag(req, reply, item, {
        etagPrefix: "pro-issue-detail",
        cacheControl: "public, max-age=60, s-maxage=60",
      });
    })
  );

  // Headline Click Tracking & Attribution Redirect
  app.get(
    "/api/site/pro/headline-click/:issueId",
    siteHandler(async (req, reply) => {
      const issueId = param(req, "issueId");
      const ua = (req.headers["user-agent"] || "") as string;
      const referrer = (req.headers["referer"] || "") as string;
      const isFeishu = /feishu|lark/i.test(ua);
      const channel = isFeishu ? "feishu" : "web";
      const clientIp =
        req.ip ||
        (req.headers["x-forwarded-for"] as string | undefined)?.split(",")[0]?.trim();

      try {
        const targetUrl = await recordHeadlineClick(issueId, {
          channel,
          userAgent: ua,
          referrer,
          clientIp,
        });
        return reply.redirect(targetUrl, 302);
      } catch (err: any) {
        return reply.redirect(`/pro/${issueId}`, 302);
      }
    })
  );

  // Public Headline Slots list for Media Kit display
  app.get(
    "/api/site/pro/headline/slots",
    siteHandler(async (req, reply) => {
      const slots = await listHeadlineSlots();
      return sendJsonWithEtag(
        req,
        reply,
        { items: slots },
        {
          etagPrefix: "headline-slots",
          cacheControl: "public, max-age=60, s-maxage=60",
        }
      );
    })
  );

  app.post(
    "/api/site/pro/subscribe",
    siteHandler(async (req, reply) => {
      const body = req.body as ProSubscribeInput;
      if (!body || !body.webhookUrl || typeof body.webhookUrl !== "string") {
        return sendProblem(req, reply, {
          status: 400,
          code: "bad_request",
          detail: "webhookUrl is required",
        });
      }

      const trimmed = body.webhookUrl.trim();
      if (!trimmed.startsWith("http://") && !trimmed.startsWith("https://")) {
        return sendProblem(req, reply, {
          status: 400,
          code: "bad_request",
          detail: "Invalid webhook URL format",
        });
      }

      const subscription = await createSubscription(trimmed, body.name, {
        keyCode: body.keyCode,
      });
      return reply.code(200).send({ ok: true, subscription });
    })
  );

  // ==========================================
  // PRO Personal Sandbox (Private Intelligence Radar)
  // ==========================================

  // Overview: sources, articles, latest digest, quota
  app.get(
    "/api/site/pro/sandbox",
    siteHandler(async (req, reply) => {
      reply.header("Cache-Control", "no-store");
      const member = await resolveMemberFromReq(req);
      if (!member) {
        return sendProblem(req, reply, {
          status: 401,
          code: "unauthorized",
          detail: "请先登录 Google 或微信账号以使用私人情报沙箱",
        });
      }
      const overview = await getMemberSandboxOverview(member);
      return reply.send(overview);
    })
  );

  // Add private source (with quota check and initial fetch)
  app.post(
    "/api/site/pro/sandbox/sources",
    siteHandler(async (req, reply) => {
      reply.header("Cache-Control", "no-store");
      const member = await resolveMemberFromReq(req);
      if (!member) {
        return sendProblem(req, reply, {
          status: 401,
          code: "unauthorized",
          detail: "请先登录 Google 或微信账号以使用私人情报沙箱",
        });
      }

      const body = (req.body ?? {}) as AddSandboxSourceRequest;
      if (!body.url || !body.url.trim()) {
        return sendProblem(req, reply, {
          status: 400,
          code: "bad_request",
          detail: "请提供有效的信源网页或 RSS URL",
        });
      }

      try {
        const result = await addMemberSandboxSource(member, body);
        return reply.send(result);
      } catch (err: any) {
        return sendProblem(req, reply, {
          status: 400,
          code: "sandbox_add_failed",
          detail: err.message || "添加专属信源失败",
        });
      }
    })
  );

  // Delete private source
  app.delete(
    "/api/site/pro/sandbox/sources/:id",
    siteHandler(async (req, reply) => {
      reply.header("Cache-Control", "no-store");
      const member = await resolveMemberFromReq(req);
      if (!member) {
        return sendProblem(req, reply, {
          status: 401,
          code: "unauthorized",
          detail: "请先登录",
        });
      }
      const sourceId = param(req, "id");
      const ok = await deleteMemberSandboxSource(member.id, sourceId);
      return reply.send({ success: ok, sourceId });
    })
  );

  // Trigger immediate manual fetch on private source
  app.post(
    "/api/site/pro/sandbox/sources/:id/fetch",
    siteHandler(async (req, reply) => {
      reply.header("Cache-Control", "no-store");
      const member = await resolveMemberFromReq(req);
      if (!member) {
        return sendProblem(req, reply, {
          status: 401,
          code: "unauthorized",
          detail: "请先登录",
        });
      }
      const sourceId = param(req, "id");
      try {
        const newCount = await fetchSandboxSourceNow(sourceId, member.id);
        return reply.send({ success: true, sourceId, newArticlesFound: newCount });
      } catch (err: any) {
        return sendProblem(req, reply, {
          status: 500,
          code: "fetch_error",
          detail: err.message || "抓取失败",
        });
      }
    })
  );

  // Generate on-demand AI executive briefing
  app.post(
    "/api/site/pro/sandbox/digest/generate",
    siteHandler(async (req, reply) => {
      reply.header("Cache-Control", "no-store");
      const member = await resolveMemberFromReq(req);
      if (!member) {
        return sendProblem(req, reply, {
          status: 401,
          code: "unauthorized",
          detail: "请先登录",
        });
      }
      try {
        const digest = await generateMemberSandboxDigest(member);
        return reply.send({ success: true, digest });
      } catch (err: any) {
        return sendProblem(req, reply, {
          status: 400,
          code: "digest_failed",
          detail: err.message || "生成专属简报失败",
        });
      }
    })
  );

  // Update member private Feishu webhook
  app.post(
    "/api/site/pro/sandbox/webhook",
    siteHandler(async (req, reply) => {
      reply.header("Cache-Control", "no-store");
      const member = await resolveMemberFromReq(req);
      if (!member) {
        return sendProblem(req, reply, {
          status: 401,
          code: "unauthorized",
          detail: "请先登录",
        });
      }
      const body = (req.body ?? {}) as UpdateSandboxWebhookRequest;
      await updateMemberSandboxWebhook(member.id, body.feishuWebhook || "");
      return reply.send({ success: true, feishuWebhook: body.feishuWebhook });
    })
  );

  // ==========================================
  // Team Feishu 4-Hour All Updates Push
  // ==========================================

  // (1) 获取当前团队的飞书 4小时专线配置
  app.get(
    "/api/site/team/feishu/subscription",
    siteHandler(async (req, reply) => {
      reply.header("Cache-Control", "no-store");
      const member = await resolveMemberFromReq(req);
      if (!member) {
        return reply.code(401).send({
          code: "error",
          error: { code: "UNAUTHORIZED", message: "请先登录" },
        });
      }
      if (member.tier !== "pro_team") {
        return reply.code(403).send({
          code: "error",
          error: {
            code: "PLAN_UPGRADE_REQUIRED",
            message: "全部动态 4小时飞书专线为企业团队版 (Team) 专属特权。请升级至企业团队版开启。",
          },
        });
      }
      const sub = await getTeamFeishuSubscription(member.id);
      return reply.send({ code: "success", data: { subscription: sub } });
    })
  );

  // (2) 保存/更新当前团队的飞书 4小时专线配置
  app.post(
    "/api/site/team/feishu/subscription",
    siteHandler(async (req, reply) => {
      reply.header("Cache-Control", "no-store");
      const member = await resolveMemberFromReq(req);
      if (!member) {
        return reply.code(401).send({
          code: "error",
          error: { code: "UNAUTHORIZED", message: "请先登录" },
        });
      }
      if (member.tier !== "pro_team") {
        return reply.code(403).send({
          code: "error",
          error: {
            code: "PLAN_UPGRADE_REQUIRED",
            message: "全部动态 4小时飞书专线为企业团队版 (Team) 专属特权。请升级至企业团队版开启。",
          },
        });
      }
      const body = (req.body ?? {}) as SaveTeamFeishuInput;
      if (!body.webhookUrl || typeof body.webhookUrl !== "string") {
        return reply.code(400).send({
          code: "error",
          error: { code: "BAD_REQUEST", message: "请提供有效的飞书机器人 Webhook 地址" },
        });
      }
      const trimmed = body.webhookUrl.trim();
      if (!trimmed.startsWith("https://open.feishu.cn/open-apis/bot/v2/hook/")) {
        return reply.code(400).send({
          code: "error",
          error: {
            code: "BAD_REQUEST",
            message: "Webhook 地址格式不正确，必须为飞书官方机器人地址 (https://open.feishu.cn/open-apis/bot/v2/hook/...)",
          },
        });
      }

      const sub = await saveTeamFeishuSubscription(member.id, {
        name: body.name || "团队飞书群",
        webhookUrl: trimmed,
        enabled: body.enabled !== false,
      });

      return reply.send({
        code: "success",
        data: { subscription: sub, message: "团队飞书 4小时情报专线配置已成功保存" },
      });
    })
  );

  // (3) 连通性测试握手卡片发送
  app.post(
    "/api/site/team/feishu/test",
    siteHandler(async (req, reply) => {
      reply.header("Cache-Control", "no-store");
      const member = await resolveMemberFromReq(req);
      if (!member) {
        return reply.code(401).send({
          code: "error",
          error: { code: "UNAUTHORIZED", message: "请先登录" },
        });
      }
      if (member.tier !== "pro_team") {
        return reply.code(403).send({
          code: "error",
          error: {
            code: "PLAN_UPGRADE_REQUIRED",
            message: "全部动态 4小时飞书专线为企业团队版 (Team) 专属特权。请升级至企业团队版开启。",
          },
        });
      }
      const body = (req.body ?? {}) as { webhookUrl?: string };
      let urlToTest = body.webhookUrl?.trim();
      if (!urlToTest) {
        const sub = await getTeamFeishuSubscription(member.id);
        urlToTest = sub?.webhookUrl;
      }
      if (!urlToTest || !urlToTest.startsWith("https://open.feishu.cn/open-apis/bot/v2/hook/")) {
        return reply.code(400).send({
          code: "error",
          error: { code: "BAD_REQUEST", message: "请提供或先保存有效的飞书群机器人 Webhook 地址" },
        });
      }

      try {
        await testTeamFeishuWebhook(urlToTest);
        return reply.send({
          code: "success",
          data: { testSuccess: true, message: "测试卡片已成功送达您的飞书群，请前往群聊查看真实排版效果！" },
        });
      } catch (err: any) {
        return reply.code(400).send({
          code: "error",
          error: { code: "TEST_FAILED", message: `飞书测试投递失败: ${err.message || String(err)}` },
        });
      }
    })
  );
}

export function registerProAdmin(app: FastifyInstance) {
  app.get(
    "/api/admin/pro/issues",
    adminHandler(async () => {
      const issues = await listAdminIssues();
      return { items: issues };
    })
  );

  app.get(
    "/api/admin/pro/issues/:id",
    adminHandler(async (req, reply) => {
      const id = param(req, "id");
      const issue = await getAdminIssueById(id);
      if (!issue) {
        return sendProblem(req, reply, {
          status: 404,
          code: "not_found",
          detail: "Issue not found",
        });
      }
      return { item: issue };
    })
  );

  app.post(
    "/api/admin/pro/issues",
    adminHandler(async (req, reply) => {
      const body = req.body as ProIssueCreateInput;
      if (!body || !body.title) {
        return sendProblem(req, reply, {
          status: 400,
          code: "bad_request",
          detail: "Title is required",
        });
      }
      const created = await createIssue(body);
      return reply.code(201).send({ item: created });
    })
  );

  app.put(
    "/api/admin/pro/issues/:id",
    adminHandler(async (req, reply) => {
      const id = param(req, "id");
      const body = req.body as ProIssueUpdateInput;
      const updated = await updateIssue(id, body);
      if (!updated) {
        return sendProblem(req, reply, {
          status: 404,
          code: "not_found",
          detail: "Issue not found",
        });
      }
      return { item: updated };
    })
  );

  app.delete(
    "/api/admin/pro/issues/:id",
    adminHandler(async (req, reply) => {
      const id = param(req, "id");
      const ok = await deleteIssue(id);
      if (!ok) {
        return sendProblem(req, reply, {
          status: 404,
          code: "not_found",
          detail: "Issue not found",
        });
      }
      return { ok: true };
    })
  );

  app.post(
    "/api/admin/pro/issues/:id/publish",
    adminHandler(async (req, reply) => {
      const id = param(req, "id");
      const body = (req.body as { pushToFeishu?: boolean }) || {};
      const published = await publishIssue(id);
      if (!published) {
        return sendProblem(req, reply, {
          status: 404,
          code: "not_found",
          detail: "Issue not found",
        });
      }

      let pushResult = null;
      if (body.pushToFeishu !== false) {
        try {
          pushResult = await pushIssueToFeishu(id);
        } catch (err: any) {
          pushResult = { success: false, error: err.message };
        }
      }

      return { ok: true, item: published, pushResult };
    })
  );

  app.post(
    "/api/admin/pro/issues/:id/test-push",
    adminHandler(async (req, reply) => {
      const id = param(req, "id");
      const body = (req.body as { targetUrl?: string }) || {};
      try {
        const result = await pushIssueToFeishu(id, { testOnly: true, targetUrl: body.targetUrl });
        return { ok: true, result };
      } catch (err: any) {
        return sendProblem(req, reply, {
          status: 500,
          code: "push_failed",
          detail: err.message || "Failed to push test message",
        });
      }
    })
  );

  app.post(
    "/api/admin/pro/generate",
    adminHandler(async (req) => {
      const body = (req.body as { issueNo?: number }) || {};
      const draft = await generateProNewsletterDraft(body.issueNo);
      return { draft };
    })
  );

  app.get(
    "/api/admin/pro/subscriptions",
    adminHandler(async () => {
      const subs = await listSubscriptions();
      return { items: subs };
    })
  );

  // -------------------------------------------------------------------------
  // Admin Headline Sponsorship Management
  // -------------------------------------------------------------------------

  app.get(
    "/api/admin/headline/sponsors",
    adminHandler(async () => {
      const sponsors = await listHeadlineSponsors();
      return { items: sponsors };
    })
  );

  app.post(
    "/api/admin/headline/sponsors",
    adminHandler(async (req, reply) => {
      const body = req.body as HeadlineSponsorCreateInput;
      if (!body || !body.name || !body.logoUrl || !body.websiteUrl) {
        return sendProblem(req, reply, {
          status: 400,
          code: "bad_request",
          detail: "Name, logoUrl, and websiteUrl are required",
        });
      }
      const sponsor = await createHeadlineSponsor(body);
      return reply.code(201).send({ item: sponsor });
    })
  );

  app.put(
    "/api/admin/headline/sponsors/:id",
    adminHandler(async (req, reply) => {
      const id = param(req, "id");
      const body = req.body as Partial<HeadlineSponsorCreateInput>;
      const sponsor = await updateHeadlineSponsor(id, body);
      if (!sponsor) {
        return sendProblem(req, reply, {
          status: 404,
          code: "not_found",
          detail: "Headline sponsor not found",
        });
      }
      return { item: sponsor };
    })
  );

  app.get(
    "/api/admin/headline/slots",
    adminHandler(async () => {
      const slots = await listHeadlineSlots();
      return { items: slots };
    })
  );

  app.put(
    "/api/admin/headline/slots/:slotKey",
    adminHandler(async (req, reply) => {
      const slotKey = param(req, "slotKey");
      const body = req.body as HeadlineSlotUpdateInput;
      const updated = await updateHeadlineSlot(slotKey, body);
      if (!updated) {
        return sendProblem(req, reply, {
          status: 404,
          code: "not_found",
          detail: "Headline slot not found",
        });
      }
      return { item: updated };
    })
  );

  app.get(
    "/api/admin/headline/reports/:slotKey",
    adminHandler(async (req, reply) => {
      const slotKey = param(req, "slotKey");
      try {
        const report = await generateHeadlineMonthlyReport(slotKey);
        return { report };
      } catch (err: any) {
        return sendProblem(req, reply, {
          status: 404,
          code: "report_not_found",
          detail: err.message || "Failed to generate monthly report",
        });
      }
    })
  );
}
