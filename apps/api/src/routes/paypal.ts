import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type { CreatePaypalOrderRequest } from "@aihot/contracts/pricing";
import { getMemberByToken } from "@aihot/backend/members/store";
import { PaypalError, captureCheckout, createCheckout, handlePaypalWebhook, paypalPublicConfig } from "@aihot/backend/payments/orders";
import { sendProblem } from "../http/respond.ts";
import { siteHandler } from "./site.ts";
import { extractMemberToken } from "./auth-member.ts";

async function memberFrom(req: FastifyRequest) {
  return getMemberByToken(extractMemberToken(req));
}

function paymentProblem(req: FastifyRequest, reply: FastifyReply, error: unknown) {
  if (error instanceof PaypalError) {
    return sendProblem(req, reply, { status: error.status, code: error.code, detail: error.message });
  }
  throw error;
}

export function registerPaypal(app: FastifyInstance) {
  app.get(
    "/api/site/paypal/config",
    siteHandler(async (_req, reply) => {
      reply.header("Cache-Control", "no-store");
      return reply.send(paypalPublicConfig());
    }),
  );

  app.post(
    "/api/site/paypal/orders",
    siteHandler(async (req, reply) => {
      reply.header("Cache-Control", "no-store");
      const member = await memberFrom(req);
      if (!member) {
        return sendProblem(req, reply, { status: 401, code: "unauthorized", detail: "请先登录后再使用 PayPal 付款" });
      }
      const body = (req.body ?? {}) as CreatePaypalOrderRequest;
      try {
        return reply.send(await createCheckout({ memberId: member.id, sku: body.sku, productId: body.productId }));
      } catch (error) {
        return paymentProblem(req, reply, error);
      }
    }),
  );

  app.post(
    "/api/site/paypal/orders/:id/capture",
    siteHandler(async (req, reply) => {
      reply.header("Cache-Control", "no-store");
      const member = await memberFrom(req);
      if (!member) {
        return sendProblem(req, reply, { status: 401, code: "unauthorized", detail: "请先登录后再使用 PayPal 付款" });
      }
      const paymentId = (req.params as { id: string }).id;
      const paypalOrderId = (req.body as { paypalOrderId?: string } | null)?.paypalOrderId?.trim();
      if (!paypalOrderId) {
        return sendProblem(req, reply, { status: 400, code: "invalid_request", detail: "缺少 PayPal 订单号" });
      }
      try {
        return reply.send(await captureCheckout({ memberId: member.id, paymentId, paypalOrderId }));
      } catch (error) {
        return paymentProblem(req, reply, error);
      }
    }),
  );

  // The notification body is parsed in this scope so a bad signature cannot be confused with a normal API call.
  app.register(async (scope) => {
    scope.removeContentTypeParser("application/json");
    scope.addContentTypeParser("application/json", { parseAs: "string" }, (_req, body, done) => {
      try {
        const raw = typeof body === "string" ? body : body.toString("utf8");
        done(null, raw ? JSON.parse(raw) : {});
      } catch (error) {
        done(error as Error, undefined);
      }
    });
    scope.post("/api/site/paypal/webhook", async (req, reply) => {
      reply.header("Cache-Control", "no-store");
      try {
        await handlePaypalWebhook(req.headers as Record<string, string | undefined>, req.body);
        return reply.code(200).send({ ok: true });
      } catch (error) {
        if (error instanceof PaypalError && (error.code === "amount_mismatch" || error.code === "order_mismatch")) {
          req.log.error({ code: error.code }, "paypal webhook amount rejected");
          return reply.code(200).send({ ok: true });
        }
        if (error instanceof PaypalError) return reply.code(error.status).send({ ok: false });
        req.log.error({ err: error }, "paypal webhook");
        return reply.code(500).send({ ok: false });
      }
    });
  });
}
