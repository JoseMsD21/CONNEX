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

// In-memory fallback: tenantId → campaigns[]
const campaignsMemory    = new Map();
// In-memory fallback: campaignId → recipients[]
const recipientsMemory   = new Map();

const BATCH_SIZE          = 10;
const INTER_MESSAGE_DELAY = 300; // ms between individual sends within a batch

// ---------------------------------------------------------------------------
// Private helpers — DB
// ---------------------------------------------------------------------------

const insertCampaignToDb = async (pool, campaign) => {
  await pool.request()
    .input('id',          db.mssql.NVarChar(36),   campaign.id)
    .input('tenantId',    db.mssql.NVarChar(36),   campaign.tenantId)
    .input('name',        db.mssql.NVarChar(300),  campaign.name)
    .input('message',     db.mssql.NVarChar(db.mssql.MAX), campaign.message)
    .input('channel',     db.mssql.NVarChar(50),   campaign.channel)
    .input('scheduledAt', db.mssql.DateTime2,      campaign.scheduledAt || null)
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
    .input('id',     db.mssql.NVarChar(36),   recipientId)
    .input('sentAt', db.mssql.DateTime2,      new Date())
    .query(`UPDATE dbo.campaign_recipients SET status = 'sent', sentAt = @sentAt WHERE id = @id`);
};

const markRecipientFailedInDb = async (pool, recipientId, errorMessage) => {
  await pool.request()
    .input('id',    db.mssql.NVarChar(36),   recipientId)
    .input('error', db.mssql.NVarChar(500),  errorMessage.slice(0, 499))
    .query(`UPDATE dbo.campaign_recipients SET status = 'failed', error = @error WHERE id = @id`);
};

const insertRecipientsToDb = async (pool, rows) => {
  for (const row of rows) {
    await pool.request()
      .input('id',         db.mssql.NVarChar(36),  row.id)
      .input('campaignId', db.mssql.NVarChar(36),  row.campaignId)
      .input('contactId',  db.mssql.NVarChar(36),  row.contactId)
      .input('phone',      db.mssql.NVarChar(50),  row.phone || null)
      .query(`
        INSERT INTO dbo.campaign_recipients (id, campaignId, contactId, phone)
        VALUES (@id, @campaignId, @contactId, @phone)
      `);
  }
};

const deleteCampaignFromDb = async (pool, campaignId, tenantId) => {
  await pool.request()
    .input('id',       db.mssql.NVarChar(36), campaignId)
    .input('tenantId', db.mssql.NVarChar(36), tenantId)
    .query(`DELETE FROM dbo.campaigns WHERE id = @id AND tenantId = @tenantId AND status = 'draft'`);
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

/**
 * Splits recipients into batches of BATCH_SIZE and processes them in parallel
 * using Promise.allSettled, accumulating totals across all batches.
 */
const sendAllRecipients = async (recipients, messageText, waConfig, pool) => {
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
    // Delay between batches too — safety margin for Meta rate limits
    if (i + BATCH_SIZE < recipients.length) await sleep(INTER_MESSAGE_DELAY);
  }
  return { totalSent, totalFailed };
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
    status:         'draft',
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
      await insertRecipientsToDb(pool, rows);
      await updateCampaignStatusInDb(pool, campaignId, { recipientCount: rows.length });
      return { recipientCount: rows.length };
    } catch (err) {
      console.warn('campaignService.addRecipients: DB write failed, using memory:', err.message);
    }
  }

  recipientsMemory.set(campaignId, [...getMemoryRecipients(campaignId), ...rows]);
  const list        = getMemoryCampaigns(tenantId);
  const campaign    = list.find((c) => c.id === campaignId);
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
  if (!waConfig?.isConnected) {
    throw new Error('WhatsApp channel is not connected');
  }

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

  if (!campaign) throw new Error('Campaign not found');
  if (campaign.status !== 'draft') throw new Error('Only draft campaigns can be sent');

  const phoneRecipients = recipients.filter((r) => r.phone);

  // Mark campaign as 'sending' before dispatching — synchronous step
  if (pool) {
    await updateCampaignStatusInDb(pool, campaignId, {
      status:  'sending',
      sentAt:  new Date().toISOString(),
    }).catch((err) => console.warn('campaignService: status→sending DB failed:', err.message));
  } else if (campaign) {
    campaign.status = 'sending';
    campaign.sentAt = new Date().toISOString();
  }

  // Fire-and-forget: caller gets { started: true } while sending continues in background
  setImmediate(async () => {
    try {
      const { totalSent, totalFailed } = await sendAllRecipients(
        phoneRecipients, campaign.message, waConfig, pool
      );
      const finalStatus = totalFailed === phoneRecipients.length ? 'failed' : 'completed';
      if (pool) {
        await updateCampaignStatusInDb(pool, campaignId, {
          status: finalStatus, sentCount: totalSent, failedCount: totalFailed,
        }).catch((err) => console.warn('campaignService: finalStatus DB failed:', err.message));
      } else if (campaign) {
        campaign.status      = finalStatus;
        campaign.sentCount   = totalSent;
        campaign.failedCount = totalFailed;
      }
    } catch (err) {
      console.error('campaignService.sendCampaign background job failed:', err.message);
    }
  });

  return { started: true, recipientCount: phoneRecipients.length };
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
 * Deletes a draft campaign (status must be 'draft').
 * Returns { deleted: true } or throws if campaign is not a draft.
 */
async function deleteCampaign(tenantId, campaignId) {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const campaign = await selectCampaignFromDb(pool, campaignId, tenantId);
      if (!campaign) throw new Error('Campaign not found');
      if (campaign.status !== 'draft') throw new Error('Only draft campaigns can be deleted');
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
  if (campaign.status !== 'draft') throw new Error('Only draft campaigns can be deleted');
  campaignsMemory.set(tenantId, list.filter((c) => c.id !== campaignId));
  recipientsMemory.delete(campaignId);
  return { deleted: true };
}

module.exports = {
  createCampaign,
  addRecipients,
  sendCampaign,
  getCampaignStats,
  listCampaigns,
  deleteCampaign,
};
