import { FEATURES } from "@aihot/industry/features";
import Fastify, { type FastifyInstance } from "fastify";
import { randomUUID } from "node:crypto";
import { OAUTH_PROBE_PATHS, resolveRedirect } from "@aihot/contracts/http-policy";
import { sql } from "@aihot/backend/db";
import { registerSite } from "./routes/site.ts";
import { registerLeaderboard } from "./routes/leaderboard.ts";
import { registerOg } from "./routes/og.ts";
import { registerAdminAuth } from "./routes/admin-auth.ts";
import { registerAdmin } from "./routes/admin.ts";
import { registerIngest } from "./routes/ingest.ts";
import { registerV1, registerV1Fallbacks } from "./routes/v1.ts";
import { registerMedia } from "./routes/media.ts";
import { registerFeeds } from "./routes/feeds.ts";
import { registerStatic } from "./routes/static.ts";
import { registerLibraryFiles } from "./routes/library.ts";
import { registerInterviewsAdmin, registerInterviewsSite } from "./routes/interviews.ts";
import { registerProAdmin, registerProSite } from "./routes/pro.ts";
import { registerProductsAdmin, registerProductsSite } from "./routes/products.ts";
import { registerMemberAuth } from "./routes/auth-member.ts";
import { registerLicenseKeysAdmin } from "./routes/license-keys.ts";
import { registerDaas } from "./routes/daas.ts";
import { registerMcp } from "./routes/mcp.ts";
import { registerDigitalProductsAdmin, registerDigitalProductsSite } from "./routes/digital-products.ts";
import { registerPaypal } from "./routes/paypal.ts";
import { registerCnPay } from "./routes/cn-pay.ts";
import { registerStripe } from "./routes/stripe.ts";
import { registerCouncilAdmin, registerCouncilSite } from "./routes/council.ts";
import { registerAudio } from "./routes/audio.ts";
import { registerDailyMail } from "./routes/daily-mail.ts";
import { registerControlGateway } from "./routes/control.ts";
import { registerProposalsAdmin, registerProposalsSite } from "./routes/proposals.ts";
import { registerGithubTrending } from "./routes/github-trending.ts";
import { registerAgentResearch } from "./routes/agent-research.ts";
import { registerSecurityGuard } from "./security/guard.ts";
import { sendProblem } from "./http/respond.ts";

export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({
    logger: { level: process.env.LOG_LEVEL || "info", redact: ["req.headers.authorization", "req.headers.cookie"] },
    // Access logs never record query strings (tokens, actors).
    disableRequestLogging: true,
    trustProxy: true,
    genReqId: () => randomUUID(),
    bodyLimit: 10 * 1024 * 1024,
    routerOptions: { ignoreTrailingSlash: false, maxParamLength: 300 },
  });

  // Gracefully handle empty or whitespace JSON payloads without throwing FST_ERR_CTP_EMPTY_JSON_BODY
  app.addContentTypeParser("application/json", { parseAs: "string" }, (_req, body: string, done) => {
    if (!body || body.trim().length === 0) {
      done(null, null);
      return;
    }
    try {
      done(null, JSON.parse(body));
    } catch (err: any) {
      err.statusCode = 400;
      done(err, undefined);
    }
  });

  app.addHook("onRequest", async (req) => {
    req.requestId = req.id;
  });

  app.addHook("onResponse", async (req, reply) => {
    const path = (req.raw.url ?? "").split("?")[0] ?? "/";
    // The reverse proxy logs every request; the process only notes the slow and the failed.
    const ms = Math.round(reply.elapsedTime);
    if (reply.statusCode >= 500 || (ms >= 1000 && path !== "/api/mcp" && !path.startsWith("/api/img-proxy"))) {
      req.log.warn({ method: req.method, path, status: reply.statusCode, ms }, "request");
    }
  });

  // Central redirect table (shared with the web server).
  app.addHook("onRequest", async (req, reply) => {
    const raw = req.raw.url ?? "/";
    const qi = raw.indexOf("?");
    const pathname = qi >= 0 ? raw.slice(0, qi) : raw;
    const search = qi >= 0 ? raw.slice(qi) : "";
    if (OAUTH_PROBE_PATHS.includes(pathname)) {
      return reply.code(404).header("Cache-Control", "public, max-age=3600").type("application/json").send('{"error":"not_found"}');
    }
    const decision = resolveRedirect(pathname, search);
    if (decision) {
      for (const [k, v] of Object.entries(decision.headers)) reply.header(k, v);
      if (decision.location) return reply.code(decision.status).header("Location", decision.location).send();
      return reply.code(decision.status).type("text/plain; charset=utf-8").send(decision.status === 410 ? "Gone" : "Not found");
    }
  });

  const healthHandler = async (_req: any, reply: any) => {
    const started = Date.now();
    try {
      await sql`SELECT 1`;
      return reply.header("Cache-Control", "no-store").send({
        ok: true,
        status: "healthy",
        db: "ok",
        uptimeSeconds: Math.floor(process.uptime()),
        ms: Date.now() - started,
        release: process.env.AIHOT_RELEASE ?? "production",
      });
    } catch (err: any) {
      return reply.code(503).header("Cache-Control", "no-store").send({
        ok: false,
        status: "unhealthy",
        db: "failed",
        error: err.message,
        ms: Date.now() - started,
      });
    }
  };
  app.get("/api/health", healthHandler);
  app.get("/healthz", healthHandler);

  registerSecurityGuard(app);

  registerSite(app);
  if (FEATURES.leaderboard) registerLeaderboard(app);
  registerOg(app);
  registerAdminAuth(app);
  registerAdmin(app);
  registerInterviewsAdmin(app);
  registerInterviewsSite(app);
  registerProAdmin(app);
  registerProSite(app);
  registerProductsAdmin(app);
  registerProductsSite(app);
  registerMemberAuth(app);
  registerLicenseKeysAdmin(app);
  registerDaas(app);
  registerDigitalProductsAdmin(app);
  registerDigitalProductsSite(app);
  registerPaypal(app);
  registerCnPay(app);
  registerStripe(app);
  registerCouncilAdmin(app);
  registerCouncilSite(app);
  registerAudio(app);
  registerDailyMail(app);
  registerControlGateway(app);
  registerProposalsAdmin(app);
  registerProposalsSite(app);
  registerGithubTrending(app);
  registerAgentResearch(app);

  registerIngest(app);
  registerV1(app);
  registerMedia(app);

  registerFeeds(app);
  registerStatic(app);
  registerLibraryFiles(app);
  registerMcp(app);
  registerV1Fallbacks(app);

  app.setNotFoundHandler((req, reply) => {
    if ((req.raw.url ?? "").startsWith("/api/")) {
      return sendProblem(req, reply, { status: 404, code: "not_found", detail: "No such endpoint." });
    }
    return reply.code(404).type("text/plain; charset=utf-8").header("Cache-Control", "public, max-age=60").send("Not found");
  });

  app.setErrorHandler((error, req, reply) => {
    req.log.error({ err: error }, "unhandled");
    const status = (error as { statusCode?: number }).statusCode ?? 500;
    if (status === 400 || status === 413 || status === 415) {
      return sendProblem(req, reply, { status: status === 400 ? 400 : status, code: "invalid_request", detail: "The request could not be processed." });
    }
    return sendProblem(req, reply, { status: 503, code: "temporarily_unavailable", detail: "Temporarily unavailable.", retryAfter: 30 });
  });

  return app;
}
