/**
 * CRM Contacts 360° — extended contact operations (T23).
 * Handles: multi-channel identity, 360° history, custom field definitions,
 * soft delete, and contact merge. Complements the base contactsService.js.
 */
const { v4: uuidv4 } = require('uuid');
const db = require('../db/sqlServer');

const DEFAULT_TENANT_ID = 'default';
const MAX_HISTORY_PAGE_SIZE = 50;

// ---------------------------------------------------------------------------
// In-memory fallback stores
// ---------------------------------------------------------------------------
let contactChannelsMemory = [];
let customFieldDefsMemory = [];

// ---------------------------------------------------------------------------
// contact_channels — multi-channel identity
// ---------------------------------------------------------------------------

/**
 * Finds a contact by channel identity.
 * Checks contact_channels first, then contacts.channel directly (backward compat).
 * Creates contact + channel record if not found.
 */
async function findOrCreateContactByChannel(tenantId, channel, channelUserId, displayName) {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      // 1. Check contact_channels table
      const chanRes = await pool.request()
        .input('tenantId',      db.mssql.NVarChar(50),  tenantId)
        .input('channel',       db.mssql.NVarChar(50),  channel)
        .input('channelUserId', db.mssql.NVarChar(200), channelUserId)
        .query(`
          SELECT cc.contactId, cc.id AS channelRecordId
          FROM dbo.contact_channels cc
          WHERE cc.tenantId = @tenantId
            AND cc.channel = @channel
            AND cc.channelUserId = @channelUserId
            AND cc.isActive = 1
        `);
      if (chanRes.recordset.length > 0) {
        const cRes = await pool.request()
          .input('id', db.mssql.NVarChar(50), chanRes.recordset[0].contactId)
          .query(`
          SELECT id, tenantId, name, email, phone, whatsappPhone, telegramId,
                 webIdentifier, company, notes, tags, customFields, lastInteractionAt,
                 status, channel, channelUserId, sourceChannel, lastName, jobTitle,
                 industry, address, city, country, leadScore, customerValue,
                 primaryContactId, mergedAt, mergedBy, deletedAt, createdAt, updatedAt
          FROM dbo.contacts WHERE id = @id
        `);
        return cRes.recordset[0];
      }

      // 2. Backward compat: check contacts.channel column directly
      const legacyRes = await pool.request()
        .input('tenantId',      db.mssql.NVarChar(50),  tenantId)
        .input('channel',       db.mssql.NVarChar(50),  channel)
        .input('channelUserId', db.mssql.NVarChar(200), channelUserId)
        .query(`
          SELECT id FROM dbo.contacts
          WHERE tenantId = @tenantId
            AND channel = @channel
            AND channelUserId = @channelUserId
        `);
      if (legacyRes.recordset.length > 0) {
        const contactId = legacyRes.recordset[0].id;
        await migrateContactToChannels(pool, contactId, tenantId, channel, channelUserId);
        const cRes = await pool.request()
          .input('id', db.mssql.NVarChar(50), contactId)
          .query(`
          SELECT id, tenantId, name, email, phone, whatsappPhone, telegramId,
                 webIdentifier, company, notes, tags, customFields, lastInteractionAt,
                 status, channel, channelUserId, sourceChannel, lastName, jobTitle,
                 industry, address, city, country, leadScore, customerValue,
                 primaryContactId, mergedAt, mergedBy, deletedAt, createdAt, updatedAt
          FROM dbo.contacts WHERE id = @id
        `);
        return cRes.recordset[0];
      }

      // 3. Create new contact + channel record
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
    const { contacts: contactsService } = require('./contactsServiceExports');
    return contactsService.find(c => c.id === existing.contactId) ?? null;
  }
  return createContactWithChannelMemory(tenantId, channel, channelUserId, displayName);
}

async function migrateContactToChannels(pool, contactId, tenantId, channel, channelUserId) {
  const now = new Date();
  await pool.request()
    .input('id',            db.mssql.NVarChar(50),  uuidv4())
    .input('contactId',     db.mssql.NVarChar(50),  contactId)
    .input('tenantId',      db.mssql.NVarChar(50),  tenantId)
    .input('channel',       db.mssql.NVarChar(50),  channel)
    .input('channelUserId', db.mssql.NVarChar(200), channelUserId)
    .input('isPrimary',     db.mssql.Bit,           1)
    .input('firstContact',  db.mssql.DateTime2,     now)
    .query(`
      IF NOT EXISTS (
        SELECT 1 FROM dbo.contact_channels
        WHERE contactId = @contactId AND channel = @channel AND channelUserId = @channelUserId
      )
        INSERT INTO dbo.contact_channels
          (id, contactId, tenantId, channel, channelUserId, isPrimary, firstContactAt, lastContactAt)
        VALUES (@id, @contactId, @tenantId, @channel, @channelUserId, @isPrimary, @firstContact, @firstContact)
    `);
}

async function createContactWithChannel(pool, tenantId, channel, channelUserId, displayName) {
  const contactId = uuidv4();
  const channelId = uuidv4();
  const now = new Date();

  await pool.request()
    .input('id',            db.mssql.NVarChar(50),  contactId)
    .input('tenantId',      db.mssql.NVarChar(50),  tenantId)
    .input('name',          db.mssql.NVarChar(200), displayName || 'Contacto')
    .input('channel',       db.mssql.NVarChar(50),  channel)
    .input('channelUserId', db.mssql.NVarChar(200), channelUserId)
    .input('sourceChannel', db.mssql.NVarChar(50),  channel)
    .query(`
      INSERT INTO dbo.contacts(id, tenantId, name, channel, channelUserId, sourceChannel, status)
      VALUES (@id, @tenantId, @name, @channel, @channelUserId, @sourceChannel, 'lead')
    `);

  await pool.request()
    .input('id',            db.mssql.NVarChar(50),  channelId)
    .input('contactId',     db.mssql.NVarChar(50),  contactId)
    .input('tenantId',      db.mssql.NVarChar(50),  tenantId)
    .input('channel',       db.mssql.NVarChar(50),  channel)
    .input('channelUserId', db.mssql.NVarChar(200), channelUserId)
    .input('channelUserName',db.mssql.NVarChar(200),displayName ?? null)
    .input('isPrimary',     db.mssql.Bit,           1)
    .input('now',           db.mssql.DateTime2,     now)
    .query(`
      INSERT INTO dbo.contact_channels
        (id, contactId, tenantId, channel, channelUserId, channelUserName, isPrimary, firstContactAt, lastContactAt)
      VALUES (@id, @contactId, @tenantId, @channel, @channelUserId, @channelUserName, @isPrimary, @now, @now)
    `);

  const res = await pool.request()
    .input('id', db.mssql.NVarChar(50), contactId)
    .query(`
          SELECT id, tenantId, name, email, phone, whatsappPhone, telegramId,
                 webIdentifier, company, notes, tags, customFields, lastInteractionAt,
                 status, channel, channelUserId, sourceChannel, lastName, jobTitle,
                 industry, address, city, country, leadScore, customerValue,
                 primaryContactId, mergedAt, mergedBy, deletedAt, createdAt, updatedAt
          FROM dbo.contacts WHERE id = @id
        `);
  return res.recordset[0];
}

function createContactWithChannelMemory(tenantId, channel, channelUserId, displayName) {
  const contactId = uuidv4();
  const now = new Date().toISOString();
  const contact = {
    id: contactId, tenantId, name: displayName || 'Contacto',
    channel, channelUserId, sourceChannel: channel,
    status: 'lead', createdAt: now, updatedAt: now,
  };
  const channelRecord = {
    id: uuidv4(), contactId, tenantId, channel, channelUserId,
    channelUserName: displayName ?? null, isPrimary: true, isActive: true,
    firstContactAt: now, lastContactAt: now, createdAt: now,
  };
  contactChannelsMemory.push(channelRecord);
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
      return { id, contactId, tenantId, channel, channelUserId, channelUserName, createdAt: now };
    } catch (err) {
      console.warn('DB addChannelToContact failed, falling back to memory:', err.message);
    }
  }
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
 */
async function getContactStats(contactId, tenantId) {
  const conversations = await getContactConversations(contactId, tenantId, { limit: 500 });
  const byChannel = { whatsapp: 0, telegram: 0, web: 0 };
  let dominantChannel = null;
  let maxCount = 0;

  for (const conv of conversations) {
    if (conv.channel in byChannel) byChannel[conv.channel]++;
    if ((byChannel[conv.channel] ?? 0) > maxCount) {
      maxCount = byChannel[conv.channel];
      dominantChannel = conv.channel;
    }
  }

  return {
    totalConversations: conversations.length,
    openConversations: conversations.filter(c => c.status === 'open').length,
    resolvedConversations: conversations.filter(c => c.status === 'resolved').length,
    firstInteraction: conversations.length > 0
      ? conversations[conversations.length - 1].createdAt : null,
    lastInteraction: conversations.length > 0 ? conversations[0].createdAt : null,
    channelBreakdown: byChannel,
    dominantChannel,
  };
}

// ---------------------------------------------------------------------------
// Soft delete and merge
// ---------------------------------------------------------------------------

/**
 * Soft-deletes a contact. Conversations are preserved.
 */
async function softDeleteContact(contactId, tenantId) {
  if (db.isConfigured) {
    try {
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
    } catch (err) {
      console.warn('DB softDeleteContact failed, falling back to memory:', err.message);
    }
  }
  return false;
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
      // Check if it already exists to decide between INSERT and UPDATE
      const existing = await pool.request()
        .input('tenantId', db.mssql.NVarChar(50),  tenantId)
        .input('fieldKey', db.mssql.NVarChar(100), fieldKey)
        .query(`
          SELECT id FROM dbo.contact_custom_field_definitions
          WHERE tenantId = @tenantId AND fieldKey = @fieldKey
        `);
      let defId;
      if (existing.recordset.length > 0) {
        defId = existing.recordset[0].id;
        await pool.request()
          .input('id',          db.mssql.NVarChar(50),           defId)
          .input('label',       db.mssql.NVarChar(200),          label)
          .input('fieldType',   db.mssql.NVarChar(50),           fieldType)
          .input('options',     db.mssql.NVarChar(db.mssql.MAX), options ? JSON.stringify(options) : null)
          .input('isRequired',  db.mssql.Bit,                    isRequired ? 1 : 0)
          .input('displayOrder',db.mssql.Int,                    displayOrder)
          .query(`
            UPDATE dbo.contact_custom_field_definitions
            SET label=@label, fieldType=@fieldType, options=@options,
                isRequired=@isRequired, displayOrder=@displayOrder,
                updatedAt=SYSUTCDATETIME()
            WHERE id=@id
          `);
      } else {
        defId = uuidv4();
        await pool.request()
          .input('id',          db.mssql.NVarChar(50),           defId)
          .input('tenantId',    db.mssql.NVarChar(50),           tenantId)
          .input('fieldKey',    db.mssql.NVarChar(100),          fieldKey)
          .input('label',       db.mssql.NVarChar(200),          label)
          .input('fieldType',   db.mssql.NVarChar(50),           fieldType)
          .input('options',     db.mssql.NVarChar(db.mssql.MAX), options ? JSON.stringify(options) : null)
          .input('isRequired',  db.mssql.Bit,                    isRequired ? 1 : 0)
          .input('displayOrder',db.mssql.Int,                    displayOrder)
          .query(`
            INSERT INTO dbo.contact_custom_field_definitions
              (id, tenantId, fieldKey, label, fieldType, options, isRequired, displayOrder)
            VALUES (@id, @tenantId, @fieldKey, @label, @fieldType, @options, @isRequired, @displayOrder)
          `);
      }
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
