import type { FastifyInstance, FastifyRequest } from "fastify";
import type {
  CreateDigitalProductInput,
  GenerateProductKeysInput,
  RedeemProductKeyInput,
  UpdateDigitalProductInput,
} from "@aihot/contracts/digital-products";
import {
  createDigitalProduct,
  generateProductKeys,
  getDigitalProductById,
  getDigitalProductBySlug,
  listDigitalProducts,
  listProductKeys,
  redeemProductKey,
  unlockProductWithPro,
  updateDigitalProduct,
  verifyAndRecordDownload,
} from "@aihot/backend/digital-products/store";
import { getMemberByToken } from "@aihot/backend/members/store";
import { looseQuery, sendProblem } from "../http/respond.ts";
import { adminHandler } from "./admin-auth.ts";
import { extractMemberToken } from "./auth-member.ts";
import { siteHandler } from "./site.ts";

const param = (req: FastifyRequest, name: string) => (req.params as Record<string, string>)[name]!;

export function registerDigitalProductsSite(app: FastifyInstance) {
  // Public product shelf listing
  app.get(
    "/api/site/digital-products",
    siteHandler(async (req, reply) => {
      const q = looseQuery(req);
      const locale: "zh" | "en" = (q.locale === "en" || (req.headers["x-aihot-locale"] as string)?.startsWith("en")) ? "en" : "zh";
      const params = {
        category: q.category ? String(q.category) : undefined,
        search: q.q ? String(q.q) : undefined,
        status: "published",
        limit: Math.max(1, Math.min(100, Number(q.limit) || 20)),
        offset: Math.max(0, Number(q.offset) || 0),
        locale,
      };

      const result = await listDigitalProducts(params);
      reply.header("Cache-Control", "public, max-age=60, s-maxage=60");
      return reply.send(result);
    })
  );

  // Product landing detail by slug (evaluates access status)
  app.get(
    "/api/site/digital-products/:slug",
    siteHandler(async (req, reply) => {
      const slug = param(req, "slug");
      const q = looseQuery(req);
      const locale: "zh" | "en" = (q.locale === "en" || (req.headers["x-aihot-locale"] as string)?.startsWith("en")) ? "en" : "zh";
      const token = extractMemberToken(req);
      const member = token ? await getMemberByToken(token) : null;

      const product = await getDigitalProductBySlug(slug, member?.id, locale);
      if (!product) {
        return sendProblem(req, reply, {
          status: 404,
          code: "not_found",
          detail: "未找到该数字商品或白皮书",
          cacheControl: "public, max-age=60",
        });
      }

      reply.header("Cache-Control", "private, no-cache, no-store, must-revalidate");
      return reply.send(product);
    })
  );

  // PRO member 0-yuan claim
  app.post(
    "/api/site/digital-products/:id/unlock-pro",
    siteHandler(async (req, reply) => {
      const id = param(req, "id");
      const token = extractMemberToken(req);
      const member = token ? await getMemberByToken(token) : null;

      if (!member) {
        return sendProblem(req, reply, {
          status: 401,
          code: "unauthorized",
          detail: "请先登录或初始化读者身份",
        });
      }

      if (!member.isPro) {
        return sendProblem(req, reply, {
          status: 403,
          code: "forbidden",
          detail: "当前读者不是有效的 PRO 会员，请先升级会员",
        });
      }

      try {
        const result = await unlockProductWithPro(id, member.id);
        return reply.send(result);
      } catch (err: any) {
        return sendProblem(req, reply, {
          status: 400,
          code: "unlock_failed",
          detail: err?.message || "领取失败",
        });
      }
    })
  );

  // Single product license key redeem
  app.post(
    "/api/site/digital-products/:id/redeem",
    siteHandler(async (req, reply) => {
      const id = param(req, "id");
      const token = extractMemberToken(req);
      const member = token ? await getMemberByToken(token) : null;

      if (!member) {
        return sendProblem(req, reply, {
          status: 401,
          code: "unauthorized",
          detail: "请先登录或初始化读者身份",
        });
      }

      const body = req.body as RedeemProductKeyInput;
      if (!body?.keyCode || !body.keyCode.trim()) {
        return sendProblem(req, reply, {
          status: 400,
          code: "invalid_input",
          detail: "请输入有效的激活兑换码",
        });
      }

      try {
        const result = await redeemProductKey(id, body.keyCode.trim(), member.id);
        return reply.send(result);
      } catch (err: any) {
        return sendProblem(req, reply, {
          status: 400,
          code: "redeem_failed",
          detail: err?.message || "激活兑换失败",
        });
      }
    })
  );

  // The old button granted a download without taking payment. PayPal capture is the only paid path.
  app.post(
    "/api/site/digital-products/:id/purchase",
    siteHandler(async (req, reply) => {
      return sendProblem(req, reply, {
        status: 409,
        code: "payment_required",
        detail: "请使用微信支付、支付宝或 PayPal 付款。未付款的直接领取已关闭。",
      });
    })
  );

  // Anti-piracy secure file download
  app.get(
    "/api/site/digital-products/:id/download",
    siteHandler(async (req, reply) => {
      const id = param(req, "id");
      const token = extractMemberToken(req);
      const member = token ? await getMemberByToken(token) : null;

      if (!member) {
        return sendProblem(req, reply, {
          status: 401,
          code: "unauthorized",
          detail: "请先登录以验证下载授权凭证",
        });
      }

      const check = await verifyAndRecordDownload(id, member.id);
      if (!check.canDownload) {
        return sendProblem(req, reply, {
          status: 403,
          code: "download_forbidden",
          detail: check.error || "您暂未获得该文件的下载权限",
        });
      }

      // Safe signed download response
      reply.header("Content-Disposition", `attachment; filename="${check.fileName}"`);
      reply.header("X-Quantara-Watermark", encodeURIComponent(check.watermarkText || ""));
      reply.header("Cache-Control", "private, no-cache, no-store, must-revalidate");

      return reply.send({
        success: true,
        downloadUrl: check.fileUrl,
        fileName: check.fileName,
        fileFormat: check.fileFormat,
        watermarkText: check.watermarkText,
      });
    })
  );
}

export function registerDigitalProductsAdmin(app: FastifyInstance) {
  // Query all digital products (including drafts)
  app.get(
    "/api/admin/digital-products",
    adminHandler(async (req) => {
      const q = looseQuery(req);
      const params = {
        category: q.category ? String(q.category) : undefined,
        status: q.status ? String(q.status) : undefined,
        search: q.q ? String(q.q) : undefined,
        limit: Math.max(1, Math.min(100, Number(q.limit) || 50)),
        offset: Math.max(0, Number(q.offset) || 0),
      };
      return await listDigitalProducts(params);
    })
  );

  // Create new digital product / whitepaper
  app.post(
    "/api/admin/digital-products",
    adminHandler(async (req, reply) => {
      const body = req.body as CreateDigitalProductInput;
      if (!body || !body.title || !body.slug || !body.sampleMarkdown || !body.fullMarkdown) {
        return sendProblem(req, reply, {
          status: 400,
          code: "invalid_input",
          detail: "请填写完整的商品必填字段（标题、URL标识、试读正文及全文）",
        });
      }

      const product = await createDigitalProduct(body);
      return reply.code(201).send(product);
    })
  );

  // Update digital product
  app.patch(
    "/api/admin/digital-products/:id",
    adminHandler(async (req, reply) => {
      const id = param(req, "id");
      const body = req.body as UpdateDigitalProductInput;
      const updated = await updateDigitalProduct(id, body);
      if (!updated) {
        return sendProblem(req, reply, {
          status: 404,
          code: "not_found",
          detail: "未找到待更新的数字商品",
        });
      }
      return reply.send(updated);
    })
  );

  // List keys for a product
  app.get(
    "/api/admin/digital-products/:id/keys",
    adminHandler(async (req) => {
      const id = param(req, "id");
      const items = await listProductKeys(id);
      return { items, count: items.length };
    })
  );

  // Batch generate keys for a product
  app.post(
    "/api/admin/digital-products/:id/generate-keys",
    adminHandler(async (req, reply) => {
      const id = param(req, "id");
      const body = (req.body || {}) as GenerateProductKeysInput;
      const items = await generateProductKeys(id, body);
      return reply.code(201).send({ success: true, count: items.length, items });
    })
  );
}
