/**
 * CRM Contacts 360° — extended contact operations (T23).
 * Handles: multi-channel identity, 360° history, custom field definitions,
 * soft delete, and contact merge. Complements the base contactsService.js.
 */
const { v4: uuidv4 } = require('uuid');
const db = require('../db/sqlServer');
const { DEFAULT_TENANT_ID } = require('../config/constants');
// AUDIT-DEAD-04: keeps the Meilisearch "contacts" index in sync — no-op when
// MEILISEARCH_URL is unset.
const searchService = require('./searchService');

const MAX_HISTORY_PAGE_SIZE = 50;

// ---------------------------------------------------------------------------
// In-memory fallback stores
// ---------------------------------------------------------------------------
let contactChannelsMemory = [];
let customFieldDefsMemory = [];

// ---------------------------------------------------------------------------
// Search indexing (AUDIT-DEAD-04)
// ---------------------------------------------------------------------------

// Contacts have no credentials/tokens, so nothing needs to be stripped before
// indexing — unlike channel configs, which always go through omitFields().
const buildContactSearchDocument = (contact) => ({
  tenantId: contact.tenantId,
  name: contact.name,
  email: contact.email,
  phone: contact.phone,
  company: contact.company,
  sourceChannel: contact.sourceChannel,
});

// Fire-and-forget: never awaited by callers — a slow or unreachable Meilisearch
// instance must never delay a contact create/update response.
const indexContactForSearch = (contact) => {
  if (!contact?.id) return;
  searchService.indexDocument('contacts', contact.id, buildContactSearchDocument(contact))
    .catch(err => console.warn('searchService.indexDocument failed:', err.message));
};

// ---------------------------------------------------------------------------
// contact_channels — multi-channel identity
// ---------------------------------------------------------------------------

/**
 * Finds a contact by channel identity using contact_channels as the sole source
 * of truth (DB-BALA-01: legacy contacts.channel/channelUserId columns retired).
 * Creates contact + channel record if not found.
 */
async function findOrCreateContactByChannel(tenantId, channel, channelUserId, displayName) {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      // Single JOIN lookup — contact_channels is now the only identity store.
      // The backfill in initDb.js ensures legacy rows are already present here.
      const lookupRes = await pool.request()
        .input('tenantId',      db.mssql.NVarChar(50),  tenantId)
        .input('channel',       db.mssql.NVarChar(50),  channel)
        .input('channelUserId', db.mssql.NVarChar(200), channelUserId)
        .query(`
          SELECT c.id, c.tenantId, c.name, c.email, c.phone, c.whatsappPhone,
                 c.telegramId, c.webIdentifier, c.company, c.notes, c.tags,
                 c.customFields, c.lastInteractionAt, c.status,
                 c.sourceChannel, c.lastName, c.jobTitle,
                 c.industry, c.address, c.city, c.country, c.leadScore,
                 c.customerValue, c.primaryContactId, c.mergedAt, c.mergedBy,
                 c.deletedAt, c.createdAt, c.updatedAt
          FROM dbo.contact_channels cc
          JOIN dbo.contacts c ON c.id = cc.contactId
          WHERE cc.tenantId      = @tenantId
            AND cc.channel       = @channel
            AND cc.channelUserId = @channelUserId
            AND cc.isActive      = 1
        `);

      if (lookupRes.recordset.length > 0) {
        return lookupRes.recordset[0];
      }

      // Not found — create new contact + channel record
      return await createContactWithChannel(pool, tenantId, channel, channelUserId, displayName);
    } catch (err) {
      console.warn('DB findOrCreateContactByChannel failed, falling back to memory:', err.message);
    }
  }

  // Memory fallback: search by channel identity
  const existing = contactChannelsMemory.find(
    cc => cc.tenantId === tenantId && cc.channel === channel
      && cc.channelUserId === channelUserId && cc.isActive,
  );
  if (existing) {
    // Lazy require (function-scoped, NOT hoisted to module top) — contactsService.js
    // requires this module at module-load time (line 7, for softDeleteContact), so a
    // top-level require here would form a CommonJS circular import and one side would
    // receive an empty exports object depending on load order. Deferring to call time
    // guarantees both modules' module.exports are already fully populated in cache.
    // AUDIT-ARCH-01 (non-blocking, documented): this re-checks db.isConfigured
    // internally and may retry a failed SQL connection a second time when SQL
    // Server is down — acceptable, not fixed here, see docs/PENDING.md.
    const contactsService = require('./contactsService');
    return await contactsService.getContactById(existing.contactId, tenantId);
  }
  return createContactWithChannelMemory(tenantId, channel, channelUserId, displayName);
}

// Inserts contact + channel record inside a SQL Server transaction.
// contacts.channel and contacts.channelUserId are intentionally NOT written here
// (DB-BALA-01): contact_channels is the sole identity store as of Phase 4.
// If the channel INSERT fails, the contact INSERT is rolled back,
// preventing orphan contacts in dbo.contacts (DB-ALTO-02).
async function createContactWithChannel(pool, tenantId, channel, channelUserId, displayName) {
  const contactId = uuidv4();
  const channelId = uuidv4();
  const now = new Date();

  const transaction = pool.transaction();
  try {
    await transaction.begin();

    await transaction.request()
      .input('id',            db.mssql.NVarChar(50),  contactId)
      .input('tenantId',      db.mssql.NVarChar(50),  tenantId)
      .input('name',          db.mssql.NVarChar(200), displayName || 'Contacto')
      .input('sourceChannel', db.mssql.NVarChar(50),  channel)
      .query(`
        INSERT INTO dbo.contacts(id, tenantId, name, sourceChannel, status)
        VALUES (@id, @tenantId, @name, @sourceChannel, 'lead')
      `);

    await transaction.request()
      .input('id',             db.mssql.NVarChar(50),  channelId)
      .input('contactId',      db.mssql.NVarChar(50),  contactId)
      .input('tenantId',       db.mssql.NVarChar(50),  tenantId)
      .input('channel',        db.mssql.NVarChar(50),  channel)
      .input('channelUserId',  db.mssql.NVarChar(200), channelUserId)
      .input('channelUserName',db.mssql.NVarChar(200), displayName ?? null)
      .input('isPrimary',      db.mssql.Bit,           1)
      .input('now',            db.mssql.DateTime2,     now)
      .query(`
        INSERT INTO dbo.contact_channels
          (id, contactId, tenantId, channel, channelUserId, channelUserName, isPrimary, firstContactAt, lastContactAt)
        VALUES (@id, @contactId, @tenantId, @channel, @channelUserId, @channelUserName, @isPrimary, @now, @now)
      `);

    await transaction.commit();
  } catch (err) {
    try { await transaction.rollback(); } catch (_rollbackErr) { /* already rolled back */ }
    throw err; // re-throw so findOrCreateContactByChannel falls back to memory
  }

  // SELECT runs outside the transaction (already committed) using the pool directly.
  const res = await pool.request()
    .input('id', db.mssql.NVarChar(50), contactId)
    .query(`
      SELECT id, tenantId, name, email, phone, whatsappPhone, telegramId,
             webIdentifier, company, notes, tags, customFields, lastInteractionAt,
             status, sourceChannel, lastName, jobTitle,
             industry, address, city, country, leadScore, customerValue,
             primaryContactId, mergedAt, mergedBy, deletedAt, createdAt, updatedAt
      FROM dbo.contacts WHERE id = @id
    `);
  const contact = res.recordset[0];
  indexContactForSearch(contact);
  return contact;
}

function createContactWithChannelMemory(tenantId, channel, channelUserId, displayName) {
  const contactId = uuidv4();
  const now = new Date().toISOString();
  const channelRecord = {
    id: uuidv4(), contactId, tenantId, channel, channelUserId,
    channelUserName: displayName ?? null, isPrimary: true, isActive: true,
    firstContactAt: now, lastContactAt: now, createdAt: now,
  };
  contactChannelsMemory.push(channelRecord);
  // Same circular-import reasoning as the lazy require above — keep function-scoped.
  // Only minimal identity fields — contactsService.js owns the canonical contact
  // shape and builds the rest itself (AUDIT-ARCH-01). Never channel/channelUserId.
  const contact = require('./contactsService').registerContactInMemoryStore({
    id: contactId, tenantId, name: displayName || 'Contacto',
    status: 'lead', sourceChannel: channel,
  });
  indexContactForSearch(contact);
  return contact;
}

/**
 * Returns all active channels for a contact.
 */
async function getContactChannels(contactId, tenantId) {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const result = await pool.request()
        .input('contactId', db.mssql.NVarChar(50), contactId)
        .input('tenantId',  db.mssql.NVarChar(50), tenantId)
        .query(`
          SELECT id, contactId, tenantId, channel, channelUserId, channelUserName,
                 isPrimary, isActive, firstContactAt, lastContactAt, createdAt
          FROM dbo.contact_channels
          WHERE contactId = @contactId AND tenantId = @tenantId AND isActive = 1
          ORDER BY isPrimary DESC, firstContactAt ASC
        `);
      return result.recordset;
    } catch (err) {
      console.warn('DB getContactChannels failed, falling back to memory:', err.message);
    }
  }
  return contactChannelsMemory.filter(
    cc => cc.contactId === contactId && cc.tenantId === tenantId && cc.isActive,
  );
}

// AUDIT-DEAD-04: re-fetches the contact and reindexes it after a new channel
// identity is linked to it — keeps the "contacts" search index in sync with
// updates, not just creates. Fire-and-forget; caller never awaits this.
const reindexContactAfterChannelChange = async (pool, contactId, tenantId) => {
  const res = await pool.request()
    .input('id',       db.mssql.NVarChar(50), contactId)
    .input('tenantId', db.mssql.NVarChar(50), tenantId)
    .query(`
      SELECT id, tenantId, name, email, phone, company, sourceChannel
      FROM dbo.contacts WHERE id = @id AND tenantId = @tenantId
    `);
  indexContactForSearch(res.recordset[0]);
};

/**
 * Adds a new channel to an existing contact.
 */
async function addChannelToContact(contactId, tenantId, channel, channelUserId, channelUserName) {
  const now = new Date().toISOString();
  const id = uuidv4();

  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      await pool.request()
        .input('id',             db.mssql.NVarChar(50),  id)
        .input('contactId',      db.mssql.NVarChar(50),  contactId)
        .input('tenantId',       db.mssql.NVarChar(50),  tenantId)
        .input('channel',        db.mssql.NVarChar(50),  channel)
        .input('channelUserId',  db.mssql.NVarChar(200), channelUserId)
        .input('channelUserName',db.mssql.NVarChar(200), channelUserName ?? null)
        .input('now',            db.mssql.DateTime2,     new Date(now))
        .query(`
          INSERT INTO dbo.contact_channels
            (id, contactId, tenantId, channel, channelUserId, channelUserName,
             isPrimary, firstContactAt, lastContactAt)
          VALUES (@id, @contactId, @tenantId, @channel, @channelUserId, @channelUserName,
                  0, @now, @now)
        `);
      reindexContactAfterChannelChange(pool, contactId, tenantId)
        .catch(err => console.warn('searchService reindex failed:', err.message));
      return { id, contactId, tenantId, channel, channelUserId, channelUserName, createdAt: now };
    } catch (err) {
      console.warn('DB addChannelToContact failed, falling back to memory:', err.message);
    }
  }
  // Memory fallback intentionally does not reindex: this file's in-memory store
  // only holds contact_channels rows, not full contact fields (name/email/phone
  // live in contactsService.js's own in-memory array), so there is nothing
  // reliable to build a search document from without reaching into another
  // module's private state.
  const record = { id, contactId, tenantId, channel, channelUserId, channelUserName,
    isPrimary: false, isActive: true, firstContactAt: now, lastContactAt: now, createdAt: now };
  contactChannelsMemory.push(record);
  return record;
}

/**
 * Deactivates a channel link (soft delete of the association).
 */
async function removeChannelFromContact(channelRecordId, tenantId) {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const res = await pool.request()
        .input('id',       db.mssql.NVarChar(50), channelRecordId)
        .input('tenantId', db.mssql.NVarChar(50), tenantId)
        .query(`
          UPDATE dbo.contact_channels
          SET isActive = 0, updatedAt = SYSUTCDATETIME()
          WHERE id = @id AND tenantId = @tenantId
        `);
      return (res.rowsAffected[0] ?? 0) > 0;
    } catch (err) {
      console.warn('DB removeChannelFromContact failed, falling back to memory:', err.message);
    }
  }
  const idx = contactChannelsMemory.findIndex(
    cc => cc.id === channelRecordId && cc.tenantId === tenantId,
  );
  if (idx === -1) return false;
  contactChannelsMemory[idx].isActive = false;
  return true;
}

// ---------------------------------------------------------------------------
// 360° history and stats
// ---------------------------------------------------------------------------

/**
 * Returns paginated conversations for a contact across all channels.
 */
async function getContactConversations(contactId, tenantId, { page = 0, limit = 20, status } = {}) {
  const safeLimit = Math.min(MAX_HISTORY_PAGE_SIZE, Math.max(1, limit));
  const offset = Math.max(0, page) * safeLimit;

  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const req = pool.request()
        .input('tenantId',  db.mssql.NVarChar(50), tenantId)
        .input('contactId', db.mssql.NVarChar(50), contactId)
        .input('offset',    db.mssql.Int,          offset)
        .input('limit',     db.mssql.Int,          safeLimit);
      let where = 'WHERE c.tenantId = @tenantId AND c.primaryContactId = @contactId';
      if (status && status !== 'all') {
        req.input('status', db.mssql.NVarChar(20), status);
        where += ' AND c.status = @status';
      }
      const result = await req.query(`
        SELECT c.id, c.channel, c.status, c.lastMessage, c.createdAt, c.priority,
               u.username AS assignedAgentName
        FROM dbo.conversations c
        LEFT JOIN dbo.tenant_members tm ON c.assignedToMember = tm.id
        LEFT JOIN dbo.users u ON tm.userId = u.id
        ${where}
        ORDER BY c.createdAt DESC
        OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY
      `);
      return result.recordset;
    } catch (err) {
      console.warn('DB getContactConversations failed, falling back to memory:', err.message);
    }
  }
  return [];
}

/**
 * Returns computed 360° stats for a contact.
 * Aggregation runs in SQL to avoid the 500-row JS limit (DB-MEDIO-04).
 */
async function getContactStats(contactId, tenantId) {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      return await fetchContactStatsFromDb(pool, contactId, tenantId);
    } catch (err) {
      console.warn('DB getContactStats failed, falling back to memory:', err.message);
    }
  }
  return buildFallbackContactStats(contactId, tenantId);
}

async function fetchContactStatsFromDb(pool, contactId, tenantId) {
  const aggRes = await pool.request()
    .input('contactId', db.mssql.NVarChar(50), contactId)
    .input('tenantId',  db.mssql.NVarChar(50), tenantId)
    .query(`
      SELECT
        COUNT(*)                                                             AS totalConversations,
        SUM(CASE WHEN status = 'open'     THEN 1 ELSE 0 END)               AS openConversations,
        SUM(CASE WHEN status = 'resolved' THEN 1 ELSE 0 END)               AS resolvedConversations,
        MIN(createdAt)                                                       AS firstInteraction,
        MAX(createdAt)                                                       AS lastInteraction,
        SUM(CASE WHEN channel = 'whatsapp' THEN 1 ELSE 0 END)              AS whatsappCount,
        SUM(CASE WHEN channel = 'telegram' THEN 1 ELSE 0 END)              AS telegramCount,
        SUM(CASE WHEN channel = 'web'      THEN 1 ELSE 0 END)              AS webCount
      FROM dbo.conversations
      WHERE primaryContactId = @contactId AND tenantId = @tenantId
    `);

  const row = aggRes.recordset[0];
  const byChannel = {
    whatsapp: row.whatsappCount ?? 0,
    telegram: row.telegramCount ?? 0,
    web:      row.webCount      ?? 0,
  };
  const dominantChannel = resolveDominantChannel(byChannel);

  return {
    totalConversations:   row.totalConversations   ?? 0,
    openConversations:    row.openConversations     ?? 0,
    resolvedConversations:row.resolvedConversations ?? 0,
    firstInteraction:     row.firstInteraction      ?? null,
    lastInteraction:      row.lastInteraction       ?? null,
    channelBreakdown:     byChannel,
    dominantChannel,
  };
}

function resolveDominantChannel(byChannel) {
  let dominant = null;
  let maxCount = 0;
  for (const [ch, count] of Object.entries(byChannel)) {
    if (count > maxCount) { maxCount = count; dominant = ch; }
  }
  return dominant;
}

async function buildFallbackContactStats(contactId, tenantId) {
  // Memory fallback: conversations are not stored in-memory per contact,
  // so return zero-valued stats rather than loading all rows in JS.
  const byChannel = { whatsapp: 0, telegram: 0, web: 0 };
  return {
    totalConversations: 0,
    openConversations: 0,
    resolvedConversations: 0,
    firstInteraction: null,
    lastInteraction: null,
    channelBreakdown: byChannel,
    dominantChannel: null,
  };
}

// ---------------------------------------------------------------------------
// Soft delete and merge
// ---------------------------------------------------------------------------

/**
 * Soft-deletes a contact by stamping deletedAt (contacts.deletedAt already exists
 * in the schema — see IX_Contacts_Tenant_Status_Created). AUDIT-ALTO-03: a hard
 * DELETE here violates FK_ContactChannels_Contacts / FK_ContactPipeline_Contacts
 * whenever the contact has linked channels or pipeline rows (no ON DELETE CASCADE
 * on either), and when it doesn't, it silently orphans conversations.primaryContactId
 * (that column has no FK constraint at all). Never physically removing the row
 * avoids both failure modes and keeps the 360° history intact — reversible by design.
 *
 * This function assumes the caller already checked db.isConfigured — its only
 * caller, contactsService.deleteContact, owns the SQL-vs-memory decision and the
 * in-memory fallback (this module has no access to contactsService's in-memory
 * contacts array).
 */
async function softDeleteContact(contactId, tenantId) {
  const pool = await db.connect();
  const res = await pool.request()
    .input('id',        db.mssql.NVarChar(50), contactId)
    .input('tenantId',  db.mssql.NVarChar(50), tenantId)
    .input('deletedAt', db.mssql.DateTime2,    new Date())
    .query(`
      UPDATE dbo.contacts
      SET deletedAt = @deletedAt, updatedAt = SYSUTCDATETIME()
      WHERE id = @id AND tenantId = @tenantId AND deletedAt IS NULL
    `);
  return (res.rowsAffected[0] ?? 0) > 0;
}

// ---------------------------------------------------------------------------
// Custom field definitions
// ---------------------------------------------------------------------------

/**
 * Returns custom field definitions for a tenant.
 */
async function getCustomFieldDefinitions(tenantId) {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const result = await pool.request()
        .input('tenantId', db.mssql.NVarChar(50), tenantId)
        .query(`
          SELECT id, tenantId, fieldKey, label, fieldType, options,
                 isRequired, displayOrder, isActive, createdAt, updatedAt
          FROM dbo.contact_custom_field_definitions
          WHERE tenantId = @tenantId AND isActive = 1
          ORDER BY displayOrder ASC, createdAt ASC
        `);
      return result.recordset;
    } catch (err) {
      console.warn('DB getCustomFieldDefinitions failed, falling back to memory:', err.message);
    }
  }
  return customFieldDefsMemory.filter(d => d.tenantId === tenantId && d.isActive);
}

/**
 * Creates or updates a custom field definition for a tenant.
 * Uses fieldKey as the unique identifier within a tenant.
 */
async function upsertCustomFieldDefinition(tenantId, definition) {
  const { fieldKey, label, fieldType = 'text', options, isRequired = false, displayOrder = 0 } = definition;
  const now = new Date().toISOString();

  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const newId = uuidv4();
      const mergeResult = await pool.request()
        .input('id',          db.mssql.NVarChar(50),           newId)
        .input('tenantId',    db.mssql.NVarChar(50),           tenantId)
        .input('fieldKey',    db.mssql.NVarChar(100),          fieldKey)
        .input('label',       db.mssql.NVarChar(200),          label)
        .input('fieldType',   db.mssql.NVarChar(50),           fieldType)
        .input('options',     db.mssql.NVarChar(db.mssql.MAX), options ? JSON.stringify(options) : null)
        .input('isRequired',  db.mssql.Bit,                    isRequired ? 1 : 0)
        .input('displayOrder',db.mssql.Int,                    displayOrder)
        .query(`
          MERGE dbo.contact_custom_field_definitions WITH (HOLDLOCK) AS target
          USING (SELECT @tenantId AS tenantId, @fieldKey AS fieldKey) AS source
            ON (target.tenantId = source.tenantId AND target.fieldKey = source.fieldKey)
          WHEN MATCHED THEN
            UPDATE SET label        = @label,
                       fieldType    = @fieldType,
                       options      = @options,
                       isRequired   = @isRequired,
                       displayOrder = @displayOrder,
                       updatedAt    = SYSUTCDATETIME()
          WHEN NOT MATCHED THEN
            INSERT (id, tenantId, fieldKey, label, fieldType, options, isRequired, displayOrder)
            VALUES (@id, @tenantId, @fieldKey, @label, @fieldType, @options, @isRequired, @displayOrder)
          OUTPUT inserted.id;
        `);
      const defId = mergeResult.recordset[0].id;
      const res = await pool.request()
        .input('id', db.mssql.NVarChar(50), defId)
        .query(`
          SELECT id, tenantId, fieldKey, label, fieldType, options,
                 isRequired, displayOrder, isActive, createdAt, updatedAt
          FROM dbo.contact_custom_field_definitions WHERE id = @id
        `);
      return res.recordset[0];
    } catch (err) {
      console.warn('DB upsertCustomFieldDefinition failed, falling back to memory:', err.message);
    }
  }
  const idx = customFieldDefsMemory.findIndex(
    d => d.tenantId === tenantId && d.fieldKey === fieldKey,
  );
  const record = { id: uuidv4(), tenantId, fieldKey, label, fieldType,
    options, isRequired, displayOrder, isActive: true, createdAt: now, updatedAt: now };
  if (idx !== -1) { customFieldDefsMemory[idx] = record; }
  else { customFieldDefsMemory.push(record); }
  return record;
}

module.exports = {
  findOrCreateContactByChannel,
  getContactChannels,
  addChannelToContact,
  removeChannelFromContact,
  getContactConversations,
  getContactStats,
  softDeleteContact,
  getCustomFieldDefinitions,
  upsertCustomFieldDefinition,
};
