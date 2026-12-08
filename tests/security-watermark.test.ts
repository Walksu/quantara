import test from "node:test";
import assert from "node:assert/strict";
import {
  encodeZeroWidthWatermark,
  decodeZeroWidthWatermark,
  stripZeroWidthWatermark,
  injectWatermarkIntoArticle,
  ZW_CHARS,
} from "../packages/backend/src/content/watermark.ts";

test("Zero-width watermark: encodes string to invisible zero-width characters", () => {
  const input = "trace-192.168.1.100";
  const encoded = encodeZeroWidthWatermark(input);

  assert.ok(encoded.startsWith(ZW_CHARS.WRAP), "must start with boundary wrapper");
  assert.ok(encoded.endsWith(ZW_CHARS.WRAP), "must end with boundary wrapper");

  // Every character inside should be ZERO or ONE
  const inner = encoded.slice(1, -1);
  assert.ok(inner.length > 0, "must contain encoded binary payload");
  for (const ch of inner) {
    assert.ok(ch === ZW_CHARS.ZERO || ch === ZW_CHARS.ONE, "characters must be zero or one invisible chars");
  }
});

test("Zero-width watermark: decodes exact string back (round-trip)", () => {
  const cases = [
    "user_12345",
    "ip:203.0.113.195",
    "trace-uuid-abcdef-0123456789",
    "quantara-copyright-2026",
  ];

  for (const text of cases) {
    const encoded = encodeZeroWidthWatermark(text);
    const decoded = decodeZeroWidthWatermark(encoded);
    assert.equal(decoded, text, `failed to decode: ${text}`);
  }
});

test("Zero-width watermark: decodes when embedded inside human-readable text", () => {
  const secret = "origin:203.0.113.10";
  const watermark = encodeZeroWidthWatermark(secret);
  const article = `这是第一段内容。\n\n这是第二段带有${watermark}数字隐形水印的内容。\n\n这是第三段总结。`;

  const extracted = decodeZeroWidthWatermark(article);
  assert.equal(extracted, secret);
});

test("Zero-width watermark: returns null when text has no watermark", () => {
  const plainText = "这是一篇完全没有加水印的普通文章。";
  const result = decodeZeroWidthWatermark(plainText);
  assert.equal(result, null);
});

test("Zero-width watermark: stripZeroWidthWatermark cleanly purges invisible watermark", () => {
  const secret = "secret-actor";
  const watermark = encodeZeroWidthWatermark(secret);
  const dirty = `段落一${watermark}。`;
  const clean = stripZeroWidthWatermark(dirty);

  assert.equal(clean, "段落一。");
  assert.equal(decodeZeroWidthWatermark(clean), null);
});

test("Zero-width watermark: injectWatermarkIntoArticle injects into 2nd paragraph or appends", () => {
  const multiParagraph = "# 标题\n\n第一段文字。\n\n第二段文字。\n\n第三段文字。";
  const injected = injectWatermarkIntoArticle(multiParagraph, "actor-ip");

  const extracted = decodeZeroWidthWatermark(injected);
  assert.equal(extracted, "actor-ip");

  // Verify structure is preserved (4 blocks separated by \n\n)
  const blocks = injected.split("\n\n");
  assert.equal(blocks.length, 4);
  assert.ok(blocks[1].includes(ZW_CHARS.WRAP), "second paragraph must contain the watermark");

  // Fallback for short single-paragraph content
  const singleParagraph = "仅有一段短文内容。";
  const injectedSingle = injectWatermarkIntoArticle(singleParagraph, "short-trace");
  assert.equal(decodeZeroWidthWatermark(injectedSingle), "short-trace");
});
