/**
 * trialService.js — Free trial lifecycle management per tenant.
 *
 * Manages the 7-day trial period granted to every new tenant on registration.
 * Provides status queries (active, days remaining, expired) used by the billing
 * controller and any future gate that checks trial entitlements.
 *
 * Dual DB/memory pattern — all functions gracefully fall back to the in-memory
 * Map when SQL Server is unavailable, consistent with every other service.
 */

'use strict';

const { v4: uuidv4 } = require('uuid');
const db = require('../db/sqlServer');

const TRIAL_DAYS = 7;
const MS_PER_DAY = 86_400_000;

// In-memory fallback: tenantId → ISO string of trialEndsAt
const trialMemory = new Map();

// ---------------------------------------------------------------------------
// Private helpers
// ---------------------------------------------------------------------------

const computeTrialEndsAt = () =>
  new Date(Date.now() + TRIAL_DAYS * MS_PER_DAY).toISOString();

const buildTrialStatus = (trialEndsAt, plan) => {
  if (!trialEndsAt || plan !== 'trial') {
    return { active: false, daysRemaining: 0, expired: plan !== 'trial', trialEndsAt: null };
  }
  const msRemaining = new Date(trialEndsAt).getTime() - Date.now();
  const daysRemaining = Math.max(0, Math.ceil(msRemaining / MS_PER_DAY));
  const active = msRemaining > 0;
  return { active, daysRemaining, expired: !active, trialEndsAt };
};

const fetchTrialRowFromDb = async (pool, tenantId) => {
  const result = await pool.request()
    .input('tenantId', db.mssql.NVarChar(50), tenantId)
    .query('SELECT trialEndsAt, [plan] FROM dbo.tenants WHERE id = @tenantId');
  return result.recordset[0] || null;
};

const persistTrialToDb = async (pool, tenantId, trialEndsAt) => {
  await pool.request()
    .input('tenantId',    db.mssql.NVarChar(50),   tenantId)
    .input('trialEndsAt', db.mssql.DateTime2,       new Date(trialEndsAt))
    .input('plan',        db.mssql.NVarChar(50),    'trial')
    .query(`
      UPDATE dbo.tenants
      SET trialEndsAt = @trialEndsAt, [plan] = @plan
      WHERE id = @tenantId
    `);
};

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Sets trial end date for a newly registered tenant.
 * Called once from authController.register() — non-fatal if it fails.
 */
async function initTrial(tenantId) {
  const trialEndsAt = computeTrialEndsAt();
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      await persistTrialToDb(pool, tenantId, trialEndsAt);
      return;
    } catch (err) {
      console.warn('trialService.initTrial: DB failed, using memory fallback:', err.message);
    }
  }
  trialMemory.set(tenantId, trialEndsAt);
}

// TODO: when a periodic trial-expiry job is added here, call:
//   transactionalEmailService.sendTrialExpiringEmail(tenantOwnerEmail, tenantName, daysLeft)
// Use setImmediate + .catch(() => {}) — fire-and-forget, must not block the check loop.
// Suggested threshold: notify when daysLeft is in [1, 3, 7].

/**
 * Returns true if the tenant's trial period has not yet expired.
 */
async function isTrialActive(tenantId) {
  const status = await getTrialStatus(tenantId);
  return status.active;
}

/**
 * Returns the number of days remaining in the trial (0 if expired or not on trial).
 */
async function getTrialDaysRemaining(tenantId) {
  const status = await getTrialStatus(tenantId);
  return status.daysRemaining;
}

/**
 * Returns the full trial status object: { active, daysRemaining, expired, trialEndsAt }.
 */
async function getTrialStatus(tenantId) {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const row  = await fetchTrialRowFromDb(pool, tenantId);
      if (row) {
        const trialEndsAt = row.trialEndsAt ? new Date(row.trialEndsAt).toISOString() : null;
        return buildTrialStatus(trialEndsAt, row.plan || 'trial');
      }
    } catch (err) {
      console.warn('trialService.getTrialStatus: DB failed, using memory fallback:', err.message);
    }
  }
  const trialEndsAt = trialMemory.get(tenantId) || null;
  return buildTrialStatus(trialEndsAt, trialEndsAt ? 'trial' : 'free');
}

module.exports = {
  TRIAL_DAYS,
  initTrial,
  isTrialActive,
  getTrialDaysRemaining,
  getTrialStatus,
};
