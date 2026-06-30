/**
 * campaignService.js — Bulk WhatsApp campaign management.
 *
 * Phase 6D: supports creating draft campaigns, adding recipients, firing a
 * send (fire-and-forget per recipient in batches of 10 with 300 ms inter-message
 * delay), and reading stats.
 *
 * Dual DB/memory pattern: all operations degrade gracefully to in-process Maps
 * when SQL Server is not available.
 */

'use strict';

const { v4: uuidv4 } = require('uuid');
const db = require('../db/sqlServer');
const { sendWhatsAppMessage, getFullConfig } = require('./whatsappService');

// In-memory fallback: tenantId -> campaigns[]
const campaignsMemory  = new Map();
// In-memory fallback: campaignId -> recipients[]
const recipientsMemory = new Map();

const BATCH_SIZE             = 10;
const INTER_MESSAGE_DELAY    = 300;  // ms between individual sends within a batch
// SQL Server supports up to 1000 rows per INSERT VALUES statement; 500 is conservative.
const BULK_INSERT_CHUNK_SIZE = 500;
// Status constant used as the initial value for new campaign drafts.
const CAMPAIGN_DRAFT_STATUS  = 'draft';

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
             scheduledAt, sentAt, recipientCount, sentCount, failedCount, createdAt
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
             scheduledAt, sentAt, recipientCount, sentCount, failedCount, createdAt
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
    setClauses.push('recipientCount = @recipientCount');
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
// Private helpers — send batch
// ---------------------------------------------------------------------------

/**
 * Sends one recipient's message via WhatsApp, then updates its status in DB or memory.
 * Returns 'sent' or 'failed'.
 */
const sendOneRecipient = async (recipient, messageText, waConfig, pool) => {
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

/**
 * Processes one batch of recipients sequentially with a 300 ms delay between sends.
 * Returns { sentCount, failedCount } for the batch.
 */
const processBatch = async (batch, messageText, waConfig, pool) => {
  let sentCount   = 0;
  let failedCount = 0;
  for (const recipient of batch) {
    const outcome = await sendOneRecipient(recipient, messageText, waConfig, pool);
    if (outcome === 'sent') sentCount++;
    else failedCount++;
    await sleep(INTER_MESSAGE_DELAY);
  }
  return { sentCount, failedCount };
};

// Checks whether the campaign should stop between batches (DB or memory path).
const isCancelled = async (pool, campaignId, tenantId) => {
  if (pool) return isCancelRequestedInDb(pool, campaignId).catch(() => false);
  const memoryCampaign = getMemoryCampaigns(tenantId).find((c) => c.id === campaignId);
  return Boolean(memoryCampaign?.cancelRequested);
};

/**
 * Splits recipients into batches of BATCH_SIZE, processes each batch in parallel,
 * and checks the cancelRequested flag between batches to allow mid-flight stops.
 */
const sendAllRecipients = async (recipients, messageText, waConfig, pool, campaignId, tenantId = null) => {
  let totalSent   = 0;
  let totalFailed = 0;
  for (let i = 0; i < recipients.length; i += BATCH_SIZE) {
    const batch   = recipients.slice(i, i + BATCH_SIZE);
    const results = await Promise.allSettled(
      batch.map((r) => sendOneRecipient(r, messageText, waConfig, pool))
    );
    for (const r of results) {
      if (r.status === 'fulfilled' && r.value === 'sent') totalSent++;
      else totalFailed++;
    }
    // Check cancellation flag before sleeping — avoids unnecessary delay on last batch
    if (i + BATCH_SIZE < recipients.length) {
      await sleep(INTER_MESSAGE_DELAY);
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
// Public API
// ---------------------------------------------------------------------------

/**
 * Creates a campaign draft scoped to the given tenant.
 * Returns the new campaign object.
 */
async function createCampaign(tenantId, { name, message, channel = 'whatsapp', scheduledAt } = {}) {
  const campaign = {
    id:             uuidv4(),
    tenantId,
    name,
    message,
    channel,
    status:         CAMPAIGN_DRAFT_STATUS,
    scheduledAt:    scheduledAt || null,
    sentAt:         null,
    recipientCount: 0,
    sentCount:      0,
    failedCount:    0,
    createdAt:      new Date().toISOString(),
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
 * Adds a list of contactIds (with optional phone) to a campaign.
 * Returns the updated recipientCount.
 */
async function addRecipients(tenantId, campaignId, contactIds) {
  const rows = contactIds.map((contactId) => ({
    id:         uuidv4(),
    campaignId,
    contactId,
    phone:      null, // callers can enrich; sendCampaign skips recipients with no phone
    status:     'pending',
  }));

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

/**
 * Fires the campaign send — updates status to 'sending', iterates all pending
 * recipients in batches of 10 with 300 ms between sends, then marks 'completed'.
 * Fire-and-forget: the function returns immediately after starting the async job.
 */
async function sendCampaign(tenantId, campaignId) {
  const waConfig = await getFullConfig();
  if (!waConfig?.isConnected) throw new Error('WhatsApp channel is not connected');

  const { pool, campaign, recipients } = await loadCampaignData(tenantId, campaignId);
  if (!campaign) throw new Error('Campaign not found');
  assertCampaignIsDraft(campaign, 'sent');

  const phoneRecipients = recipients.filter((r) => r.phone);
  await markCampaignAsSending(pool, campaignId, campaign);

  // Fire-and-forget: caller gets { started: true } while sending continues in background
  setImmediate(async () => {
    try {
      const { totalSent, totalFailed } = await sendAllRecipients(
        phoneRecipients, campaign.message, waConfig, pool, campaignId, tenantId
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
  addRecipients,
  sendCampaign,
  cancelCampaign,
  getCampaignStats,
  listCampaigns,
  deleteCampaign,
};
