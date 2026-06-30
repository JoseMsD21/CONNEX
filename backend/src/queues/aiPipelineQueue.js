/**
 * aiPipelineQueue.js — Dedicated BullMQ queue for AI pipeline processing.
 *
 * Strategy (mirrors messageQueue.js):
 *   - When Redis is available (REDIS_URL), uses BullMQ for decoupled, async
 *     AI processing with retry support and queue depth visibility.
 *   - When Redis is unavailable, falls back to setImmediate so the AI pipeline
 *     runs in-process without blocking the caller.  The server never fails to start.
 *
 * Separating AI jobs from the incoming-messages queue prevents a slow or
 * expensive AI call from starving webhook processing.  Each queue can be
 * scaled, monitored, and rate-limited independently.
 *
 * callers use enqueueAiJob({ conversation, message, tenantId, server }).
 * startAiWorker(server) must be called once at server startup.
 */

const AI_QUEUE_NAME = 'ai-pipeline';
const MAX_JOB_ATTEMPTS = 2;
const BACKOFF_DELAY_MS = 5000;
const COMPLETE_JOBS_TO_KEEP = 50;
const FAILED_JOBS_TO_KEEP = 25;

let bullQueue = null;
let bullWorker = null;
let redisIsAvailable = false;

// Fastify server reference — set once via startAiWorker(server).
// Required so the BullMQ worker can access io and server-level services.
let fastifyServer = null;

// ─── Worker processor ────────────────────────────────────────────────────────

const processAiJob = async (job) => {
  const { conversation, message, tenantId } = job.data;
  const { runPipeline } = require('../utils/aiPipeline');
  await runPipeline({
    conversation,
    message,
    server: fastifyServer,
    tenantId: tenantId || 'default',
  });
};

// ─── BullMQ initialisation ───────────────────────────────────────────────────

const buildJobOptions = () => ({
  attempts: MAX_JOB_ATTEMPTS,
  backoff: { type: 'exponential', delay: BACKOFF_DELAY_MS },
  removeOnComplete: { count: COMPLETE_JOBS_TO_KEEP },
  removeOnFail: { count: FAILED_JOBS_TO_KEEP },
});

const AI_QUEUE_NAME = 'ai-pipeline';
const { persistFailedJob } = require('../utils/failedJobsStore');

const attachWorkerListeners = (worker) => {
  worker.on('failed', (job, err) => {
    console.error(`aiPipelineQueue worker: job ${job?.id} failed — ${err.message}`);
    persistFailedJob(AI_QUEUE_NAME, job, err).catch((e) =>
      console.warn('aiPipelineQueue: persistFailedJob error:', e.message)
    );
  });
};

const tryInitBullMQ = async () => {
  const { createRedisConnection, REDIS_URL_DEFAULT_DEV } = require('./redisConnection');
  const redisUrl = process.env.REDIS_URL || REDIS_URL_DEFAULT_DEV;

  try {
    const { Queue, Worker } = require('bullmq');

    const queueConnection = createRedisConnection(redisUrl);
    const workerConnection = createRedisConnection(redisUrl);

    await queueConnection.connect();

    bullQueue = new Queue(AI_QUEUE_NAME, { connection: queueConnection });
    bullWorker = new Worker(AI_QUEUE_NAME, processAiJob, { connection: workerConnection });
    attachWorkerListeners(bullWorker);

    redisIsAvailable = true;
    console.warn(`aiPipelineQueue: BullMQ active — Redis at ${redisUrl}`);
  } catch (err) {
    console.warn(`aiPipelineQueue: Redis unavailable (${err.message}) — using setImmediate fallback`);
    redisIsAvailable = false;
    bullQueue = null;
    bullWorker = null;
  }
};

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Enqueues an AI pipeline job for async processing.
 *
 * @param {{ conversation: object, message: object, tenantId: string, server?: object }} params
 */
const enqueueAiJob = async ({ conversation, message, tenantId, server }) => {
  if (redisIsAvailable && bullQueue) {
    await bullQueue.add('ai-job', { conversation, message, tenantId }, buildJobOptions());
    return;
  }

  // Fallback: run pipeline asynchronously without blocking the caller
  const serverRef = server || fastifyServer;
  setImmediate(async () => {
    try {
      const { runPipeline } = require('../utils/aiPipeline');
      await runPipeline({
        conversation,
        message,
        server: serverRef,
        tenantId: tenantId || 'default',
      });
    } catch (err) {
      console.error('aiPipelineQueue fallback: pipeline error —', err.message);
    }
  });
};

/**
 * Initialises BullMQ worker if Redis is reachable. Falls back silently otherwise.
 * Must be called once at server startup.
 *
 * @param {import('fastify').FastifyInstance} server - Fastify instance for io access.
 */
const startAiWorker = async (server) => {
  if (server) fastifyServer = server;
  await tryInitBullMQ();
};

/**
 * Gracefully closes BullMQ connections. Safe to call in fallback mode.
 */
const close = async () => {
  if (bullWorker) await bullWorker.close();
  if (bullQueue) await bullQueue.close();
};

module.exports = { enqueueAiJob, startAiWorker, close };
