import assert from "node:assert/strict";
import { test } from "node:test";
import { sql } from "@aihot/backend/db";
import {
  createProduct,
  createSponsorInquiry,
  deleteProduct,
  getAdminProduct,
  getPublicProduct,
  getSponsoredRoiSummaries,
  listAdminProducts,
  listPublicProducts,
  listSponsorInquiries,
  recordSponsorClick,
  updateProduct,
  updateSponsorInquiry,
} from "@aihot/backend/products/index";
import { buildApp } from "../apps/api/src/app.ts";

test("Curator Sponsored Deep-Dive & Media Kit System", async (t) => {
  const testProdId = `test-sp-prod-${Date.now()}`;
  const testProdSlug = `test-sp-slug-${Date.now()}`;
  const testInqId = `test-inq-${Date.now()}`;

  t.after(async () => {
    await sql`DELETE FROM sponsor_click_events WHERE product_id = ${testProdId}`;
    await sql`DELETE FROM product_insights WHERE id = ${testProdId} OR slug = ${testProdSlug}`;
    await sql`DELETE FROM sponsor_inquiries WHERE company_name LIKE 'TestSponsorCorp%'`;
    await sql.end({ timeout: 2 });
  });

  await t.test("Create sponsored product insight with full sponsor metadata", async () => {
    const item = await createProduct({
      id: testProdId,
      slug: testProdSlug,
      title: "【主理人实测】Cloudflare Workers AI 架构拆解与吞吐压测",
      sourceType: "original",
      mediaType: "article",
      author: "Quantara 主理人",
      summary: "全真测试 Cloudflare Workers AI 全球边缘推理延迟与上下文路由",
      curatorComment: "适合中低延迟轻量 Agent 架构选型，高并发吞吐表现亮眼",
      contentMarkdown: "## 实测数据与架构\n\n经过对全球 300+ 节点的真实压测...",
      productTags: ["Cloudflare", "边缘计算", "推理集群"],
      category: "模型基础设施",
      status: "published",
      isFeatured: true,
      isSponsored: true,
      sponsorName: "Cloudflare",
      sponsorLogoUrl: "https://example.com/cf-logo.png",
      sponsorTagline: "全球超轻量边缘 Serverless GPU 推理网络",
      sponsorCtaText: "Quantara 读者专属：领取 $50 算力券与优先内测席位",
      sponsorCtaUrl: "https://workers.cloudflare.com/ai?plan=starter",
      sponsorDisclosure: "本期拆解由 Cloudflare 赞助支持。主理人团队拥有 100% 独立写作权，保留实测限制。",
    });

    assert.equal(item.id, testProdId);
    assert.equal(item.isSponsored, true);
    assert.equal(item.sponsorName, "Cloudflare");
    assert.equal(item.sponsorTagline, "全球超轻量边缘 Serverless GPU 推理网络");
    assert.equal(item.sponsorCtaText, "Quantara 读者专属：领取 $50 算力券与优先内测席位");
    assert.equal(item.sponsorCtaUrl, "https://workers.cloudflare.com/ai?plan=starter");
    assert.equal(item.sponsorClicks, 0);

    // Verify public product detail
    const publicDetail = await getPublicProduct(testProdSlug);
    assert.ok(publicDetail);
    assert.equal(publicDetail?.isSponsored, true);
    assert.equal(publicDetail?.sponsorName, "Cloudflare");
    assert.equal(publicDetail?.sponsorClicks, 0);
  });

  await t.test("Click attribution & redirection tracking (recordSponsorClick)", async () => {
    const clickResult = await recordSponsorClick({
      productIdOrSlug: testProdId,
      ip: "192.168.1.100",
      userAgent: "Mozilla/5.0 QuantaraTest",
      referrer: "https://quantara.ai/products",
    });

    assert.ok(clickResult);
    assert.equal(clickResult?.sponsorName, "Cloudflare");
    assert.ok(clickResult?.targetUrl.includes("utm_source=quantara"));
    assert.ok(clickResult?.targetUrl.includes("utm_medium=curator_sponsored_deepdive"));

    // Check click increment in database
    const refreshed = await getAdminProduct(testProdId);
    assert.equal(refreshed?.sponsorClicks, 1);

    // Verify click audit event logged in DB
    const [auditEvent] = await sql<Array<{ id: string; product_id: string; sponsor_name: string }>>`
      SELECT id, product_id, sponsor_name FROM sponsor_click_events WHERE product_id = ${testProdId} LIMIT 1
    `;
    assert.ok(auditEvent);
    assert.equal(auditEvent.product_id, testProdId);
    assert.equal(auditEvent.sponsor_name, "Cloudflare");
  });

  await t.test("Public HTTP 302 click redirect endpoint (/api/site/sponsor/click/:id)", async () => {
    const app = await buildApp();

    const res = await app.inject({
      method: "GET",
      url: `/api/site/sponsor/click/${testProdSlug}`,
      headers: {
        "user-agent": "FastifyTestRunner",
      },
    });

    assert.equal(res.statusCode, 302);
    const location = res.headers.location as string;
    assert.ok(location);
    assert.ok(location.includes("utm_source=quantara"));
    assert.ok(location.includes("workers.cloudflare.com"));

    // Check count incremented to 2
    const refreshed = await getAdminProduct(testProdId);
    assert.equal(refreshed?.sponsorClicks, 2);

    await app.close();
  });

  await t.test("Commercial Inbound Lead (Media Kit Inquiry)", async () => {
    const createdInquiry = await createSponsorInquiry({
      companyName: "TestSponsorCorp Ltd",
      brandProduct: "VectorEngine Pro",
      contactName: "Alex Chen",
      contactRole: "Head of DevRel",
      contactEmail: "alex@testsponsorcorp.com",
      contactWechat: "alex_chen_dev",
      budgetRange: "quarterly",
      targetTimeline: "11月下旬",
      briefNotes: "希望深度压测并对比 1 亿向量检索吞吐与召回率",
    });

    assert.ok(createdInquiry.id);
    assert.equal(createdInquiry.companyName, "TestSponsorCorp Ltd");
    assert.equal(createdInquiry.brandProduct, "VectorEngine Pro");
    assert.equal(createdInquiry.contactEmail, "alex@testsponsorcorp.com");
    assert.equal(createdInquiry.status, "pending");

    // List inquiries
    const listRes = await listSponsorInquiries({ status: "pending" });
    assert.ok(listRes.items.some((i) => i.id === createdInquiry.id));

    // Update status & notes
    const updated = await updateSponsorInquiry(createdInquiry.id, {
      status: "contacted",
      internalNotes: "已添加微信，并发送测试集群凭证",
    });
    assert.equal(updated?.status, "contacted");
    assert.equal(updated?.internalNotes, "已添加微信，并发送测试集群凭证");
  });

  await t.test("Public HTTP inquiry submission (/api/site/sponsor/inquiry)", async () => {
    const app = await buildApp();

    const res = await app.inject({
      method: "POST",
      url: "/api/site/sponsor/inquiry",
      payload: {
        companyName: "TestSponsorCorp AI Lab",
        brandProduct: "ModelRouter API",
        contactName: "Sarah Zhao",
        contactEmail: "sarah@testsponsorcorp.com",
        budgetRange: "single",
        briefNotes: "希望评测智能路由分发速度",
      },
    });

    assert.equal(res.statusCode, 201);
    const json = JSON.parse(res.payload);
    assert.equal(json.success, true);
    assert.equal(json.item.companyName, "TestSponsorCorp AI Lab");

    await app.close();
  });

  await t.test("Sponsored ROI summaries calculation (getSponsoredRoiSummaries)", async () => {
    const summaries = await getSponsoredRoiSummaries();
    const myItem = summaries.find((s) => s.productId === testProdId);

    assert.ok(myItem);
    assert.equal(myItem?.sponsorName, "Cloudflare");
    assert.equal(myItem?.sponsorClicks, 2);
    assert.ok(typeof myItem?.ctr === "number");
    assert.ok(myItem?.viewCount >= 1);
  });
});
