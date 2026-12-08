import assert from "node:assert/strict";
import { test } from "node:test";
import { sql } from "@aihot/backend/db";
import { newArticleId } from "@aihot/backend/lib/ids";
import {
  deleteInterview,
  getAdminById,
  getApprovedById,
  insertInterview,
  listAdmin,
  listApproved,
  updateMeta,
  updateStatus,
} from "@aihot/backend/interviews/store";
import { buildApp } from "../apps/api/src/app.ts";

test("interviews module", async (t) => {
  const testSourceId = `test-yt-source-${Date.now()}`;
  const testVideoId = `vid-${Date.now()}`;
  const testInterviewId = newArticleId();

  // Create a dummy source
  await sql`
    INSERT INTO sources (id, name, kind, config, enabled)
    VALUES (${testSourceId}, 'Test YouTube Channel', 'youtube_channel', '{"channelId": "UC123"}', true)`;

  t.after(async () => {
    await sql`DELETE FROM interviews WHERE source_id = ${testSourceId}`;
    await sql`DELETE FROM sources WHERE id = ${testSourceId}`;
  });

  await t.test("insert and retrieve interview", async () => {
    const inserted = await insertInterview({
      id: testInterviewId,
      sourceId: testSourceId,
      videoId: testVideoId,
      title: "Test Interview: Future of Computing",
      channelName: "Test YouTube Channel",
      interviewee: "Alan Turing",
      intervieweeTitle: "Computer Pioneer",
      topic: "Computing & AI",
      description: "An exclusive conversation with Alan Turing.",
      thumbnailUrl: "https://i.ytimg.com/vi/test/hqdefault.jpg",
      publishedAt: new Date("2026-09-01T12:00:00Z"),
      status: "approved",
      modelConfidence: "high",
    });

    assert.equal(inserted, true);

    // Retrieve approved list
    const list = await listApproved(1, 10);
    const found = list.items.find((i) => i.id === testInterviewId);
    assert.ok(found);
    assert.equal(found?.interviewee, "Alan Turing");
    assert.equal(found?.videoId, testVideoId);

    // Retrieve detail
    const detail = await getApprovedById(testInterviewId);
    assert.ok(detail);
    assert.equal(detail?.description, "An exclusive conversation with Alan Turing.");
  });

  await t.test("admin list and update", async () => {
    const adminRows = await listAdmin();
    const row = adminRows.find((r) => r.id === testInterviewId);
    assert.ok(row);
    assert.equal(row?.modelConfidence, "high");

    const adminDetail = await getAdminById(testInterviewId);
    assert.ok(adminDetail);

    // Update meta
    const updated = await updateMeta(testInterviewId, {
      interviewee: "Dr. Alan Turing",
      topic: "Artificial Intelligence",
    });
    assert.equal(updated, true);

    const reloaded = await getAdminById(testInterviewId);
    assert.equal(reloaded?.interviewee, "Dr. Alan Turing");
    assert.equal(reloaded?.topic, "Artificial Intelligence");

    // Update status to pending
    await updateStatus(testInterviewId, "pending");
    const pendingList = await listApproved(1, 10);
    assert.equal(pendingList.items.some((i) => i.id === testInterviewId), false);

    // Update status back to approved
    await updateStatus(testInterviewId, "approved");
    const approvedAgain = await listApproved(1, 10);
    assert.equal(approvedAgain.items.some((i) => i.id === testInterviewId), true);
  });

  await t.test("API site endpoints", async () => {
    const app = await buildApp();
    try {
      const resList = await app.inject({
        method: "GET",
        url: "/api/site/interviews",
      });
      assert.equal(resList.statusCode, 200);
      const data = resList.json();
      assert.ok(Array.isArray(data.items));

      const resDetail = await app.inject({
        method: "GET",
        url: `/api/site/interviews/${testInterviewId}`,
      });
      assert.equal(resDetail.statusCode, 200);
      const item = resDetail.json();
      assert.equal(item.id, testInterviewId);
      assert.equal(item.interviewee, "Dr. Alan Turing");
    } finally {
      await app.close();
    }
  });

  await t.test("delete interview", async () => {
    const deleted = await deleteInterview(testInterviewId);
    assert.equal(deleted, true);

    const check = await getApprovedById(testInterviewId);
    assert.equal(check, null);
  });
});
