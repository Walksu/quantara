import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanSpokenText, getArticleAudioPath, loadDailyBriefPlaylist } from "@aihot/backend/audio/tts";
import { buildApp } from "../apps/api/src/app.ts";
import { closeDb } from "@aihot/backend/db";

test("audio system tests", async (t) => {
  const app = await buildApp();

  t.after(async () => {
    await app.close();
    await closeDb();
  });

  await t.test("cleanSpokenText sanitizes markdown, code blocks and formats speech", () => {
    const raw = {
      title: "测试文章标题",
      summary: "这是带有 **加粗** 和 [链接](https://example.com) 的摘要，包含 15.5% 增长。",
      reason: "推荐理由说明",
      bodyText: "```typescript\nconst x = 1;\n```\n正文详细内容",
    };

    const text = cleanSpokenText(raw);
    assert.match(text, /欢迎收听量子基态今日精选。以下是关于《测试文章标题》的科技内参报道。/);
    assert.match(text, /百分之15.5/);
    assert.doesNotMatch(text, /https:\/\/example.com/);
    assert.doesNotMatch(text, /\*\*/);
    assert.match(text, /以上是本期资讯播报，感谢您的收听。/);
  });

  await t.test("getArticleAudioPath returns standard path", () => {
    const p = getArticleAudioPath("test12345");
    assert.match(p, /test12345\.mp3$/);
  });

  await t.test("daily brief playlist returns structured items", async () => {
    const res = await loadDailyBriefPlaylist(5);
    assert.ok(res.date);
    assert.ok(Array.isArray(res.items));
    assert.ok(typeof res.totalDurationSeconds === "number");
  });

  await t.test("API daily brief route returns 200 without auth", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/site/audio/daily-brief",
    });
    assert.equal(res.statusCode, 200);
    const body = res.json();
    assert.ok(Array.isArray(body.items));
  });
});
