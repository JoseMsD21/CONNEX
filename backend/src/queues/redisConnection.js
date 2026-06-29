/**
 * redisConnection.js — Centralised ioredis connection factory for BullMQ queues.
 *
 * Why a shared factory: each BullMQ queue (incoming-messages, ai-pipeline,
 * general-jobs) previously duplicated the same IORedis constructor options.
 * This module applies DRY — one place to change connection parameters.
 *
 * Design decisions:
 *   - No singleton: BullMQ requires separate connection instances per Queue
 *     and Worker to avoid blocking in subscriber mode.  Each caller gets its
 *     own IORedis object.
 *   - lazyConnect: true — the caller decides when to call connection.connect().
 *     This allows try/catch to capture ECONNREFUSED and fall back gracefully.
 *   - retryStrategy: () => null — disables automatic reconnection so ioredis
 *     does not spam error events in environments without Redis (CI, dev).
 */

const REDIS_CONNECT_TIMEOUT_MS = 3000;

// Exported so callers can show the default in log messages without hardcoding.
const REDIS_URL_DEFAULT_DEV = 'redis://localhost:6379';

/**
 * Creates a new ioredis connection configured for BullMQ use.
 *
 * @param {string} redisUrl - Full Redis URL (e.g. redis://localhost:6379).
 * @returns {import('ioredis').Redis}
 * @throws {Error} If REDIS_URL is not defined and no redisUrl is provided.
 */
const createRedisConnection = (redisUrl) => {
  if (!redisUrl) {
    throw new Error(
      'createRedisConnection: redisUrl is required. ' +
      'Set REDIS_URL in the environment before calling this function.'
    );
  }

  const IORedis = require('ioredis');
  return new IORedis(redisUrl, {
    // BullMQ requires maxRetriesPerRequest: null — any other value causes
    // "MaxRetriesPerRequestError" when the queue tries to send commands.
    maxRetriesPerRequest: null,
    lazyConnect: true,
    retryStrategy: () => null,
    connectTimeout: REDIS_CONNECT_TIMEOUT_MS,
  });
};

module.exports = { createRedisConnection, REDIS_URL_DEFAULT_DEV };
