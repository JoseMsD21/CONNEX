/**
 * campaignBlockRateChecker.js — Periodic job that pauses campaigns with high block rates.
 *
 * Runs every CHECK_INTERVAL_MS (default: 5 minutes).
 * Queries campaigns in 'sending' status and calculates the block rate
 * (failedCount / totalSent). If the block rate exceeds BLOCK_RATE_ALERT_THRESHOLD,
 * the campaign is flagged for cancellation and the tenant is notified via Socket.IO.
 *
 * Fallback: if SQL Server is unavailable, the check is skipped and logged as a warning.
 * The in-memory Map exported by campaignService is not accessible here because it is
 * module-private, so no in-memory iteration is possible — the next scheduled tick retries.
 */

'use strict';

const db = require('../db/sqlServer');

const BLOCK_RATE_ALERT_THRESHOLD = 0.015;   // 1.5 %
const CHECK_INTERVAL_MS          = 5 * 60 * 1000; // 5 minutes
const MAX_CAMPAIGNS_PER_TICK     = 50;      // prevent DB overload per run

// ---------------------------------------------------------------------------
// Private helpers
// ---------------------------------------------------------------------------

/**
 * Loads up to MAX_CAMPAIGNS_PER_TICK active sending campaigns from DB.
 * @param {object} pool - mssql connection pool
 * @returns {Promise<Array>}
 */
const fetchSendingCampaigns = async (pool) => {
  const result = await pool.request()
    .input('maxRows', db.mssql.Int, MAX_CAMPAIGNS_PER_TICK)
    .query(`
      SELECT TOP (@maxRows) id, tenantId, sentCount, failedCount
      FROM dbo.campaigns
      WHERE status = 'sending' AND failedCount > 0
    `);
  return result.recordset;
};

/**
 * Flags a campaign for cancellation by setting cancelRequested=1.
 * @param {object} pool - mssql connection pool
 * @param {string} campaignId
 */
const requestCampaignCancellation = async (pool, campaignId) => {
  await pool.request()
    .input('id', db.mssql.NVarChar(50), campaignId)
    .query(`UPDATE dbo.campaigns SET cancelRequested = 1 WHERE id = @id`);
};

/**
 * Emits a 'campaignBlockRateAlert' event to the tenant's Socket.IO room.
 * @param {Function} getIo - returns the Socket.IO server instance
 * @param {string} tenantId
 * @param {string} campaignId
 * @param {number} blockRate - decimal fraction, e.g. 0.023
 */
const emitBlockRateAlert = (getIo, tenantId, campaignId, blockRate) => {
  try {
    const io = getIo();
    if (!io) return;
    io.to(`tenant:${tenantId}`).emit('campaignBlockRateAlert', {
      campaignId,
      blockRate,
      pausedAt: new Date().toISOString(),
    });
  } catch (emitErr) {
    console.warn('campaignBlockRateChecker emit failed:', emitErr.message);
  }
};

// ---------------------------------------------------------------------------
// Core check — one tick
// ---------------------------------------------------------------------------

/**
 * Checks all sending campaigns and pauses those exceeding the block rate threshold.
 * @param {Function} getIo - returns the Socket.IO server instance (or null if unavailable)
 */
const checkCampaignBlockRates = async (getIo) => {
  if (!db.isConfigured) {
    console.warn('campaignBlockRateChecker skipped — DB not available');
    return;
  }

  const pool      = await db.connect();
  const campaigns = await fetchSendingCampaigns(pool);

  for (const campaign of campaigns) {
    const { id, tenantId, sentCount, failedCount } = campaign;
    const totalSent = (sentCount || 0) + (failedCount || 0);
    if (totalSent === 0) continue;

    const blockRate = failedCount / totalSent;
    if (blockRate <= BLOCK_RATE_ALERT_THRESHOLD) continue;

    await requestCampaignCancellation(pool, id);
    emitBlockRateAlert(getIo, tenantId, id, blockRate);
    console.warn(
      `Campaign ${id} paused: block rate ${(blockRate * 100).toFixed(1)}%`
    );
  }
};

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Starts the campaign block rate checker job.
 * Runs immediately on startup, then every CHECK_INTERVAL_MS.
 *
 * @param {Function} getIo - zero-argument function that returns the Socket.IO server
 * @returns {NodeJS.Timeout} The interval ID (useful for cleanup in tests)
 */
const startCampaignBlockRateChecker = (getIo) => {
  checkCampaignBlockRates(getIo).catch((err) => {
    console.error('campaignBlockRateChecker initial run error:', err.message);
  });

  const intervalId = setInterval(() => {
    checkCampaignBlockRates(getIo).catch((err) => {
      console.error('campaignBlockRateChecker error:', err.message);
    });
  }, CHECK_INTERVAL_MS);

  return intervalId;
};

module.exports = { startCampaignBlockRateChecker };
