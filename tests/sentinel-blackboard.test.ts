import assert from "node:assert/strict";
import { test } from "node:test";
import { closeDb, sql } from "@aihot/backend/db";
import {
  createCognitiveBlackboard,
  applyBlackboardPatch,
  renderBlackboardPrompt,
  parseGitHubRepo,
} from "@aihot/backend/agent/index";
import {
  recordTimelineEvent,
  listTimelineEvents,
  updateArticleHealth,
  readPublished,
} from "@aihot/backend/library/store";

test("Living Dossier Sentinel & Cognitive Blackboard (活体研报守护者与强类型黑板)", async (t) => {
  const createdArticleIds: string[] = [];

  t.after(async () => {
    for (const id of createdArticleIds) {
      await sql`DELETE FROM library_articles WHERE id = ${id}`.catch(() => {});
    }
    await closeDb();
  });

  await t.test("Cognitive Blackboard creates, patches immutably and increments version", () => {
    const bb0 = createCognitiveBlackboard("vLLM 推理吞吐与 PagedAttention 评测");
    assert.equal(bb0.version, 1);
    assert.equal(bb0.topic, "vLLM 推理吞吐与 PagedAttention 评测");
    assert.deepEqual(bb0.claims, {});
    assert.deepEqual(bb0.contradictions, []);
    assert.deepEqual(bb0.epistemicGaps, []);

    // 1. 打补丁：新增核心技术主张与寄存器
    const bb1 = applyBlackboardPatch(bb0, {
      upsertClaims: [
        {
          id: "claim_paged_attn",
          claim: "PagedAttention 将显存浪费从 60%-80% 降至 4% 以下",
          confidence: 0.95,
          evidenceSources: ["https://arxiv.org/abs/2309.06180"],
          status: "verified",
          lastUpdated: new Date().toISOString(),
        },
      ],
      setRegisters: {
        throughput_tokens_sec: 1420,
        cuda_target: "12.4",
      },
      addEpistemicGaps: [
        {
          id: "gap_spec_decode",
          question: "在新一代推测解码下吞吐提升幅度能否维持 30%+",
          priority: "high",
          relatedTopic: "Speculative Decoding",
        },
      ],
    });

    assert.equal(bb1.version, 2);
    assert.equal(bb0.version, 1); // 保证原黑板不可变
    assert.ok(bb1.claims["claim_paged_attn"]);
    assert.equal(bb1.quantifiedRegisters.throughput_tokens_sec, 1420);
    assert.equal(bb1.epistemicGaps.length, 1);

    // 2. 打补丁：引入技术冲突并消解知识盲区
    const bb2 = applyBlackboardPatch(bb1, {
      addContradictions: [
        {
          id: "contra_vram_spike",
          claimAId: "claim_paged_attn",
          claimBId: "claim_spec_decode_mem",
          description: "推测解码小模型常驻导致 4k+ 上下文时 KV 显存争抢",
          severity: "moderate",
        },
      ],
      resolveEpistemicGapIds: ["gap_spec_decode"],
    });

    assert.equal(bb2.version, 3);
    assert.equal(bb2.contradictions.length, 1);
    assert.equal(bb2.epistemicGaps.length, 0);

    // 3. 渲染 Prompt 文本
    const rendered = renderBlackboardPrompt(bb2);
    assert.ok(rendered.includes("认知黑板状态"));
    assert.ok(rendered.includes("PagedAttention"));
    assert.ok(rendered.includes("throughput_tokens_sec"));
    assert.ok(rendered.includes("推测解码小模型常驻"));
  });

  await t.test("GitHub repository parser handles various formats correctly", () => {
    const full = parseGitHubRepo("https://github.com/vllm-project/vllm");
    assert.deepEqual(full, { owner: "vllm-project", repo: "vllm" });

    const withGit = parseGitHubRepo("https://github.com/vllm-project/vllm.git");
    assert.deepEqual(withGit, { owner: "vllm-project", repo: "vllm" });

    const shorthand = parseGitHubRepo("sgl-project/sglang");
    assert.deepEqual(shorthand, { owner: "sgl-project", repo: "sglang" });

    const invalid = parseGitHubRepo("not-a-repo");
    assert.equal(invalid, null);
  });

  await t.test("Database living dossier attributes, events and published retrieval", async () => {
    const testArticleId = `test_art_${Date.now()}`;
    const testSlug = `test-sentinel-${Date.now()}`;
    createdArticleIds.push(testArticleId);

    // 创建测试研报
    await sql`
      INSERT INTO library_articles (
        id, slug, kind, status, title, summary, author, markdown, html, outline,
        published_at, content_sha, created_by, health_status, sentinel_repo_url
      ) VALUES (
        ${testArticleId}, ${testSlug}, 'markdown', 'published',
        'vLLM 生产级推理架构解密与实测', '深度拆解 vLLM 调度与显存分配机制', 'Quantara 研究院',
        '# 正文', '<p>正文</p>', '[]'::jsonb,
        now(), 'dummy_sha', 'test_runner', 'active', 'https://github.com/vllm-project/vllm'
      )
    `;

    // 1. 录入时间轴事件
    const event1 = await recordTimelineEvent({
      articleId: testArticleId,
      eventType: "release",
      title: "v0.7.0 正式发布",
      summaryZh: "合入 V1 架构核心重构，解耦调度流水线，提升 25% 批处理并发度。",
      sourceUrl: "https://github.com/vllm-project/vllm/releases/tag/v0.7.0",
      metadata: { tagName: "v0.7.0" },
    });

    assert.ok(event1.id.startsWith("dte_"));
    assert.equal(event1.articleId, testArticleId);
    assert.equal(event1.eventType, "release");

    // 2. 录入第二个争议事件并更新健康度为 caveat
    const event2 = await recordTimelineEvent({
      articleId: testArticleId,
      eventType: "caveat",
      title: "CUDA 12.8 驱动兼容性回退",
      summaryZh: "官方确认在部分 Blackwell 架构存在内核崩溃 Bug，建议锁定 12.4。",
      sourceUrl: "https://github.com/vllm-project/vllm/issues/9999",
    });

    await updateArticleHealth(testArticleId, "caveat");

    // 3. 校验时间轴事件列表
    const timeline = await listTimelineEvents(testArticleId);
    assert.equal(timeline.length, 2);
    assert.equal(timeline[0].id, event2.id); // 倒序
    assert.equal(timeline[1].id, event1.id);

    // 4. 通过 readPublished 检索，验证聚合完整性
    const published = await readPublished(testSlug);
    assert.ok(published);
    assert.equal(published.healthStatus, "caveat");
    assert.equal(published.sentinelRepoUrl, "https://github.com/vllm-project/vllm");
    assert.equal(published.timelineEvents?.length, 2);
    assert.equal(published.timelineEvents?.[0].title, "CUDA 12.8 驱动兼容性回退");
  });
});
