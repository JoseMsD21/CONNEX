// checkUsageLimits.js — Factory middleware that enforces per-tenant plan limits.
//
// Usage in routes:
//   preHandler: [auth, resolveTenant, checkUsageLimits('message')]
//
// Design decisions:
// - Fail-open: if the DB query itself fails, we log a warning and allow the
//   request through. Blocking all sends because of a transient DB error would
//   be worse than letting a few messages through over the limit.
// - Lazy cycle reset: if billingCycleResetAt is in the past we reset the
//   counter here before evaluating the limit, avoiding a separate cron job in Fase 5.
// - In-memory mode: billing is skipped entirely when SQL Server is not configured.

const db = require('../db/sqlServer');
const { sendError } = require('../utils/response');
const { v4: uuidv4 } = require('uuid');

const RESET_CYCLE_DAYS = 30;

// Resets the billing cycle counter for a tenant and records a cycle_reset event.
async function resetBillingCycle(pool, tenantId, previousCount) {
  const resetAt = new Date();
  resetAt.setDate(resetAt.getDate() + RESET_CYCLE_DAYS);

  await pool.request()
    .input('tenantId', db.mssql.NVarChar(50), tenantId)
    .input('resetAt', db.mssql.DateTime2, resetAt)
    .query(`
      UPDATE dbo.tenants
      SET currentMonthMessages = 0, billingCycleResetAt = @resetAt
      WHERE id = @tenantId
    `);

  await pool.request()
    .input('id', db.mssql.NVarChar(50), uuidv4())
    .input('tenantId', db.mssql.NVarChar(50), tenantId)
    .input('eventType', db.mssql.NVarChar(50), 'cycle_reset')
    .input('messageCount', db.mssql.Int, previousCount)
    .query(`
      INSERT INTO dbo.billing_events (id, tenantId, eventType, messageCount)
      VALUES (@id, @tenantId, @eventType, @messageCount)
    `);
}

// Records a limit_reached audit event and returns 429 to the caller.
async function blockLimitReached(pool, tenantId, current, max, reply) {
  try {
    await pool.request()
      .input('id', db.mssql.NVarChar(50), uuidv4())
      .input('tenantId', db.mssql.NVarChar(50), tenantId)
      .input('eventType', db.mssql.NVarChar(50), 'limit_reached')
      .input('messageCount', db.mssql.Int, current)
      .query(`
        INSERT INTO dbo.billing_events (id, tenantId, eventType, messageCount)
        VALUES (@id, @tenantId, @eventType, @messageCount)
      `);
  } catch (auditErr) {
    console.warn('checkUsageLimits: failed to record limit_reached event:', auditErr.message);
  }

  return reply.status(429).send({
    success: false,
    error: 'Plan limit reached',
    usage: { current, max },
    timestamp: new Date().toISOString(),
  });
}

// Reads the tenant's current usage row from the DB.
async function fetchTenantUsageRow(pool, tenantId) {
  const result = await pool.request()
    .input('tenantId', db.mssql.NVarChar(50), tenantId)
    .query(`
      SELECT maxMessagesPerMonth, currentMonthMessages, billingCycleResetAt
      FROM dbo.tenants
      WHERE id = @tenantId
    `);
  return result.recordset[0] || null;
}

/**
 * checkUsageLimits(eventType) — factory that returns a Fastify preHandler.
 *
 * @param {string} eventType - Billing event type string (e.g. 'message').
 *   Reserved for future differentiation; currently only 'message' is used.
 */
function checkUsageLimits(eventType) {
  return async function usageLimitHandler(request, reply) {
    // In-memory mode: billing checks are intentionally skipped.
    if (!db.isConfigured) {
      request.log.warn({ tenantId: request.tenantId, eventType }, 'checkUsageLimits: SQL not configured — billing check skipped (fallback mode)');
      return;
    }

    const tenantId = request.tenantId;
    if (!tenantId) {
      // resolveTenant should have blocked the request before reaching here.
      return sendError(reply, 'Tenant no resuelto', 400);
    }

    let pool;
    try {
      pool = await db.connect();
    } catch (connErr) {
      request.log.warn({ tenantId: request.tenantId, err: connErr.message }, 'checkUsageLimits: DB connection failed — allowing request through');
      return;
    }

    let usageRow;
    try {
      usageRow = await fetchTenantUsageRow(pool, tenantId);
    } catch (queryErr) {
      request.log.warn({ tenantId: request.tenantId, err: queryErr.message }, 'checkUsageLimits: usage query failed — allowing request through');
      return;
    }

    // Tenant row not found: allow through but log via the Fastify request pipeline
    // so the tenantId appears in structured logs with the request-id for tracing.
    // SEC-BAJO-01: console.warn bypasses Fastify's logger — swapped to request.log.warn
    // so this anomaly is observable in production log aggregators (e.g. Datadog, Loki).
    // This should never happen when the FK constraint on tenant_members.tenantId is
    // enforced, but a JWT with a stale tenantId could trigger it after a tenant deletion.
    if (!usageRow) {
      request.log.warn({ tenantId }, 'checkUsageLimits: tenant row not found in dbo.tenants — allowing request through (investigate stale JWT or missing tenant)');
      return;
    }

    let { maxMessagesPerMonth, currentMonthMessages, billingCycleResetAt } = usageRow;

    // Lazy cycle reset: if the reset date is in the past, reset now before checking.
    const cycleExpired = billingCycleResetAt && new Date(billingCycleResetAt) < new Date();
    if (cycleExpired) {
      try {
        await resetBillingCycle(pool, tenantId, currentMonthMessages);
        currentMonthMessages = 0;
      } catch (resetErr) {
        request.log.warn({ tenantId, err: resetErr.message }, 'checkUsageLimits: cycle reset failed — continuing with stale count');
      }
    }

    // Block if limit is reached or exceeded.
    if (currentMonthMessages >= maxMessagesPerMonth) {
      return blockLimitReached(pool, tenantId, currentMonthMessages, maxMessagesPerMonth, reply);
    }

    // Limit not reached — allow the request to continue.
  };
}

module.exports = checkUsageLimits;
