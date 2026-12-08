import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { getMemberByToken } from "@aihot/backend/members/store";
import { PaymentError } from "@aihot/backend/payments/errors";
import {
  cnPayConfig,
  createCnCheckout,
  handleAlipayNotify,
  handleWechatNotify,
  syncCnCheckout,
} from "@aihot/backend/payments/cn-orders";
import { sendProblem } from "../http/respond.ts";
import { siteHandler } from "./site.ts";
import { extractMemberToken } from "./auth-member.ts";

function paymentProblem(req: FastifyRequest, reply: FastifyReply, error: unknown) {
  if (error instanceof PaymentError) {
    return sendProblem(req, reply, { status: error.status, code: error.code, detail: error.message });
  }
  throw error;
}

export function registerCnPay(app: FastifyInstance) {
  app.get(
    "/api/site/pay/config",
    siteHandler(async (_req, reply) => {
      reply.header("Cache-Control", "no-store");
      return reply.send(cnPayConfig());
    }),
  );

  app.post(
    "/api/site/pay/orders",
    siteHandler(async (req, reply) => {
      reply.header("Cache-Control", "no-store");
      const member = await getMemberByToken(extractMemberToken(req));
      if (!member) return sendProblem(req, reply, { status: 401, code: "unauthorized", detail: "请先登录后再付款" });
      const body = (req.body ?? {}) as {
        provider?: "wechat" | "alipay";
        sku?: "pro_personal" | "product";
        productId?: string;
        surface?: "qr" | "cashier";
        returnPath?: string;
      };
      try {
        if (!body.provider || !body.sku) {
          return sendProblem(req, reply, { status: 400, code: "invalid_request", detail: "缺少支付方式或商品" });
        }
        return reply.send(await createCnCheckout({
          memberId: member.id,
          provider: body.provider,
          sku: body.sku,
          productId: body.productId,
          surface: body.surface === "cashier" ? "cashier" : "qr",
          returnPath: body.returnPath,
          origin: typeof req.headers.origin === "string" ? req.headers.origin : undefined,
        }));
      } catch (error) {
        return paymentProblem(req, reply, error);
      }
    }),
  );

  app.post(
    "/api/site/pay/orders/:id/sync",
    siteHandler(async (req, reply) => {
      reply.header("Cache-Control", "no-store");
      const member = await getMemberByToken(extractMemberToken(req));
      if (!member) return sendProblem(req, reply, { status: 401, code: "unauthorized", detail: "请先登录后再付款" });
      try {
        return reply.send(await syncCnCheckout({ memberId: member.id, paymentId: (req.params as { id: string }).id }));
      } catch (error) {
        return paymentProblem(req, reply, error);
      }
    }),
  );

  app.register(async (scope) => {
    scope.removeContentTypeParser("application/json");
    scope.addContentTypeParser("application/json", { parseAs: "string" }, (_req, body, done) => {
      done(null, typeof body === "string" ? body : body.toString("utf8"));
    });
    scope.post("/api/site/pay/wechat/notify", async (req, reply) => {
      try {
        await handleWechatNotify(req.headers as Record<string, string | undefined>, String(req.body ?? ""));
        return reply.code(200).send({ code: "SUCCESS", message: "成功" });
      } catch (error) {
        // A mismatched amount is not granted. FAIL makes WeChat retry instead of treating the notice as accepted.
        if (error instanceof PaymentError && error.code === "amount_mismatch") {
          req.log.error({ code: error.code }, "wechat notify amount rejected");
        }
        const status = error instanceof PaymentError ? error.status : 500;
        return reply.code(status).send({ code: "FAIL", message: "失败" });
      }
    });
  });

  // The sign-in form owns the shared parser and caps it at 16KB. A payment notice needs the decoded fields and a larger cap.
  app.register(async (scope) => {
    scope.removeContentTypeParser("application/x-www-form-urlencoded");
    scope.addContentTypeParser(
      "application/x-www-form-urlencoded",
      { parseAs: "string", bodyLimit: 1024 * 1024 },
      (_req, body, done) => {
        const text = typeof body === "string" ? body : body.toString("utf8");
        done(null, Object.fromEntries(new URLSearchParams(text)));
      },
    );
    scope.post("/api/site/pay/alipay/notify", async (req, reply) => {
      reply.header("Cache-Control", "no-store");
      const params = (req.body ?? {}) as Record<string, string>;
      try {
        await handleAlipayNotify(params);
        return reply.type("text/plain").send("success");
      } catch (error) {
        if (error instanceof PaymentError) req.log.error({ code: error.code }, "alipay notify rejected");
        return reply.type("text/plain").code(error instanceof PaymentError ? error.status : 500).send("fail");
      }
    });
  });
}
