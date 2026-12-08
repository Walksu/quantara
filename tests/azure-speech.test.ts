import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_VOICE, SECONDARY_VOICE, cleanSpokenText, AUDIO_RETENTION_DAYS, AUDIO_RETENTION_MS } from "@aihot/backend/audio/tts";

test("Azure Speech TTS integration unit tests", async (t) => {
  await t.test("voice constants are configured for Azure Speech F0 (Yunxi and Xiaoxiao)", () => {
    assert.equal(DEFAULT_VOICE, "zh-CN-YunxiNeural");
    assert.equal(SECONDARY_VOICE, "zh-CN-XiaoxiaoNeural");
  });

  await t.test("audio retention is strictly configured to 3 days", () => {
    assert.equal(AUDIO_RETENTION_DAYS, 3);
    assert.equal(AUDIO_RETENTION_MS, 3 * 24 * 60 * 60 * 1000);
  });

  await t.test("cleanSpokenText formats speech cleanly for Azure TTS", () => {
    const raw = {
      title: "OpenAI 发布 GPT-4o 模型",
      summary: "包含 **代码执行** 与 [技术细节](https://openai.com)，性能提升 25.4%。",
      reason: "核心架构创新",
    };

    const text = cleanSpokenText(raw);
    assert.match(text, /欢迎收听量子基态今日精选/);
    assert.match(text, /OpenAI 发布 GPT-4o 模型/);
    assert.match(text, /百分之25.4/);
    assert.doesNotMatch(text, /https:\/\/openai\.com/);
    assert.doesNotMatch(text, /\*\*/);
    assert.match(text, /以上是本期资讯播报，感谢您的收听。/);
  });
});
