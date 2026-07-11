/**
 * emailInboxPoller.js — Periodic job that polls each tenant's IMAP inbox for new emails.
 *
 * Runs every EMAIL_POLL_INTERVAL_MS (default: 5 minutes).
 * AUDIT-DEAD-03: emailService.pollInbox(tenantId) already existed and works (it has a
 * dedicated test) but nothing in production called it — this job is the missing caller.
 *
 * Fallback behavior: if SQL Server is unavailable, logs a warning and skips the run —
 * the next scheduled execution will retry automatically. There is no in-memory fallback
 * here because there is no in-memory list of "which tenants have IMAP configured" to
 * poll — email_configs discovery only makes sense against the real table.
 */

const db = require('../db/sqlServer');
const emailService = require('../services/emailService');

const EMAIL_POLL_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes

/**
 * Finds tenants with a fully configured IMAP inbox (imapHost, imapUser, imapPass
 * all non-null/non-empty) — same "is IMAP configured" criterion emailService.pollInbox
 * already applies internally, so a tenant returned here is guaranteed not to hit the
 * "IMAP not configured" early-return inside pollInbox.
 *
 * @param {object} pool - active mssql connection pool
 * @returns {Promise<string[]>} tenantIds with IMAP configured
 */
const findTenantsWithImapConfigured = async (pool) => {
  const result = await pool.request().query(`
    SELECT tenantId
    FROM dbo.email_configs
    WHERE imapHost IS NOT NULL AND LTRIM(RTRIM(imapHost)) <> ''
      AND imapUser IS NOT NULL AND LTRIM(RTRIM(imapUser)) <> ''
      AND imapPass IS NOT NULL AND LTRIM(RTRIM(imapPass)) <> ''
  `);
  return result.recordset.map(row => row.tenantId);
};

/**
 * Polls the inbox for a single tenant. Isolated in its own try/catch so one
 * tenant's IMAP failure (bad credentials, server down) never stops the others.
 *
 * @param {string} tenantId
 * @param {object} fastifyInstance - Fastify server instance for structured logging
 */
const pollTenantInbox = async (tenantId, fastifyInstance) => {
  try {
    const processed = await emailService.pollInbox(tenantId);
    if (processed.length > 0) {
      fastifyInstance.log.info(
        { tenantId, messagesProcessed: processed.length },
        'Email inbox poll completed'
      );
    }
  } catch (err) {
    fastifyInstance.log.error({ err, tenantId }, 'Email inbox poll failed for tenant');
  }
};

/**
 * Polls the IMAP inbox for every tenant that has IMAP fully configured.
 * @param {object} fastifyInstance - Fastify server instance for structured logging
 * @returns {Promise<void>}
 */
const pollAllInboxes = async (fastifyInstance) => {
  if (!db.isConfigured) {
    fastifyInstance.log.warn('Email inbox poll skipped — DB not available');
    return;
  }

  try {
    const pool = await db.connect();
    const tenantIds = await findTenantsWithImapConfigured(pool);
    for (const tenantId of tenantIds) {
      await pollTenantInbox(tenantId, fastifyInstance);
    }
  } catch (err) {
    fastifyInstance.log.error({ err }, 'Email inbox poll failed');
  }
};

/**
 * Registers the email inbox poller job on startup.
 * Runs once immediately, then every EMAIL_POLL_INTERVAL_MS.
 *
 * @param {object} fastifyInstance - Fastify server instance (for structured logging)
 * @returns {NodeJS.Timeout} The interval ID (useful for cleanup in tests)
 */
const startEmailInboxPoller = (fastifyInstance) => {
  // Run once on startup so we don't wait a full interval for the first poll
  pollAllInboxes(fastifyInstance);

  const intervalId = setInterval(
    () => pollAllInboxes(fastifyInstance),
    EMAIL_POLL_INTERVAL_MS
  );

  fastifyInstance.log.info(
    { intervalMs: EMAIL_POLL_INTERVAL_MS },
    'Email inbox poller started'
  );

  return intervalId;
};

module.exports = { startEmailInboxPoller };
