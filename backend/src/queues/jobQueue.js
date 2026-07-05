/**
 * jobQueue.js — General-purpose async job queue.
 *
 * Strategy:
 *   - When Redis is available (REDIS_URL), uses BullMQ with the 'general-jobs' queue.
 *     Job status is persisted in Redis hashes with a 24h TTL.
 *   - When Redis is unavailable, falls back to an in-process Map + setImmediate.
 *     The server never fails to start because of this module.
 *
 * Queue name 'general-jobs' is intentionally different from 'incoming-messages'
 * (messageQueue.js) — each queue is fully independent.
 */

const { v4: uuidv4 } = require('uuid');
const jobDeadLetterStore = require('./jobDeadLetterStore');

const QUEUE_NAME = 'general-jobs';
const MAX_JOB_ATTEMPTS = 3;
const BACKOFF_DELAY_MS = 1000;
const REDIS_JOB_TTL_SECONDS = 86400; // 24 h

// ─── In-process state ────────────────────────────────────────────────────────

/** @type {Map<string, object>} */
const jobStatusMap = new Map();

/** @type {Map<string, (payload: object) => Promise<any>>} */
const handlerRegistry = new Map();

let bullQueue  = null;
let bullWorker = null;
let redisClient = null;
let redisIsAvailable = false;

// ─── Job state helpers ────────────────────────────────────────────────────────

const buildInitialJobState = (jobId, jobType, payload) => ({
  jobId,
  type: jobType,
  status: 'pending',
  createdAt: new Date().toISOString(),
  completedAt: null,
  result: null,
  error: null,
  payload,
});

const persistJobState = async (state) => {
  if (redisIsAvailable && redisClient) {
    const key = `job:status:${state.jobId}`;
    await redisClient.set(key, JSON.stringify(state), 'EX', REDIS_JOB_TTL_SECONDS);
    return;
  }
  jobStatusMap.set(state.jobId, state);
};

const readJobState = async (jobId) => {
  if (redisIsAvailable && redisClient) {
    const raw = await redisClient.get(`job:status:${jobId}`);
    return raw ? JSON.parse(raw) : null;
  }
  return jobStatusMap.get(jobId) ?? null;
};

// ─── In-process execution ─────────────────────────────────────────────────────

// AUDIT-MEDIO: a job that fails permanently (or is orphaned by a process
// restart mid-execution) must leave a trace in jobDeadLetterStore instead of
// vanishing silently. See jobDeadLetterStore.js for the ledger semantics.

const finalizeMissingHandler = async (jobId, jobType, payload, runningState) => {
  const errorMessage = `No handler registered for type '${jobType}'`;
  const failedState = { ...runningState, status: 'failed', error: errorMessage };
  await persistJobState(failedState);
  await jobDeadLetterStore.markFailed(jobId, jobType, payload, errorMessage);
};

const finalizeJobSuccess = async (jobId, runningState, result) => {
  const doneState = {
    ...runningState,
    status: 'completed',
    completedAt: new Date().toISOString(),
    result: result ?? null,
  };
  await persistJobState(doneState);
  await jobDeadLetterStore.markResolved(jobId);
};

const finalizeJobFailure = async (jobId, jobType, payload, runningState, err) => {
  const errorMessage = err.message || String(err);
  const failedState = {
    ...runningState,
    status: 'failed',
    completedAt: new Date().toISOString(),
    error: errorMessage,
  };
  await persistJobState(failedState);
  await jobDeadLetterStore.markFailed(jobId, jobType, payload, errorMessage);
  console.error(`jobQueue: job ${jobId} (${jobType}) failed — ${errorMessage}`);
};

const runJobInProcess = (jobId, jobType, payload) => {
  setImmediate(async () => {
    const runningState = { ...(await readJobState(jobId)), status: 'running' };
    await persistJobState(runningState);
    await jobDeadLetterStore.markRunning(jobId, jobType, payload);

    const handler = handlerRegistry.get(jobType);
    if (!handler) {
      await finalizeMissingHandler(jobId, jobType, payload, runningState);
      return;
    }

    try {
      const result = await handler(payload);
      await finalizeJobSuccess(jobId, runningState, result);
    } catch (err) {
      await finalizeJobFailure(jobId, jobType, payload, runningState, err);
    }
  });
};

// ─── BullMQ initialisation ────────────────────────────────────────────────────

const buildBullJobOptions = () => ({
  attempts: MAX_JOB_ATTEMPTS,
  backoff: { type: 'exponential', delay: BACKOFF_DELAY_MS },
});

const dispatchBullJob = async (job) => {
  const { jobId, jobType, payload } = job.data;

  const runningState = { ...(await readJobState(jobId)), status: 'running' };
  await persistJobState(runningState);
  await jobDeadLetterStore.markRunning(jobId, jobType, payload);

  const handler = handlerRegistry.get(jobType);
  if (!handler) throw new Error(`No handler registered for type '${jobType}'`);

  const result = await handler(payload);
  const doneState = {
    ...runningState,
    status: 'completed',
    completedAt: new Date().toISOString(),
    result: result ?? null,
  };
  await persistJobState(doneState);
  await jobDeadLetterStore.markResolved(jobId);
  return result;
};

// BullMQ retries a failing job up to its configured 'attempts' (see
// buildBullJobOptions). The 'failed' event fires after every attempt, so we
// only write a dead letter once attemptsMade reaches the limit — earlier
// failures still have a retry coming and should not be treated as permanent.
const handleBullJobPermanentFailure = async (job, err) => {
  if (!job) return;
  const attemptsMade = job.attemptsMade ?? 0;
  const maxAttempts  = job.opts?.attempts ?? MAX_JOB_ATTEMPTS;
  if (attemptsMade < maxAttempts) return;

  const { jobId, jobType, payload } = job.data;
  const previousState = await readJobState(jobId);
  const failedState = {
    ...previousState,
    status: 'failed',
    completedAt: new Date().toISOString(),
    error: err.message || String(err),
  };
  await persistJobState(failedState);
  await jobDeadLetterStore.markFailed(jobId, jobType, payload, failedState.error);
};

// BullMQ requires separate IORedis instances: Workers use blocking commands
// (BLMOVE/BRPOP) that monopolise the connection — sharing with Queue or
// status reads causes silent stalls under load.
const createRedisConnections = async (redisUrl) => {
  const { createRedisConnection } = require('./redisConnection');
  const queueConnection  = createRedisConnection(redisUrl);
  const workerConnection = createRedisConnection(redisUrl);
  const statusConnection = createRedisConnection(redisUrl);

  await Promise.all([
    queueConnection.connect(),
    workerConnection.connect(),
    statusConnection.connect(),
  ]);

  return { queueConnection, workerConnection, statusConnection };
};

const attachBullWorkerFailureHandler = (worker) => {
  worker.on('failed', (job, err) => {
    console.error(`jobQueue worker: job ${job?.id} failed — ${err.message}`);
    handleBullJobPermanentFailure(job, err).catch((deadLetterErr) => {
      console.error(`jobQueue worker: dead-letter recording failed — ${deadLetterErr.message}`);
    });
  });
};

const tryInitBullMQ = async () => {
  if (!process.env.REDIS_URL) {
    console.warn('jobQueue: REDIS_URL not set — using in-memory fallback');
    return;
  }
  const redisUrl = process.env.REDIS_URL;
  try {
    const { Queue, Worker } = require('bullmq');
    const { queueConnection, workerConnection, statusConnection } = await createRedisConnections(redisUrl);

    redisClient = statusConnection;
    bullQueue   = new Queue(QUEUE_NAME, { connection: queueConnection });
    bullWorker  = new Worker(QUEUE_NAME, dispatchBullJob, { connection: workerConnection });
    attachBullWorkerFailureHandler(bullWorker);

    redisIsAvailable = true;
    console.warn(`jobQueue: BullMQ active — Redis at ${redisUrl}`);
  } catch (err) {
    console.warn(`jobQueue: Redis unavailable (${err.message}) — using in-memory fallback`);
    redisIsAvailable = false;
    bullQueue = null;
    bullWorker = null;
    redisClient = null;
  }
};

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Registers a handler function for a job type.
 * Must be called before any jobs of that type are enqueued.
 *
 * @param {string} jobType - Identifier for the job type (e.g. 'report:generate').
 * @param {(payload: object) => Promise<any>} handlerFn - Async handler that receives the job payload.
 */
const registerWorker = (jobType, handlerFn) => {
  handlerRegistry.set(jobType, handlerFn);
};

/**
 * Enqueues a job for async execution.
 *
 * @param {string} jobType - Must match a registered handler.
 * @param {object} payload - Serialisable data passed to the handler.
 * @returns {Promise<{ jobId: string }>}
 */
const enqueueJob = async (jobType, payload) => {
  const jobId = uuidv4();
  const initialState = buildInitialJobState(jobId, jobType, payload);
  await persistJobState(initialState);

  if (redisIsAvailable && bullQueue) {
    await bullQueue.add(jobType, { jobId, jobType, payload }, buildBullJobOptions());
  } else {
    runJobInProcess(jobId, jobType, payload);
  }

  return { jobId };
};

/**
 * Returns the current status object for a job, or null if not found.
 *
 * @param {string} jobId
 * @returns {Promise<object|null>}
 */
const getJobStatus = async (jobId) => {
  return readJobState(jobId);
};

/**
 * Initialises BullMQ if Redis is reachable. Falls back silently otherwise.
 * Must be called once at server startup.
 *
 * Before anything else, recovers jobs left 'running' by a previous process
 * that restarted mid-execution (AUDIT-MEDIO) — those are finalized as failed
 * in jobDeadLetterStore instead of disappearing without a trace.
 */
const startJobWorker = async () => {
  const recoveredJobIds = await jobDeadLetterStore.recoverOrphanedJobs();
  if (recoveredJobIds.length > 0) {
    console.warn(`jobQueue: recovered ${recoveredJobIds.length} orphaned job(s) into dead-letter — ${recoveredJobIds.join(', ')}`);
  }
  await tryInitBullMQ();
};

/**
 * Gracefully closes BullMQ connections. Safe to call in fallback mode.
 */
const closeJobQueue = async () => {
  if (bullWorker) await bullWorker.close();
  if (bullQueue)  await bullQueue.close();
};

/**
 * Returns the dead-letter ledger row for a job (any status — 'running' or
 * 'failed'), or null if the job was never tracked. Useful to prove a failed
 * or orphaned job left a trace instead of vanishing silently.
 *
 * @param {string} jobId
 * @returns {Promise<object|null>}
 */
const getJobDeadLetter = async (jobId) => jobDeadLetterStore.getDeadLetter(jobId);

/**
 * Finds jobs still marked 'running' — orphans left by a process that
 * restarted mid-job — and finalizes them as failed in the dead-letter ledger.
 * Called automatically by startJobWorker(); exposed here so it can also be
 * exercised directly (e.g. in tests simulating a restart without killing the
 * real test process).
 *
 * @returns {Promise<string[]>} jobIds that were recovered.
 */
const recoverOrphanedJobs = async () => jobDeadLetterStore.recoverOrphanedJobs();

module.exports = {
  registerWorker,
  enqueueJob,
  getJobStatus,
  startJobWorker,
  closeJobQueue,
  getJobDeadLetter,
  recoverOrphanedJobs,
};
