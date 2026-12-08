// Fastify Bearer Auth Guard, RBAC Scope Enforcer, Idempotency and Audit wrapper for /api/control/v1/*
import type { FastifyReply, FastifyRequest } from "fastify";
import type { ControlPrincipal, ControlScope } from "@aihot/contracts/control";
import { hasScope, verifyControlToken } from "@aihot/backend/control/auth";
import { getIdempotentCachedLog, logControlAudit } from "@aihot/backend/control/audit";
import { sendProblem } from "../http/respond.ts";

export type ControlRouteHandler = (
  req: FastifyRequest,
  reply: FastifyReply,
  principal: ControlPrincipal
) => Promise<unknown>;

export function controlHandler(scope: ControlScope, fn: ControlRouteHandler) {
  return async (req: FastifyRequest, reply: FastifyReply) => {
    const start = Date.now();
    reply.header("Cache-Control", "no-store");

    // 1. Extract Bearer Token
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return sendProblem(req, reply, {
        status: 401,
        code: "unauthorized",
        detail: "Missing or invalid Bearer authorization token. Provide 'Authorization: Bearer <TOKEN>'.",
      });
    }

    const rawToken = authHeader.slice(7).trim();
    const principal = await verifyControlToken(rawToken, req.ip);

    if (!principal) {
      return sendProblem(req, reply, {
        status: 401,
        code: "invalid_token",
        detail: "The provided control token is invalid, revoked, or IP disallowed.",
      });
    }

    // 2. Check Scope
    if (!hasScope(principal, scope)) {
      return sendProblem(req, reply, {
        status: 403,
        code: "forbidden",
        detail: `Insufficient permissions. Operation requires '${scope}' scope.`,
      });
    }

    // 3. Idempotency Check on Mutating Requests
    const idempotencyKey = req.headers["idempotency-key"] ? String(req.headers["idempotency-key"]).trim() : null;
    if (idempotencyKey && (req.method === "POST" || req.method === "PUT" || req.method === "DELETE")) {
      const cached = await getIdempotentCachedLog(idempotencyKey);
      if (cached && cached.status >= 200 && cached.status < 300) {
        reply.header("X-Idempotent-Replay", "true");
        return reply.code(cached.status).send(cached.payload);
      }
    }

    // 4. Execute Route Handler & Audit
    let status = 200;
    let errorMessage: string | null = null;

    try {
      const result = await fn(req, reply, principal);
      const durationMs = Date.now() - start;

      // Log successful audit asynchronously
      logControlAudit({
        keyId: principal.keyId,
        actorName: principal.name,
        action: scope,
        method: req.method,
        path: req.url.split("?")[0]!,
        clientIp: req.ip || "unknown",
        idempotencyKey,
        requestPayload: req.body,
        responseStatus: reply.statusCode || 200,
        durationMs,
        errorMessage: null,
      }).catch(() => {});

      return result;
    } catch (err: any) {
      status = err.statusCode || 500;
      errorMessage = String(err.message || err).slice(0, 500);
      const durationMs = Date.now() - start;

      logControlAudit({
        keyId: principal.keyId,
        actorName: principal.name,
        action: scope,
        method: req.method,
        path: req.url.split("?")[0]!,
        clientIp: req.ip || "unknown",
        idempotencyKey,
        requestPayload: req.body,
        responseStatus: status,
        durationMs,
        errorMessage,
      }).catch(() => {});

      if (status === 400 || err instanceof SyntaxError) {
        return sendProblem(req, reply, {
          status: 400,
          code: "invalid_request",
          detail: errorMessage,
        });
      }

      if (status === 404) {
        return sendProblem(req, reply, {
          status: 404,
          code: "not_found",
          detail: errorMessage || "Requested resource not found.",
        });
      }

      req.log.error({ err, path: req.url }, "control api error");
      return sendProblem(req, reply, {
        status: 500,
        code: "internal_error",
        detail: errorMessage,
      });
    }
  };
}
