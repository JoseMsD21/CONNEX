/**
 * cacheManager.js — Two-tier cache: LRU in-process + optional Redis.
 *
 * Tier 1: LRUCache (lru-cache@10) — always available, max 500 entries.
 * Tier 2: Redis via ioredis — active only when REDIS_URL is defined.
 *         If Redis fails on any operation, logs a warning and continues
 *         with LRU only. Never throws.
 *
 * In test mode (NODE_ENV === 'test') every set() uses ttl of 1 second
 * regardless of the caller's requested TTL so tests never see stale data.
 */

'use strict';

const { LRUCache } = require('lru-cache');

// ─── TTL constants (seconds) ──────────────────────────────────────────────────
const TTL_CHANNELS       = 300;
const TTL_QUICK_REPLIES  = 600;
const TTL_KNOWLEDGE_BASE = 900;
const TTL_METRICS        = 120;
const TTL_USER_PROFILE   = 60;

const IS_TEST = process.env.NODE_ENV === 'test';
const TEST_TTL_SECONDS = 1;

// ─── Tier 1: LRU cache ────────────────────────────────────────────────────────
// ttl is in milliseconds for LRUCache@10.
const LRU_MAX_ENTRIES  = 500;
const MS_PER_SECOND    = 1000;

const lruCache = new LRUCache({
  max: LRU_MAX_ENTRIES,
  ttl: TTL_CHANNELS * MS_PER_SECOND, // default TTL; overridden per set() call
});

// ─── Tier 2: Redis (optional) ────────────────────────────────────────────────

let redisClient = null;

if (process.env.REDIS_URL) {
  try {
    const Redis = require('ioredis');
    redisClient = new Redis(process.env.REDIS_URL, { lazyConnect: true });
    redisClient.on('error', (err) => {
      console.warn('cacheManager: Redis connection error, falling back to LRU only:', err.message);
    });
  } catch (err) {
    console.warn('cacheManager: failed to initialize Redis client:', err.message);
    redisClient = null;
  }
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Returns the effective TTL in seconds, capped to 1s in test mode.
 */
const resolveEffectiveTtl = (requestedTtlSeconds) => {
  return IS_TEST ? TEST_TTL_SECONDS : requestedTtlSeconds;
};

/**
 * Attempts a Redis operation. On any error: warns and returns the fallback value.
 * Never propagates Redis errors to callers.
 */
const safeRedis = async (operation, fallback = null) => {
  if (!redisClient) return fallback;
  try {
    return await operation(redisClient);
  } catch (err) {
    console.warn('cacheManager: Redis operation failed, using LRU only:', err.message);
    return fallback;
  }
};

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * get(key) — checks LRU first; on miss checks Redis and backfills LRU.
 * Returns the cached value or null if not found.
 */
const get = async (key) => {
  const lruHit = lruCache.get(key);
  if (lruHit !== undefined) return lruHit;

  const redisRaw = await safeRedis((r) => r.get(key));
  if (!redisRaw) return null;

  try {
    const parsed = JSON.parse(redisRaw);
    // Backfill LRU with the most conservative TTL to avoid serving data past Redis expiry
    lruCache.set(key, parsed, { ttl: TTL_USER_PROFILE * MS_PER_SECOND });
    return parsed;
  } catch {
    return null;
  }
};

/**
 * set(key, value, ttlSeconds) — stores in LRU and Redis (if available).
 */
const set = async (key, value, ttlSeconds) => {
  const effectiveTtl = resolveEffectiveTtl(ttlSeconds);
  lruCache.set(key, value, { ttl: effectiveTtl * MS_PER_SECOND });

  await safeRedis((r) => r.set(key, JSON.stringify(value), 'EX', effectiveTtl));
};

/**
 * invalidate(key) — removes from both tiers.
 */
const invalidate = async (key) => {
  lruCache.delete(key);
  await safeRedis((r) => r.del(key));
};

/**
 * invalidatePattern(prefix) — removes all LRU keys starting with prefix.
 * In Redis: uses SCAN + DEL to avoid blocking the server with KEYS.
 */
const invalidatePattern = async (prefix) => {
  purgeLruByPrefix(prefix);
  await safeRedis((r) => scanAndDeleteRedisKeys(r, prefix));
};

// ─── Private helpers ──────────────────────────────────────────────────────────

const purgeLruByPrefix = (prefix) => {
  for (const key of lruCache.keys()) {
    if (key.startsWith(prefix)) lruCache.delete(key);
  }
};

const scanAndDeleteRedisKeys = async (redisClient, prefix) => {
  const pattern = `${prefix}*`;
  let cursor = '0';
  do {
    const [nextCursor, keys] = await redisClient.scan(cursor, 'MATCH', pattern, 'COUNT', 100);
    cursor = nextCursor;
    if (keys.length > 0) await redisClient.del(...keys);
  } while (cursor !== '0');
};

// ─── Exports ──────────────────────────────────────────────────────────────────

module.exports = {
  get,
  set,
  invalidate,
  invalidatePattern,
  TTL_CHANNELS,
  TTL_QUICK_REPLIES,
  TTL_KNOWLEDGE_BASE,
  TTL_METRICS,
  TTL_USER_PROFILE,
};
