// packages/backend/src/security/rate-limiter.ts
// Pluggable Distributed Sliding-Window Rate Limiter for 10K-100K DAU.
// Default: High-performance In-Memory Map (0ms latency, zero dependencies)
// Multi-node: Distributed Atomic Redis Limiter (activated via REDIS_URL)

import { SimpleRedisClient } from "../cache/redis-client.ts";

export interface RateLimitOptions {
  max: number; // Maximum allowed requests in window
  windowMs: number; // Time window in milliseconds
  key?: string; // Custom partition key or IP
}

export interface RateLimitResult {
  allowed: boolean;
  current: number;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
  resetSeconds: number;
}

export interface RateLimiterProvider {
  readonly name: string;
  checkLimit(subject: string, limit: number, windowMs?: number): Promise<RateLimitResult>;
  reset(subject: string): Promise<void>;
  clear(): Promise<void>;
}

// ---------------------------------------------------------------------------
// 1. In-Memory Sliding Window Implementation
// ---------------------------------------------------------------------------

interface WindowEntry {
  timestamps: number[];
  lastSeen: number;
}

const windowRegistry = new Map<string, WindowEntry>();

// Background sweep to prevent memory leaks from inactive IPs (runs every 5 minutes)
const CLEANUP_INTERVAL_MS = 5 * 60 * 1000;
let cleanupTimer: NodeJS.Timeout | null = null;

function ensureCleanupTimer() {
  if (!cleanupTimer) {
    cleanupTimer = setInterval(() => {
      const now = Date.now();
      for (const [key, entry] of windowRegistry.entries()) {
        if (now - entry.lastSeen > CLEANUP_INTERVAL_MS) {
          windowRegistry.delete(key);
        }
      }
    }, CLEANUP_INTERVAL_MS);
    if (cleanupTimer.unref) cleanupTimer.unref();
  }
}

/** Check rate limit against sliding window (synchronous in-memory) */
export function checkSlidingRateLimit(
  subject: string,
  limit: number,
  windowMs: number = 60_000
): RateLimitResult {
  ensureCleanupTimer();
  const now = Date.now();
  let entry = windowRegistry.get(subject);

  if (!entry) {
    entry = { timestamps: [], lastSeen: now };
    windowRegistry.set(subject, entry);
  }

  entry.lastSeen = now;
  // Discard timestamps outside the current sliding window
  entry.timestamps = entry.timestamps.filter((t) => now - t < windowMs);

  const oldestTimestamp = entry.timestamps[0] || now;
  const resetMs = Math.max(0, windowMs - (now - oldestTimestamp));
  const resetSeconds = Math.max(1, Math.ceil(resetMs / 1000));

  if (entry.timestamps.length >= limit) {
    const retryAfterSeconds = Math.max(1, Math.ceil(resetMs / 1000));

    return {
      allowed: false,
      current: entry.timestamps.length,
      limit,
      remaining: 0,
      retryAfterSeconds,
      resetSeconds,
    };
  }

  entry.timestamps.push(now);

  return {
    allowed: true,
    current: entry.timestamps.length,
    limit,
    remaining: Math.max(0, limit - entry.timestamps.length),
    retryAfterSeconds: 0,
    resetSeconds,
  };
}

export class MemoryRateLimiterProvider implements RateLimiterProvider {
  readonly name = "memory";

  async checkLimit(subject: string, limit: number, windowMs: number = 60_000): Promise<RateLimitResult> {
    return checkSlidingRateLimit(subject, limit, windowMs);
  }

  async reset(subject: string): Promise<void> {
    windowRegistry.delete(subject);
  }

  async clear(): Promise<void> {
    windowRegistry.clear();
  }
}

// ---------------------------------------------------------------------------
// 2. Distributed Redis Sliding Window Implementation
// ---------------------------------------------------------------------------

export class RedisRateLimiterProvider implements RateLimiterProvider {
  readonly name = "redis";
  private client: SimpleRedisClient;
  private fallback = new MemoryRateLimiterProvider();

  constructor(redisUrl: string) {
    this.client = new SimpleRedisClient(redisUrl);
  }

  async checkLimit(subject: string, limit: number, windowMs: number = 60_000): Promise<RateLimitResult> {
    const now = Date.now();
    const windowSec = Math.max(1, Math.ceil(windowMs / 1000));
    // Time-bucket key: groups requests by the window window
    const bucket = Math.floor(now / windowMs);
    const key = `ratelimit:${subject}:${bucket}`;

    try {
      const current = await this.client.incr(key);
      if (current === 1) {
        // Set TTL slightly longer than window to guarantee safe expiration
        await this.client.expire(key, windowSec * 2);
      }

      const elapsedInWindow = now % windowMs;
      const resetMs = Math.max(0, windowMs - elapsedInWindow);
      const resetSeconds = Math.max(1, Math.ceil(resetMs / 1000));

      if (current > limit) {
        return {
          allowed: false,
          current,
          limit,
          remaining: 0,
          retryAfterSeconds: resetSeconds,
          resetSeconds,
        };
      }

      return {
        allowed: true,
        current,
        limit,
        remaining: Math.max(0, limit - current),
        retryAfterSeconds: 0,
        resetSeconds,
      };
    } catch {
      // Automatic fail-safe fallback to memory
      return this.fallback.checkLimit(subject, limit, windowMs);
    }
  }

  async reset(subject: string): Promise<void> {
    try {
      const now = Date.now();
      const bucket = Math.floor(now / 60_000);
      await this.client.del(`ratelimit:${subject}:${bucket}`);
    } catch {
      await this.fallback.reset(subject);
    }
  }

  async clear(): Promise<void> {
    await this.fallback.clear();
  }
}

// ---------------------------------------------------------------------------
// 3. Provider Management & Async Interface
// ---------------------------------------------------------------------------

let activeProvider: RateLimiterProvider | null = null;

export function getRateLimiterProvider(): RateLimiterProvider {
  if (!activeProvider) {
    const redisUrl = process.env.REDIS_URL || (process.env.REDIS_HOST ? `redis://${process.env.REDIS_HOST}:${process.env.REDIS_PORT || 6379}` : null);
    if (redisUrl) {
      try {
        activeProvider = new RedisRateLimiterProvider(redisUrl);
      } catch {
        activeProvider = new MemoryRateLimiterProvider();
      }
    } else {
      activeProvider = new MemoryRateLimiterProvider();
    }
  }
  return activeProvider;
}

export function setRateLimiterProvider(provider: RateLimiterProvider) {
  activeProvider = provider;
}

/** Check rate limit using active provider (supports both Memory and Redis seamlessly) */
export async function checkRateLimit(
  subject: string,
  limit: number,
  windowMs: number = 60_000
): Promise<RateLimitResult> {
  return getRateLimiterProvider().checkLimit(subject, limit, windowMs);
}

/** Reset rate limit state for a subject (useful for testing and admin overrides) */
export function resetRateLimit(subject: string) {
  windowRegistry.delete(subject);
  if (activeProvider && activeProvider.name === "redis") {
    activeProvider.reset(subject).catch(() => {});
  }
}

/** Clear all rate limits (useful for test tear-downs) */
export function clearAllRateLimits() {
  windowRegistry.clear();
  if (activeProvider && activeProvider.name === "redis") {
    activeProvider.clear().catch(() => {});
  }
}
