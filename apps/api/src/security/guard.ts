// apps/api/src/security/guard.ts
// Global application-level security guard: Bad Bot interception, tiered Agent rate limiting, and request validation.
import type { FastifyInstance, FastifyRequest, FastifyReply } from "fastify";
import { checkRateLimit } from "@aihot/backend/security/rate-limiter";
import { verifyApiKey } from "@aihot/backend/daas/index";
import { extractMemberToken } from "../routes/auth-member.ts";
import { getMemberByToken } from "@aihot/backend/members/index";

const BAD_CRAWLER_REGEX =
  /(?:python-requests|python-urllib|Scrapy|aiohttp|curl|wget|Go-http-client|Java\/|Apache-HttpClient|libwww-perl|Bytespider|GPTBot|CCBot)/i;

const WHITELIST_IPS = new Set(["127.0.0.1", "::1", "localhost"]);

// In-memory cache for API key / member rate limit resolutions (TTL 60s) to eliminate DB lookups on high traffic
const keyLimitCache = new Map<string, { limit: number; subject: string; exp: number }>();

export function isLocalOrWhitelisted(ip: string): boolean {
  if (WHITELIST_IPS.has(ip)) return true;
  if (ip.startsWith("172.16.") || ip.startsWith("172.17.") || ip.startsWith("172.18.") || ip.startsWith("10.")) return true;
  return false;
}

/**
 * Extracts developer API token or Bearer token from request headers
 */
function extractApiKey(req: FastifyRequest): string | null {
  const apiKeyHeader = (req.headers["x-api-key"] as string)?.trim();
  if (apiKeyHeader) return apiKeyHeader;

  const authHeader = req.headers["authorization"] || "";
  if (authHeader.startsWith("Bearer ")) {
    return authHeader.slice(7).trim();
  }
  const query = req.query as Record<string, string> | undefined;
  if (query?.api_key && typeof query.api_key === "string") {
    return query.api_key.trim();
  }
  return null;
}

/**
 * Registers global security hooks on Fastify:
 * 1. Immediate 403 on abusive scrapers targeting internal site APIs without developer credentials
 * 2. Multi-tier rate limiting for 100K DAU & Agent ecosystem:
 *    - Anonymous Agent / Scraper: 30 requests/min
 *    - Regular Public Browser Visitor: 60 requests/min
 *    - Personal PRO / Developer Key: 120 requests/min
 *    - Enterprise Team Key (Team PRO): 300 requests/min
 *    - Enterprise Dedicated / System Key: 1,000–1,200 requests/min
 */
export function registerSecurityGuard(app: FastifyInstance) {
  app.addHook("onRequest", async (req: FastifyRequest, reply: FastifyReply) => {
    const path = (req.raw.url ?? "").split("?")[0] ?? "/";
    const ip = (req.headers["x-real-ip"] as string) || req.ip;

    // Skip healthz checks, webhook callbacks, or local Docker network
    if (path === "/healthz" || path === "/api/health" || path.startsWith("/api/webhooks") || isLocalOrWhitelisted(ip)) {
      return;
    }

    const ua = req.headers["user-agent"] || "";
    const apiKey = extractApiKey(req);
    const isFeedOrMachineRoute = path.startsWith("/api/feed") || path === "/api/mcp" || req.headers.accept?.includes("text/markdown");

    // 1. Unauthenticated Aggressive Scraper Interception on internal site endpoints
    if (BAD_CRAWLER_REGEX.test(ua) && path.startsWith("/api/site") && !apiKey && !isFeedOrMachineRoute) {
      return reply.code(403).type("application/json").send({
        error: "Forbidden",
        message: "Automated scraper client is disallowed on internal site APIs. Please use /api/feed/delta or provide an API Key.",
      });
    }

    // 2. Multi-tier Rate Limiting for APIs (/api/* and /feed/*)
    if (path.startsWith("/api/") || path.startsWith("/feed")) {
      let limit = 60; // Default browser public rate limit (60 req/min)
      let subject = `ip:${ip}`;

      if (apiKey) {
        const cached = keyLimitCache.get(apiKey);
        if (cached && cached.exp > Date.now()) {
          limit = cached.limit;
          subject = cached.subject;
        } else if (apiKey.startsWith("qtr_live_")) {
          // Dynamic verified DaaS API Key
          const verified = await verifyApiKey(apiKey).catch(() => null);
          if (verified) {
            limit = Math.max(120, verified.rateLimitPerMin); // Team is 300, Enterprise is 1000
            subject = `key:${verified.id}`;
          } else {
            limit = 60;
            subject = `key:${apiKey.slice(0, 16)}`;
          }
          keyLimitCache.set(apiKey, { limit, subject, exp: Date.now() + 60_000 });
        } else if (apiKey.startsWith("qnt_pro_")) {
          limit = 1200;
          subject = "key:pro_internal";
        } else {
          limit = 120;
          subject = `key:${apiKey.slice(0, 16)}`;
        }
      } else {
        // Check if browser is logged in with member session
        const memberToken = extractMemberToken(req);
        if (memberToken) {
          const cachedMem = keyLimitCache.get(`mem_${memberToken}`);
          if (cachedMem && cachedMem.exp > Date.now()) {
            limit = cachedMem.limit;
            subject = cachedMem.subject;
          } else {
            const member = await getMemberByToken(memberToken).catch(() => null);
            if (member?.tier === "pro_team") {
              limit = 300; // Team edition member has 300 QPM
              subject = `member:${member.id}`;
            } else if (member?.tier === "pro_personal") {
              limit = 120; // Personal PRO has 120 QPM
              subject = `member:${member.id}`;
            }
            keyLimitCache.set(`mem_${memberToken}`, { limit, subject, exp: Date.now() + 60_000 });
          }
        } else if (isFeedOrMachineRoute || BAD_CRAWLER_REGEX.test(ua)) {
          // Anonymous automated agent / scraper
          subject = `agent-ip:${ip}`;
          limit = 30; // 30 req/min for anonymous machine clients
        }
      }

      const limitResult = await checkRateLimit(subject, limit, 60_000);

      // Expose standard RateLimit headers
      reply.header("X-RateLimit-Limit", String(limitResult.limit));
      reply.header("X-RateLimit-Remaining", String(limitResult.remaining));
      reply.header("X-RateLimit-Reset", String(limitResult.resetSeconds));

      if (!limitResult.allowed) {
        reply.header("Retry-After", String(limitResult.retryAfterSeconds));
        return reply.code(429).type("application/json").send({
          error: "Too Many Requests",
          code: "rate_limit_exceeded",
          message: apiKey
            ? `API Token 请求频次超限（当前配额: ${limitResult.limit} 次/分钟），请在 ${limitResult.retryAfterSeconds} 秒后再试。`
            : `请求频次超限（当前配额: ${limitResult.limit} 次/分钟）。企业团队版账号尊享 300 QPM 并发。`,
          limit: limitResult.limit,
          retryAfter: limitResult.retryAfterSeconds,
        });
      }
    }
  });
}
