/**
 * messageQueue.js — Unified queue for incoming webhook messages.
 *
 * Strategy:
 *   - When Redis is available (REDIS_URL), uses BullMQ for persistence,
 *     automatic retry, and visibility.  The BullMQ worker calls
 *     processIncomingWebhook() on the appropriate channel service.
 *   - When Redis is unavailable, falls back silently to the in-process
 *     webhookQueue (array + setImmediate).  The server never fails to start.
 *
 * Controllers call enqueue(jobFn, jobData) with BOTH arguments:
 *   - jobFn  : async function — used in in-memory mode (includes Socket.IO emit)
 *   - jobData: { channel, payload } — used in BullMQ mode for serialization
 *
 * Only one path runs per message — never both.
 */

const QUEUE_NAME = 'incoming-messages';
const MAX_JOB_ATTEMPTS = 3;
const BACKOFF_DELAY_MS = 2000;
const COMPLETE_JOBS_TO_KEEP = 100;
const FAILED_JOBS_TO_KEEP = 50;

let bullQueue = null;
let bullWorker = null;
let redisIsAvailable = false;

// ─── Job dispatcher (BullMQ worker path) ─────────────────────────────────────

const dispatchJobData = async (jobData) => {
  const { channel, payload } = jobData;
  if (channel === 'whatsapp') {
    const whatsappService = require('../services/whatsappService');
    return whatsappService.processIncomingWebhook(payload);
  }
  if (channel === 'telegram') {
    const telegramService = require('../services/telegramService');
    return telegramService.processIncomingWebhook(payload);
  }
  console.warn(`messageQueue: unknown channel "${channel}" — job skipped`);
  return null;
};

// ─── BullMQ initialisation ───────────────────────────────────────────────────

const buildJobOptions = () => ({
  attempts: MAX_JOB_ATTEMPTS,
  backoff: { type: 'exponential', delay: BACKOFF_DELAY_MS },
  removeOnComplete: { count: COMPLETE_JOBS_TO_KEEP },
  removeOnFail: { count: FAILED_JOBS_TO_KEEP },
});

const attachWorkerListeners = (worker) => {
  worker.on('failed', (job, err) => {
    console.error(`messageQueue worker: job ${job?.id} failed — ${err.message}`);
  });
};

const tryInitBullMQ = async () => {
  const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';
  try {
    const { Queue, Worker } = require('bullmq');
    const IORedis = require('ioredis');

    // retryStrategy: null disables automatic reconnection so ioredis does not
    // spam ECONNREFUSED events when Redis is not available in development.
    const connection = new IORedis(redisUrl, {
      maxRetriesPerRequest: null,
      lazyConnect: true,
      retryStrategy: () => null,
      connectTimeout: 3000,
    });
    await connection.connect();

    bullQueue = new Queue(QUEUE_NAME, { connection });
    bullWorker = new Worker(QUEUE_NAME, async (job) => dispatchJobData(job.data), { connection });
    attachWorkerListeners(bullWorker);

    redisIsAvailable = true;
    console.warn(`messageQueue: BullMQ active — Redis at ${redisUrl}`);
  } catch (err) {
    console.warn(`messageQueue: Redis unavailable (${err.message}) — using in-memory fallback`);
    redisIsAvailable = false;
    bullQueue = null;
    bullWorker = null;
  }
};

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Enqueues a webhook message for processing.
 *
 * @param {() => Promise<any>} jobFn   - In-memory job (includes Socket.IO emission).
 *                                       Used when Redis is unavailable.
 * @param {{ channel: string, payload: object }} jobData
 *                                     - Serialisable job data for BullMQ.
 *                                       Used when Redis is available.
 */
const enqueue = async (jobFn, jobData) => {
  if (redisIsAvailable && bullQueue) {
    await bullQueue.add(jobData.channel, jobData, buildJobOptions());
    return;
  }
  // Fallback: run the full in-process job (Socket.IO emission included)
  const inMemoryQueue = require('../utils/webhookQueue');
  inMemoryQueue.enqueue(jobFn);
};

/**
 * Initialises BullMQ if Redis is reachable.  Falls back silently otherwise.
 * Must be called once at server startup before processing any webhooks.
 */
const startWorker = async () => {
  await tryInitBullMQ();
};

/**
 * Gracefully closes BullMQ connections.  Safe to call in fallback mode.
 */
const close = async () => {
  if (bullWorker) await bullWorker.close();
  if (bullQueue) await bullQueue.close();
};

module.exports = { enqueue, startWorker, close };
