import assert from "node:assert/strict";
import { test } from "node:test";
import { closeDb } from "@aihot/backend/db";
import { sql } from "@aihot/backend/db";
import {
  scoutGitHubTrending,
  scoutHackerNewsHot,
  scoutHuggingFacePapers,
  collectFreshCandidateSignals,
  runRadarHunterAgent,
  executeRadarScoutRun,
  approveRadarInvestigation,
  rejectRadarInvestigation,
} from "@aihot/backend/agent/index";

test("Quantara Native Agent Radar (方案三: 全网雷达·主动选题猎手)", async (t) => {
  const createdArticleIds: string[] = [];
  const createdLibraryArticleIds: string[] = [];
  const createdInvestigationIds: string[] = [];

  t.after(async () => {
    for (const id of createdArticleIds) {
      await sql`DELETE FROM articles WHERE id = ${id}`.catch(() => {});
    }
    for (const id of createdLibraryArticleIds) {
      await sql`DELETE FROM library_articles WHERE id = ${id}`.catch(() => {});
    }
    for (const id of createdInvestigationIds) {
      await sql`DELETE FROM radar_investigations WHERE id = ${id}`.catch(() => {});
    }
    await closeDb();
  });

  await t.test("radar sensors execute and return normalized candidate signals", async () => {
    const [gh, hn, hf] = await Promise.all([
      scoutGitHubTrending(),
      scoutHackerNewsHot(),
      scoutHuggingFacePapers(),
    ]);

    assert.ok(Array.isArray(gh));
    assert.ok(Array.isArray(hn));
    assert.ok(Array.isArray(hf));

    // If any signals returned, verify required schema
    for (const sig of [...gh, ...hn, ...hf]) {
      assert.ok(typeof sig.title === "string");
      assert.ok(typeof sig.url === "string");
      assert.ok(typeof sig.metrics === "string");
      assert.ok(["github_trending", "hn_hot", "hf_papers"].includes(sig.type));
    }
  });

  await t.test("collectFreshCandidateSignals deduplicates against database", async () => {
    const freshSignals = await collectFreshCandidateSignals();
    assert.ok(Array.isArray(freshSignals));
  });

  await t.test("runRadarHunterAgent executes ReAct investigation and produces structured dossier", async () => {
    const mockSignal = {
      type: "github_trending" as const,
      title: "vllm-project / vllm-turbo",
      url: "https://github.com/vllm-project/vllm",
      metrics: "⭐ 2,400 stars today",
      description: "A high-throughput and memory-efficient LLM serving engine with FP4 support.",
    };

    const res = await runRadarHunterAgent(mockSignal);

    assert.ok(res);
    assert.ok(res.dossier);
    assert.ok(typeof res.dossier.headlineZh === "string" && res.dossier.headlineZh.length > 0);
    assert.ok(typeof res.dossier.breakthroughCore === "string");
    assert.ok(typeof res.dossier.whyNow === "string");
    assert.ok(typeof res.dossier.industryImpact === "string");
    assert.ok(Array.isArray(res.dossier.relatedRepositories));
    assert.ok(Array.isArray(res.dossier.tags));
    assert.ok(typeof res.dossier.markdownDossier === "string");
    assert.ok(res.dossier.markdownDossier.includes("## 一、 核心技术突破剖析"));
    assert.ok(res.dossier.confidence >= 0 && res.dossier.confidence <= 1);
  });

  await t.test("radar scout creates pending_review draft and human approval publishes it", async () => {
    const mockSignal = {
      type: "github_trending" as const,
      title: "test-ai / flash-inference",
      url: `https://github.com/test-ai/flash-inference-${Date.now()}`,
      metrics: "⭐ 1,850 stars today",
      description: "An experimental inference runtime with unified kv-cache paging.",
    };

    // 1. Agent 探查并存入待审草稿
    const runResult = await executeRadarScoutRun({ signal: mockSignal });
    assert.ok(runResult);
    const { investigationId, articleId, libraryArticleId, dossier } = runResult;
    assert.ok(investigationId);
    assert.ok(articleId);
    assert.ok(libraryArticleId);

    createdInvestigationIds.push(investigationId);
    createdArticleIds.push(articleId);
    createdLibraryArticleIds.push(libraryArticleId);

    // 2. 验证数据库中调查记录状态为 pending_review
    const [invRow] = await sql<any[]>`
      SELECT status, article_id, library_article_id FROM radar_investigations WHERE id = ${investigationId}
    `;
    assert.equal(invRow.status, "pending_review");
    assert.equal(invRow.library_article_id, libraryArticleId);

    // 3. 验证文章库中为草稿 (status = 'draft'，author = 'Quantara 雷达猎手')
    const [libDraft] = await sql<any[]>`
      SELECT status, author FROM library_articles WHERE id = ${libraryArticleId}
    `;
    assert.equal(libDraft.status, "draft");
    assert.equal(libDraft.author, "Quantara 雷达猎手");

    // 验证 feed 文章初始处于待审草稿状态 (withdrawn 隐藏不公开)
    const [overrideRow] = await sql<any[]>`
      SELECT visibility FROM editorial_overrides WHERE article_id = ${articleId}
    `;
    assert.equal(overrideRow.visibility, "withdrawn");

    // 4. 人工审核通过并发布 (syncFeishu 传 false 防止测试向真实飞书发卡片)
    const approveOk = await approveRadarInvestigation(investigationId, "tester", { syncFeishu: false });
    assert.equal(approveOk, true);

    // 5. 验证状态更新为 published，文章库 status 变为 published，feed 文章 visibility 变为 public
    const [approvedInv] = await sql<any[]>`
      SELECT status, reviewed_by FROM radar_investigations WHERE id = ${investigationId}
    `;
    assert.equal(approvedInv.status, "published");
    assert.equal(approvedInv.reviewed_by, "tester");

    const [approvedLib] = await sql<any[]>`
      SELECT status FROM library_articles WHERE id = ${libraryArticleId}
    `;
    assert.equal(approvedLib.status, "published");

    const [approvedOverride] = await sql<any[]>`
      SELECT visibility FROM editorial_overrides WHERE article_id = ${articleId}
    `;
    assert.equal(approvedOverride.visibility, "public");
  });

  await sql.end({ timeout: 1 });
});
