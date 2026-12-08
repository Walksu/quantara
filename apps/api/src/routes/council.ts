import type { FastifyInstance, FastifyRequest } from "fastify";
import type {
  BookAdvisoryInput,
  CouncilApplicationInput,
  CouncilApplicationStatus,
  CouncilSeatTier,
} from "@aihot/contracts/council";
import {
  bookAdvisoryHour,
  createCouncilMember,
  getCouncilMemberByMemberId,
  getCouncilMemoBySlug,
  listAdvisoryBookings,
  listCouncilApplications,
  listCouncilMembers,
  listCouncilMemos,
  listCouncilSessions,
  rsvpCouncilSession,
  submitCouncilApplication,
  updateAdvisoryBookingStatus,
  updateCouncilApplicationStatus,
} from "@aihot/backend/council/store";
import { getMemberByToken } from "@aihot/backend/members/store";
import { looseQuery, sendProblem } from "../http/respond.ts";
import { adminHandler } from "./admin-auth.ts";
import { extractMemberToken } from "./auth-member.ts";
import { siteHandler } from "./site.ts";

const param = (req: FastifyRequest, name: string) => (req.params as Record<string, string>)[name]!;

export function registerCouncilSite(app: FastifyInstance) {
  // Submit Council admission application
  app.post(
    "/api/site/council/apply",
    siteHandler(async (req, reply) => {
      const body = req.body as CouncilApplicationInput;
      if (
        !body ||
        !body.applicantName?.trim() ||
        !body.applicantCompany?.trim() ||
        !body.applicantTitle?.trim() ||
        !body.phone?.trim() ||
        !body.workEmail?.trim() ||
        !body.coreChallenges?.trim()
      ) {
        return sendProblem(req, reply, {
          status: 400,
          code: "invalid_input",
          detail: "请完整填写高管姓名、企业名称、职位头衔、联系电话、工作邮箱及技术诉求",
        });
      }

      const token = extractMemberToken(req);
      const member = token ? await getMemberByToken(token) : null;

      try {
        const application = await submitCouncilApplication(body, member?.id);
        return reply.code(201).send({ success: true, application });
      } catch (err: any) {
        return sendProblem(req, reply, {
          status: 500,
          code: "apply_failed",
          detail: err?.message || "提交入会申请失败，请稍后重试",
        });
      }
    })
  );

  // List sessions
  app.get(
    "/api/site/council/sessions",
    siteHandler(async (req, reply) => {
      const token = extractMemberToken(req);
      const member = token ? await getMemberByToken(token) : null;
      const sessions = await listCouncilSessions(member?.id);
      reply.header("Cache-Control", "public, max-age=60");
      return reply.send({ items: sessions, count: sessions.length });
    })
  );

  // List upcoming sessions
  app.get(
    "/api/site/council/sessions/upcoming",
    siteHandler(async (req, reply) => {
      const token = extractMemberToken(req);
      const member = token ? await getMemberByToken(token) : null;
      const sessions = await listCouncilSessions(member?.id);
      reply.header("Cache-Control", "public, max-age=60");
      return reply.send({ items: sessions, count: sessions.length });
    })
  );

  // Get Council Member profile & remaining advisory hours
  app.get(
    "/api/site/council/profile",
    siteHandler(async (req, reply) => {
      const token = extractMemberToken(req);
      const member = token ? await getMemberByToken(token) : null;
      if (!member) {
        return reply.send({ isCouncilMember: false, profile: null });
      }

      const profile = await getCouncilMemberByMemberId(member.id);
      reply.header("Cache-Control", "private, no-cache, no-store, must-revalidate");
      return reply.send({
        isCouncilMember: Boolean(profile?.isCouncilMember),
        profile,
      });
    })
  );

  // RSVP a seat in a closed-door session
  app.post(
    "/api/site/council/sessions/:id/rsvp",
    siteHandler(async (req, reply) => {
      const sessionId = param(req, "id");
      const token = extractMemberToken(req);
      const member = token ? await getMemberByToken(token) : null;
      if (!member) {
        return sendProblem(req, reply, {
          status: 401,
          code: "unauthorized",
          detail: "请先登录或初始化读者身份",
        });
      }

      const body = (req.body || {}) as { dietaryPreference?: string; specialTopics?: string };
      try {
        const result = await rsvpCouncilSession(sessionId, member.id, body);
        return reply.send(result);
      } catch (err: any) {
        return sendProblem(req, reply, {
          status: 400,
          code: "rsvp_failed",
          detail: err?.message || "席位预约失败",
        });
      }
    })
  );

  // Confidential memos listing
  app.get(
    "/api/site/council/memos",
    siteHandler(async (req, reply) => {
      const token = extractMemberToken(req);
      const member = token ? await getMemberByToken(token) : null;
      const profile = member ? await getCouncilMemberByMemberId(member.id) : null;
      const isCouncilMember = Boolean(profile?.isCouncilMember);

      const items = await listCouncilMemos(isCouncilMember);
      reply.header("Cache-Control", "private, no-cache, no-store, must-revalidate");
      return reply.send({ items, isCouncilMember });
    })
  );

  // Confidential memo detail by slug (renders with watermark if member)
  app.get(
    "/api/site/council/memos/:slug",
    siteHandler(async (req, reply) => {
      const slug = param(req, "slug");
      const token = extractMemberToken(req);
      const member = token ? await getMemberByToken(token) : null;

      const memo = await getCouncilMemoBySlug(slug, member?.id);
      if (!memo) {
        return sendProblem(req, reply, {
          status: 404,
          code: "not_found",
          detail: "未找到该绝密闭门战略纪要",
        });
      }

      reply.header("Cache-Control", "private, no-cache, no-store, must-revalidate");
      return reply.send(memo);
    })
  );

  // Book 1-on-1 Curator advisory hour
  app.post(
    "/api/site/council/advisory/book",
    siteHandler(async (req, reply) => {
      const token = extractMemberToken(req);
      const member = token ? await getMemberByToken(token) : null;
      if (!member) {
        return sendProblem(req, reply, {
          status: 401,
          code: "unauthorized",
          detail: "请先登录",
        });
      }

      const body = req.body as BookAdvisoryInput;
      if (!body || !body.requestedTopic?.trim() || !body.preferredDates?.trim()) {
        return sendProblem(req, reply, {
          status: 400,
          code: "invalid_input",
          detail: "请填写咨询议题与期望沟通时段",
        });
      }

      try {
        const booking = await bookAdvisoryHour(member.id, body);
        return reply.code(201).send({ success: true, booking });
      } catch (err: any) {
        return sendProblem(req, reply, {
          status: 400,
          code: "booking_failed",
          detail: err?.message || "预约失败",
        });
      }
    })
  );

  // List current member's advisory bookings
  app.get(
    "/api/site/council/advisory",
    siteHandler(async (req, reply) => {
      const token = extractMemberToken(req);
      const member = token ? await getMemberByToken(token) : null;
      if (!member) {
        return reply.send({ items: [] });
      }

      const items = await listAdvisoryBookings(member.id);
      reply.header("Cache-Control", "private, no-cache, no-store, must-revalidate");
      return reply.send({ items });
    })
  );
}

export function registerCouncilAdmin(app: FastifyInstance) {
  // Query applications
  app.get(
    "/api/admin/council/applications",
    adminHandler(async (req) => {
      const q = looseQuery(req);
      const status = q.status ? String(q.status) : undefined;
      const items = await listCouncilApplications(status);
      return { items, count: items.length };
    })
  );

  // Update application status & optionally convert to Council Member
  app.patch(
    "/api/admin/council/applications/:id",
    adminHandler(async (req, reply) => {
      const id = param(req, "id");
      const body = (req.body || {}) as {
        status: CouncilApplicationStatus;
        reviewerNotes?: string;
        createMember?: boolean;
        targetMemberId?: string;
      };

      const updated = await updateCouncilApplicationStatus(id, body.status, body.reviewerNotes);
      if (!updated) {
        return sendProblem(req, reply, {
          status: 404,
          code: "not_found",
          detail: "未找到待审批的入会申请",
        });
      }

      let createdCouncilProfile = null;
      if (body.createMember && body.status === "approved") {
        const memId = body.targetMemberId || updated.applicantCompany ? `mem_ccl_${id.slice(-6)}` : null;
        if (memId) {
          createdCouncilProfile = await createCouncilMember({
            memberId: memId,
            seatTier: updated.seatTierInterest,
            companyName: updated.applicantCompany,
            title: updated.applicantTitle,
            contactPhone: updated.phone,
            contactWechat: updated.wechat || undefined,
            assistantEmail: updated.workEmail,
          });
        }
      }

      return reply.send({ success: true, application: updated, councilProfile: createdCouncilProfile });
    })
  );

  // List council members
  app.get(
    "/api/admin/council/members",
    adminHandler(async (req) => {
      const q = looseQuery(req);
      const status = q.status ? String(q.status) : undefined;
      const items = await listCouncilMembers(status);
      return { items, count: items.length };
    })
  );

  // Create council member
  app.post(
    "/api/admin/council/members",
    adminHandler(async (req, reply) => {
      const body = (req.body || {}) as {
        memberId: string;
        seatTier?: CouncilSeatTier;
        companyName: string;
        title: string;
        industryDomain?: string;
        contactPhone?: string;
        contactWechat?: string;
        assistantEmail?: string;
        validDays?: number;
        advisoryHours?: number;
      };

      if (!body.memberId || !body.companyName || !body.title) {
        return sendProblem(req, reply, {
          status: 400,
          code: "invalid_input",
          detail: "请填写 Member ID、企业名称与职位头衔",
        });
      }

      const created = await createCouncilMember(body);
      return reply.code(201).send(created);
    })
  );

  // List all advisory bookings
  app.get(
    "/api/admin/council/advisory",
    adminHandler(async () => {
      const items = await listAdvisoryBookings();
      return { items, count: items.length };
    })
  );

  // Update advisory booking status
  app.patch(
    "/api/admin/council/advisory/:id",
    adminHandler(async (req, reply) => {
      const id = param(req, "id");
      const body = (req.body || {}) as {
        status: any;
        meetingLink?: string;
        curatorSummary?: string;
        scheduledAt?: string;
      };

      const updated = await updateAdvisoryBookingStatus(id, body.status, body);
      if (!updated) {
        return sendProblem(req, reply, {
          status: 404,
          code: "not_found",
          detail: "未找到待更新的咨询预约",
        });
      }
      return reply.send(updated);
    })
  );
}
