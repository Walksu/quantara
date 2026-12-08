import assert from "node:assert/strict";
import { test } from "node:test";
import { sql } from "@aihot/backend/db";
import {
  createHeadlineSponsor,
  createIssue,
  deleteIssue,
  generateHeadlineMonthlyReport,
  getAdminIssueById,
  getHeadlineSlotByKey,
  getHeadlineSponsorById,
  listHeadlineSlots,
  listHeadlineSponsors,
  recordHeadlineClick,
  updateHeadlineSlot,
  updateHeadlineSponsor,
} from "@aihot/backend/pro/index";
import { buildFeishuCard } from "@aihot/backend/pro/feishu-card";
import { buildApp } from "../apps/api/src/app.ts";

test("Feishu Newsletter Headline Monopoly Sponsorship System", async (t) => {
  const testSponsorId = `test_hs_${Date.now()}`;
  const testIssueNo = 9888;
  const testIssueId = `issue-${testIssueNo}`;
  const testSlotKey = `2026-TEST-${Date.now().toString().slice(-4)}`;

  t.after(async () => {
    await sql`DELETE FROM headline_click_events WHERE sponsor_id = ${testSponsorId} OR issue_id = ${testIssueId}`;
    await sql`DELETE FROM pro_issues WHERE id = ${testIssueId}`;
    await sql`DELETE FROM headline_sponsor_slots WHERE slot_key = ${testSlotKey}`;
    await sql`DELETE FROM headline_sponsors WHERE id = ${testSponsorId} OR name = 'TestSupabaseCloud'`;
    await sql.end({ timeout: 2 });
  });

  let createdSponsorId = "";
  const createdSlotId = `hslot_${testSlotKey.toLowerCase().replace(/[^a-z0-9]/g, "_")}`;

  await t.test("1. Create and update Headline Sponsor asset directory", async () => {
    const sponsor = await createHeadlineSponsor({
      name: "TestSupabaseCloud",
      logoUrl: "https://example.com/supabase-logo.png",
      websiteUrl: "https://supabase.com",
      defaultTagline: "下一代开源 Postgres 全栈云数据库",
      defaultCtaText: "体验官方控制台",
      defaultCtaUrl: "https://supabase.com/pricing",
      larkCardTheme: "carmine",
      contactName: "张总监",
      contactEmail: "biz@supabase.com",
      contactWechat: "supabase_biz",
      internalNotes: "首个季度独家冠名合作伙伴",
    });

    assert.ok(sponsor.id.startsWith("hs_"));
    assert.equal(sponsor.name, "TestSupabaseCloud");
    assert.equal(sponsor.larkCardTheme, "carmine");
    createdSponsorId = sponsor.id;

    // Update
    const updated = await updateHeadlineSponsor(sponsor.id, {
      defaultTagline: "全球领先的开源 Postgres Serverless 基础设施",
      larkCardTheme: "wathet",
    });

    assert.ok(updated);
    assert.equal(updated.defaultTagline, "全球领先的开源 Postgres Serverless 基础设施");
    assert.equal(updated.larkCardTheme, "wathet");

    const list = await listHeadlineSponsors();
    const found = list.find((s) => s.id === sponsor.id);
    assert.ok(found);
  });

  await t.test("2. Schedule slot assignment and status transition", async () => {
    // Seed and get slots
    const slots = await listHeadlineSlots();
    assert.ok(slots.length > 0);

    // Create a dedicated slot for testing
    await sql`
      INSERT INTO headline_sponsor_slots (id, slot_key, period_type, price_cny, start_date, end_date, status)
      VALUES (${createdSlotId}, ${testSlotKey}, 'monthly', 25000, '2026-10-01', '2026-10-31', 'available')
    `;

    // Assign sponsor and activate
    const updatedSlot = await updateHeadlineSlot(testSlotKey, {
      sponsorId: createdSponsorId,
      status: "active",
      priceCny: 28000,
      customTagline: "Quantara 读者专属：领取 $100 开发者算力额度",
      notes: "已走完全款合同",
    });

    assert.ok(updatedSlot);
    assert.equal(updatedSlot.status, "active");
    assert.equal(updatedSlot.priceCny, 28000);
    assert.equal(updatedSlot.sponsor?.name, "TestSupabaseCloud");
    assert.equal(updatedSlot.customTagline, "Quantara 读者专属：领取 $100 开发者算力额度");
  });

  await t.test("3. Issue binding, summary joining, and Feishu card engine rendering", async () => {
    const issue = await createIssue({
      id: testIssueId,
      issueNo: testIssueNo,
      title: "【架构演进】从零构建分布式 AI 上下文检索网络",
      summary: "深度解析长文本上下文工程与模型路由真实吞吐",
      contentMarkdown: "## 正文剖析\n\n测试正文内容...",
      status: "published",
      headlineSponsorId: createdSponsorId,
      headlineSlotId: createdSlotId,
      headlineTagline: "Quantara 读者专属：领取 $100 开发者算力额度",
      headlineCtaText: "立即领取专属礼包",
      headlineCtaUrl: "https://supabase.com/special-quantara",
    });

    assert.equal(issue.id, testIssueId);
    assert.ok(issue.headlineSponsor);
    assert.equal(issue.headlineSponsor.sponsorName, "TestSupabaseCloud");
    assert.equal(issue.headlineSponsor.ctaText, "立即领取专属礼包");
    assert.equal(issue.headlineSponsor.clicksFeishu, 0);
    assert.equal(issue.headlineSponsor.clicksWeb, 0);

    // Test buildFeishuCard
    const card = buildFeishuCard({
      issueId: issue.id,
      issueNo: issue.issueNo,
      title: issue.title,
      summary: issue.summary,
      headlineSponsor: {
        sponsorId: issue.headlineSponsor.sponsorId,
        name: issue.headlineSponsor.sponsorName,
        tagline: issue.headlineSponsor.tagline,
        ctaText: issue.headlineSponsor.ctaText,
        ctaUrl: issue.headlineSponsor.ctaUrl,
        larkCardTheme: issue.headlineSponsor.larkCardTheme,
      },
    }) as any;

    assert.ok(card.header);
    assert.ok(card.header.title.content.includes("独家呈现 · TestSupabaseCloud"));
    assert.equal(card.header.template, "wathet");

    // Elements index 0 must be Fold-1 Headline Sponsor block
    assert.ok(card.elements.length >= 3);
    const element0 = card.elements[0];
    assert.ok(element0.text.content.includes("本期内参独家冠名 · TestSupabaseCloud"));
    assert.ok(element0.text.content.includes("Quantara 读者专属：领取 $100 开发者算力额度"));

    // Action button points to tracking redirect URL
    const element1 = card.elements[1];
    assert.equal(element1.tag, "action");
    assert.ok(element1.actions[0].url.includes(`/api/site/pro/headline-click/${issue.id}`));
  });

  await t.test("4. Dual-channel click attribution and redirect with UTM parameters", async () => {
    // 1. Feishu Client click simulation
    const targetUrlFeishu = await recordHeadlineClick(testIssueId, {
      channel: "feishu",
      userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Lark/7.12.0",
      referrer: "https://applink.feishu.cn",
      clientIp: "127.0.0.1",
    });

    assert.ok(targetUrlFeishu.includes("utm_source=quantara_feishu"));
    assert.ok(targetUrlFeishu.includes("utm_medium=newsletter_headline"));
    assert.ok(targetUrlFeishu.includes(`utm_campaign=issue_${testIssueNo}`));

    // 2. Web browser click simulation
    const targetUrlWeb = await recordHeadlineClick(testIssueId, {
      channel: "web",
      userAgent: "Mozilla/5.0 Chrome/120.0.0.0 Safari/537.36",
      referrer: "https://quantara.top/pro/issue-9888",
      clientIp: "127.0.0.1",
    });

    assert.ok(targetUrlWeb.includes("utm_source=quantara_feishu"));

    // Verify issue counters updated in database
    const issueAfterClicks = await getAdminIssueById(testIssueId);
    assert.ok(issueAfterClicks?.headlineSponsor);
    assert.equal(issueAfterClicks.headlineSponsor.clicksFeishu, 1);
    assert.equal(issueAfterClicks.headlineSponsor.clicksWeb, 1);
    assert.equal(issueAfterClicks.headlineSponsor.totalClicks, 2);

    // Verify click event table has rows
    const events = await sql`
      SELECT source_channel, user_agent FROM headline_click_events WHERE issue_id = ${testIssueId}
    `;
    assert.equal(events.length, 2);
    const channels = events.map((e) => e.source_channel);
    assert.ok(channels.includes("feishu"));
    assert.ok(channels.includes("web"));
  });

  await t.test("5. HTTP redirect endpoint GET /api/site/pro/headline-click/:issueId", async () => {
    const app = await buildApp();

    const response = await app.inject({
      method: "GET",
      url: `/api/site/pro/headline-click/${testIssueId}`,
      headers: {
        "user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Feishu/7.15.3",
      },
    });

    assert.equal(response.statusCode, 302);
    const location = response.headers.location;
    assert.ok(location);
    assert.ok(location.includes("supabase.com"));
    assert.ok(location.includes("utm_source=quantara_feishu"));

    const issueAfterHttp = await getAdminIssueById(testIssueId);
    assert.equal(issueAfterHttp?.headlineSponsor?.clicksFeishu, 2);
  });

  await t.test("6. Monthly Wrap-up Report generation calculations", async () => {
    const report = await generateHeadlineMonthlyReport(testSlotKey);

    assert.equal(report.slotKey, testSlotKey);
    assert.equal(report.sponsorName, "TestSupabaseCloud");
    assert.ok(report.totalIssuesPushed >= 1);
    assert.ok(report.totalFeishuGroupsDelivered >= 1);
    assert.ok(report.estimatedReach >= 25);
    assert.equal(report.totalClicksFeishu, 2);
    assert.equal(report.totalClicksWeb, 1);
    assert.equal(report.totalClicks, 3);
    assert.ok(report.overallCtr > 0);

    const issueEntry = report.issues.find((i) => i.issueNo === testIssueNo);
    assert.ok(issueEntry);
    assert.equal(issueEntry.clicksFeishu, 2);
    assert.equal(issueEntry.clicksWeb, 1);
    assert.equal(issueEntry.totalClicks, 3);
  });
});
