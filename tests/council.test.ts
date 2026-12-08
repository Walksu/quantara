import assert from "node:assert/strict";
import { test } from "node:test";
import { randomBytes } from "node:crypto";
import { sql } from "@aihot/backend/db";
import {
  bookAdvisoryHour,
  createCouncilMember,
  ensureSeedCouncilData,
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
import { buildApp } from "../apps/api/src/app.ts";

test("Private Council & Executive Advisory Commercial Pillar", async (t) => {
  const testSuffix = randomBytes(4).toString("hex");
  const testMemberId = `mem_ccl_test_${testSuffix}`;
  const testRegularMemberId = `mem_reg_test_${testSuffix}`;
  const testMemberToken = `qtr_ccl_token_${testSuffix}`;
  const testRegularToken = `qtr_reg_token_${testSuffix}`;

  let createdAppId = "";
  let createdCouncilMemberId = "";
  let targetSessionId = "";
  let createdBookingId = "";

  t.before(async () => {
    // 1. Create base users in members table
    const futureDate = new Date(Date.now() + 365 * 86400 * 1000);
    await sql`
      INSERT INTO members (id, nickname, tier, valid_until, session_token)
      VALUES (${testMemberId}, 'AI智算独角兽创始人', 'pro_personal', ${futureDate}, ${testMemberToken}),
             (${testRegularMemberId}, '普通访客读者', 'free', null, ${testRegularToken})
      ON CONFLICT (id) DO NOTHING
    `;

    // 2. Ensure initial seed data
    await ensureSeedCouncilData();

    // Find upcoming session for RSVP tests
    const sessions = await listCouncilSessions();
    const upcoming = sessions.find((s) => s.status === "upcoming");
    if (upcoming) {
      targetSessionId = upcoming.id;
    }
  });

  t.after(async () => {
    // Cleanup created test records
    if (createdBookingId) {
      await sql`DELETE FROM council_advisory_bookings WHERE id = ${createdBookingId}`;
    }
    if (createdCouncilMemberId) {
      await sql`DELETE FROM council_session_rsvps WHERE council_member_id = ${createdCouncilMemberId}`;
      await sql`DELETE FROM council_advisory_bookings WHERE council_member_id = ${createdCouncilMemberId}`;
      await sql`DELETE FROM council_members WHERE id = ${createdCouncilMemberId}`;
    }
    if (createdAppId) {
      await sql`DELETE FROM council_applications WHERE id = ${createdAppId}`;
    }
    await sql`DELETE FROM members WHERE id IN (${testMemberId}, ${testRegularMemberId})`;
    await sql.end({ timeout: 2 });
  });

  await t.test("1. Seed Verification (Sessions & Confidential Memos)", async () => {
    const sessions = await listCouncilSessions();
    assert.ok(sessions.length >= 2, "Should have at least 2 seeded sessions");
    const upcoming = sessions.find((s) => s.status === "upcoming");
    assert.ok(upcoming, "Should have upcoming Q4 closed-door session");
    assert.ok(upcoming.maxSeats >= 16);

    const memos = await listCouncilMemos(false);
    assert.ok(memos.length >= 2, "Should have at least 2 seeded memos");
    assert.ok(memos.some((m) => m.slug === "infra-cost-truth-2026-q3"));
  });

  await t.test("2. Admission Application Flow (Submit -> Review -> Approve)", async () => {
    const appResult = await submitCouncilApplication({
      applicantName: "张总",
      applicantCompany: `测试超算科技 ${testSuffix}`,
      applicantTitle: "联合创始人兼首席科学家",
      seatTierInterest: "corporate",
      phone: "13900001111",
      wechat: "cto_zhang",
      workEmail: `zhang@hpc-test-${testSuffix}.com`,
      referrerName: "某一线大模型实验室推荐",
      coreChallenges: "百卡跨节点通信瓶颈与自研多智能体决策鲁棒性评测标准缺失",
    });

    assert.ok(appResult.id);
    assert.equal(appResult.status, "submitted");
    createdAppId = appResult.id;

    // List applications
    const apps = await listCouncilApplications("submitted");
    assert.ok(apps.some((a) => a.id === createdAppId));

    // Under review
    const reviewing = await updateCouncilApplicationStatus(
      createdAppId,
      "under_review",
      "履历通过第一轮背调，已安排主理人线上 30 分钟闭门访谈"
    );
    assert.ok(reviewing);
    assert.equal(reviewing.status, "under_review");
    assert.ok(reviewing.reviewerNotes?.includes("背调"));

    // Approve
    const approved = await updateCouncilApplicationStatus(
      createdAppId,
      "approved",
      "闭门访谈合格，背景真实，战略协同价值极高，正式准入"
    );
    assert.ok(approved);
    assert.equal(approved.status, "approved");
  });

  await t.test("3. Council Member Ledger & Hours Quota Management", async () => {
    const memberProfile = await createCouncilMember({
      memberId: testMemberId,
      seatTier: "corporate",
      companyName: `测试超算科技 ${testSuffix}`,
      title: "联合创始人兼首席科学家",
      industryDomain: "万卡异构算力与 Agent 基础设施",
      contactPhone: "13900001111",
      contactWechat: "cto_zhang",
      advisoryHours: 8,
      validDays: 365,
    });

    assert.ok(memberProfile.id);
    createdCouncilMemberId = memberProfile.id;
    assert.equal(memberProfile.isCouncilMember, true);
    assert.equal(memberProfile.seatTier, "corporate");
    assert.equal(memberProfile.advisoryHoursTotal, 8);
    assert.equal(memberProfile.advisoryHoursRemaining, 8);
    assert.equal(memberProfile.status, "active");

    // Fetch by memberId
    const fetched = await getCouncilMemberByMemberId(testMemberId);
    assert.ok(fetched);
    assert.equal(fetched.companyName, `测试超算科技 ${testSuffix}`);
    assert.equal(fetched.isCouncilMember, true);

    // List members
    const members = await listCouncilMembers("active");
    assert.ok(members.some((m) => m.id === createdCouncilMemberId));
  });

  await t.test("4. Closed-door Salon RSVP & Chatham House Capacity Locking", async () => {
    assert.ok(targetSessionId, "Target session should exist");

    // Non-council member attempting to RSVP should fail
    await assert.rejects(
      async () => {
        await rsvpCouncilSession(targetSessionId, testRegularMemberId, {
          dietaryPreference: "清真",
        });
      },
      /只有有效的智囊团理事成员/
    );

    // Council member RSVP
    const rsvpResult = await rsvpCouncilSession(targetSessionId, testMemberId, {
      dietaryPreference: "无特殊禁忌",
      specialTopics: "希望探讨 2027 年万卡通信从 RoCE 到自研互联的降本路径",
    });

    assert.equal(rsvpResult.success, true);
    assert.ok(rsvpResult.confirmedSeats >= 1);

    // Idempotent RSVP should succeed without double counting seats
    const repeatRsvp = await rsvpCouncilSession(targetSessionId, testMemberId);
    assert.equal(repeatRsvp.success, true);
    assert.equal(repeatRsvp.confirmedSeats, rsvpResult.confirmedSeats);
  });

  await t.test("5. Confidential Memo Anti-Leak Dynamic Watermarking", async () => {
    const memoSlug = "infra-cost-truth-2026-q3";

    // 5.1 Non-council member access: Redacted, no watermark
    const publicView = await getCouncilMemoBySlug(memoSlug, testRegularMemberId);
    assert.ok(publicView);
    assert.equal(publicView.hasAccess, false);
    assert.equal(publicView.contentMarkdown, undefined);
    assert.equal(publicView.watermarkText, null);

    // 5.2 Council member access: Full markdown with executive watermark injected
    const memberView = await getCouncilMemoBySlug(memoSlug, testMemberId);
    assert.ok(memberView);
    assert.equal(memberView.hasAccess, true);
    assert.ok(memberView.contentMarkdown?.includes("万卡集群"));
    assert.ok(memberView.watermarkText?.includes("Quantara Council 绝密内部副本"));
    assert.ok(memberView.watermarkText?.includes(`测试超算科技 ${testSuffix}`));
    assert.ok(memberView.watermarkText?.includes("联合创始人兼首席科学家"));
    assert.ok(memberView.watermarkText?.includes("严禁外传"));
  });

  await t.test("6. 1-on-1 Advisory Hours Booking & Atomic Deduction", async () => {
    // 6.1 Booking 2 hours of advisory
    const booking = await bookAdvisoryHour(testMemberId, {
      requestedTopic: "万卡分布式训练 Checkpoint 存储吞吐实测调优问诊",
      preferredDates: "下周三或周四下午 14:00-16:00",
      meetingFormat: "online",
      hours: 2,
    });

    assert.ok(booking.id);
    createdBookingId = booking.id;
    assert.equal(booking.hoursDeducted, 2);
    assert.equal(booking.status, "requested");

    // Verify remaining hours deducted from 8 to 6
    const profileAfter = await getCouncilMemberByMemberId(testMemberId);
    assert.equal(profileAfter?.advisoryHoursRemaining, 6);

    // 6.2 Attempting to book more than remaining (e.g. 10 hours) should fail atomically
    await assert.rejects(
      async () => {
        await bookAdvisoryHour(testMemberId, {
          requestedTopic: "超出工时测试",
          preferredDates: "任意时间",
          hours: 10,
        });
      },
      /咨询顾问工时不足/
    );

    // 6.3 Admin updates booking status to confirmed, then completed
    const confirmed = await updateAdvisoryBookingStatus(createdBookingId, "confirmed", {
      meetingLink: "https://meeting.tencent.com/dm/test_council_meet",
      scheduledAt: new Date(Date.now() + 86400 * 1000).toISOString(),
    });
    assert.ok(confirmed);
    assert.equal(confirmed.status, "confirmed");
    assert.ok(confirmed.meetingLink?.includes("tencent.com"));

    const completed = await updateAdvisoryBookingStatus(createdBookingId, "completed", {
      curatorSummary: "已完成 2 小时深入问诊：识别出 NVLink 交换机丢包隐患，建议接入自研监控 Agent。",
    });
    assert.ok(completed);
    assert.equal(completed.status, "completed");
    assert.ok(completed.curatorSummary?.includes("NVLink"));

    // List bookings
    const bookings = await listAdvisoryBookings(testMemberId);
    assert.ok(bookings.some((b) => b.id === createdBookingId));
  });

  await t.test("7. Fastify HTTP Endpoints (/api/site/council/* & /api/admin/council/*)", async () => {
    const app = await buildApp();

    // 7.1 Public sessions list
    const sessionsRes = await app.inject({
      method: "GET",
      url: "/api/site/council/sessions",
    });
    assert.equal(sessionsRes.statusCode, 200);
    const sessionsJson = sessionsRes.json();
    assert.ok(sessionsJson.items.length >= 2);

    // 7.2 Submit application via HTTP
    const applyRes = await app.inject({
      method: "POST",
      url: "/api/site/council/apply",
      payload: {
        applicantName: "李合伙人",
        applicantCompany: "源码战略创投",
        applicantTitle: "管理合伙人",
        seatTierInterest: "advisory_partner",
        phone: "13811223344",
        workEmail: "partner@testvc.com",
        coreChallenges: "大模型产业图谱尽调与技术团队成色技术审计",
      },
    });
    assert.equal(applyRes.statusCode, 201);
    const applyJson = applyRes.json();
    assert.equal(applyJson.success, true);
    assert.ok(applyJson.application?.id);

    // Clean up created application
    await sql`DELETE FROM council_applications WHERE id = ${applyJson.application.id}`;

    // 7.3 Profile endpoint without token vs with token
    const anonProfileRes = await app.inject({
      method: "GET",
      url: "/api/site/council/profile",
    });
    assert.equal(anonProfileRes.statusCode, 200);
    assert.equal(anonProfileRes.json().isCouncilMember, false);

    const authProfileRes = await app.inject({
      method: "GET",
      url: "/api/site/council/profile",
      headers: { "x-member-token": testMemberToken },
    });
    assert.equal(authProfileRes.statusCode, 200);
    assert.equal(authProfileRes.json().isCouncilMember, true);
    assert.equal(authProfileRes.json().profile.seatTier, "corporate");

    // 7.4 Confidential memo with watermark via HTTP
    const memoRes = await app.inject({
      method: "GET",
      url: "/api/site/council/memos/infra-cost-truth-2026-q3",
      headers: { "x-member-token": testMemberToken },
    });
    assert.equal(memoRes.statusCode, 200);
    const memoJson = memoRes.json();
    assert.equal(memoJson.hasAccess, true);
    assert.ok(memoJson.watermarkText?.includes("Quantara Council 绝密内部副本"));

    // 7.5 Admin: list applications & members with admin session
    const adminSessionToken = `adm_token_${testSuffix}`;
    const [adminUser] = await sql<{ id: number }[]>`
      INSERT INTO admin_users (email, display_name, last_login_at)
      VALUES (${`admin_${testSuffix}@local`}, '测试管理员', now())
      RETURNING id
    `;
    const expiresAt = new Date(Date.now() + 86400 * 1000);
    const { createHash } = await import("node:crypto");
    const idHash = createHash("sha256").update(adminSessionToken).digest("hex");
    await sql`
      INSERT INTO admin_sessions (id_hash, user_id, csrf_token, expires_at)
      VALUES (${idHash}, ${adminUser.id}, 'test_csrf', ${expiresAt})
    `;
    const adminCookie = `aihot_admin=${adminSessionToken}`;

    const adminAppsRes = await app.inject({
      method: "GET",
      url: "/api/admin/council/applications",
      headers: { cookie: adminCookie },
    });
    assert.equal(adminAppsRes.statusCode, 200);
    assert.ok(adminAppsRes.json().count >= 1);

    const adminMembersRes = await app.inject({
      method: "GET",
      url: "/api/admin/council/members",
      headers: { cookie: adminCookie },
    });
    assert.equal(adminMembersRes.statusCode, 200);
    assert.ok(adminMembersRes.json().count >= 1);

    // Clean up admin user and session
    await sql`DELETE FROM admin_sessions WHERE user_id = ${adminUser.id}`;
    await sql`DELETE FROM admin_users WHERE id = ${adminUser.id}`;

    await app.close();
  });
});
