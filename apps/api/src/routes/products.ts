import type { FastifyInstance, FastifyRequest } from "fastify";
import type {
  ProductCreateInput,
  ProductListParams,
  ProductUpdateInput,
  SponsorInquiryInput,
  SponsorInquiryUpdateInput,
} from "@aihot/contracts/products";
import {
  clipProductUrl,
  createProduct,
  createSponsorInquiry,
  deleteProduct,
  getAdminProduct,
  getPublicProduct,
  getRelatedInterviewsForProduct,
  getRelatedNewsForProduct,
  getRelatedProducts,
  getSponsoredRoiSummaries,
  incrementInspiring,
  listAdminProducts,
  listPublicProducts,
  listSponsorInquiries,
  recordSponsorClick,
  toggleFeatured,
  updateProduct,
  updateSponsorInquiry,
} from "@aihot/backend/products/index";
import { looseQuery, sendJsonWithEtag, sendProblem } from "../http/respond.ts";
import { adminHandler } from "./admin-auth.ts";
import { siteHandler } from "./site.ts";
import { extractMemberToken } from "./auth-member.ts";
import { getMemberByToken, sanitizeProductDetailForPaywall } from "@aihot/backend/members/index";

const param = (req: FastifyRequest, name: string) => (req.params as Record<string, string>)[name]!;

export function registerProductsSite(app: FastifyInstance) {
  app.get(
    "/api/site/products",
    siteHandler(async (req, reply) => {
      const q = looseQuery(req);
      const params: ProductListParams = {
        page: Math.max(1, Number(q.page) || 1),
        limit: Math.max(1, Math.min(50, Number(q.limit) || 12)),
        sourceType: (q.sourceType as any) || undefined,
        mediaType: (q.mediaType as any) || undefined,
        tag: q.tag ? String(q.tag).trim() : undefined,
        category: q.category ? String(q.category).trim() : undefined,
        q: q.q ? String(q.q).trim() : undefined,
      };

      const data = await listPublicProducts(params);
      return sendJsonWithEtag(req, reply, data, {
        etagPrefix: "products-list",
        cacheControl: "public, max-age=60, s-maxage=60",
      });
    })
  );

  app.get(
    "/api/site/products/:id",
    siteHandler(async (req, reply) => {
      const id = param(req, "id");
      const item = await getPublicProduct(id);
      if (!item) {
        return sendProblem(req, reply, {
          status: 404,
          code: "not_found",
          detail: "Product insight not found",
          cacheControl: "public, max-age=60",
        });
      }

      if (item.isProExclusive) {
        const token = extractMemberToken(req);
        const member = token ? await getMemberByToken(token) : null;
        const isPro = member?.isPro ?? false;
        const sanitized = sanitizeProductDetailForPaywall(item, isPro);

        // For paywalled/exclusive content, keep cache private
        reply.header("Cache-Control", "private, no-cache, no-store, must-revalidate");
        return reply.send(sanitized);
      }

      return sendJsonWithEtag(req, reply, item, {
        etagPrefix: "product-detail",
        cacheControl: "public, max-age=60, s-maxage=60",
      });
    })
  );

  app.post(
    "/api/site/products/:id/react",
    siteHandler(async (req, reply) => {
      const id = param(req, "id");
      const inspiringCount = await incrementInspiring(id);
      if (inspiringCount === null) {
        return sendProblem(req, reply, {
          status: 404,
          code: "not_found",
          detail: "Product insight not found",
        });
      }
      return reply.send({ success: true, inspiringCount });
    })
  );

  app.get(
    "/api/site/products/related",
    siteHandler(async (req, reply) => {
      const q = looseQuery(req);
      const tags = q.tags ? String(q.tags).split(",").map((s) => s.trim()).filter(Boolean) : [];
      const query = q.q ? String(q.q).trim() : undefined;
      const limit = Math.max(1, Math.min(Number(q.limit) || 2, 10));
      const excludeId = q.excludeId ? String(q.excludeId).trim() : undefined;

      const items = await getRelatedProducts({ tags, q: query, limit, excludeId });
      return sendJsonWithEtag(req, reply, { items }, {
        etagPrefix: "products-related",
        cacheControl: "public, max-age=60, s-maxage=60",
      });
    })
  );

  app.get(
    "/api/site/products/:id/related-news",
    siteHandler(async (req, reply) => {
      const id = param(req, "id");
      const item = await getPublicProduct(id);
      if (!item) {
        return sendProblem(req, reply, {
          status: 404,
          code: "not_found",
          detail: "Product insight not found",
        });
      }
      const items = await getRelatedNewsForProduct({
        tags: item.productTags,
        title: item.title,
        limit: Math.max(1, Math.min(Number(looseQuery(req).limit) || 5, 10)),
      });
      return sendJsonWithEtag(req, reply, { items }, {
        etagPrefix: "product-related-news",
        cacheControl: "public, max-age=60, s-maxage=60",
      });
    })
  );

  app.get(
    "/api/site/products/:id/related-interviews",
    siteHandler(async (req, reply) => {
      const id = param(req, "id");
      const item = await getPublicProduct(id);
      if (!item) {
        return sendProblem(req, reply, {
          status: 404,
          code: "not_found",
          detail: "Product insight not found",
        });
      }
      const items = await getRelatedInterviewsForProduct({
        author: item.author,
        tags: item.productTags,
        limit: Math.max(1, Math.min(Number(looseQuery(req).limit) || 3, 10)),
      });
      return sendJsonWithEtag(req, reply, { items }, {
        etagPrefix: "product-related-interviews",
        cacheControl: "public, max-age=60, s-maxage=60",
      });
    })
  );

  // Sponsor click attribution redirect
  app.get(
    "/api/site/sponsor/click/:id",
    siteHandler(async (req, reply) => {
      const id = param(req, "id");
      const ip = (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim() || req.ip;
      const userAgent = req.headers["user-agent"] as string;
      const referrer = req.headers["referer"] as string;

      const result = await recordSponsorClick({
        productIdOrSlug: id,
        ip,
        userAgent,
        referrer,
      });

      if (!result) {
        return sendProblem(req, reply, {
          status: 404,
          code: "not_found",
          detail: "Sponsored link not found or inactive",
        });
      }

      return reply.redirect(result.targetUrl, 302);
    })
  );

  // Sponsor inbound inquiry (media kit commercial lead)
  app.post(
    "/api/site/sponsor/inquiry",
    siteHandler(async (req, reply) => {
      const body = req.body as SponsorInquiryInput;
      if (
        !body?.companyName?.trim() ||
        !body?.brandProduct?.trim() ||
        !body?.contactName?.trim() ||
        !body?.contactEmail?.trim()
      ) {
        return sendProblem(req, reply, {
          status: 400,
          code: "invalid_input",
          detail: "companyName, brandProduct, contactName, and contactEmail are required",
        });
      }

      const item = await createSponsorInquiry(body);
      return reply.status(201).send({ success: true, item });
    })
  );
}

export function registerProductsAdmin(app: FastifyInstance) {
  app.get(
    "/api/admin/products",
    adminHandler(async (req, reply) => {
      const q = looseQuery(req);
      const params: ProductListParams = {
        page: Math.max(1, Number(q.page) || 1),
        limit: Math.max(1, Math.min(100, Number(q.limit) || 20)),
        sourceType: (q.sourceType as any) || undefined,
        mediaType: (q.mediaType as any) || undefined,
        q: q.q ? String(q.q).trim() : undefined,
      };
      const data = await listAdminProducts(params);
      reply.send(data);
    })
  );

  app.get(
    "/api/admin/products/:id",
    adminHandler(async (req, reply) => {
      const id = param(req, "id");
      const item = await getAdminProduct(id);
      if (!item) {
        return sendProblem(req, reply, {
          status: 404,
          code: "not_found",
          detail: "Product insight not found",
        });
      }
      reply.send({ item });
    })
  );

  app.post(
    "/api/admin/products/clip",
    adminHandler(async (req, reply) => {
      const body = req.body as { url?: string };
      if (!body?.url || !body.url.trim()) {
        return sendProblem(req, reply, {
          status: 400,
          code: "invalid_input",
          detail: "URL is required for clip extraction",
        });
      }
      try {
        const item = await clipProductUrl(body.url.trim());
        return reply.send({ success: true, item });
      } catch (err: any) {
        return sendProblem(req, reply, {
          status: 422,
          code: "clip_failed",
          detail: err?.message || "Failed to extract metadata from URL",
        });
      }
    })
  );

  app.post(
    "/api/admin/products",
    adminHandler(async (req, reply) => {
      const body = req.body as ProductCreateInput;
      if (!body.title || !body.title.trim()) {
        return sendProblem(req, reply, {
          status: 400,
          code: "invalid_input",
          detail: "Title is required",
        });
      }
      if (!body.sourceType) {
        return sendProblem(req, reply, {
          status: 400,
          code: "invalid_input",
          detail: "sourceType is required",
        });
      }
      if (!body.mediaType) {
        return sendProblem(req, reply, {
          status: 400,
          code: "invalid_input",
          detail: "mediaType is required",
        });
      }

      const item = await createProduct(body);
      reply.status(201).send({ item });
    })
  );

  app.put(
    "/api/admin/products/:id",
    adminHandler(async (req, reply) => {
      const id = param(req, "id");
      const body = req.body as ProductUpdateInput;
      const item = await updateProduct(id, body);
      if (!item) {
        return sendProblem(req, reply, {
          status: 404,
          code: "not_found",
          detail: "Product insight not found",
        });
      }
      reply.send({ item });
    })
  );

  app.delete(
    "/api/admin/products/:id",
    adminHandler(async (req, reply) => {
      const id = param(req, "id");
      const ok = await deleteProduct(id);
      if (!ok) {
        return sendProblem(req, reply, {
          status: 404,
          code: "not_found",
          detail: "Product insight not found",
        });
      }
      reply.send({ ok: true });
    })
  );

  app.post(
    "/api/admin/products/:id/toggle-featured",
    adminHandler(async (req, reply) => {
      const id = param(req, "id");
      const item = await toggleFeatured(id);
      if (!item) {
        return sendProblem(req, reply, {
          status: 404,
          code: "not_found",
          detail: "Product insight not found",
        });
      }
      reply.send({ item });
    })
  );

  // Sponsor inquiries list
  app.get(
    "/api/admin/sponsors/inquiries",
    adminHandler(async (req, reply) => {
      const q = looseQuery(req);
      const data = await listSponsorInquiries({
        status: q.status ? String(q.status) : undefined,
        page: Number(q.page) || 1,
        limit: Number(q.limit) || 20,
      });
      reply.send(data);
    })
  );

  // Sponsor inquiry status & notes update
  app.put(
    "/api/admin/sponsors/inquiries/:id",
    adminHandler(async (req, reply) => {
      const id = param(req, "id");
      const body = req.body as SponsorInquiryUpdateInput;
      const item = await updateSponsorInquiry(id, body);
      if (!item) {
        return sendProblem(req, reply, {
          status: 404,
          code: "not_found",
          detail: "Inquiry lead not found",
        });
      }
      reply.send({ success: true, item });
    })
  );

  // Sponsor ROI delivery summary report
  app.get(
    "/api/admin/sponsors/roi",
    adminHandler(async (_req, reply) => {
      const items = await getSponsoredRoiSummaries();
      reply.send({ items });
    })
  );
}
