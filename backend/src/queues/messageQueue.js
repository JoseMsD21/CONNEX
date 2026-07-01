/**
 * messageQueue.js — Unified queue for incoming webhook messages.
 *
 * Strategy:
 *   - When Redis is available (REDIS_URL), uses BullMQ for persistence,
 *     automatic retry, and visibility.  The BullMQ worker calls
 *     processIncomingWebhook() on the appropriate channel service and then
 *     emits Socket.IO events so the frontend receives messages in real time.
 *   - When Redis is unavailable, falls back silently to the in-process
 *     webhookQueue (array + setImmediate).  The server never fails to start.
 *
 * Controllers call enqueue(jobFn, jobData) with BOTH arguments:
 *   - jobFn  : async function — used in in-memory mode (includes Socket.IO emit)
 *   - jobData: { channel, payload } — used in BullMQ mode for serialization
 *
 * Only one path runs per message — never both.
 *
 * SEC-11 fix: startWorker() receives the Fastify server instance so the
 * BullMQ worker can emit Socket.IO events after processing each job.
 * Without this, messages were persisted in DB but never reached the frontend.
 */

const QUEUE_NAME = 'incoming-messages';
const MAX_JOB_ATTEMPTS = 3;
const BACKOFF_DELAY_MS = 2000;
const COMPLETE_JOBS_TO_KEEP = 100;
const FAILED_JOBS_TO_KEEP = 50;

let bullQueue = null;
let bullWorker = null;
let redisIsAvailable = false;

// Fastify server reference — set once via startWorker(server).
// Used to access the io decorator for Socket.IO emission in the BullMQ worker.
let fastifyServer = null;

// ─── Socket.IO emission helpers (BullMQ worker path) ─────────────────────────

// Maps channel names to their Socket.IO broadcast event names.
// Adding a new channel here is the only change needed on the emission side.
const CHANNEL_BROADCAST_EVENTS = {
  whatsapp: 'newWhatsAppMessage',
  telegram:  'newTelegramMessage',
  instagram: 'newInstagramMessage',
};

const emitChannelResult = (result, channel) => {
  if (!result || !fastifyServer?.io) return;

  const { conversation, message } = result;
  if (!conversation || !message) return;

  const { emitToRoom, emitBroadcast } = require('../utils/webhookHelper');
  const tenantId = conversation.tenantId || 'default';
  const room = `tenant:${tenantId}:conversation:${conversation.id}`;
  const broadcastEvent = CHANNEL_BROADCAST_EVENTS[channel] || 'newMessage';

  emitToRoom(fastifyServer, room, 'message', { conversationId: conversation.id, message });
  emitBroadcast(fastifyServer, broadcastEvent, { conversation });
};

// Delegates AI processing to the dedicated ai-pipeline queue (ARQU-02).
// Using enqueueAiJob decouples AI latency from webhook job completion —
// a slow Claude API call no longer blocks the incoming-messages worker.
const runAiPipelineForResult = async (result) => {
  const { enqueueAiJob } = require('./aiPipelineQueue');
  const tenantId = result.conversation.tenantId || 'default';
  await enqueueAiJob({
    conversation: result.conversation,
    message: result.message,
    tenantId,
    server: fastifyServer,
  });
};

// ─── Job dispatcher (BullMQ worker path) ─────────────────────────────────────

const dispatchJobData = async (jobData) => {
  const { channel, payload } = jobData;
  let result = null;

  if (channel === 'whatsapp') {
    const whatsappService = require('../services/whatsappService');
    result = await whatsappService.processIncomingWebhook(payload);
  } else if (channel === 'telegram') {
    const telegramService = require('../services/telegramService');
    result = await telegramService.processIncomingWebhook(payload);
  } else if (channel === 'instagram') {
    // BUG-CRIT-01 fix: Instagram messages were silently dropped in BullMQ mode
    // because this branch was missing. Now routed to the correct service.
    const instagramService = require('../services/instagramService');
    result = await instagramService.processIncomingWebhook(payload);
  } else {
    console.warn(`messageQueue: unknown channel "${channel}" — job skipped`);
    return null;
  }

  // SEC-11: emit Socket.IO events so the frontend receives the message in real time
  emitChannelResult(result, channel);

  // F3-05/F3-07/F3-09: run AI pipeline with explicit tenantId (Fase 5 prep)
  if (result) await runAiPipelineForResult(result);

  return result;
};

// ─── BullMQ initialisation ───────────────────────────────────────────────────

const buildJobOptions = () => ({
  attempts: MAX_JOB_ATTEMPTS,
  backoff: { type: 'exponential', delay: BACKOFF_DELAY_MS },
  removeOnComplete: { count: COMPLETE_JOBS_TO_KEEP },
  removeOnFail: { count: FAILED_JOBS_TO_KEEP },
});

const FAILED_QUEUE_LABEL = 'messages';
const { persistFailedJob } = require('../utils/failedJobsStore');

const attachWorkerListeners = (worker) => {
  worker.on('failed', (job, err) => {
    console.error(`messageQueue worker: job ${job?.id} failed — ${err.message}`);
    persistFailedJob(FAILED_QUEUE_LABEL, job, err).catch((e) =>
      console.warn('messageQueue: persistFailedJob error:', e.message)
    );
  });
};

// BACK-08: REDIS_URL is REQUIRED in production.
// Without it, BullMQ is disabled and the backend falls back to the in-process
// queue which provides no persistence across restarts and no retry on failure.
// In docker-compose, REDIS_URL is injected via the environment section pointing
// to the containerised redis service (redis://redis:6379).
// In bare-metal production, set REDIS_URL in the environment or in .env:
//   REDIS_URL=redis://127.0.0.1:6379
// With authentication:
//   REDIS_URL=redis://:yourpassword@127.0.0.1:6379
const tryInitBullMQ = async () => {
  const { createRedisConnection, REDIS_URL_DEFAULT_DEV } = require('./redisConnection');
  const redisUrl = process.env.REDIS_URL || REDIS_URL_DEFAULT_DEV;
  try {
    const { Queue, Worker } = require('bullmq');

    // BullMQ requires separate IORedis instances for Queue and Worker.
    const queueConnection = createRedisConnection(redisUrl);
    const workerConnection = createRedisConnection(redisUrl);
    await queueConnection.connect();

    bullQueue = new Queue(QUEUE_NAME, { connection: queueConnection });
    bullWorker = new Worker(QUEUE_NAME, async (job) => dispatchJobData(job.data), { connection: workerConnection });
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
 *
 * @param {import('fastify').FastifyInstance} server - Fastify server instance.
 *   Required so the BullMQ worker can access the io decorator and emit
 *   Socket.IO events after persisting each incoming message (SEC-11 fix).
 */
const startWorker = async (server) => {
  if (server) fastifyServer = server;
  await tryInitBullMQ();
};

/**
 * Returns the number of jobs currently waiting to be processed.
 *
 * - BullMQ mode (Redis available): returns the count of jobs in the
 *   'waiting' state from the BullMQ queue.  This is an async call to Redis.
 * - In-memory fallback mode: delegates to webhookQueue.getQueueDepth()
 *   which reads the in-process array length synchronously.
 *
 * Used by channelStatusService to report sharedQueueDepth accurately
 * regardless of which queue backend is active.
 *
 * @returns {Promise<number>}
 */
const getQueueDepth = async () => {
  if (redisIsAvailable && bullQueue) {
    try {
      return await bullQueue.getWaitingCount();
    } catch (_err) {
      // If the Redis call fails transiently, report 0 rather than crashing
      return 0;
    }
  }
  const inMemoryQueue = require('../utils/webhookQueue');
  return inMemoryQueue.getQueueDepth();
};

/**
 * Gracefully closes BullMQ connections.  Safe to call in fallback mode.
 */
const close = async () => {
  if (bullWorker) await bullWorker.close();
  if (bullQueue) await bullQueue.close();
};

module.exports = { enqueue, startWorker, close, getQueueDepth };
