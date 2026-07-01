/**
 * slaBreachChecker.js — Periodic job that marks overdue PQR tickets as SLA-breached.
 *
 * Runs every SLA_CHECK_INTERVAL_MS (default: 1 hour).
 * Idempotent: running twice on the same tickets produces no side effects because
 * the SQL WHERE clause filters on slaBreached = 0.
 *
 * Fallback behavior: if SQL Server is unavailable, logs a warning and skips the
 * run — the next scheduled execution will retry automatically.
 */

const db = require('../db/sqlServer');
const slackAlertService = require('../services/slackAlertService');

const SLA_CHECK_INTERVAL_MS = 60 * 60 * 1000; // 1 hour

// Statuses that indicate a ticket is still open and subject to SLA enforcement
const CLOSED_STATUSES = ['resuelto', 'cerrado'];

// DRY: derive SQL list from CLOSED_STATUSES so there is a single source of truth.
// Adding a status to CLOSED_STATUSES automatically updates the SQL filter — no need
// to keep two lists in sync manually.
const CLOSED_STATUS_SQL = CLOSED_STATUSES.map(s => `'${s}'`).join(', ');

/**
 * Updates slaBreached = 1 for all open tickets whose slaDeadline has passed.
 * @param {object} fastifyInstance - Fastify server instance for structured logging
 * @returns {Promise<void>}
 */
const checkSlaBreaches = async (fastifyInstance) => {
  if (!db.isConfigured) {
    fastifyInstance.log.warn('SLA breach check skipped — DB not available');
    return;
  }

  try {
    const pool = await db.connect();
    const result = await pool.request().query(`
      UPDATE dbo.pqr_tickets
      SET slaBreached = 1
      WHERE slaDeadline < SYSUTCDATETIME()
        AND status NOT IN (${CLOSED_STATUS_SQL})
        AND slaBreached = 0
    `);

    const rowsAffected = result.rowsAffected?.[0] ?? 0;
    fastifyInstance.log.info({ rowsAffected }, 'SLA breach check completed');

    if (rowsAffected > 0) {
      await slackAlertService.sendAlert(
        'SLA Breach detectado',
        `${rowsAffected} ticket(s) de PQR superaron el SLA y fueron marcados como incumplidos.`,
        'critical'
      );
      // TODO: send per-ticket email alerts via transactionalEmailService.sendSlaBreachedEmail.
      // Requires a second SELECT after the UPDATE to fetch individual ticket details
      // (conversationId, subject, assigned agent email, hoursOverdue).
      // Pattern: for each breached ticket, use setImmediate + .catch(() => {}) — fire-and-forget.
      // Example:
      //   const breachedTickets = await fetchNewlyBreachedTickets(pool);
      //   breachedTickets.forEach(ticket => {
      //     setImmediate(() => {
      //       transactionalEmailService.sendSlaBreachedEmail(ticket.agentEmail, {
      //         conversationId: ticket.id,
      //         subject: ticket.subject || 'Sin asunto',
      //         agentName: ticket.agentName,
      //         hoursOverdue: ticket.hoursOverdue,
      //       }).catch(() => {});
      //     });
      //   });
    }
  } catch (err) {
    fastifyInstance.log.error({ err }, 'SLA breach check failed');
  }
};

/**
 * Registers the SLA breach checker job on startup.
 * Runs once immediately, then every SLA_CHECK_INTERVAL_MS.
 *
 * @param {object} fastifyInstance - Fastify server instance (for structured logging)
 * @returns {NodeJS.Timeout} The interval ID (useful for cleanup in tests)
 */
const startSlaBreachChecker = (fastifyInstance) => {
  // Run once on startup so we don't wait a full hour for the first check
  checkSlaBreaches(fastifyInstance);

  const intervalId = setInterval(
    () => checkSlaBreaches(fastifyInstance),
    SLA_CHECK_INTERVAL_MS
  );

  fastifyInstance.log.info(
    { intervalMs: SLA_CHECK_INTERVAL_MS },
    'SLA breach checker started'
  );

  return intervalId;
};

module.exports = { startSlaBreachChecker };
