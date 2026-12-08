import assert from "node:assert/strict";
import { test } from "node:test";
import { randomBytes } from "node:crypto";
import { sql } from "@aihot/backend/db";
import {
  checkUserEntitlement,
  createDigitalProduct,
  ensureSeedDigitalProducts,
  generateProductKeys,
  getDigitalProductById,
  getDigitalProductBySlug,
  listDigitalProducts,
  listProductKeys,
  purchaseProductDirect,
  redeemProductKey,
  unlockProductWithPro,
  updateDigitalProduct,
  verifyAndRecordDownload,
} from "@aihot/backend/digital-products/store";
import { buildApp } from "../apps/api/src/app.ts";

test("Digital Products, Whitepapers & Entitlements Commerce", async (t) => {
  const testSuffix = randomBytes(4).toString("hex");
  const testMemberId = `mem_test_pro_${testSuffix}`;
  const testFreeMemberId = `mem_test_free_${testSuffix}`;
  const testMemberToken = `qtr_token_${testSuffix}`;
  const testFreeToken = `qtr_free_token_${testSuffix}`;
  let createdProductId = "";

  t.before(async () => {
    // Create test members in DB
    const futureDate = new Date(Date.now() + 30 * 86400 * 1000);
    await sql`
      INSERT INTO members (id, nickname, tier, valid_until, session_token)
      VALUES (${testMemberId}, 'PRO测试首席架构师', 'pro_personal', ${futureDate}, ${testMemberToken}),
             (${testFreeMemberId}, '普通免费读者', 'free', null, ${testFreeToken})
      ON CONFLICT (id) DO NOTHING
    `;
    await ensureSeedDigitalProducts();
  });

  t.after(async () => {
    if (createdProductId) {
      await sql`DELETE FROM digital_product_keys WHERE product_id = ${createdProductId}`;
      await sql`DELETE FROM digital_product_entitlements WHERE product_id = ${createdProductId}`;
      await sql`DELETE FROM digital_products WHERE id = ${createdProductId}`;
    }
    await sql`DELETE FROM digital_product_entitlements WHERE member_id IN (${testMemberId}, ${testFreeMemberId})`;
    await sql`DELETE FROM members WHERE id IN (${testMemberId}, ${testFreeMemberId})`;
    await sql.end({ timeout: 2 });
  });

  await t.test("1. Seed initial whitepapers and verify shelf listing", async () => {
    const list = await listDigitalProducts();
    assert.ok(list.total >= 3, "Should have at least 3 seeded digital products");
    assert.ok(list.items.length >= 3, "Items array should contain seeded products");

    const whitepapers = await listDigitalProducts({ category: "whitepaper" });
    assert.ok(whitepapers.items.some((it) => it.slug === "code-agent-architecture-2026"));

    const workflowPacks = await listDigitalProducts({ category: "workflow_pack" });
    assert.ok(workflowPacks.items.some((it) => it.slug === "production-agent-workflow-pack"));

    const evalDatasets = await listDigitalProducts({ category: "eval_dataset" });
    assert.ok(evalDatasets.items.some((it) => it.slug === "model-code-benchmark-2026"));
  });

  await t.test("2. Anonymous preview access restriction vs sample markdown", async () => {
    const preview = await getDigitalProductBySlug("code-agent-architecture-2026");
    assert.ok(preview, "Product should be found by slug");
    assert.equal(preview.hasAccess, false, "Anonymous visitor should not have full access");
    assert.equal(preview.fullMarkdown, undefined, "Full markdown must be gated/omitted");
    assert.ok(preview.sampleMarkdown.length > 50, "Sample markdown should be accessible");
    assert.ok(preview.sampleHtml && preview.sampleHtml.length > 50, "Sample HTML should be rendered");
    assert.equal(preview.canDownload, false, "Cannot download without access");
  });

  await t.test("3. PRO Member automatic 0-yuan access recognition & claim", async () => {
    // Check entitlement dynamically
    const proView = await getDigitalProductBySlug("code-agent-architecture-2026", testMemberId);
    assert.ok(proView);
    assert.equal(proView.hasAccess, true, "PRO member should have access to is_pro_free whitepaper");
    assert.equal(proView.accessType, "pro_benefit");
    assert.ok(proView.fullMarkdown && proView.fullMarkdown.length > 100, "Full markdown should be returned");
    assert.ok(proView.fullHtml && proView.fullHtml.length > 100, "Full HTML should be rendered");
    assert.ok(proView.watermarkText?.includes("PRO"), "Watermark text should reflect PRO tier");
    assert.equal(proView.canDownload, true, "Can download when authorized");

    // Establish persistent entitlement record
    const unlocked = await unlockProductWithPro(proView.id, testMemberId);
    assert.equal(unlocked.success, true);
    assert.equal(unlocked.entitlement.purchaseType, "pro_benefit");
    assert.equal(unlocked.entitlement.amountCny, 0);
  });

  await t.test("4. License Key generation and single-product redeem", async () => {
    const product = await getDigitalProductBySlug("code-agent-architecture-2026");
    assert.ok(product);

    // Free member initially has no access
    const freeViewBefore = await getDigitalProductBySlug("code-agent-architecture-2026", testFreeMemberId);
    assert.ok(freeViewBefore);
    assert.equal(freeViewBefore.hasAccess, false);

    // Generate 2 license keys
    const keys = await generateProductKeys(product.id, { count: 2, note: "Test grant" });
    assert.equal(keys.length, 2);
    assert.match(keys[0]!.keyCode, /^QTR-RPT-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    assert.equal(keys[0]!.status, "unused");

    // Free member redeems the first key
    const redeemed = await redeemProductKey(product.id, keys[0]!.keyCode, testFreeMemberId);
    assert.equal(redeemed.success, true);
    assert.equal(redeemed.entitlement.purchaseType, "license_key");
    assert.ok(redeemed.entitlement.watermarkText?.includes(keys[0]!.keyCode));

    // Verify key status changed to used
    const allKeys = await listProductKeys(product.id);
    const usedKey = allKeys.find((k) => k.id === keys[0]!.id);
    assert.ok(usedKey);
    assert.equal(usedKey.status, "used");
    assert.equal(usedKey.redeemedBy, testFreeMemberId);

    // Attempting to reuse the key should fail
    await assert.rejects(
      async () => {
        await redeemProductKey(product.id, keys[0]!.keyCode, testMemberId);
      },
      /该激活码已被核销使用/
    );

    // Free member now has full access
    const freeViewAfter = await getDigitalProductBySlug("code-agent-architecture-2026", testFreeMemberId);
    assert.ok(freeViewAfter);
    assert.equal(freeViewAfter.hasAccess, true);
    assert.equal(freeViewAfter.accessType, "license_key");
  });

  await t.test("5. Anti-Piracy secure file download channel", async () => {
    const product = await getDigitalProductBySlug("code-agent-architecture-2026");
    assert.ok(product);

    // Non-authorized random member fails download
    const unauthorized = await verifyAndRecordDownload(product.id, "mem_random_stranger");
    assert.equal(unauthorized.canDownload, false);
    assert.ok(unauthorized.error?.includes("未获得"));

    // Authorized PRO member succeeds
    const authorized = await verifyAndRecordDownload(product.id, testMemberId);
    assert.equal(authorized.canDownload, true);
    assert.ok(authorized.fileUrl);
    assert.equal(authorized.fileFormat, "pdf");
    assert.ok(authorized.watermarkText?.includes("Quantara"));
  });

  await t.test("6. Admin product creation and update", async () => {
    const newProduct = await createDigitalProduct({
      slug: `test-whitepaper-${testSuffix}`,
      title: "2026 大模型多智能体架构实战",
      subtitle: "高并发场景落地深度复盘",
      category: "whitepaper",
      priceCny: 299,
      originalPriceCny: 499,
      isProFree: true,
      coverUrl: "https://example.com/cover.jpg",
      abstract: "测试白皮书执行摘要",
      highlights: ["亮点一：全真实测", "亮点二：源码交付"],
      sampleMarkdown: "# 第一章 试读\n\n试读正文内容",
      fullMarkdown: "# 第一章 试读\n\n试读正文内容\n\n# 第二章 深度解析\n\n全量正文",
      readingMinutes: 75,
      status: "published",
    });

    createdProductId = newProduct.id;
    assert.ok(createdProductId.startsWith("dp_"));
    assert.equal(newProduct.priceCny, 299);
    assert.equal(newProduct.isProFree, true);

    // Update
    const updated = await updateDigitalProduct(createdProductId, {
      title: "2026 大模型多智能体架构实战 (修订第2版)",
      priceCny: 399,
    });
    assert.ok(updated);
    assert.equal(updated.title, "2026 大模型多智能体架构实战 (修订第2版)");
    assert.equal(updated.priceCny, 399);
  });

  await t.test("7. Fastify HTTP Endpoints (/api/site/digital-products/*)", async () => {
    const app = await buildApp();

    // 7.1 Public list
    const listRes = await app.inject({
      method: "GET",
      url: "/api/site/digital-products",
    });
    assert.equal(listRes.statusCode, 200);
    const listJson = listRes.json();
    assert.ok(listJson.items.length > 0);

    // 7.2 Public detail by slug
    const detailRes = await app.inject({
      method: "GET",
      url: "/api/site/digital-products/code-agent-architecture-2026",
    });
    assert.equal(detailRes.statusCode, 200);
    const detailJson = detailRes.json();
    assert.equal(detailJson.slug, "code-agent-architecture-2026");
    assert.equal(detailJson.hasAccess, false);

    // 7.3 Member detail with token
    const memberRes = await app.inject({
      method: "GET",
      url: "/api/site/digital-products/code-agent-architecture-2026",
      headers: {
        "x-member-token": testMemberToken,
      },
    });
    assert.equal(memberRes.statusCode, 200);
    const memberJson = memberRes.json();
    assert.equal(memberJson.hasAccess, true);
    assert.ok(memberJson.fullMarkdown);

    // 7.4 Download endpoint with member token
    const downloadRes = await app.inject({
      method: "GET",
      url: `/api/site/digital-products/${detailJson.id}/download`,
      headers: {
        "x-member-token": testMemberToken,
      },
    });
    assert.equal(downloadRes.statusCode, 200);
    const downloadJson = downloadRes.json();
    assert.equal(downloadJson.success, true);
    assert.ok(downloadRes.headers["content-disposition"]?.includes("attachment"));
    assert.ok(downloadRes.headers["x-quantara-watermark"]);

    await app.close();
  });
});
