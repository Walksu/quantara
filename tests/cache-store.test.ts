// tests/cache-store.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import {
  MemoryCacheStore,
  getCacheStore,
  setCacheStore,
} from "@aihot/backend/cache/store";
import { parseRedisUrl } from "@aihot/backend/cache/redis-client";
import {
  checkRateLimit,
  resetRateLimit,
  clearAllRateLimits,
} from "@aihot/backend/security/rate-limiter";

test("MemoryCacheStore: basic set, get, del, has, clear", async () => {
  const store = new MemoryCacheStore();

  await store.set("key1", "value1");
  assert.equal(await store.get("key1"), "value1");
  assert.equal(await store.has("key1"), true);

  await store.del("key1");
  assert.equal(await store.get("key1"), null);
  assert.equal(await store.has("key1"), false);

  await store.set("k2", "v2");
  await store.clear();
  assert.equal(await store.get("k2"), null);

  store.destroy();
});

test("MemoryCacheStore: TTL expiration", async () => {
  const store = new MemoryCacheStore();

  // Set with 1 second TTL
  await store.set("expiring", "fast", 1);
  assert.equal(await store.get("expiring"), "fast");

  // Wait 1.1s
  await new Promise((resolve) => setTimeout(resolve, 1100));
  assert.equal(await store.get("expiring"), null);

  store.destroy();
});

test("MemoryCacheStore: typed JSON helpers & getOrSet stampede protection", async () => {
  const store = new MemoryCacheStore();

  interface UserPayload {
    id: string;
    role: string;
    count: number;
  }

  await store.setJSON<UserPayload>("user:123", { id: "123", role: "admin", count: 42 }, 60);
  const user = await store.getJSON<UserPayload>("user:123");
  assert.deepEqual(user, { id: "123", role: "admin", count: 42 });

  let computeCount = 0;
  const computeFn = async () => {
    computeCount++;
    return { calculated: true, timestamp: 12345 };
  };

  // First call computes
  const res1 = await store.getOrSet("computed:val", computeFn, 60);
  assert.deepEqual(res1, { calculated: true, timestamp: 12345 });
  assert.equal(computeCount, 1);

  // Second call reads from cache without recomputing
  const res2 = await store.getOrSet("computed:val", computeFn, 60);
  assert.deepEqual(res2, { calculated: true, timestamp: 12345 });
  assert.equal(computeCount, 1);

  store.destroy();
});

test("parseRedisUrl: parses standard Redis URLs with credentials and DB index", () => {
  const opts1 = parseRedisUrl("redis://:myPassword123@10.0.0.5:6380/2");
  assert.equal(opts1.host, "10.0.0.5");
  assert.equal(opts1.port, 6380);
  assert.equal(opts1.password, "myPassword123");
  assert.equal(opts1.db, 2);
  assert.equal(opts1.tls, false);

  const opts2 = parseRedisUrl("rediss://default:secret@cluster.redis.cache.windows.net:6379");
  assert.equal(opts2.host, "cluster.redis.cache.windows.net");
  assert.equal(opts2.port, 6379);
  assert.equal(opts2.password, "secret");
  assert.equal(opts2.tls, true);
});

test("checkRateLimit: async rate limiting provider", async () => {
  clearAllRateLimits();
  const subject = "async-client-test";
  const limit = 3;

  for (let i = 1; i <= limit; i++) {
    const res = await checkRateLimit(subject, limit, 10_000);
    assert.equal(res.allowed, true);
    assert.equal(res.current, i);
  }

  // 4th request exceeds limit
  const blocked = await checkRateLimit(subject, limit, 10_000);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.remaining, 0);
  assert.ok(blocked.retryAfterSeconds > 0);

  // Reset clears limit
  resetRateLimit(subject);
  const allowedAgain = await checkRateLimit(subject, limit, 10_000);
  assert.equal(allowedAgain.allowed, true);
  assert.equal(allowedAgain.current, 1);

  clearAllRateLimits();
});
