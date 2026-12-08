// Proposals & Curated Ingestion API routes for Quantara
import type { FastifyInstance, FastifyRequest } from "fastify";
import { parseCookies, actorOf } from "@aihot/backend/admin/auth";
import { MEMBER_COOKIE, getMemberByToken } from "@aihot/backend/members/index";
import {
  submitSourceProposal,
  listSourceProposals,
  voteSourceProposal,
  adminApproveProposal,
  adminRejectProposal,
} from "@aihot/backend/proposals/index";
import { siteHandler } from "./site.ts";
import { adminHandler } from "./admin-auth.ts";
import { sendProblem } from "../http/respond.ts";
import type {
  CreateProposalRequest,
  AdminApproveProposalRequest,
  AdminRejectProposalRequest,
} from "@aihot/contracts/proposals";

function extractClientIp(req: FastifyRequest): string {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded) {
    return forwarded.split(",")[0]!.trim();
  }
  return req.ip || "127.0.0.1";
}

async function resolveMemberFromReq(req: FastifyRequest) {
  const headerToken = req.headers["x-member-token"];
  const cookies = parseCookies(req.headers.cookie);
  const token = typeof headerToken === "string" && headerToken.trim() ? headerToken.trim() : cookies[MEMBER_COOKIE];
  if (!token) return null;
  return getMemberByToken(token);
}

export function registerProposalsSite(app: FastifyInstance) {
  // Public listing of community proposals
  app.get(
    "/api/site/proposals",
    siteHandler(async (req, reply) => {
      reply.header("Cache-Control", "no-cache");
      const clientIp = extractClientIp(req);
      const member = await resolveMemberFromReq(req);
      const query = (req.query ?? {}) as {
        status?: string;
        search?: string;
        page?: string;
        pageSize?: string;
      };

      const result = await listSourceProposals(
        {
          status: query.status,
          search: query.search,
          page: query.page ? parseInt(query.page, 10) : 1,
          pageSize: query.pageSize ? parseInt(query.pageSize, 10) : 20,
        },
        clientIp,
        member?.id
      );

      return reply.send(result);
    })
  );

  // Submit a new source proposal (triggers AI Probe Scout)
  app.post(
    "/api/site/proposals",
    siteHandler(async (req, reply) => {
      reply.header("Cache-Control", "no-store");
      const clientIp = extractClientIp(req);
      const member = await resolveMemberFromReq(req);
      const body = (req.body ?? {}) as CreateProposalRequest;

      if (!body.url || !body.url.trim()) {
        return sendProblem(req, reply, {
          status: 400,
          code: "invalid_url",
          detail: "请填写信源的有效网页、RSS 或频道 URL",
        });
      }

      if (!body.reason || !body.reason.trim()) {
        return sendProblem(req, reply, {
          status: 400,
          code: "invalid_reason",
          detail: "请简要阐述推荐理由，说明为什么该信源值得收录",
        });
      }

      try {
        const result = await submitSourceProposal(body, clientIp, member ? { id: member.id, name: member.nickname } : null);
        return reply.send(result);
      } catch (err: any) {
        return sendProblem(req, reply, {
          status: 500,
          code: "probe_scout_error",
          detail: `探针检测发生异常: ${err.message}`,
        });
      }
    })
  );

  // Upvote or toggle vote for a proposal
  app.post(
    "/api/site/proposals/:id/vote",
    siteHandler(async (req, reply) => {
      reply.header("Cache-Control", "no-store");
      const clientIp = extractClientIp(req);
      const member = await resolveMemberFromReq(req);
      const proposalId = (req.params as Record<string, string>).id;

      if (!proposalId) {
        return sendProblem(req, reply, {
          status: 400,
          code: "invalid_id",
          detail: "Missing proposal ID",
        });
      }

      try {
        const result = await voteSourceProposal(proposalId, clientIp, member?.id);
        return reply.send(result);
      } catch (err: any) {
        return sendProblem(req, reply, {
          status: 404,
          code: "proposal_not_found",
          detail: err.message || "提案不存在",
        });
      }
    })
  );
}

export function registerProposalsAdmin(app: FastifyInstance) {
  // Admin list all proposals
  app.get(
    "/api/admin/proposals",
    adminHandler(async (req, reply) => {
      const clientIp = extractClientIp(req);
      const query = (req.query ?? {}) as {
        status?: string;
        search?: string;
        page?: string;
        pageSize?: string;
      };

      const result = await listSourceProposals(
        {
          status: query.status,
          search: query.search,
          page: query.page ? parseInt(query.page, 10) : 1,
          pageSize: query.pageSize ? parseInt(query.pageSize, 10) : 50,
        },
        clientIp
      );

      return reply.send(result);
    })
  );

  // Admin one-click approve proposal into active sources
  app.post(
    "/api/admin/proposals/:id/approve",
    adminHandler(async (req, reply, admin) => {
      const proposalId = (req.params as Record<string, string>).id;
      const body = (req.body ?? {}) as AdminApproveProposalRequest;
      const actor = actorOf(admin);

      try {
        const result = await adminApproveProposal(proposalId, actor, body);
        return reply.send(result);
      } catch (err: any) {
        return sendProblem(req, reply, {
          status: 500,
          code: "approve_failed",
          detail: err.message || "审核批准失败",
        });
      }
    })
  );

  // Admin reject proposal
  app.post(
    "/api/admin/proposals/:id/reject",
    adminHandler(async (req, reply, admin) => {
      const proposalId = (req.params as Record<string, string>).id;
      const body = (req.body ?? {}) as AdminRejectProposalRequest;
      const actor = actorOf(admin);

      try {
        const result = await adminRejectProposal(proposalId, actor, body.notes);
        return reply.send(result);
      } catch (err: any) {
        return sendProblem(req, reply, {
          status: 500,
          code: "reject_failed",
          detail: err.message || "审核拒绝失败",
        });
      }
    })
  );
}
