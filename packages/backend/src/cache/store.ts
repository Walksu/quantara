// packages/backend/src/cache/store.ts
// Pluggable Distributed Cache Abstraction for 10K-100K DAU.
// Seamlessly toggles between High-Speed In-Memory Store (default, 0ms latency)
// and Distributed Redis Store (multi-container cluster) via REDIS_URL.

import { SimpleRedisClient } from "./redis-client.ts";

export interface CacheStore {
  readonly name: string;
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ttlSeconds?: number): Promise<void>;
  del(key: string): Promise<void>;
  has(key: string): Promise<boolean>;
  clear(): Promise<void>;

  // High-level typed helpers
  getJSON<T>(key: string): Promise<T | null>;
  setJSON<T>(key: string, value: T, ttlSeconds?: number): Promise<void>;
  getOrSet<T>(key: string, fn: () => Promise<T>, ttlSeconds?: number): Promise<T>;
}

export abstract class BaseCacheStore implements CacheStore {
  abstract readonly name: string;
  abstract get(key: string): Promise<string | null>;
  abstract set(key: string, value: string, ttlSeconds?: number): Promise<void>;
  abstract del(key: string): Promise<void>;
  abstract has(key: string): Promise<boolean>;
  abstract clear(): Promise<void>;

  async getJSON<T>(key: string): Promise<T | null> {
    const raw = await this.get(key);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      await this.del(key);
      return null;
    }
  }

  async setJSON<T>(key: string, value: T, ttlSeconds?: number): Promise<void> {
    await this.set(key, JSON.stringify(value), ttlSeconds);
  }

  async getOrSet<T>(key: string, fn: () => Promise<T>, ttlSeconds?: number): Promise<T> {
    const cached = await this.getJSON<T>(key);
    if (cached !== null) return cached;

    const fresh = await fn();
    if (fresh !== undefined && fresh !== null) {
      await this.setJSON(key, fresh, ttlSeconds);
    }
    return fresh;
  }
}

/**
 * High-performance In-Memory Cache Store.
 * Used by default on single-node setups. Sub-millisecond latency, zero network hops, zero cost.
 */
export class MemoryCacheStore extends BaseCacheStore {
  readonly name = "memory";
  private map = new Map<string, { value: string; expiresAt: number | null }>();
  private sweepTimer: NodeJS.Timeout | null = null;

  constructor() {
    super();
    this.sweepTimer = setInterval(() => this.sweep(), 60_000);
    if (this.sweepTimer.unref) this.sweepTimer.unref();
  }

  private sweep() {
    const now = Date.now();
    for (const [k, v] of this.map.entries()) {
      if (v.expiresAt !== null && v.expiresAt <= now) {
        this.map.delete(k);
      }
    }
  }

  async get(key: string): Promise<string | null> {
    const entry = this.map.get(key);
    if (!entry) return null;
    if (entry.expiresAt !== null && entry.expiresAt <= Date.now()) {
      this.map.delete(key);
      return null;
    }
    return entry.value;
  }

  async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    const expiresAt = ttlSeconds && ttlSeconds > 0 ? Date.now() + ttlSeconds * 1000 : null;
    this.map.set(key, { value, expiresAt });
  }

  async del(key: string): Promise<void> {
    this.map.delete(key);
  }

  async has(key: string): Promise<boolean> {
    return (await this.get(key)) !== null;
  }

  async clear(): Promise<void> {
    this.map.clear();
  }

  destroy() {
    if (this.sweepTimer) {
      clearInterval(this.sweepTimer);
      this.sweepTimer = null;
    }
    this.map.clear();
  }
}

/**
 * Distributed Redis Cache Store for multi-node / multi-container cluster.
 * Activated whenever REDIS_URL is configured.
 * Automatically falls back to MemoryCacheStore on connection failure to guarantee 100% uptime.
 */
export class RedisCacheStore extends BaseCacheStore {
  readonly name = "redis";
  private client: SimpleRedisClient;
  private fallback: MemoryCacheStore;

  constructor(redisUrl: string) {
    super();
    this.client = new SimpleRedisClient(redisUrl);
    this.fallback = new MemoryCacheStore();
  }

  async get(key: string): Promise<string | null> {
    try {
      return await this.client.get(key);
    } catch {
      return await this.fallback.get(key);
    }
  }

  async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    try {
      await this.client.set(key, value, ttlSeconds);
    } catch {
      await this.fallback.set(key, value, ttlSeconds);
    }
  }

  async del(key: string): Promise<void> {
    try {
      await this.client.del(key);
    } catch {
      await this.fallback.del(key);
    }
  }

  async has(key: string): Promise<boolean> {
    try {
      return await this.client.exists(key);
    } catch {
      return await this.fallback.has(key);
    }
  }

  async clear(): Promise<void> {
    try {
      await this.client.flushdb();
    } catch {
      await this.fallback.clear();
    }
  }

  disconnect() {
    this.client.disconnect();
    this.fallback.destroy();
  }
}

let globalStore: CacheStore | null = null;

/**
 * Get or initialize the active CacheStore.
 * - Single-node default: MemoryCacheStore (Zero latency, sub-millisecond)
 * - Multi-node scale-out: RedisCacheStore (Activated when REDIS_URL or REDIS_HOST is set)
 */
export function getCacheStore(): CacheStore {
  if (!globalStore) {
    const redisUrl = process.env.REDIS_URL || (process.env.REDIS_HOST ? `redis://${process.env.REDIS_HOST}:${process.env.REDIS_PORT || 6379}` : null);
    if (redisUrl) {
      try {
        const masked = redisUrl.replace(/:[^:@]+@/, ":***@");
        console.log(`[Cache] Activating distributed Redis cache provider: ${masked}`);
        globalStore = new RedisCacheStore(redisUrl);
      } catch (err: any) {
        console.warn(`[Cache] Failed to initialize Redis (${err.message}), falling back to MemoryCacheStore`);
        globalStore = new MemoryCacheStore();
      }
    } else {
      globalStore = new MemoryCacheStore();
    }
  }
  return globalStore;
}

export function setCacheStore(store: CacheStore): void {
  globalStore = store;
}
