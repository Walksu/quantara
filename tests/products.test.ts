import assert from "node:assert/strict";
import { test } from "node:test";
import { sql } from "@aihot/backend/db";
import {
  createProduct,
  deleteProduct,
  getAdminProduct,
  getPublicProduct,
  listAdminProducts,
  listPublicProducts,
  parseVideoUrl,
  toggleFeatured,
  updateProduct,
} from "@aihot/backend/products/index";
import { buildApp } from "../apps/api/src/app.ts";

test("Industry products module", async (t) => {
  const testId = `test-prod-${Date.now()}`;
  const testSlug = `test-slug-${Date.now()}`;

  t.after(async () => {
    await sql`DELETE FROM product_insights WHERE id = ${testId} OR slug = ${testSlug}`;
    await sql.end({ timeout: 2 });
  });

  await t.test("parseVideoUrl parses Bilibili, YouTube and raw embeds", () => {
    const bili = parseVideoUrl("https://www.bilibili.com/video/BV17x411c7Xp");
    assert.ok(bili);
    assert.equal(bili?.platform, "bilibili");
    assert.equal(bili?.videoId, "BV17x411c7Xp");
    assert.ok(bili?.embedUrl.includes("BV17x411c7Xp"));

    const yt = parseVideoUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
    assert.ok(yt);
    assert.equal(yt?.platform, "youtube");
    assert.equal(yt?.videoId, "dQw4w9WgXcQ");
    assert.ok(yt?.embedUrl.includes("dQw4w9WgXcQ"));

    const raw = parseVideoUrl("https://player.vimeo.com/video/123456");
    assert.ok(raw);
    assert.equal(raw?.platform, "other");
  });

  await t.test("create, retrieve, and update product insight", async () => {
    // 1. Create draft original article
    const created = await createProduct({
      id: testId,
      slug: testSlug,
      title: "测试产品：Cursor 深度架构剖析",
      sourceType: "original",
      mediaType: "article",
      author: "站长",
      summary: "深入拆解 Cursor 背后的人机协同范式与上下文路由设计",
      curatorComment: "强烈推荐每一位 Agent 开发者仔细研读",
      contentMarkdown: "## 核心架构\n\nCursor 的核心优势在于...",
      productTags: ["Cursor", "AI编程"],
      category: "编程助手",
      status: "draft",
    });

    assert.equal(created.id, testId);
    assert.equal(created.slug, testSlug);
    assert.equal(created.sourceType, "original");
    assert.equal(created.mediaType, "article");
    assert.equal(created.status, "draft");
    assert.deepEqual(created.productTags, ["Cursor", "AI编程"]);

    // Draft should NOT be in public list
    const publicBefore = await listPublicProducts();
    assert.ok(!publicBefore.items.some((i) => i.id === testId));

    // Admin should see it
    const adminDetail = await getAdminProduct(testId);
    assert.ok(adminDetail);
    assert.equal(adminDetail?.title, "测试产品：Cursor 深度架构剖析");

    // 2. Publish and update
    const updated = await updateProduct(testId, {
      title: "更新后的标题：Cursor 深度架构剖析 v2",
      status: "published",
      isFeatured: true,
      featuredOrder: 10,
    });

    assert.ok(updated);
    assert.equal(updated?.title, "更新后的标题：Cursor 深度架构剖析 v2");
    assert.equal(updated?.status, "published");
    assert.equal(updated?.isFeatured, true);

    // Now it should appear in public list
    const publicAfter = await listPublicProducts({ tag: "Cursor" });
    assert.ok(publicAfter.items.some((i) => i.id === testId));

    // Detail by slug
    const detailBySlug = await getPublicProduct(testSlug);
    assert.ok(detailBySlug);
    assert.equal(detailBySlug?.id, testId);
    assert.ok(detailBySlug?.viewCount >= 1);
  });

  await t.test("API endpoints for products", async () => {
    const app = await buildApp();
    t.after(() => app.close());

    // Public list API
    const listRes = await app.inject({
      method: "GET",
      url: "/api/site/products",
    });
    assert.equal(listRes.statusCode, 200);
    const listJson = listRes.json();
    assert.ok(Array.isArray(listJson.items));
    assert.ok(listJson.items.some((i: any) => i.id === testId));

    // Public detail API
    const detailRes = await app.inject({
      method: "GET",
      url: `/api/site/products/${testSlug}`,
    });
    assert.equal(detailRes.statusCode, 200);
    const detailJson = detailRes.json();
    assert.equal(detailJson.id, testId);
    assert.equal(detailJson.title, "更新后的标题：Cursor 深度架构剖析 v2");

    // Reaction API
    const reactRes = await app.inject({
      method: "POST",
      url: `/api/site/products/${testId}/react`,
    });
    assert.equal(reactRes.statusCode, 200);
    const reactJson = reactRes.json();
    assert.equal(reactJson.success, true);
    assert.ok(reactJson.inspiringCount >= 1);

    // Product Poster endpoint
    const posterRes = await app.inject({
      method: "GET",
      url: `/og/products/${testId}.png`,
    });
    assert.equal(posterRes.statusCode, 200);
    assert.equal(posterRes.headers["content-type"], "image/png");
    assert.ok(posterRes.rawPayload.length > 1000);

    // Toggle featured via store
    const toggled = await toggleFeatured(testId);
    assert.ok(toggled);
    assert.equal(toggled?.isFeatured, false); // was true, now false
  });

  await t.test("Smart Clip URL parsing", async () => {
    const { clipProductUrl } = await import("@aihot/backend/products/clip");

    // YouTube clip
    const ytClip = await clipProductUrl("https://www.youtube.com/watch?v=zjkBMFhNj_g");
    assert.equal(ytClip.mediaType, "video");
    assert.equal(ytClip.videoPlatform, "youtube");
    assert.equal(ytClip.videoId, "zjkBMFhNj_g");
    assert.ok(ytClip.videoEmbedUrl?.includes("zjkBMFhNj_g"));
    assert.ok(ytClip.coverUrl?.includes("zjkBMFhNj_g"));

    // Bilibili clip
    const biliClip = await clipProductUrl("https://www.bilibili.com/video/BV1xx411c7Xp");
    assert.equal(biliClip.mediaType, "video");
    assert.equal(biliClip.videoPlatform, "bilibili");
    assert.equal(biliClip.videoId, "BV1xx411c7Xp");
    assert.ok(biliClip.videoEmbedUrl?.includes("BV1xx411c7Xp"));
  });

  await t.test("Cross-module mesh queries and related endpoints", async () => {
    const {
      getRelatedProducts,
      getRelatedNewsForProduct,
      getRelatedInterviewsForProduct,
    } = await import("@aihot/backend/products/index");
    const { buildFeishuCard } = await import("@aihot/backend/pro/feishu-card");

    // 1. Store queries
    const relatedByTags = await getRelatedProducts({ tags: ["Cursor", "AI编程"], limit: 2 });
    assert.ok(Array.isArray(relatedByTags));

    const relatedNews = await getRelatedNewsForProduct({ tags: ["AI", "Cursor"], limit: 3 });
    assert.ok(Array.isArray(relatedNews));

    const relatedInterviews = await getRelatedInterviewsForProduct({ author: "Andrej Karpathy", limit: 2 });
    assert.ok(Array.isArray(relatedInterviews));

    // 2. Fastify API route testing
    const app = await buildApp();
    t.after(() => app.close());

    // GET /api/site/products/related
    const relatedApiRes = await app.inject({
      method: "GET",
      url: "/api/site/products/related?tags=Cursor,AI&limit=2",
    });
    assert.equal(relatedApiRes.statusCode, 200);
    const relatedApiJson = relatedApiRes.json();
    assert.ok(Array.isArray(relatedApiJson.items));

    // GET /api/site/products/:id/related-news
    const newsApiRes = await app.inject({
      method: "GET",
      url: `/api/site/products/${testId}/related-news`,
    });
    assert.equal(newsApiRes.statusCode, 200);
    const newsApiJson = newsApiRes.json();
    assert.ok(Array.isArray(newsApiJson.items));

    // GET /api/site/products/:id/related-interviews
    const ivApiRes = await app.inject({
      method: "GET",
      url: `/api/site/products/${testId}/related-interviews`,
    });
    assert.equal(ivApiRes.statusCode, 200);
    const ivApiJson = ivApiRes.json();
    assert.ok(Array.isArray(ivApiJson.items));

    // 3. Feishu Card with featured product
    const card = buildFeishuCard({
      issueNo: 99,
      title: "测试周报",
      summary: "测试摘要",
      issueId: "issue-99",
      featuredProduct: {
        id: testId,
        slug: testSlug,
        title: "Cursor Agent 架构全景拆解",
        author: "主理人",
        mediaType: "article",
        readingMinutes: 18,
        curatorComment: "为什么影子工作区至关重要？",
      },
    });

    assert.ok(card.elements);
    const cardStr = JSON.stringify(card);
    assert.ok(cardStr.includes("量子基态主理人专栏 · 本期精选"));
    assert.ok(cardStr.includes("Cursor Agent 架构全景拆解"));
    assert.ok(cardStr.includes("专栏拆解直达"));
  });
});
