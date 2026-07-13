/**
 * kbResyncScheduler.js — Periodic job that re-crawls website KB sources on schedule (COMP-02).
 *
 * Runs every RESYNC_CHECK_INTERVAL_MS (default: 1 hour). For each kb_website_sources
 * row with resyncSchedule != 'never' whose lastSyncedAt is older than its period
 * (24h for 'daily', 7 days for 'weekly') — or has never synced at all — re-enqueues
 * the 'kb:crawl-website' job.
 *
 * Fallback behavior: mirrors slaBreachChecker.js — if SQL Server is unavailable,
 * logs a warning and skips the run. Website sources are DB-backed cross-tenant
 * background maintenance (same category as SLA breach checking), so the next
 * scheduled execution retries automatically instead of needing an in-memory
 * equivalent here.
 */

const db = require('../db/sqlServer');
const jobQueue = require('../queues/jobQueue');
const kbWebsiteSourceService = require('../services/kbWebsiteSourceService');

const RESYNC_CHECK_INTERVAL_MS = 60 * 60 * 1000; // 1 hour
const DAILY_RESYNC_THRESHOLD_MS = 24 * 60 * 60 * 1000;
const WEEKLY_RESYNC_THRESHOLD_MS = 7 * 24 * 60 * 60 * 1000;

// A source currently mid-crawl (or newly created and not yet crawled once)
// must never be re-enqueued on top of itself.
const RESYNCABLE_STATUSES = ['completed', 'failed'];

const findResyncCandidates = async (pool) => {
  const result = await pool.request().query(`
    SELECT id, tenantId, sourceUrl, maxDepth, includeGlobs, excludeGlobs, resyncSchedule, lastSyncedAt
    FROM dbo.kb_website_sources
    WHERE resyncSchedule IN ('daily', 'weekly')
      AND status IN ('${RESYNCABLE_STATUSES.join("','")}')
  `);
  return result.recordset;
};

// A source with no lastSyncedAt yet (e.g. its first crawl failed before ever
// completing) counts as due — it should not wait a full resync period before
// getting a second chance.
const isSourceDue = (source, nowMs) => {
  if (!source.lastSyncedAt) return true;
  const thresholdMs = source.resyncSchedule === 'daily' ? DAILY_RESYNC_THRESHOLD_MS : WEEKLY_RESYNC_THRESHOLD_MS;
  const lastSyncedAtMs = new Date(source.lastSyncedAt).getTime();
  return nowMs - lastSyncedAtMs >= thresholdMs;
};

const parseGlobsColumn = (value) => {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch (_) {
    return [];
  }
};

// Re-enqueues the crawl job for one due source and marks it 'pending' with
// the new jobId — mirrors createWebsiteSource's controller flow.
const requeueSource = async (source) => {
  const { jobId } = await jobQueue.enqueueJob('kb:crawl-website', {
    tenantId: source.tenantId,
    websiteSourceId: source.id,
    sourceUrl: source.sourceUrl,
    maxDepth: source.maxDepth,
    includeGlobs: parseGlobsColumn(source.includeGlobs),
    excludeGlobs: parseGlobsColumn(source.excludeGlobs),
  });
  await kbWebsiteSourceService.updateWebsiteSourceStatus(source.id, { status: 'pending', jobId });
};

/**
 * Finds due website sources and re-enqueues a crawl job for each.
 * @param {object} fastifyInstance - Fastify server instance for structured logging
 * @returns {Promise<void>}
 */
const checkKbResyncDue = async (fastifyInstance) => {
  if (!db.isConfigured) {
    fastifyInstance.log.warn('KB resync check skipped — DB not available');
    return;
  }

  try {
    const pool = await db.connect();
    const candidates = await findResyncCandidates(pool);
    const nowMs = Date.now();
    const dueSources = candidates.filter((source) => isSourceDue(source, nowMs));

    for (const source of dueSources) {
      await requeueSource(source);
    }

    fastifyInstance.log.info({ requeued: dueSources.length }, 'KB resync check completed');
  } catch (err) {
    fastifyInstance.log.error({ err }, 'KB resync check failed');
  }
};

/**
 * Registers the KB resync scheduler on startup.
 * Runs once immediately, then every RESYNC_CHECK_INTERVAL_MS.
 *
 * @param {object} fastifyInstance - Fastify server instance (for structured logging)
 * @returns {NodeJS.Timeout} The interval ID (useful for cleanup in tests)
 */
const startKbResyncScheduler = (fastifyInstance) => {
  // Run once on startup so we don't wait a full hour for the first check
  checkKbResyncDue(fastifyInstance);

  const intervalId = setInterval(
    () => checkKbResyncDue(fastifyInstance),
    RESYNC_CHECK_INTERVAL_MS
  );

  fastifyInstance.log.info(
    { intervalMs: RESYNC_CHECK_INTERVAL_MS },
    'KB resync scheduler started'
  );

  return intervalId;
};

module.exports = { startKbResyncScheduler };
