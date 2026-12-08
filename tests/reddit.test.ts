import assert from "node:assert/strict";
import { test } from "node:test";
import { config } from "@aihot/backend/config";
import { assertSupportedConfig, unsupportedConfig } from "@aihot/backend/sources/config-keys";
import {
  fetchRedditSub,
  getRedditAccessToken,
  resetRedditTokenCache,
} from "@aihot/backend/sources/reddit";
import type { SourceRow } from "@aihot/backend/sources/types";

test("reddit_sub config validation", () => {
  const valid = {
    subreddit: "LocalLLaMA",
    sort: "hot",
    time: "week",
    minScore: 50,
    limit: 25,
    _aihot: { initialBackfillLimit: 10 },
  };
  assert.deepEqual(unsupportedConfig("reddit_sub", valid), []);
  assert.doesNotThrow(() => assertSupportedConfig("reddit_sub", valid));

  const invalid = {
    subreddit: "LocalLLaMA",
    unknownProperty: "oops",
  };
  assert.deepEqual(unsupportedConfig("reddit_sub", invalid), ["unknownProperty"]);
  assert.throws(() => assertSupportedConfig("reddit_sub", invalid), /unknownProperty/);
});

test("Reddit OAuth token flow and caching", async () => {
  resetRedditTokenCache();

  // 1. Missing credentials throw descriptive error
  const origId = config.redditClientId;
  const origSecret = config.redditClientSecret;
  config.redditClientId = null;
  config.redditClientSecret = null;

  await assert.rejects(
    () => getRedditAccessToken(),
    /Reddit API 未配置/
  );

  // Set fake test credentials
  config.redditClientId = "test-client-id";
  config.redditClientSecret = "test-client-secret";

  let callCount = 0;
  const mockFetch: any = async (url: string, opts: any) => {
    callCount++;
    assert.match(url, /access_token/);
    assert.equal(opts.method, "POST");
    assert.match(opts.headers.Authorization, /^Basic /);
    return {
      status: 200,
      text: () => JSON.stringify({ access_token: "mock-reddit-token", expires_in: 3600 }),
    };
  };

  const token1 = await getRedditAccessToken(mockFetch);
  assert.equal(token1, "mock-reddit-token");
  assert.equal(callCount, 1);

  // Second call should return cached token without invoking fetcher again
  const token2 = await getRedditAccessToken(mockFetch);
  assert.equal(token2, "mock-reddit-token");
  assert.equal(callCount, 1);

  // Reset cache and ensure it re-fetches
  resetRedditTokenCache();
  const token3 = await getRedditAccessToken(mockFetch);
  assert.equal(token3, "mock-reddit-token");
  assert.equal(callCount, 2);

  // Restore config
  config.redditClientId = origId;
  config.redditClientSecret = origSecret;
  resetRedditTokenCache();
});

test("fetchRedditSub parses listings, filters stickies and low scores", async () => {
  resetRedditTokenCache();
  config.redditClientId = "test-client-id";
  config.redditClientSecret = "test-client-secret";

  const source: SourceRow = {
    id: "reddit-test",
    name: "Test Subreddit",
    kind: "reddit_sub",
    tier: "T1",
    participation_mode: "editorial",
    enabled: true,
    cursor: null,
    interval_minutes: 60,
    first_party: false,
    fail_count: 0,
    config: {
      subreddit: "LocalLLaMA",
      sort: "hot",
      minScore: 30,
      limit: 25,
    },
  };

  const mockFetch: any = async (url: string, opts: any) => {
    if (url.includes("access_token")) {
      return {
        status: 200,
        text: () => JSON.stringify({ access_token: "test-token", expires_in: 3600 }),
      };
    }

    if (url.includes("oauth.reddit.com/r/LocalLLaMA/hot.json")) {
      return {
        status: 200,
        text: () =>
          JSON.stringify({
            data: {
              children: [
                {
                  data: {
                    id: "sticky1",
                    title: "Weekly Discussion Thread",
                    stickied: true,
                    score: 250,
                    author: "AutoModerator",
                    created_utc: 1729000000,
                  },
                },
                {
                  data: {
                    id: "lowscore1",
                    title: "Quick question on ollama",
                    stickied: false,
                    score: 5, // Below minScore (30)
                    author: "newbie",
                    created_utc: 1729001000,
                  },
                },
                {
                  data: {
                    id: "goodpost1",
                    title: "Llama 3.3 70B Quantized Benchmarks & Analysis",
                    stickied: false,
                    score: 180,
                    upvote_ratio: 0.96,
                    num_comments: 45,
                    author: "ai_researcher",
                    permalink: "/r/LocalLLaMA/comments/goodpost1/llama_33_70b_benchmarks/",
                    is_self: true,
                    selftext: "Here are the full FP8 and Q4_K_M benchmarks...",
                    created_utc: 1729002000,
                  },
                },
                {
                  data: {
                    id: "goodpost2",
                    title: "vLLM v0.6 Released with speculative decoding speedups",
                    stickied: false,
                    score: 95,
                    upvote_ratio: 0.94,
                    num_comments: 20,
                    author: "dev_guy",
                    permalink: "/r/LocalLLaMA/comments/goodpost2/vllm_release/",
                    is_self: false,
                    url: "https://github.com/vllm-project/vllm/releases/tag/v0.6.0",
                    created_utc: 1729003000,
                  },
                },
              ],
            },
          }),
      };
    }

    throw new Error(`Unexpected mock URL: ${url}`);
  };

  const candidates = await fetchRedditSub(source, { customFetch: mockFetch });

  // Stickied and low score posts are filtered out -> only goodpost1 and goodpost2 remain
  assert.equal(candidates.length, 2);

  // Check self-post
  const p1 = candidates[0];
  assert.equal(p1.title, "Llama 3.3 70B Quantized Benchmarks & Analysis");
  assert.equal(p1.author, "u/ai_researcher");
  assert.equal(p1.url, "https://www.reddit.com/r/LocalLLaMA/comments/goodpost1/llama_33_70b_benchmarks/");
  assert.match(p1.excerpt ?? "", /benchmarks/);
  assert.equal((p1.raw as any)?.score, 180);

  // Check outbound link post
  const p2 = candidates[1];
  assert.equal(p2.title, "vLLM v0.6 Released with speculative decoding speedups");
  assert.equal(p2.author, "u/dev_guy");
  assert.equal(p2.url, "https://github.com/vllm-project/vllm/releases/tag/v0.6.0");
  assert.equal((p2.raw as any)?.score, 95);

  resetRedditTokenCache();
});
