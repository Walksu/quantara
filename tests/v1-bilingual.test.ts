import assert from "node:assert/strict";
import { test } from "node:test";
import { v1Payload } from "../packages/backend/src/publication/publish.ts";
import { extractV1Locale } from "../apps/api/src/routes/v1.ts";

test("v1Payload returns Chinese by default and preserves bilingual fields", () => {
  const payload = v1Payload({
    articleId: "art_test_1",
    title: "中文标题测试",
    originalTitle: "English Original Title",
    summary: "中文摘要内容",
    sourceName: "TechCrunch",
    url: "https://example.com/art_test_1",
    publishedAt: new Date("2026-10-22T08:00:00Z"),
    discoveredAt: new Date("2026-10-22T08:05:00Z"),
    category: "tip",
    score: 85,
    selected: true,
    reason: "中文精选推荐理由",
    titleEn: "English Translation Title",
    summaryEn: "English summary text",
    reasonEn: "English recommendation reason",
    locale: "zh",
  });

  assert.equal(payload.id, "art_test_1");
  assert.equal(payload.title, "中文标题测试");
  assert.equal(payload.summary, "中文摘要内容");
  assert.equal(payload.reason, "中文精选推荐理由");
  assert.equal(payload.attribution.name, "量子基态");
  assert.equal(payload.titleEn, "English Translation Title");
  assert.equal(payload.summaryEn, "English summary text");
  assert.equal(payload.reasonEn, "English recommendation reason");
});

test("v1Payload switches primary fields to English when locale is en", () => {
  const payload = v1Payload({
    articleId: "art_test_2",
    title: "中文标题测试",
    originalTitle: "English Original Title",
    summary: "中文摘要内容",
    sourceName: "TechCrunch",
    url: "https://example.com/art_test_2",
    publishedAt: new Date("2026-10-22T08:00:00Z"),
    discoveredAt: new Date("2026-10-22T08:05:00Z"),
    category: "tip",
    score: 90,
    selected: true,
    reason: "中文精选推荐理由",
    titleEn: "English Translation Title",
    summaryEn: "English summary text",
    reasonEn: "English recommendation reason",
    locale: "en",
  });

  assert.equal(payload.id, "art_test_2");
  assert.equal(payload.title, "English Translation Title");
  assert.equal(payload.summary, "English summary text");
  assert.equal(payload.reason, "English recommendation reason");
  assert.equal(payload.attribution.name, "Quantara");
  assert.equal(payload.titleEn, "English Translation Title");
  assert.equal(payload.summaryEn, "English summary text");
  assert.equal(payload.reasonEn, "English recommendation reason");
});

test("v1Payload falls back to originalTitle or Chinese title when titleEn is absent", () => {
  const payload = v1Payload({
    articleId: "art_test_3",
    title: "中文标题测试",
    originalTitle: "English Original Title",
    summary: "中文摘要内容",
    sourceName: "TechCrunch",
    url: "https://example.com/art_test_3",
    publishedAt: null,
    discoveredAt: new Date("2026-10-22T08:05:00Z"),
    category: null,
    score: null,
    selected: false,
    reason: null,
    titleEn: null,
    summaryEn: null,
    reasonEn: null,
    locale: "en",
  });

  assert.equal(payload.title, "English Original Title");
  assert.equal(payload.summary, "中文摘要内容");
  assert.equal(payload.attribution.name, "Quantara");
});

test("extractV1Locale correctly handles query parameters and Accept-Language header", () => {
  const dummyReq = (header?: string) => ({
    headers: header ? { "accept-language": header } : {},
  } as any);

  // Explicit query takes priority
  assert.equal(extractV1Locale(dummyReq("en-US"), "zh"), "zh");
  assert.equal(extractV1Locale(dummyReq("zh-CN"), "en"), "en");

  // Fallback to Accept-Language header
  assert.equal(extractV1Locale(dummyReq("en-US,en;q=0.9"), undefined), "en");
  assert.equal(extractV1Locale(dummyReq("en;q=0.8"), undefined), "en");
  assert.equal(extractV1Locale(dummyReq("zh-CN,zh;q=0.9"), undefined), "zh");
  assert.equal(extractV1Locale(dummyReq(), undefined), "zh");
});
