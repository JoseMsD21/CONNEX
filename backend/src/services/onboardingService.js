/**
 * onboardingService.js
 *
 * Checks the completion state of the tenant onboarding checklist.
 * Each flag is independent; isComplete is true only when all three pass.
 *
 * Dual DB/memory pattern: DB queries run when SQL Server is configured;
 * existing in-memory services are used as fallback so the app works without
 * a DB connection.
 */

const db = require('../db/sqlServer');
const channelStatusService = require('./channelStatusService');
const tenantMembersService = require('./tenantMembersService');
const quickRepliesService  = require('./quickRepliesService');

// A tenant starts with 1 member (the owner). Any additional member counts as invited.
const MIN_TEAM_SIZE_FOR_INVITED = 1;

// ─── DB helpers (each under 30 lines) ───────────────────────────────────────

/**
 * Returns true when the tenant has at least one active WhatsApp or Telegram channel in DB.
 *
 * @param {import('mssql').ConnectionPool} pool
 * @param {string} tenantId
 * @returns {Promise<boolean>}
 */
const checkChannelConnectedInDb = async (pool, tenantId) => {
  const waResult = await pool.request()
    .input('tenantId', db.mssql.NVarChar(50), tenantId)
    .query('SELECT COUNT(*) AS cnt FROM dbo.whatsapp_channels WHERE tenantId = @tenantId AND isActive = 1');

  if (waResult.recordset[0].cnt > 0) return true;

  const tgResult = await pool.request()
    .input('tenantId', db.mssql.NVarChar(50), tenantId)
    .query('SELECT COUNT(*) AS cnt FROM dbo.telegram_channels WHERE tenantId = @tenantId AND isActive = 1');

  return tgResult.recordset[0].cnt > 0;
};

/**
 * Returns the number of active tenant members from DB.
 *
 * @param {import('mssql').ConnectionPool} pool
 * @param {string} tenantId
 * @returns {Promise<number>}
 */
const countMembersInDb = async (pool, tenantId) => {
  const result = await pool.request()
    .input('tenantId', db.mssql.NVarChar(50), tenantId)
    .query('SELECT COUNT(*) AS cnt FROM dbo.tenant_members WHERE tenantId = @tenantId AND isActive = 1');
  return result.recordset[0].cnt;
};

/**
 * Returns true when the tenant has at least one quick reply in DB.
 *
 * @param {import('mssql').ConnectionPool} pool
 * @param {string} tenantId
 * @returns {Promise<boolean>}
 */
const checkQuickReplyCreatedInDb = async (pool, tenantId) => {
  const result = await pool.request()
    .input('tenantId', db.mssql.NVarChar(50), tenantId)
    .query('SELECT COUNT(*) AS cnt FROM dbo.quick_replies WHERE tenantId = @tenantId');
  return result.recordset[0].cnt > 0;
};

// ─── Memory fallback helpers ─────────────────────────────────────────────────

/**
 * Uses the channelStatusService to determine if any channel is connected
 * without querying the DB directly — that service already encapsulates the
 * per-channel in-memory config objects.
 *
 * @returns {Promise<boolean>}
 */
const checkChannelConnectedInMemory = async () => {
  const { channels } = await channelStatusService.getChannelsStatus();
  return channels.some((ch) => ch.isConnected);
};

/**
 * Uses tenantMembersService.getTenantMembers to count active members in memory.
 *
 * @param {string} tenantId
 * @returns {Promise<number>}
 */
const countMembersInMemory = async (tenantId) => {
  const members = await tenantMembersService.getTenantMembers(tenantId);
  return members.length;
};

/**
 * Uses quickRepliesService.listQuickReplies to check existence in memory.
 *
 * @param {string} tenantId
 * @returns {Promise<boolean>}
 */
const checkQuickReplyCreatedInMemory = async (tenantId) => {
  const replies = await quickRepliesService.listQuickReplies(tenantId);
  return replies.length > 0;
};

// ─── Public function ─────────────────────────────────────────────────────────

/**
 * Returns the onboarding status for a tenant.
 *
 * @param {string} tenantId
 * @returns {Promise<{ channelConnected: boolean, teamMemberInvited: boolean, quickReplyCreated: boolean, isComplete: boolean }>}
 */
async function getOnboardingStatus(tenantId) {
  let channelConnected  = false;
  let teamMemberCount   = 0;
  let quickReplyCreated = false;

  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      [channelConnected, teamMemberCount, quickReplyCreated] = await Promise.all([
        checkChannelConnectedInDb(pool, tenantId),
        countMembersInDb(pool, tenantId),
        checkQuickReplyCreatedInDb(pool, tenantId),
      ]);
    } catch (err) {
      console.warn('DB failed, falling back to memory (getOnboardingStatus):', err.message);
      [channelConnected, teamMemberCount, quickReplyCreated] = await Promise.all([
        checkChannelConnectedInMemory(),
        countMembersInMemory(tenantId),
        checkQuickReplyCreatedInMemory(tenantId),
      ]);
    }
  } else {
    [channelConnected, teamMemberCount, quickReplyCreated] = await Promise.all([
      checkChannelConnectedInMemory(),
      countMembersInMemory(tenantId),
      checkQuickReplyCreatedInMemory(tenantId),
    ]);
  }

  const teamMemberInvited = teamMemberCount > MIN_TEAM_SIZE_FOR_INVITED;
  const isComplete        = channelConnected && teamMemberInvited && quickReplyCreated;

  return { channelConnected, teamMemberInvited, quickReplyCreated, isComplete };
}

module.exports = { getOnboardingStatus };
