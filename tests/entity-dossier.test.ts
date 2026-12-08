import test from "node:test";
import assert from "node:assert/strict";
import { ENTITIES } from "@aihot/industry/taxonomy";
import { extractPrimarySourcesLocally } from "../packages/backend/src/publication/primary-sources.ts";
import type { EntityTimelineEvent, EntityEventType } from "@aihot/contracts/entity-dossier";

test("Entity Taxonomy covers all frontier AI entities", () => {
  const requiredEntities = ["openai", "anthropic", "deepseek", "nvidia", "google", "meta"];
  for (const id of requiredEntities) {
    const entity = ENTITIES[id];
    assert.ok(entity, `Entity ${id} must exist in taxonomy`);
    assert.ok(entity.name.length > 0, `Entity ${id} must have a non-empty name`);
    assert.ok(Array.isArray(entity.aliases) && entity.aliases.length > 0, `Entity ${id} must have aliases`);
  }
});

test("extractPrimarySourcesLocally extracts arXiv papers and GitHub repos accurately", () => {
  const articleId = "test-art-001";
  const title = "DeepSeek-V3 架构解析与开源代码实现";
  const bodyText = `
    深度求索 (DeepSeek) 正式发布 DeepSeek-V3 架构。
    论文预印本详见 arXiv:2412.19437，官方开源代码仓库托管在 https://github.com/deepseek-ai/DeepSeek-V3。
    采用 Multi-head Latent Attention (MLA) 与无辅助损失负载均衡策略。
  `;

  const trace = extractPrimarySourcesLocally(articleId, title, bodyText);
  assert.ok(trace, "Primary source trace should be extracted");
  assert.equal(trace.archetype, "paper");
  assert.ok(trace.confidenceScore && trace.confidenceScore >= 90);
  assert.ok(trace.links.some((l) => l.type === "paper_page" && l.url.includes("2412.19437")));
  assert.ok(trace.links.some((l) => l.type === "code_repo" && l.url.includes("deepseek-ai/DeepSeek-V3")));
  assert.ok(trace.entities.some((e) => e.name === "DeepSeek"));
});

test("extractPrimarySourcesLocally extracts official blogs from frontier labs", () => {
  const articleId = "test-art-002";
  const title = "OpenAI 宣布推出全新推理模型 o1 正式版";
  const bodyText = `
    OpenAI 官方博客发布公告：https://openai.com/index/introducing-openai-o1/。
    在测试时计算 (Test-Time Compute) 与复杂推理上实现质的飞跃。
  `;

  const trace = extractPrimarySourcesLocally(articleId, title, bodyText);
  assert.ok(trace, "Trace must be extracted for official blog announcement");
  assert.ok(trace.links.some((l) => l.type === "official_blog" && l.url.includes("openai.com/index/introducing-openai-o1")));
});

test("Entity Timeline Event structure and types validation", () => {
  const sampleEvent: EntityTimelineEvent = {
    id: "evt_deepseek_20250120_test",
    entityId: "deepseek",
    eventType: "research_breakthrough",
    title: "DeepSeek-R1 正式发布：纯强化学习开源推理模型",
    summaryZh: "开源全部权重与技术报告，开创纯强化学习推理涌现路径。",
    eventDate: "2025-01-20",
    sourceUrl: "https://github.com/deepseek-ai/DeepSeek-R1",
    importanceScore: 100,
    createdAt: new Date().toISOString(),
  };

  assert.equal(sampleEvent.entityId, "deepseek");
  assert.equal(sampleEvent.eventType, "research_breakthrough");
  assert.equal(sampleEvent.eventDate, "2025-01-20");
  assert.equal(sampleEvent.importanceScore, 100);
});
