import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type { CreateStripeOrderRequest } from "@aihot/contracts/pricing";
import { getMemberByToken } from "@aihot/backend/members/store";
import {
  confirmStripeCheckout,
  createStripeCheckout,
  handleStripeWebhook,
  StripeError,
  stripePublicConfig,
} from "@aihot/backend/payments/stripe-orders";
import { sendProblem } from "../http/respond.ts";
import { extractMemberToken } from "./auth-member.ts";
import { siteHandler } from "./site.ts";

async function memberFrom(req: FastifyRequest) {
  return getMemberByToken(extractMemberToken(req));
}

function paymentProblem(req: FastifyRequest, reply: FastifyReply, error: unknown) {
  if (error instanceof StripeError) {
    return sendProblem(req, reply, { status: error.status, code: error.code, detail: error.message });
  }
  throw error;
}

export function registerStripe(app: FastifyInstance) {
  app.get(
    "/api/site/stripe/config",
    siteHandler(async (_req, reply) => {
      reply.header("Cache-Control", "no-store");
      return reply.send(stripePublicConfig());
    }),
  );

  app.post(
    "/api/site/stripe/orders",
    siteHandler(async (req, reply) => {
      reply.header("Cache-Control", "no-store");
      const member = await memberFrom(req);
      if (!member) {
        return sendProblem(req, reply, { status: 401, code: "unauthorized", detail: "请先登录后再使用 Link / 银行卡付款" });
      }
      const body = (req.body ?? {}) as CreateStripeOrderRequest;
      try {
        return reply.send(await createStripeCheckout({ memberId: member.id, sku: body.sku, productId: body.productId }));
      } catch (error) {
        return paymentProblem(req, reply, error);
      }
    }),
  );

  app.post(
    "/api/site/stripe/orders/:id/confirm",
    siteHandler(async (req, reply) => {
      reply.header("Cache-Control", "no-store");
      const member = await memberFrom(req);
      if (!member) {
        return sendProblem(req, reply, { status: 401, code: "unauthorized", detail: "请先登录后再确认付款" });
      }
      const paymentId = (req.params as { id: string }).id;
      const paymentIntentId = (req.body as { paymentIntentId?: string } | null)?.paymentIntentId?.trim();
      try {
        return reply.send(await confirmStripeCheckout({ memberId: member.id, paymentId, paymentIntentId }));
      } catch (error) {
        return paymentProblem(req, reply, error);
      }
    }),
  );

  // Preserve the exact raw UTF-8 payload string for Stripe-Signature HMAC verification.
  app.register(async (scope) => {
    scope.removeContentTypeParser("application/json");
    scope.addContentTypeParser("application/json", { parseAs: "string" }, (_req, body, done) => {
      done(null, typeof body === "string" ? body : body.toString("utf8"));
    });
    scope.post("/api/site/stripe/webhook", async (req, reply) => {
      reply.header("Cache-Control", "no-store");
      const rawBody = typeof req.body === "string" ? req.body : "";
      const sig = typeof req.headers["stripe-signature"] === "string" ? req.headers["stripe-signature"] : undefined;
      try {
        await handleStripeWebhook(rawBody, sig);
        return reply.code(200).send({ received: true });
      } catch (error) {
        if (error instanceof StripeError && (error.code === "amount_mismatch" || error.code === "order_mismatch")) {
          req.log.error({ code: error.code }, "stripe webhook amount rejected");
          return reply.code(200).send({ received: true });
        }
        if (error instanceof StripeError) return reply.code(error.status).send({ received: false });
        req.log.error({ err: error }, "stripe webhook");
        return reply.code(500).send({ received: false });
      }
    });
  });
}
