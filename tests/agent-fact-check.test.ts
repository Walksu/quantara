import assert from "node:assert/strict";
import { test } from "node:test";
import { closeDb } from "@aihot/backend/db";
import {
  webSearchTool,
  webFetchTool,
  dbLookupTool,
  runFactCheckAgent,
} from "@aihot/backend/agent/index";

test("Quantara Native Agent Framework", async (t) => {
  t.after(async () => {
    await closeDb();
  });

  await t.test("webSearchTool has valid function calling schema and runs fallback search", async () => {
    assert.equal(webSearchTool.name, "web_search");
    assert.equal(webSearchTool.definition.type, "function");
    assert.ok(webSearchTool.definition.function.parameters);

    const result = (await webSearchTool.execute(
      { query: "DeepSeek AI model release", count: 2 },
      { taskId: "test-task", step: 1 }
    )) as any;

    assert.ok(result);
    // Should return either search results or a graceful fallback message
    assert.ok(Array.isArray(result.results) || result.message || result.error);
  });

  await t.test("webFetchTool validates URLs and prevents SSRF attacks", async () => {
    assert.equal(webFetchTool.name, "web_fetch");
    assert.equal(webFetchTool.definition.type, "function");

    // SSRF attempt on localhost
    const ssrfResult = (await webFetchTool.execute(
      { url: "http://127.0.0.1:3000/admin" },
      { taskId: "test-task", step: 1 }
    )) as any;
    assert.ok(ssrfResult.error?.includes("forbidden") || ssrfResult.error?.includes("local"));

    // Invalid URL scheme
    const invalidResult = (await webFetchTool.execute(
      { url: "file:///etc/passwd" },
      { taskId: "test-task", step: 1 }
    )) as any;
    assert.ok(invalidResult.error?.includes("Invalid URL"));
  });

  await t.test("dbLookupTool successfully queries PostgreSQL without error", async () => {
    assert.equal(dbLookupTool.name, "db_lookup");
    assert.equal(dbLookupTool.definition.type, "function");

    const result = (await dbLookupTool.execute(
      { keyword: "OpenAI", days: 30 },
      { taskId: "test-task", step: 1 }
    )) as any;

    assert.ok(typeof result.matchedCount === "number");
    assert.ok(Array.isArray(result.historicalArticles));
  });

  await t.test("runFactCheckAgent completes ReAct workflow and yields structured verdict", async () => {
    const testArticle = {
      articleId: `art_test_${Date.now()}`,
      title: "OpenAI 推迟发布 GPT-6.1 并加强内部对齐测试",
      bodySnippet: "多位知情人士透露，原定下月公布的新模型因安全评测未达预期暂停训练。",
      sourceName: "X 突发传闻",
    };

    const res = await runFactCheckAgent(testArticle);

    assert.ok(res);
    assert.ok(res.verdict);
    assert.ok(
      ["CONFIRMED", "PLAUSIBLE", "UNVERIFIED", "DEBUNKED"].includes(res.verdict.status)
    );
    assert.ok(typeof res.verdict.summary === "string");
    assert.ok(Array.isArray(res.verdict.evidenceSources));
    assert.ok(typeof res.verdict.confidence === "number");
    assert.ok(res.iterations >= 1);
    assert.ok(res.totalLatencyMs > 0);
  });
});
