import test from "node:test";
import assert from "node:assert/strict";
import {
  checkSlidingRateLimit,
  resetRateLimit,
  clearAllRateLimits,
} from "../packages/backend/src/security/rate-limiter.ts";

test("Sliding Rate Limiter: permits requests below limit", () => {
  const ip = "test-user-ip-1";
  resetRateLimit(ip);

  const res1 = checkSlidingRateLimit(ip, 5, 10_000);
  assert.equal(res1.allowed, true);
  assert.equal(res1.current, 1);
  assert.equal(res1.limit, 5);
  assert.equal(res1.retryAfterSeconds, 0);

  const res2 = checkSlidingRateLimit(ip, 5, 10_000);
  assert.equal(res2.allowed, true);
  assert.equal(res2.current, 2);
});

test("Sliding Rate Limiter: blocks requests exceeding limit and provides retryAfterSeconds", () => {
  const ip = "test-user-ip-blocked";
  resetRateLimit(ip);

  const limit = 3;
  const windowMs = 5000;

  for (let i = 0; i < limit; i++) {
    const res = checkSlidingRateLimit(ip, limit, windowMs);
    assert.equal(res.allowed, true);
  }

  // 4th request must be blocked
  const blocked = checkSlidingRateLimit(ip, limit, windowMs);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.current, limit);
  assert.ok(blocked.retryAfterSeconds > 0 && blocked.retryAfterSeconds <= 5);
});

test("Sliding Rate Limiter: resetRateLimit clears counter for subject", () => {
  const ip = "test-reset-ip";
  resetRateLimit(ip);

  // Exceed limit
  for (let i = 0; i < 3; i++) {
    checkSlidingRateLimit(ip, 2, 10_000);
  }
  assert.equal(checkSlidingRateLimit(ip, 2, 10_000).allowed, false);

  // Reset
  resetRateLimit(ip);
  const afterReset = checkSlidingRateLimit(ip, 2, 10_000);
  assert.equal(afterReset.allowed, true);
  assert.equal(afterReset.current, 1);
});

test("Sliding Rate Limiter: clearAllRateLimits resets everything", () => {
  checkSlidingRateLimit("ip-a", 1, 10_000);
  checkSlidingRateLimit("ip-b", 1, 10_000);

  assert.equal(checkSlidingRateLimit("ip-a", 1, 10_000).allowed, false);
  assert.equal(checkSlidingRateLimit("ip-b", 1, 10_000).allowed, false);

  clearAllRateLimits();

  assert.equal(checkSlidingRateLimit("ip-a", 1, 10_000).allowed, true);
  assert.equal(checkSlidingRateLimit("ip-b", 1, 10_000).allowed, true);
});
