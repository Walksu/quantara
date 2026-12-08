import assert from "node:assert/strict";
import { test } from "node:test";
import { closeDb, sql } from "@aihot/backend/db";
import {
  evaluateBayesianConflict,
  SOURCE_TIER_WEIGHTS,
} from "@aihot/backend/agent/kernel/bayesian-conflict";
import {
  submitProbeTicket,
  listProbesByArticle,
  getProbeById,
  resolveProbeTicket,
} from "@aihot/backend/library/probes";
import { runProbeInvestigatorAgent } from "@aihot/backend/agent/probe/investigator";
import { readPublished } from "@aihot/backend/library/store";

test("Demand-Driven Probes & Bayesian Conflict Network (倒置需求探针与贝叶斯信源冲突网络)", async (t) => {
  const createdArticleIds: string[] = [];

  t.after(async () => {
    for (const id of createdArticleIds) {
      await sql`DELETE FROM article_probe_tickets WHERE library_article_id = ${id}`.catch(() => {});
      await sql`DELETE FROM library_articles WHERE id = ${id}`.catch(() => {});
    }
    await closeDb();
  });

  await t.test("Bayesian Conflict Engine correctly computes odds ratio, CI, and epistemic verdicts", () => {
    // 1. 验证信源权重分级
    assert.equal(SOURCE_TIER_WEIGHTS.peer_reviewed_paper, 0.95);
    assert.equal(SOURCE_TIER_WEIGHTS.reproducible_code, 0.85);
    assert.equal(SOURCE_TIER_WEIGHTS.community_review, 0.45);
    assert.equal(SOURCE_TIER_WEIGHTS.official_pr, 0.20);
    assert.equal(SOURCE_TIER_WEIGHTS.unverified_rumor, 0.10);

    // 2. 空证据时，后验概率等于先验概率
    const emptyResult = evaluateBayesianConflict(0.5, []);
    assert.equal(emptyResult.posteriorProbability, 0.5);
    assert.equal(emptyResult.verdict, "inconclusive");

    // 3. 强支持证据 (同行评审论文 + 可复现代码)
    const strongSupport = evaluateBayesianConflict(0.5, [
      {
        sourceTitle: "ArXiv 顶会同行评审论文实测",
        sourceUrl: "https://arxiv.org/abs/2309.00000",
        sourceTier: "peer_reviewed_paper",
        direction: "support",
        summary: "经过 100+ 节点集群基准压测，通信重叠带来 3.1x 加速比。",
        relevanceScore: 0.9,
      },
      {
        sourceTitle: "开源独立复现仓库 benchmark 脚本",
        sourceUrl: "https://github.com/repro/bench",
        sourceTier: "reproducible_code",
        direction: "support",
        summary: "在 8x H100 环境下无偏差复现实验结果。",
        relevanceScore: 0.85,
      },
    ]);
    assert.ok(strongSupport.posteriorProbability > 0.72);
    assert.equal(strongSupport.verdict, "corroborated");
    assert.ok(strongSupport.epistemicReportZh.includes("已获独立实证"));

    // 4. 证据冲突时标定生效边界 (支持 vs 反对)
    const conflictBoundary = evaluateBayesianConflict(0.5, [
      {
        sourceTitle: "社区基准评测报告",
        sourceUrl: "https://huggingface.co/blog/eval",
        sourceTier: "community_review",
        direction: "support",
        summary: "在小批次短序列下吞吐收益达到 2.8x。",
        relevanceScore: 0.85,
      },
      {
        sourceTitle: "独立开源压测报告",
        sourceUrl: "https://github.com/org/bench/issues/42",
        sourceTier: "reproducible_code",
        direction: "oppose",
        summary: "高并发 Batch Size >= 32 且上下文大于 16k 时，锁竞争导致严重吞吐衰减。",
        relevanceScore: 0.85,
      },
    ]);
    assert.equal(conflictBoundary.verdict, "boundary_clarified");
    assert.ok(conflictBoundary.epistemicReportZh.includes("特定边界下成立"));
    assert.ok(conflictBoundary.confidenceInterval[0] <= conflictBoundary.confidenceInterval[1]);
  });

  await t.test("Probe Ticket CRUD and state transitions", async () => {
    // 准备一篇测试研报
    const articleId = `art_probe_test_${Date.now()}`;
    const slug = `slug-probe-test-${Date.now()}`;
    createdArticleIds.push(articleId);

    await sql`
      INSERT INTO library_articles (
        id, slug, kind, status, title, summary, markdown, html, content_sha, created_by,
        published_at, created_at, updated_at
      ) VALUES (
        ${articleId}, ${slug}, 'markdown', 'published',
        '测试大模型长上下文通信研报', '技术摘要', '# 正文', '<p>正文</p>', 'mock_sha_1', 'system_test',
        now(), now(), now()
      )
    `;

    // 1. 读者提交质疑工单
    const ticket = await submitProbeTicket(articleId, {
      highlightedText: "采用全双工通信时吞吐提升3x且显存开销趋近于0",
      question: "在跨节点极端批处理高并发下，通信调度锁是否会导致严重时延回退？",
      guestEmail: "researcher@example.com",
    });

    assert.ok(ticket.id.startsWith("prb_"));
    assert.equal(ticket.articleId, articleId);
    assert.equal(ticket.status, "pending");
    assert.equal(ticket.highlightedText, "采用全双工通信时吞吐提升3x且显存开销趋近于0");
    assert.equal(ticket.question, "在跨节点极端批处理高并发下，通信调度锁是否会导致严重时延回退？");

    // 2. 状态机推进：更新为 investigating
    const investigatingTicket = await resolveProbeTicket(ticket.id, {
      status: "investigating",
    });
    assert.ok(investigatingTicket);
    assert.equal(investigatingTicket.status, "investigating");

    // 3. 回写裁决与延伸附录
    const resolvedTicket = await resolveProbeTicket(ticket.id, {
      status: "answered",
      verdict: "boundary_clarified",
      confidenceScore: 0.65,
      resolutionAppendixZh: "【特工复核附录】经开源复现比对，全双工提升仅在单节点有效，跨机多卡时锁等待增加约 23%。",
      evidenceSources: [
        {
          title: "GitHub Issue 42 复现测试",
          url: "https://github.com/test/issue/42",
          sourceTier: "reproducible_code",
        },
      ],
    });

    assert.ok(resolvedTicket);
    assert.equal(resolvedTicket.status, "answered");
    assert.equal(resolvedTicket.agentVerdict, "boundary_clarified");
    assert.equal(resolvedTicket.confidenceScore, 0.65);
    assert.ok(resolvedTicket.evidenceSources && resolvedTicket.evidenceSources.length === 1);

    // 4. 按文章查询附录列表
    const answeredList = await listProbesByArticle(articleId, "answered");
    assert.equal(answeredList.length, 1);
    assert.equal(answeredList[0].id, ticket.id);
  });

  await t.test("Probe Investigator Agent autonomously investigates and resolves ticket", async () => {
    const articleId = `art_agent_probe_${Date.now()}`;
    const slug = `slug-agent-probe-${Date.now()}`;
    createdArticleIds.push(articleId);

    await sql`
      INSERT INTO library_articles (
        id, slug, kind, status, title, summary, markdown, html, content_sha, created_by,
        published_at, created_at, updated_at
      ) VALUES (
        ${articleId}, ${slug}, 'markdown', 'published',
        'FlashAttention-3 架构深度拆解', '深入解析流水线并行与硬件特性', '# 正文', '<p>正文</p>', 'mock_sha_2', 'system_test',
        now(), now(), now()
      )
    `;

    // 读者提交
    const ticket = await submitProbeTicket(articleId, {
      highlightedText: "FP8 精度下保持数值稳定且无精度损失",
      question: "在大规模 MoE 稀疏激活模型训练中，是否会出现激活值溢出？",
    });

    // 唤醒探针特工
    const result = await runProbeInvestigatorAgent(ticket.id);
    assert.equal(result.success, true);
    assert.equal(result.ticket.status, "answered");
    assert.ok(result.ticket.agentVerdict !== null);
    assert.ok(result.ticket.confidenceScore !== null);
    assert.ok(result.ticket.resolutionAppendixZh && result.ticket.resolutionAppendixZh.length > 20);

    // 验证 readPublished 已将该工单聚合进文章对象
    const article = await readPublished(slug);
    assert.ok(article);
    assert.ok(article.probeTickets && article.probeTickets.length >= 1);
    const targetProbe = article.probeTickets.find((p) => p.id === ticket.id);
    assert.ok(targetProbe);
    assert.equal(targetProbe.status, "answered");
    assert.ok(targetProbe.resolutionAppendixZh);
  });
});
