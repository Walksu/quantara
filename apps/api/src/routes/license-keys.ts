import type { FastifyInstance, FastifyRequest } from "fastify";
import type { LicenseKeyCreateInput } from "@aihot/contracts/pro";
import {
  createLicenseKeys,
  listLicenseKeys,
  revokeLicenseKey,
} from "@aihot/backend/members/index";
import { looseQuery, sendProblem } from "../http/respond.ts";
import { adminHandler } from "./admin-auth.ts";

const param = (req: FastifyRequest, name: string) => (req.params as Record<string, string>)[name]!;

export function registerLicenseKeysAdmin(app: FastifyInstance) {
  // Query / list license keys
  app.get(
    "/api/admin/license-keys",
    adminHandler(async (req) => {
      const q = looseQuery(req);
      const params = {
        status: q.status ? String(q.status) : undefined,
        tier: q.tier ? String(q.tier) : undefined,
        page: Math.max(1, Number(q.page) || 1),
        limit: Math.max(1, Math.min(100, Number(q.limit) || 50)),
      };
      const result = await listLicenseKeys(params);
      return result;
    })
  );

  // Batch generate license keys
  app.post(
    "/api/admin/license-keys",
    adminHandler(async (req, reply) => {
      const body = req.body as LicenseKeyCreateInput;
      if (!body) {
        return sendProblem(req, reply, {
          status: 400,
          code: "invalid_input",
          detail: "请求体不能为空",
        });
      }

      const items = await createLicenseKeys(body);
      return reply.code(201).send({ success: true, count: items.length, items });
    })
  );

  // Revoke a key
  app.post(
    "/api/admin/license-keys/:id/revoke",
    adminHandler(async (req, reply) => {
      const id = param(req, "id");
      const ok = await revokeLicenseKey(id);
      if (!ok) {
        return sendProblem(req, reply, {
          status: 404,
          code: "not_found",
          detail: "授权码不存在或已被作废",
        });
      }
      return reply.send({ success: true });
    })
  );
}
