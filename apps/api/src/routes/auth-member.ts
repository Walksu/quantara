import type { FastifyInstance, FastifyRequest } from "fastify";
import { renderSVG } from "uqr";
import { config } from "@aihot/backend/config";
import { parseCookies } from "@aihot/backend/admin/auth";
import {
  MEMBER_COOKIE,
  MEMBER_COOKIE_DAYS,
  confirmWechatLogin,
  createWechatLoginTicket,
  getMemberByToken,
  pollWechatLoginTicket,
  redeemLicenseKey,
  getGoogleAuthUrl,
  exchangeGoogleCode,
  authenticateWithGoogle,
  revokeMemberSession,
  getMemberSourcePreferences,
  setMemberSourcePreference,
  batchSetMemberSourcePreferences,
} from "@aihot/backend/members/index";
import { looseQuery, sendProblem } from "../http/respond.ts";
import { siteHandler } from "./site.ts";

const secure = () => config.siteUrl.startsWith("https://");

function getCookieDomain(): string | undefined {
  if (process.env.COOKIE_DOMAIN) {
    return process.env.COOKIE_DOMAIN.trim();
  }
  try {
    const url = new URL(config.siteUrl);
    const host = url.hostname;
    // Do not set domain for localhost or bare IPv4/IPv6 addresses
    if (host === "localhost" || /^(?:\d{1,3}\.){3}\d{1,3}$/.test(host)) {
      return undefined;
    }
    const parts = host.split(".");
    if (parts.length >= 2) {
      if (parts.length >= 3 && ["com.cn", "org.cn", "net.cn", "edu.cn", "gov.cn"].includes(parts.slice(-2).join("."))) {
        return `.${parts.slice(-3).join(".")}`;
      }
      return `.${parts.slice(-2).join(".")}`;
    }
    return `.${host}`;
  } catch {
    return undefined;
  }
}

function buildMemberCookie(token: string, maxAgeSeconds: number): string {
  const domain = getCookieDomain();
  const domainAttr = domain ? `; Domain=${domain}` : "";
  const secureAttr = secure() ? "; Secure" : "";
  return `${MEMBER_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}${domainAttr}${secureAttr}`;
}

export function extractMemberToken(req: FastifyRequest): string | undefined {
  const headerToken = req.headers["x-member-token"];
  if (typeof headerToken === "string" && headerToken.trim()) {
    return headerToken.trim();
  }
  const cookies = parseCookies(req.headers.cookie);
  return cookies[MEMBER_COOKIE];
}

export function registerMemberAuth(app: FastifyInstance) {
  // Current member profile check
  app.get(
    "/api/site/auth/me",
    siteHandler(async (req, reply) => {
      reply.header("Cache-Control", "no-store");
      const token = extractMemberToken(req);
      const member = token ? await getMemberByToken(token) : null;
      return reply.send({ member });
    })
  );

  // Redeem a 16-character license key
  app.post(
    "/api/site/auth/redeem",
    siteHandler(async (req, reply) => {
      reply.header("Cache-Control", "no-store");
      const body = (req.body as { keyCode?: string }) || {};
      if (!body.keyCode || !body.keyCode.trim()) {
        return sendProblem(req, reply, {
          status: 400,
          code: "invalid_input",
          detail: "请输入有效的授权激活码",
        });
      }

      const existingToken = extractMemberToken(req);

      try {
        const result = await redeemLicenseKey({
          keyCode: body.keyCode.trim(),
          sessionToken: existingToken,
        });

        // Set persistent cookie
        if (result.sessionToken) {
          reply.header(
            "Set-Cookie",
            buildMemberCookie(result.sessionToken, MEMBER_COOKIE_DAYS * 86400)
          );
        }

        return reply.send(result);
      } catch (err: any) {
        return sendProblem(req, reply, {
          status: 400,
          code: "redeem_failed",
          detail: err.message || "兑换激活失败，请核对授权码",
        });
      }
    })
  );

  // Sign out / clear member cookie
  app.post(
    "/api/site/auth/logout",
    siteHandler(async (req, reply) => {
      reply.header("Cache-Control", "no-store");
      const token = extractMemberToken(req);
      if (token) {
        await revokeMemberSession(token).catch(() => {});
      }
      reply.header("Set-Cookie", buildMemberCookie("", 0));
      return reply.send({ success: true });
    })
  );

  // Google OAuth - Get Authorization URL
  app.get(
    "/api/site/auth/google/url",
    siteHandler(async (req, reply) => {
      reply.header("Cache-Control", "no-store");
      const q = looseQuery(req);
      const state = q.state || "/";
      try {
        const url = getGoogleAuthUrl(state);
        return reply.send({ url });
      } catch (err: any) {
        return sendProblem(req, reply, {
          status: 500,
          code: "google_config_error",
          detail: err.message || "Google OAuth 未正确配置",
        });
      }
    })
  );

  // Google OAuth - Exchange Code & Login
  app.post(
    "/api/site/auth/google/callback",
    siteHandler(async (req, reply) => {
      reply.header("Cache-Control", "no-store");
      const body = (req.body as { code?: string }) || {};
      if (!body.code || !body.code.trim()) {
        return sendProblem(req, reply, {
          status: 400,
          code: "invalid_input",
          detail: "缺少授权码 (code)",
        });
      }

      try {
        const userAgent = typeof req.headers["user-agent"] === "string" ? req.headers["user-agent"] : undefined;
        const forwarded = req.headers["x-forwarded-for"];
        const ipAddress = (typeof forwarded === "string" ? forwarded.split(",")[0]?.trim() : undefined) || req.ip;

        const userInfo = await exchangeGoogleCode(body.code.trim());
        const result = await authenticateWithGoogle(userInfo, { userAgent, ipAddress });

        // Set persistent cookie
        reply.header(
          "Set-Cookie",
          buildMemberCookie(result.sessionToken, MEMBER_COOKIE_DAYS * 86400)
        );

        return reply.send({
          success: true,
          member: result.member,
          sessionToken: result.sessionToken,
          isNewUser: result.isNewUser,
        });
      } catch (err: any) {
        req.log.error({ err }, "Google authentication failed");
        return sendProblem(req, reply, {
          status: 400,
          code: "google_auth_failed",
          detail: err.message || "Google 账号登录授权失败",
        });
      }
    })
  );

  // WeChat QR code initialization
  app.get(
    "/api/site/auth/wechat/qrcode",
    siteHandler(async (_req, reply) => {
      reply.header("Cache-Control", "no-store");
      const qrData = createWechatLoginTicket();
      return reply.send(qrData);
    })
  );

  // WeChat QR Code SVG stream
  app.get(
    "/api/site/auth/wechat/qr-svg",
    siteHandler(async (req, reply) => {
      reply.header("Cache-Control", "no-store");
      const q = looseQuery(req);
      const ticket = q.ticket ? String(q.ticket) : "";
      if (!ticket) {
        return sendProblem(req, reply, {
          status: 400,
          code: "invalid_ticket",
          detail: "Ticket is required",
        });
      }

      const payload = `${config.siteUrl}/api/site/auth/wechat/scan?ticket=${ticket}`;
      const svg = renderSVG(payload, {
        border: 1,
        ecc: "M",
        blackColor: "#14161a",
        whiteColor: "#ffffff",
      });

      return reply.type("image/svg+xml").send(svg);
    })
  );

  // WeChat QR Code poll
  app.get(
    "/api/site/auth/wechat/poll",
    siteHandler(async (req, reply) => {
      reply.header("Cache-Control", "no-store");
      const q = looseQuery(req);
      const ticket = q.ticket ? String(q.ticket) : "";
      if (!ticket) {
        return sendProblem(req, reply, {
          status: 400,
          code: "invalid_ticket",
          detail: "Ticket is required",
        });
      }

      const pollRes = await pollWechatLoginTicket(ticket);

      if (pollRes.status === "confirmed" && pollRes.sessionToken) {
        reply.header(
          "Set-Cookie",
          buildMemberCookie(pollRes.sessionToken, MEMBER_COOKIE_DAYS * 86400)
        );
      }

      return reply.send(pollRes);
    })
  );

  // WeChat Scan Simulation (for dev / instant testing)
  app.post(
    "/api/site/auth/wechat/simulate",
    siteHandler(async (req, reply) => {
      reply.header("Cache-Control", "no-store");
      const body = (req.body as { ticket?: string; nickname?: string }) || {};
      if (!body.ticket) {
        return sendProblem(req, reply, {
          status: 400,
          code: "invalid_ticket",
          detail: "Ticket is required",
        });
      }

      const ok = await confirmWechatLogin(body.ticket, {
        nickname: body.nickname || "极客体验读者",
      });

      if (!ok) {
        return sendProblem(req, reply, {
          status: 400,
          code: "expired_or_invalid",
          detail: "二维码已过期或不存在，请刷新重试",
        });
      }

      return reply.send({ success: true });
    })
  );

  // Get all sources with current member's follow/mute status
  app.get(
    "/api/site/member/sources",
    siteHandler(async (req, reply) => {
      reply.header("Cache-Control", "no-store");
      const token = extractMemberToken(req);
      const member = token ? await getMemberByToken(token) : null;
      const data = await getMemberSourcePreferences(member?.id ?? null);
      return reply.send(data);
    })
  );

  // Update follow/mute preference for a single source
  app.post(
    "/api/site/member/sources/preference",
    siteHandler(async (req, reply) => {
      reply.header("Cache-Control", "no-store");
      const token = extractMemberToken(req);
      const member = token ? await getMemberByToken(token) : null;
      if (!member) {
        return sendProblem(req, reply, {
          status: 401,
          code: "unauthorized",
          detail: "请先登录账号以保存云端个性化关注",
        });
      }

      const body = (req.body as any) || {};
      if (!body.sourceId || (!body.state && !body.customRules)) {
        return sendProblem(req, reply, {
          status: 400,
          code: "invalid_input",
          detail: "sourceId and state or customRules are required",
        });
      }

      try {
        const result = await setMemberSourcePreference(member.id, body.sourceId, body.state, body.customRules);
        return reply.send(result);
      } catch (err: any) {
        return sendProblem(req, reply, {
          status: 403,
          code: "source_pref_rejected",
          detail: err?.message || "更新信源偏好失败",
        });
      }
    })
  );

  // Batch update preferences (e.g. follow top AI labs)
  app.post(
    "/api/site/member/sources/batch",
    siteHandler(async (req, reply) => {
      reply.header("Cache-Control", "no-store");
      const token = extractMemberToken(req);
      const member = token ? await getMemberByToken(token) : null;
      if (!member) {
        return sendProblem(req, reply, {
          status: 401,
          code: "unauthorized",
          detail: "请先登录账号以保存云端个性化关注",
        });
      }

      const body = (req.body as any) || {};
      if (!Array.isArray(body.sourceIds) || !body.state) {
        return sendProblem(req, reply, {
          status: 400,
          code: "invalid_input",
          detail: "sourceIds array and state are required",
        });
      }

      try {
        const result = await batchSetMemberSourcePreferences(member.id, body.sourceIds, body.state);
        return reply.send(result);
      } catch (err: any) {
        return sendProblem(req, reply, {
          status: 403,
          code: "source_batch_rejected",
          detail: err?.message || "批量更新信源失败",
        });
      }
    })
  );
}
