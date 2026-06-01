/**
 * In-process message queue for webhook processing.
 * Uses an array + setImmediate to process jobs serially without blocking
 * the HTTP response. No external dependencies (no Redis, no BullMQ).
 *
 * Decision: in-process for Phase 2. BullMQ evaluated in Phase 3 if
 * sustained volume exceeds 500 messages/minute.
 *
 * Serial processing prevents race conditions in findOrCreateConversation.
 * Future migration to BullMQ only changes this module — callers are unaffected.
 */

/** @type {Array<() => Promise<any>>} */
const queue = [];

/** @type {boolean} */
let processing = false;

/**
 * Processes the next job in the queue via setImmediate (non-blocking).
 * Called recursively until the queue is empty.
 */
const processNext = () => {
  if (processing || queue.length === 0) return;

  processing = true;
  const jobFn = queue.shift();

  setImmediate(async () => {
    try {
      await jobFn();
    } catch (_err) {
      // Job errors are non-fatal — individual jobs handle their own error logging
    } finally {
      processing = false;
      processNext();
    }
  });
};

/**
 * Enqueues an async function for serial execution.
 * Returns immediately — the job runs after the current call stack clears.
 *
 * @param {() => Promise<any>} jobFn - Async function to execute
 */
const enqueue = (jobFn) => {
  queue.push(jobFn);
  processNext();
};

/**
 * Returns the number of jobs waiting to be processed (not counting the active job).
 *
 * @returns {number}
 */
const getQueueDepth = () => queue.length;

/**
 * Returns true if a job is currently being executed.
 *
 * @returns {boolean}
 */
const isProcessing = () => processing;

module.exports = { enqueue, getQueueDepth, isProcessing };
