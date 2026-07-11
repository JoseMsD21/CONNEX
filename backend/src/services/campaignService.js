/**
 * campaignService.js — Bulk WhatsApp campaign management.
 *
 * Phase 6D: supports creating draft campaigns, adding recipients, firing a
 * send (fire-and-forget per recipient in batches of 10 with 300 ms inter-message
 * delay), and reading stats.
 *
 * Anti-spam (Phase 6D+): opt-out list, hourly rate limiting, Meta 131026
 * auto-opt-out, and block-rate Socket.IO alerts.
 *
 * Dual DB/memory pattern: all operations degrade gracefully to in-process Maps
 * when SQL Server is not available.
 */

'use strict';

const { v4: uuidv4 } = require('uuid');
const db = require('../db/sqlServer');
const { sendWhatsAppMessage, getFullConfig } = require('./whatsappService');
const { emitBroadcast } = require('../utils/webhookHelper');
const { assertTenantScope } = require('../utils/tenantUtils');
// Required to resolve each contactId's connected WhatsApp phone before it is
// persisted as a campaign recipient — see resolveWhatsAppPhone() below.
const contactsService = require('./contactsService');
const crmContactsService = require('./crmContactsService');

// In-memory fallback: tenantId -> campaigns[]
const campaignsMemory  = new Map();
// In-memory fallback: campaignId -> recipients[]
const recipientsMemory = new Map();
// In-memory fallback: 'tenantId:phone' -> { tenantId, phone, reason, optedOutAt }
const optOutsMemory    = new Map();

const BATCH_SIZE             = 10;
const INTER_MESSAGE_DELAY    = 300;  // ms between individual sends within a batch
// SQL Server supports up to 1000 rows per INSERT VALUES statement; 500 is conservative.
const BULK_INSERT_CHUNK_SIZE = 500;
// Status constant used as the initial value for new campaign drafts.
const CAMPAIGN_DRAFT_STATUS  = 'draft';

// Anti-spam thresholds and Meta error codes
const BLOCK_RATE_ALERT_THRESHOLD    = 0.015;
const DEFAULT_HOURLY_RATE_LIMIT     = 1000;
const META_UNDELIVERABLE_ERROR_CODE = 131026;

// SEC-NEW-03: WhatsApp Business API rejects free-form text messages longer than
// 1024 characters. Validated in createCampaign — before any campaign or recipient
// row is written — so a non-compliant campaign can never reach addRecipients/sendCampaign
// and fail for every single recipient at send time.
const WHATSAPP_MAX_MESSAGE_LENGTH = 1024;

// Maximum contactIds accepted per POST /api/campaigns/:id/recipients call.
// Bounds both the bulk-insert chunking loop and the sequential phone-resolution
// loop (one contactsService/crmContactsService lookup per contactId) to a
// predictable size per request.
const MAX_RECIPIENTS_PER_CALL = 2000;

// ---------------------------------------------------------------------------
// Private helpers — DB
// ---------------------------------------------------------------------------

const insertCampaignToDb = async (pool, campaign) => {
  await pool.request()
    .input('id',          db.mssql.NVarChar(36),        campaign.id)
    .input('tenantId',    db.mssql.NVarChar(36),        campaign.tenantId)
    .input('name',        db.mssql.NVarChar(300),       campaign.name)
    .input('message',     db.mssql.NVarChar(db.mssql.MAX), campaign.message)
    .input('channel',     db.mssql.NVarChar(50),        campaign.channel)
    .input('scheduledAt', db.mssql.DateTime2,           campaign.scheduledAt || null)
    .query(`
      INSERT INTO dbo.campaigns (id, tenantId, name, message, channel, scheduledAt)
      VALUES (@id, @tenantId, @name, @message, @channel, @scheduledAt)
    `);
};

const selectCampaignFromDb = async (pool, campaignId, tenantId) => {
  const result = await pool.request()
    .input('id',       db.mssql.NVarChar(36), campaignId)
    .input('tenantId', db.mssql.NVarChar(36), tenantId)
    .query(`
      SELECT id, tenantId, name, message, channel, status,
             scheduledAt, sentAt, recipientCount, sentCount, failedCount,
             hourlyRateLimit, blockRate, createdAt
      FROM dbo.campaigns
      WHERE id = @id AND tenantId = @tenantId
    `);
  return result.recordset[0] || null;
};

const selectAllCampaignsFromDb = async (pool, tenantId) => {
  const result = await pool.request()
    .input('tenantId', db.mssql.NVarChar(36), tenantId)
    .query(`
      SELECT id, tenantId, name, message, channel, status,
             scheduledAt, sentAt, recipientCount, sentCount, failedCount,
             hourlyRateLimit, blockRate, createdAt
      FROM dbo.campaigns
      WHERE tenantId = @tenantId
      ORDER BY createdAt DESC
    `);
  return result.recordset;
};

const selectPendingRecipientsFromDb = async (pool, campaignId) => {
  const result = await pool.request()
    .input('campaignId', db.mssql.NVarChar(36), campaignId)
    .query(`
      SELECT id, contactId, phone, status
      FROM dbo.campaign_recipients
      WHERE campaignId = @campaignId AND status = 'pending'
    `);
  return result.recordset;
};

const updateCampaignStatusInDb = async (pool, campaignId, fields) => {
  const setClauses = [];
  const req = pool.request().input('id', db.mssql.NVarChar(36), campaignId);

  if (fields.status !== undefined) {
    setClauses.push('status = @status');
    req.input('status', db.mssql.NVarChar(50), fields.status);
  }
  if (fields.sentAt !== undefined) {
    setClauses.push('sentAt = @sentAt');
    req.input('sentAt', db.mssql.DateTime2, fields.sentAt ? new Date(fields.sentAt) : null);
  }
  if (fields.sentCount !== undefined) {
    setClauses.push('sentCount = @sentCount');
    req.input('sentCount', db.mssql.Int, fields.sentCount);
  }
  if (fields.failedCount !== undefined) {
    setClauses.push('failedCount = @failedCount');
    req.input('failedCount', db.mssql.Int, fields.failedCount);
  }
  if (fields.recipientCount !== undefined) {
    // BUGFIX (found while implementing POST /:id/recipients): this used to SET
    // recipientCount = @recipientCount, overwriting the column instead of
    // accumulating it. addRecipients()'s memory fallback already accumulates
    // (campaign.recipientCount = (campaign.recipientCount || 0) + rows.length);
    // the DB path silently diverged and lost prior counts whenever addRecipients
    // was called more than once for the same campaign (e.g. > MAX_RECIPIENTS_PER_CALL
    // contacts, added across multiple HTTP calls). Increment here to match memory.
    setClauses.push('recipientCount = recipientCount + @recipientCount');
    req.input('recipientCount', db.mssql.Int, fields.recipientCount);
  }

  if (setClauses.length === 0) return;
  await req.query(`UPDATE dbo.campaigns SET ${setClauses.join(', ')} WHERE id = @id`);
};

const markRecipientSentInDb = async (pool, recipientId) => {
  await pool.request()
    .input('id',     db.mssql.NVarChar(36), recipientId)
    .input('sentAt', db.mssql.DateTime2,    new Date())
    .query(`UPDATE dbo.campaign_recipients SET status = 'sent', sentAt = @sentAt WHERE id = @id`);
};

const markRecipientFailedInDb = async (pool, recipientId, errorMessage) => {
  await pool.request()
    .input('id',    db.mssql.NVarChar(36),  recipientId)
    .input('error', db.mssql.NVarChar(500), errorMessage.slice(0, 499))
    .query(`UPDATE dbo.campaign_recipients SET status = 'failed', error = @error WHERE id = @id`);
};

// Sets cancelRequested=1 so the sendAllRecipients loop stops between batches.
const setCancelRequestedInDb = async (pool, campaignId, tenantId) => {
  await pool.request()
    .input('id',       db.mssql.NVarChar(36), campaignId)
    .input('tenantId', db.mssql.NVarChar(36), tenantId)
    .query(`UPDATE dbo.campaigns SET cancelRequested = 1 WHERE id = @id AND tenantId = @tenantId`);
};

// Returns true when the campaign has been flagged for mid-flight cancellation.
const isCancelRequestedInDb = async (pool, campaignId) => {
  const result = await pool.request()
    .input('id', db.mssql.NVarChar(36), campaignId)
    .query(`SELECT cancelRequested FROM dbo.campaigns WHERE id = @id`);
  return result.recordset[0]?.cancelRequested === true;
};

// Builds a parameterized bulk INSERT statement for one chunk of recipient rows.
const buildBulkInsertQuery = (chunk) => {
  const valuePlaceholders = chunk.map((_, i) =>
    `(@id${i}, @campaignId${i}, @contactId${i}, @phone${i})`
  ).join(',\n        ');
  return `INSERT INTO dbo.campaign_recipients (id, campaignId, contactId, phone)
    VALUES ${valuePlaceholders}`;
};

// Executes a single bulk INSERT for one chunk (max BULK_INSERT_CHUNK_SIZE rows).
const insertChunkToDb = async (pool, chunk) => {
  const req = pool.request();
  chunk.forEach((row, i) => {
    req.input(`id${i}`,         db.mssql.NVarChar(36), row.id);
    req.input(`campaignId${i}`, db.mssql.NVarChar(36), row.campaignId);
    req.input(`contactId${i}`,  db.mssql.NVarChar(36), row.contactId);
    req.input(`phone${i}`,      db.mssql.NVarChar(50), row.phone || null);
  });
  await req.query(buildBulkInsertQuery(chunk));
};

// Inserts all recipient rows in chunks to avoid exceeding SQL Server's parameter limit.
// One failed chunk aborts the remaining inserts — callers should wrap in a transaction.
const insertRecipientsToDb = async (pool, rows) => {
  for (let i = 0; i < rows.length; i += BULK_INSERT_CHUNK_SIZE) {
    const chunk = rows.slice(i, i + BULK_INSERT_CHUNK_SIZE);
    await insertChunkToDb(pool, chunk);
  }
};

const deleteCampaignFromDb = async (pool, campaignId, tenantId) => {
  await pool.request()
    .input('id',       db.mssql.NVarChar(36), campaignId)
    .input('tenantId', db.mssql.NVarChar(36), tenantId)
    .query(`DELETE FROM dbo.campaigns WHERE id = @id AND tenantId = @tenantId AND status = '${CAMPAIGN_DRAFT_STATUS}'`);
};

// ---------------------------------------------------------------------------
// Private helpers — memory fallback
// ---------------------------------------------------------------------------

const getMemoryCampaigns = (tenantId) => campaignsMemory.get(tenantId) || [];

const setMemoryCampaign = (tenantId, campaign) => {
  const existing = getMemoryCampaigns(tenantId).filter((c) => c.id !== campaign.id);
  campaignsMemory.set(tenantId, [...existing, campaign]);
};

const getMemoryRecipients = (campaignId) => recipientsMemory.get(campaignId) || [];

// Delays execution by ms milliseconds — used between sends to respect Meta rate limits.
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// ---------------------------------------------------------------------------
// Private helpers — anti-spam: opt-out DB operations
// ---------------------------------------------------------------------------

// Idempotent INSERT — ignores UNIQUE constraint violations so re-opting out is safe.
const insertOptOutToDb = async (pool, tenantId, phone, reason) => {
  try {
    await pool.request()
      .input('id',       db.mssql.NVarChar(36),  uuidv4())
      .input('tenantId', db.mssql.NVarChar(36),  tenantId)
      .input('phone',    db.mssql.NVarChar(50),  phone)
      .input('reason',   db.mssql.NVarChar(200), reason || null)
      .query(`
        INSERT INTO dbo.campaign_optouts (id, tenantId, phone, reason)
        VALUES (@id, @tenantId, @phone, @reason)
      `);
  } catch (err) {
    // Swallow UNIQUE constraint violation (error number 2627 in SQL Server) — idempotent
    if (!err.message?.includes('UNIQUE') && !err.number === 2627) throw err;
  }
};

// ---------------------------------------------------------------------------
// Private helpers — anti-spam: block rate alert
// ---------------------------------------------------------------------------

/**
 * Emits a campaignBlockRateAlert Socket.IO event to the tenant room.
 * Silent no-op when no server reference is available.
 */
const emitBlockRateAlert = (server, tenantId, campaignId, blockRate) => {
  emitBroadcast(server, 'campaignBlockRateAlert', {
    tenantId,
    campaignId,
    blockRate,
    detectedAt: new Date().toISOString(),
  });
};

// ---------------------------------------------------------------------------
// Private helpers — send batch
// ---------------------------------------------------------------------------

/**
 * Sends one recipient's message via WhatsApp, then updates its status in DB or memory.
 * Auto-opts-out the phone on Meta error 131026.
 * Returns 'sent' or 'failed'.
 */
const sendOneRecipient = async (recipient, messageText, waConfig, pool, tenantId) => {
  try {
    await sendWhatsAppMessage(recipient.phone, messageText, waConfig);
    if (pool) {
      await markRecipientSentInDb(pool, recipient.id).catch((err) =>
        console.warn('campaignService: markRecipientSent DB failed:', err.message)
      );
    } else {
      const list = getMemoryRecipients(recipient.campaignId);
      const idx  = list.findIndex((r) => r.id === recipient.id);
      if (idx !== -1) list[idx] = { ...list[idx], status: 'sent', sentAt: new Date().toISOString() };
    }
    return 'sent';
  } catch (err) {
    const errMsg = err.message || 'Unknown error';

    // Auto opt-out when Meta signals phone is permanently undeliverable
    const isMetaUndeliverable =
      err.code === META_UNDELIVERABLE_ERROR_CODE ||
      errMsg.includes(String(META_UNDELIVERABLE_ERROR_CODE));
    if (isMetaUndeliverable) {
      await addOptOut(tenantId, recipient.phone, 'meta_undeliverable').catch(() => {});
    }

    if (pool) {
      await markRecipientFailedInDb(pool, recipient.id, errMsg).catch((e) =>
        console.warn('campaignService: markRecipientFailed DB failed:', e.message)
      );
    } else {
      const list = getMemoryRecipients(recipient.campaignId);
      const idx  = list.findIndex((r) => r.id === recipient.id);
      if (idx !== -1) list[idx] = { ...list[idx], status: 'failed', error: errMsg };
    }
    return 'failed';
  }
};

// Checks whether the campaign should stop between batches (DB or memory path).
const isCancelled = async (pool, campaignId, tenantId) => {
  if (pool) return isCancelRequestedInDb(pool, campaignId).catch(() => false);
  const memoryCampaign = getMemoryCampaigns(tenantId).find((c) => c.id === campaignId);
  return Boolean(memoryCampaign?.cancelRequested);
};

/**
 * Splits recipients into batches of BATCH_SIZE, processes each sequentially,
 * enforces hourly rate limit and opt-out filtering per recipient, checks the
 * cancelRequested flag between batches, and emits block-rate alerts when needed.
 */
const sendAllRecipients = async (recipients, messageText, waConfig, pool, campaignId, tenantId, rateLimit, server) => {
  let totalSent   = 0;
  let totalFailed = 0;
  const totalRecipients = recipients.length;

  // AUDIT-BAJO (2026-07-03): load the opt-out list ONCE before the loop instead of
  // querying per recipient — this was an N+1 bottleneck (10k recipients = 10k queries).
  const optOutSet = await getOptOutPhoneSet(tenantId, pool);

  for (let i = 0; i < recipients.length; i += BATCH_SIZE) {
    // Rate limiting: count messages sent in the last hour before each batch
    const sentThisHour = await getHourlySentCount(tenantId, campaignId, pool);
    if (sentThisHour >= rateLimit) {
      console.warn(`campaignService: campaign ${campaignId} hourly rate limit (${rateLimit}) reached, pausing`);
      break;
    }

    const batch = recipients.slice(i, i + BATCH_SIZE);
    for (const recipient of batch) {
      // Skip recipients who have opted out — O(1) lookup against the pre-loaded Set
      if (optOutSet.has(recipient.phone)) continue;

      const outcome = await sendOneRecipient(recipient, messageText, waConfig, pool, tenantId);
      if (outcome === 'sent') {
        totalSent++;
      } else {
        totalFailed++;
        // Alert when block rate exceeds threshold after each failure
        if (totalRecipients > 0) {
          const blockRate = totalFailed / totalRecipients;
          if (blockRate > BLOCK_RATE_ALERT_THRESHOLD && server) {
            emitBlockRateAlert(server, tenantId, campaignId, blockRate);
          }
        }
      }
      await sleep(INTER_MESSAGE_DELAY);
    }

    // Check cancellation flag before proceeding to next batch
    if (i + BATCH_SIZE < recipients.length) {
      const cancelled = await isCancelled(pool, campaignId, tenantId);
      if (cancelled) {
        const batchNumber = Math.floor(i / BATCH_SIZE) + 1;
        console.warn(`campaignService: campaign ${campaignId} cancelled mid-flight after batch ${batchNumber}`);
        break;
      }
    }
  }
  return { totalSent, totalFailed };
};

// ---------------------------------------------------------------------------
// Private helpers — campaign lifecycle
// ---------------------------------------------------------------------------

const assertCampaignIsDraft = (campaign, action) => {
  if (campaign.status !== CAMPAIGN_DRAFT_STATUS) {
    throw new Error(`Only draft campaigns can be ${action}`);
  }
};

// SEC-NEW-03: rejects a campaign message that would fail on every send attempt
// because it exceeds WhatsApp Business API's 1024-character limit for free-form text.
const assertMessageWithinWhatsAppLimit = (message) => {
  if (typeof message === 'string' && message.length > WHATSAPP_MAX_MESSAGE_LENGTH) {
    throw new Error(
      `El mensaje excede el límite de ${WHATSAPP_MAX_MESSAGE_LENGTH} caracteres de WhatsApp Business API (actual: ${message.length})`
    );
  }
};

// Loads campaign and pending recipients from DB or memory.
const loadCampaignData = async (tenantId, campaignId) => {
  let pool       = null;
  let campaign   = null;
  let recipients = [];

  if (db.isConfigured) {
    try {
      pool       = await db.connect();
      campaign   = await selectCampaignFromDb(pool, campaignId, tenantId);
      recipients = await selectPendingRecipientsFromDb(pool, campaignId);
    } catch (err) {
      console.warn('campaignService.sendCampaign: DB read failed, using memory:', err.message);
      pool = null;
    }
  }

  if (!pool) {
    campaign   = getMemoryCampaigns(tenantId).find((c) => c.id === campaignId) || null;
    recipients = getMemoryRecipients(campaignId).filter((r) => r.status === 'pending');
  }

  return { pool, campaign, recipients };
};

// Transitions campaign status to 'sending' in DB or memory.
const markCampaignAsSending = async (pool, campaignId, campaign) => {
  const sentAt = new Date().toISOString();
  if (pool) {
    await updateCampaignStatusInDb(pool, campaignId, { status: 'sending', sentAt })
      .catch((err) => console.warn('campaignService: status->sending DB failed:', err.message));
  } else {
    campaign.status = 'sending';
    campaign.sentAt = sentAt;
  }
};

// Persists final campaign outcome ('completed' or 'failed') after all sends finish.
const finalizeCampaignStatus = async (pool, campaignId, campaign, totalSent, totalFailed, recipientCount) => {
  const finalStatus = totalFailed === recipientCount ? 'failed' : 'completed';
  if (pool) {
    await updateCampaignStatusInDb(pool, campaignId, {
      status: finalStatus, sentCount: totalSent, failedCount: totalFailed,
    }).catch((err) => console.warn('campaignService: finalStatus DB failed:', err.message));
  } else {
    campaign.status      = finalStatus;
    campaign.sentCount   = totalSent;
    campaign.failedCount = totalFailed;
  }
};

// ---------------------------------------------------------------------------
// Public API — opt-out management
// ---------------------------------------------------------------------------

/**
 * Returns true if the given phone is on the tenant's opt-out list.
 */
async function isOptedOut(tenantId, phone) {
  if (db.isConfigured) {
    try {
      const pool   = await db.connect();
      const result = await pool.request()
        .input('tenantId', db.mssql.NVarChar(36), tenantId)
        .input('phone',    db.mssql.NVarChar(50), phone)
        .query(`
          SELECT COUNT(*) AS cnt
          FROM dbo.campaign_optouts
          WHERE tenantId = @tenantId AND phone = @phone
        `);
      return (result.recordset[0]?.cnt ?? 0) > 0;
    } catch (err) {
      console.warn('campaignService.isOptedOut: DB failed, using memory:', err.message);
    }
  }
  return optOutsMemory.has(`${tenantId}:${phone}`);
}

/**
 * Adds a phone to the tenant's opt-out list. Idempotent — safe to call twice.
 */
async function addOptOut(tenantId, phone, reason) {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      await insertOptOutToDb(pool, tenantId, phone, reason);
      return;
    } catch (err) {
      console.warn('campaignService.addOptOut: DB failed, using memory:', err.message);
    }
  }
  optOutsMemory.set(`${tenantId}:${phone}`, {
    tenantId,
    phone,
    reason: reason || null,
    optedOutAt: new Date().toISOString(),
  });
}

/**
 * Returns all opt-out entries for the tenant ordered by optedOutAt descending.
 */
async function getOptOuts(tenantId) {
  if (db.isConfigured) {
    try {
      const pool   = await db.connect();
      const result = await pool.request()
        .input('tenantId', db.mssql.NVarChar(36), tenantId)
        .query(`
          SELECT id, tenantId, phone, reason, optedOutAt
          FROM dbo.campaign_optouts
          WHERE tenantId = @tenantId
          ORDER BY optedOutAt DESC
        `);
      return result.recordset;
    } catch (err) {
      console.warn('campaignService.getOptOuts: DB failed, using memory:', err.message);
    }
  }
  return [...optOutsMemory.values()]
    .filter((entry) => entry.tenantId === tenantId)
    .sort((a, b) => new Date(b.optedOutAt) - new Date(a.optedOutAt));
}

/**
 * Returns a Set with every opted-out phone for the tenant, in ONE query.
 *
 * AUDIT-BAJO (Auditoria Integral 2026-07-03): sendAllRecipients used to call
 * isOptedOut() once per recipient (N queries for N recipients). This function
 * is loaded once before the send loop so the check becomes an O(1) Set lookup.
 * Accepts an optional poolRef to reuse a connection the caller already opened.
 */
async function getOptOutPhoneSet(tenantId, poolRef) {
  if (db.isConfigured) {
    try {
      const pool   = poolRef || await db.connect();
      const result = await pool.request()
        .input('tenantId', db.mssql.NVarChar(36), tenantId)
        .query(`SELECT phone FROM dbo.campaign_optouts WHERE tenantId = @tenantId`);
      return new Set(result.recordset.map((row) => row.phone));
    } catch (err) {
      console.warn('campaignService.getOptOutPhoneSet: DB failed, using memory:', err.message);
    }
  }
  const phones = [...optOutsMemory.values()]
    .filter((entry) => entry.tenantId === tenantId)
    .map((entry) => entry.phone);
  return new Set(phones);
}

/**
 * Removes a phone from the opt-out list (re-consent flow).
 */
async function deleteOptOut(tenantId, phone) {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      await pool.request()
        .input('tenantId', db.mssql.NVarChar(36), tenantId)
        .input('phone',    db.mssql.NVarChar(50), phone)
        .query(`DELETE FROM dbo.campaign_optouts WHERE tenantId = @tenantId AND phone = @phone`);
      return { deleted: true };
    } catch (err) {
      console.warn('campaignService.deleteOptOut: DB failed, using memory:', err.message);
    }
  }
  optOutsMemory.delete(`${tenantId}:${phone}`);
  return { deleted: true };
}

// ---------------------------------------------------------------------------
// Public API — anti-spam: hourly rate counter
// ---------------------------------------------------------------------------

/**
 * Counts how many recipients of this campaign were successfully sent in the last hour.
 * Used to enforce the hourlyRateLimit before each batch.
 */
async function getHourlySentCount(tenantId, campaignId, poolRef) {
  if (db.isConfigured) {
    try {
      const pool = poolRef || await db.connect();
      const result = await pool.request()
        .input('campaignId', db.mssql.NVarChar(36), campaignId)
        .query(`
          SELECT COUNT(*) AS cnt
          FROM dbo.campaign_recipients
          WHERE campaignId = @campaignId
            AND sentAt > DATEADD(hour, -1, SYSUTCDATETIME())
            AND status = 'sent'
        `);
      return result.recordset[0]?.cnt ?? 0;
    } catch (err) {
      console.warn('campaignService.getHourlySentCount: DB failed, using memory:', err.message);
    }
  }
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  return getMemoryRecipients(campaignId)
    .filter((r) => r.status === 'sent' && r.sentAt && r.sentAt > oneHourAgo)
    .length;
}

// ---------------------------------------------------------------------------
// Public API — campaign CRUD
// ---------------------------------------------------------------------------

/**
 * Creates a campaign draft scoped to the given tenant.
 * Returns the new campaign object.
 */
async function createCampaign(tenantId, { name, message, channel = 'whatsapp', scheduledAt, hourlyRateLimit = DEFAULT_HOURLY_RATE_LIMIT, templateName = null } = {}) {
  // SEC-NEW-03: validate BEFORE building/persisting the campaign — a campaign that
  // fails this check must never reach the DB/memory store, and therefore can never
  // have recipients added to it via addRecipients().
  assertMessageWithinWhatsAppLimit(message);

  const campaign = {
    id:               uuidv4(),
    tenantId,
    name,
    message,
    channel,
    status:           CAMPAIGN_DRAFT_STATUS,
    scheduledAt:      scheduledAt || null,
    sentAt:           null,
    recipientCount:   0,
    sentCount:        0,
    failedCount:      0,
    // Anti-spam fields — mirrored from DB defaults
    hourlyRateLimit,
    blockRate:        0,
    templateName,
    createdAt:        new Date().toISOString(),
  };

  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      await insertCampaignToDb(pool, campaign);
      return campaign;
    } catch (err) {
      console.warn('campaignService.createCampaign: DB write failed, using memory:', err.message);
    }
  }

  setMemoryCampaign(tenantId, campaign);
  return campaign;
}

/**
 * Adds a list of recipients to a campaign. Each entry in `contactIds` may be either
 * a plain contactId string (legacy call shape — phone stays null, unresolved) or an
 * enriched { contactId, phone } object produced by resolveRecipientPhones() in
 * addRecipientsForCampaign(). Returns the recipientCount added by THIS call (not the
 * campaign's accumulated total — see updateCampaignStatusInDb's increment for that).
 */
async function addRecipients(tenantId, campaignId, contactIds) {
  const rows = contactIds.map((entry) => {
    const isEnriched = entry !== null && typeof entry === 'object';
    return {
      id:          uuidv4(),
      campaignId,
      contactId:   isEnriched ? entry.contactId : entry,
      phone:       isEnriched ? (entry.phone || null) : null,
      status:      'pending',
      isOptedOut:  false, // anti-spam flag; true = skip this recipient during send
    };
  });

  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      // AUD-06: wrap INSERTs + count UPDATE in a single transaction so a partial
      // failure never leaves orphan recipient rows without an updated recipientCount.
      const tx = pool.transaction();
      await tx.begin();
      try {
        await insertRecipientsToDb(tx, rows);
        await updateCampaignStatusInDb(tx, campaignId, { recipientCount: rows.length });
        await tx.commit();
      } catch (txErr) {
        try { await tx.rollback(); } catch (_) { /* already rolled back */ }
        throw txErr;
      }
      return { recipientCount: rows.length };
    } catch (err) {
      console.warn('campaignService.addRecipients: DB write failed, using memory:', err.message);
    }
  }

  recipientsMemory.set(campaignId, [...getMemoryRecipients(campaignId), ...rows]);
  const list     = getMemoryCampaigns(tenantId);
  const campaign = list.find((c) => c.id === campaignId);
  if (campaign) campaign.recipientCount = (campaign.recipientCount || 0) + rows.length;
  return { recipientCount: rows.length };
}

// Loads a single campaign scoped to the tenant, without its recipients
// (loadCampaignData() also fetches pending recipients, which addRecipientsForCampaign
// does not need).
const findCampaignById = async (tenantId, campaignId) => {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      return await selectCampaignFromDb(pool, campaignId, tenantId);
    } catch (err) {
      console.warn('campaignService.findCampaignById: DB read failed, using memory:', err.message);
    }
  }
  return getMemoryCampaigns(tenantId).find((c) => c.id === campaignId) || null;
};

/**
 * Resolves a contact's connected WhatsApp phone number.
 *
 * Checks contacts.whatsappPhone first (the dedicated, indexed CRM field — see
 * migrations/003_performance_indexes.sql). Falls back to contact_channels
 * (channel === 'whatsapp') because contacts created via an inbound WhatsApp
 * webhook (crmContactsService.findOrCreateContactByChannel) never populate
 * contacts.whatsappPhone — only the channel identity record's channelUserId.
 * Skipping that fallback would incorrectly exclude the most common real-world
 * case (a contact whose only WhatsApp trace is an inbound message).
 *
 * Returns null when the contact doesn't exist for the tenant, or has no
 * WhatsApp channel connected through either source.
 */
async function resolveWhatsAppPhone(tenantId, contactId) {
  const contact = await contactsService.getContactById(contactId, tenantId);
  if (!contact) return null;
  if (contact.whatsappPhone) return contact.whatsappPhone;

  const channels = await crmContactsService.getContactChannels(contactId, tenantId);
  const whatsappChannel = channels.find((c) => c.channel === 'whatsapp');
  return whatsappChannel ? whatsappChannel.channelUserId : null;
}

// Resolves WhatsApp phones for a batch of contactIds. Returns recipients enriched
// with { contactId, phone } ready for addRecipients(), plus a count of contactIds
// that were excluded (no connected WhatsApp channel, or contact not found for tenant).
const resolveRecipientPhones = async (tenantId, contactIds) => {
  const enriched = [];
  let skippedNoWhatsAppChannel = 0;

  for (const contactId of contactIds) {
    const phone = await resolveWhatsAppPhone(tenantId, contactId);
    if (phone) {
      enriched.push({ contactId, phone });
    } else {
      skippedNoWhatsAppChannel++;
    }
  }

  return { enriched, skippedNoWhatsAppChannel };
};

/**
 * Adds contacts as recipients to a draft campaign (POST /api/campaigns/:id/recipients).
 *
 * Validates the campaign exists, belongs to the tenant, and is still a draft, then
 * resolves each contactId's connected WhatsApp phone BEFORE calling addRecipients() —
 * closing the gap where addRecipients() alone persisted phone: null and relied on
 * "callers enrich", which nobody did because no HTTP layer ever called it. Contacts
 * without a connected WhatsApp channel are excluded (not failed) and reported back.
 *
 * @throws {Error} 'Campaign not found' | 'Only draft campaigns can be ...' (message
 *   text is translated to the exact Spanish contract wording by the controller).
 */
async function addRecipientsForCampaign(tenantId, campaignId, contactIds) {
  const campaign = await findCampaignById(tenantId, campaignId);
  if (!campaign) throw new Error('Campaign not found');

  // Defense-in-depth RLS check (ADR-013): findCampaignById already scopes its
  // query by tenantId, so campaign.tenantId will always equal tenantId here in
  // practice — this call is the first real production wiring of assertTenantScope,
  // per the recommendation in docs/ARCHITECTURE.md ADR-013.
  assertTenantScope(tenantId, campaign.tenantId);
  assertCampaignIsDraft(campaign, 'modified');

  const { enriched, skippedNoWhatsAppChannel } = await resolveRecipientPhones(tenantId, contactIds);
  await addRecipients(tenantId, campaignId, enriched);

  // addRecipients() only returns THIS batch's size, not the campaign's accumulated
  // total — re-read the campaign so both the DB path (recipientCount = recipientCount
  // + @n, see updateCampaignStatusInDb) and the memory path (which mutates the same
  // object reference in place) report the same accumulated-total shape.
  const updatedCampaign = await findCampaignById(tenantId, campaignId);
  const recipientCount  = updatedCampaign
    ? updatedCampaign.recipientCount
    : (campaign.recipientCount || 0) + enriched.length;

  return {
    recipientCount,
    added: enriched.length,
    skippedNoWhatsAppChannel,
  };
}

/**
 * Fires the campaign send — updates status to 'sending', iterates all pending
 * recipients with opt-out filtering and hourly rate limiting, then marks 'completed'.
 * Fire-and-forget: the function returns immediately after starting the async job.
 *
 * @param {string} tenantId
 * @param {string} campaignId
 * @param {object} [server] - Fastify server instance for Socket.IO block-rate alerts (optional)
 */
async function sendCampaign(tenantId, campaignId, server) {
  // AUDIT-MT-03 (residual): getFullConfig() defaults to DEFAULT_TENANT_ID when called
  // with no argument — every tenant's campaign would have sent through the 'default'
  // tenant's WhatsApp credentials instead of its own. tenantId is already resolved by
  // the caller (campaignController.sendCampaign), so pass it through explicitly.
  const waConfig = await getFullConfig(tenantId);
  if (!waConfig?.isConnected) throw new Error('WhatsApp channel is not connected');

  const { pool, campaign, recipients } = await loadCampaignData(tenantId, campaignId);
  if (!campaign) throw new Error('Campaign not found');
  assertCampaignIsDraft(campaign, 'sent');

  const phoneRecipients = recipients.filter((r) => r.phone);
  // GAP-CAMPAIGNS-01: reject before flipping status to 'sending' — otherwise the
  // campaign silently transitions to 'sending' then 'failed' in the background
  // (totalFailed(0) === recipientCount(0) in finalizeCampaignStatus) and the
  // caller of POST /:id/send never sees an error, just { started: true, recipientCount: 0 }.
  if (phoneRecipients.length === 0) {
    throw new Error('No hay destinatarios con WhatsApp conectado para enviar');
  }

  const rateLimit = campaign.hourlyRateLimit || DEFAULT_HOURLY_RATE_LIMIT;
  await markCampaignAsSending(pool, campaignId, campaign);

  // Fire-and-forget: caller gets { started: true } while sending continues in background
  setImmediate(async () => {
    try {
      const { totalSent, totalFailed } = await sendAllRecipients(
        phoneRecipients, campaign.message, waConfig, pool, campaignId, tenantId, rateLimit, server
      );
      await finalizeCampaignStatus(pool, campaignId, campaign, totalSent, totalFailed, phoneRecipients.length);
    } catch (err) {
      console.error('campaignService.sendCampaign background job failed:', err.message);
    }
  });

  return { started: true, recipientCount: phoneRecipients.length };
}

/**
 * Requests cancellation of an active campaign.
 * Sets cancelRequested=1 in DB; the sendAllRecipients loop checks this flag
 * between batches and stops if set. Safe to call on completed campaigns (no-op).
 */
async function cancelCampaign(tenantId, campaignId) {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      await setCancelRequestedInDb(pool, campaignId, tenantId);
      return { cancelled: true };
    } catch (err) {
      console.warn('campaignService.cancelCampaign: DB failed, using memory:', err.message);
    }
  }
  const campaign = getMemoryCampaigns(tenantId).find((c) => c.id === campaignId);
  if (campaign) campaign.cancelRequested = true;
  return { cancelled: true };
}

/**
 * Returns aggregated stats for a single campaign.
 */
async function getCampaignStats(tenantId, campaignId) {
  if (db.isConfigured) {
    try {
      const pool     = await db.connect();
      const campaign = await selectCampaignFromDb(pool, campaignId, tenantId);
      if (!campaign) return null;
      return buildStatsResponse(campaign);
    } catch (err) {
      console.warn('campaignService.getCampaignStats: DB read failed, using memory:', err.message);
    }
  }

  const campaign = getMemoryCampaigns(tenantId).find((c) => c.id === campaignId) || null;
  return campaign ? buildStatsResponse(campaign) : null;
}

const buildStatsResponse = (campaign) => ({
  id:             campaign.id,
  name:           campaign.name,
  status:         campaign.status,
  recipientCount: campaign.recipientCount,
  sentCount:      campaign.sentCount,
  failedCount:    campaign.failedCount,
  sentAt:         campaign.sentAt,
  createdAt:      campaign.createdAt,
});

/**
 * Lists all campaigns for a tenant, ordered by creation date descending.
 */
async function listCampaigns(tenantId) {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      return await selectAllCampaignsFromDb(pool, tenantId);
    } catch (err) {
      console.warn('campaignService.listCampaigns: DB read failed, using memory:', err.message);
    }
  }
  return [...getMemoryCampaigns(tenantId)].sort(
    (a, b) => new Date(b.createdAt) - new Date(a.createdAt)
  );
}

/**
 * Deletes a draft campaign (status must be CAMPAIGN_DRAFT_STATUS).
 * Returns { deleted: true } or throws if campaign is not a draft.
 */
async function deleteCampaign(tenantId, campaignId) {
  if (db.isConfigured) {
    try {
      const pool     = await db.connect();
      const campaign = await selectCampaignFromDb(pool, campaignId, tenantId);
      if (!campaign) throw new Error('Campaign not found');
      assertCampaignIsDraft(campaign, 'deleted');
      await deleteCampaignFromDb(pool, campaignId, tenantId);
      return { deleted: true };
    } catch (err) {
      if (err.message.includes('Only draft') || err.message.includes('not found')) throw err;
      console.warn('campaignService.deleteCampaign: DB failed, using memory:', err.message);
    }
  }

  const list     = getMemoryCampaigns(tenantId);
  const campaign = list.find((c) => c.id === campaignId);
  if (!campaign) throw new Error('Campaign not found');
  assertCampaignIsDraft(campaign, 'deleted');
  campaignsMemory.set(tenantId, list.filter((c) => c.id !== campaignId));
  recipientsMemory.delete(campaignId);
  return { deleted: true };
}

module.exports = {
  createCampaign,
  findCampaignById,
  addRecipients,
  addRecipientsForCampaign,
  sendCampaign,
  cancelCampaign,
  getCampaignStats,
  listCampaigns,
  deleteCampaign,
  // Anti-spam opt-out management
  isOptedOut,
  addOptOut,
  getOptOuts,
  getOptOutPhoneSet,
  deleteOptOut,
  // Exported for direct unit testing of the N+1 fix (AUDIT-BAJO 2026-07-03) —
  // verifies the opt-out query runs once regardless of recipient count.
  sendAllRecipients,
  // SEC-NEW-03: exported so callers (controller, tests) can reference the same
  // limit instead of hardcoding 1024 in multiple places.
  WHATSAPP_MAX_MESSAGE_LENGTH,
  // Exported so campaignRoutes.js's schema and campaignController.js's manual
  // validation share the same source of truth instead of duplicating 2000.
  MAX_RECIPIENTS_PER_CALL,
};
