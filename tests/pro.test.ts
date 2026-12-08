import assert from "node:assert/strict";
import { test } from "node:test";
import { sql } from "@aihot/backend/db";
import {
  createIssue,
  createSubscription,
  deleteIssue,
  getAdminIssueById,
  getNextIssueNo,
  getPublicIssueById,
  listAdminIssues,
  listPublicIssues,
  listSubscriptions,
  publishIssue,
  updateIssue,
  updateSubscriptionStatus,
} from "@aihot/backend/pro/store";
import { buildFeishuCard } from "@aihot/backend/pro/feishu-card";
import { buildApp } from "../apps/api/src/app.ts";

test("PRO newsletter module", async (t) => {
  const testIssueId = `test-issue-${Date.now()}`;
  const testIssueNo = 99999;
  const testWebhookUrl = `https://open.feishu.cn/open-apis/bot/v2/hook/test-${Date.now()}`;

  t.after(async () => {
    await sql`DELETE FROM pro_deliveries WHERE issue_id = ${testIssueId}`;
    await sql`DELETE FROM pro_issues WHERE id = ${testIssueId} OR issue_no = ${testIssueNo}`;
    await sql`DELETE FROM pro_subscriptions WHERE webhook_url = ${testWebhookUrl}`;
    await sql.end({ timeout: 2 });
  });

  await t.test("create, retrieve, and update issue", async () => {
    const created = await createIssue({
      id: testIssueId,
      issueNo: testIssueNo,
      title: "测试内参：大模型上下文革命",
      summary: "本期测试导读：模型上下文技术的演进趋势",
      contentMarkdown: "## 本期导读\n\n测试内容\n\n### 关键动态\n\n* 动态一",
      status: "draft",
    });

    assert.equal(created.id, testIssueId);
    assert.equal(created.issueNo, testIssueNo);
    assert.equal(created.status, "draft");
    assert.ok(created.readingMinutes >= 1);

    // Draft should NOT appear in public list
    const publicList = await listPublicIssues(1, 20);
    assert.ok(!publicList.items.some((i) => i.id === testIssueId));

    // Admin should see it
    const adminDetail = await getAdminIssueById(testIssueId);
    assert.ok(adminDetail);
    assert.equal(adminDetail?.title, "测试内参：大模型上下文革命");

    // Update issue
    const updated = await updateIssue(testIssueId, {
      title: "更新后的标题：大模型演进",
      summary: "更新后的导读",
    });
    assert.ok(updated);
    assert.equal(updated?.title, "更新后的标题：大模型演进");

    // Publish issue
    const published = await publishIssue(testIssueId);
    assert.ok(published);
    assert.equal(published?.status, "published");
    assert.ok(published?.publishedAt);

    // Published should now appear in public list
    const publicListAfter = await listPublicIssues(1, 20);
    assert.ok(publicListAfter.items.some((i) => i.id === testIssueId));

    // Detail should render html
    const publicDetail = await getPublicIssueById(testIssueId);
    assert.ok(publicDetail);
    assert.ok(publicDetail?.html && publicDetail.html.includes("<h2>本期导读</h2>"));
  });

  await t.test("feishu card builder", async () => {
    const card = buildFeishuCard({
      issueNo: 1,
      title: "技术趋势周刊",
      summary: "周刊导读摘要",
      bullets: ["突破一", "突破二"],
      issueId: "issue-1",
    }) as any;

    assert.equal(card.header.template, "blue");
    assert.ok(card.header.title.content.includes("技术趋势周刊"));
    assert.ok(Array.isArray(card.elements));
    assert.ok(card.elements.length >= 3);

    // Buttons
    const actionElement = card.elements.find((e: any) => e.tag === "action");
    assert.ok(actionElement);
    assert.equal(actionElement.actions[0].type, "primary");
    assert.ok(actionElement.actions[0].url.includes("/pro/issue-1"));
  });

  await t.test("subscription management", async () => {
    const sub = await createSubscription(testWebhookUrl, "测试技术群");
    assert.ok(sub);
    assert.equal(sub.name, "测试技术群");
    assert.equal(sub.status, "active");

    const subs = await listSubscriptions();
    assert.ok(subs.some((s) => s.webhookUrl === testWebhookUrl));

    // Update status to failed
    await updateSubscriptionStatus(sub.id, "failed", "HTTP 500");
    const updatedSubs = await listSubscriptions();
    const found = updatedSubs.find((s) => s.id === sub.id);
    assert.equal(found?.status, "failed");
    assert.equal(found?.failCount, 1);
  });

  await t.test("API endpoints", async () => {
    const app = await buildApp();

    // 1. Public list
    const resList = await app.inject({
      method: "GET",
      url: "/api/site/pro/issues",
    });
    assert.equal(resList.statusCode, 200);
    const jsonList = resList.json();
    assert.ok(Array.isArray(jsonList.items));

    // 2. Public detail
    const resDetail = await app.inject({
      method: "GET",
      url: `/api/site/pro/issues/${testIssueId}`,
    });
    assert.equal(resDetail.statusCode, 200);
    const jsonDetail = resDetail.json();
    assert.equal(jsonDetail.id, testIssueId);

    // 3. Public subscribe
    const resSub = await app.inject({
      method: "POST",
      url: "/api/site/pro/subscribe",
      payload: {
        webhookUrl: `https://open.feishu.cn/open-apis/bot/v2/hook/api-test-${Date.now()}`,
        name: "API 读者群",
      },
    });
    assert.equal(resSub.statusCode, 200);
    assert.equal(resSub.json().ok, true);

    await app.close();
  });
});
