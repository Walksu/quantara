import assert from "node:assert/strict";
import { test } from "node:test";
import { sql } from "@aihot/backend/db";
import {
  MEMBER_COOKIE,
  confirmWechatLogin,
  createLicenseKeys,
  createWechatLoginTicket,
  getMemberByToken,
  listLicenseKeys,
  pollWechatLoginTicket,
  redeemLicenseKey,
  revokeLicenseKey,
  sanitizeProductDetailForPaywall,
  truncateHtmlForPaywall,
} from "@aihot/backend/members/index";
import { createProduct } from "@aihot/backend/products/store";
import { buildApp } from "../apps/api/src/app.ts";

test("PRO membership and paywall gating module", async (t) => {
  const testPrefix = `test-${Date.now()}`;
  let personalKey = "";
  let teamKey = "";
  let testProductId = `prod-pw-${Date.now()}`;

  t.after(async () => {
    // Cleanup generated test rows
    await sql`DELETE FROM license_keys WHERE note LIKE ${`%${testPrefix}%`}`;
    await sql`DELETE FROM members WHERE nickname LIKE '%测试%' OR nickname LIKE '%极客读者%'`;
    await sql`DELETE FROM product_insights WHERE id = ${testProductId}`;
    await sql.end({ timeout: 2 });
  });

  await t.test("license keys generation and validation", async () => {
    // 1. Create personal keys
    const personalKeys = await createLicenseKeys({
      tier: "pro_personal",
      validDays: 365,
      count: 2,
      note: `${testPrefix}-personal`,
    });

    assert.equal(personalKeys.length, 2);
    personalKey = personalKeys[0].keyCode;
    assert.match(personalKey, /^QTR-PRO-[2-9A-Z]{4}-[2-9A-Z]{4}$/);
    assert.equal(personalKeys[0].tier, "pro_personal");
    assert.equal(personalKeys[0].maxSeats, 1);
    assert.equal(personalKeys[0].status, "unused");

    // 2. Create team keys (5 seats)
    const teamKeys = await createLicenseKeys({
      tier: "pro_team",
      validDays: 365,
      count: 1,
      maxSeats: 5,
      note: `${testPrefix}-team`,
    });

    assert.equal(teamKeys.length, 1);
    teamKey = teamKeys[0].keyCode;
    assert.equal(teamKeys[0].tier, "pro_team");
    assert.equal(teamKeys[0].maxSeats, 5);
    assert.equal(teamKeys[0].usedSeats, 0);

    // 3. List and filter keys
    const listed = await listLicenseKeys({ tier: "pro_team", limit: 10 });
    assert.ok(listed.items.some((k) => k.keyCode === teamKey));
  });

  await t.test("license key redemption lifecycle", async () => {
    // 1. Redeem personal key (creates new member)
    const res1 = await redeemLicenseKey({ keyCode: personalKey });
    assert.equal(res1.success, true);
    assert.ok(res1.member);
    assert.equal(res1.member.tier, "pro_personal");
    assert.equal(res1.member.isPro, true);
    assert.ok(res1.member.remainingDays >= 364);
    assert.ok(res1.sessionToken);

    // Verify token can resolve profile
    const profile = await getMemberByToken(res1.sessionToken);
    assert.ok(profile);
    assert.equal(profile?.id, res1.member.id);
    assert.equal(profile?.isPro, true);

    // 2. Personal key cannot be used again
    await assert.rejects(
      async () => {
        await redeemLicenseKey({ keyCode: personalKey });
      },
      /已达到最大兑换上限/
    );

    // 3. Team key supports multiple seats
    const teamRes1 = await redeemLicenseKey({ keyCode: teamKey });
    assert.equal(teamRes1.success, true);
    assert.equal(teamRes1.member.tier, "pro_team");

    // Second redemption with team key should succeed
    const teamRes2 = await redeemLicenseKey({ keyCode: teamKey });
    assert.equal(teamRes2.success, true);
    assert.equal(teamRes2.member.tier, "pro_team");

    // 4. Revocation check
    const revokeTarget = (
      await createLicenseKeys({
        tier: "pro_personal",
        count: 1,
        note: `${testPrefix}-revoke`,
      })
    )[0];
    await revokeLicenseKey(revokeTarget.id);

    await assert.rejects(
      async () => {
        await redeemLicenseKey({ keyCode: revokeTarget.keyCode });
      },
      /已被撤销或作废/
    );
  });

  await t.test("WeChat login and simulation", async () => {
    const qrData = createWechatLoginTicket();
    assert.ok(qrData.ticket);
    assert.ok(qrData.qrUrl.includes(qrData.ticket));

    // Poll before confirmation -> pending
    const pollPending = await pollWechatLoginTicket(qrData.ticket);
    assert.equal(pollPending.status, "pending");

    // Simulate confirmation
    const confirmed = await confirmWechatLogin(qrData.ticket, {
      nickname: "微信测试读者",
    });
    assert.equal(confirmed, true);

    // Poll after confirmation -> confirmed
    const pollDone = await pollWechatLoginTicket(qrData.ticket);
    assert.equal(pollDone.status, "confirmed");
    assert.ok(pollDone.member);
    assert.equal(pollDone.member?.nickname, "微信测试读者");
    assert.ok(pollDone.sessionToken);
  });

  await t.test("paywall content sanitization logic", async () => {
    const rawHtml =
      "<p>第一段：关于大模型系统架构的重大突破与分析导读。</p><p>第二段：深度剖析模型在千万级并发下的算力吞吐与瓶颈。</p><p>第三段：核心源码逻辑与私有化权重微调步骤（机密）。</p><p>第四段：商业化定价与算力成本折算表。</p>";

    // Truncation should keep first 2 paragraphs
    const truncated = truncateHtmlForPaywall(rawHtml);
    assert.ok(truncated.includes("第一段"));
    assert.ok(truncated.includes("第二段"));
    assert.ok(!truncated.includes("第三段"));
    assert.ok(!truncated.includes("第四段"));

    const mockDetail = {
      id: "prod-mock",
      slug: "prod-mock",
      title: "PRO 独家：Claude 3.7 架构拆解",
      sourceType: "original" as const,
      mediaType: "article" as const,
      author: "主理人",
      authorTitle: null,
      sourceName: null,
      originalUrl: null,
      videoPlatform: null,
      videoId: null,
      videoDuration: null,
      videoEmbedUrl: null,
      coverUrl: null,
      summary: "深度导读",
      curatorComment: null,
      productTags: ["Claude"],
      category: "模型",
      readingMinutes: 10,
      status: "published" as const,
      isFeatured: false,
      featuredOrder: 0,
      isProExclusive: true,
      isSponsored: false,
      sponsorName: null,
      sponsorLogoUrl: null,
      sponsorTagline: null,
      sponsorCtaText: null,
      sponsorCtaUrl: null,
      sponsorDisclosure: null,
      sponsorClicks: 0,
      viewCount: 10,
      inspiringCount: 5,
      publishedAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      contentMarkdown: "# 核心源码剖析\n\n```python\nsecret_code()\n```",
      contentHtml: rawHtml,
    };

    // For non-PRO: sanitized
    const nonProSanitized = sanitizeProductDetailForPaywall(mockDetail, false);
    assert.equal(nonProSanitized.contentMarkdown, "");
    assert.ok(!nonProSanitized.contentHtml.includes("第三段"));

    // For PRO: intact
    const proIntact = sanitizeProductDetailForPaywall(mockDetail, true);
    assert.equal(proIntact.contentMarkdown, mockDetail.contentMarkdown);
    assert.ok(proIntact.contentHtml.includes("第三段"));
  });

  await t.test("API endpoints integration for member auth and paywall", async () => {
    const app = await buildApp();

    // 1. Create a PRO exclusive product insight in database
    await createProduct({
      id: testProductId,
      slug: testProductId,
      title: "PRO 独家文章测试",
      sourceType: "original",
      mediaType: "article",
      author: "主理人",
      summary: "测试摘要",
      contentMarkdown: "# 深度分析\n\n机密分析正文",
      category: "测试",
      status: "published",
      isProExclusive: true,
    });

    // 2. Anonymous visitor requests paywalled product
    const resAnon = await app.inject({
      method: "GET",
      url: `/api/site/products/${testProductId}`,
    });
    assert.equal(resAnon.statusCode, 200);
    const jsonAnon = resAnon.json();
    assert.equal(jsonAnon.isProExclusive, true);
    assert.equal(jsonAnon.contentMarkdown, ""); // stripped

    // 3. Generate a key and redeem via POST /api/site/auth/redeem
    const [freshKey] = await createLicenseKeys({
      tier: "pro_personal",
      validDays: 30,
      note: `${testPrefix}-api`,
    });

    const resRedeem = await app.inject({
      method: "POST",
      url: "/api/site/auth/redeem",
      payload: { keyCode: freshKey.keyCode },
    });
    assert.equal(resRedeem.statusCode, 200);
    const jsonRedeem = resRedeem.json();
    assert.equal(jsonRedeem.success, true);
    assert.equal(jsonRedeem.member.isPro, true);

    const token = jsonRedeem.sessionToken;
    assert.ok(token);

    // 4. Request /api/site/auth/me with member token header
    const resMe = await app.inject({
      method: "GET",
      url: "/api/site/auth/me",
      headers: { "x-member-token": token },
    });
    assert.equal(resMe.statusCode, 200);
    const jsonMe = resMe.json();
    assert.ok(jsonMe.member);
    assert.equal(jsonMe.member.isPro, true);

    // 5. PRO member requests paywalled product -> receives full content
    const resPro = await app.inject({
      method: "GET",
      url: `/api/site/products/${testProductId}`,
      headers: { "x-member-token": token },
    });
    assert.equal(resPro.statusCode, 200);
    const jsonPro = resPro.json();
    assert.ok(jsonPro.contentMarkdown.includes("机密分析正文"));

    await app.close();
  });
});
