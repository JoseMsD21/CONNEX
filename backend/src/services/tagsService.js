const { v4: uuidv4 } = require('uuid');
const db = require('../db/sqlServer');

// ---------------------------------------------------------------------------
// In-memory fallback — used when SQL Server is not configured
// ---------------------------------------------------------------------------
const inMemoryTags = [];
const inMemoryConversationTags = [];

// ---------------------------------------------------------------------------
// Tag CRUD
// ---------------------------------------------------------------------------

async function getTags(tenantId) {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const result = await pool.request()
        .input('tenantId', db.mssql.NVarChar(50), tenantId)
        .query(`
          SELECT id, tenantId, name, color, createdAt, updatedAt
          FROM dbo.tags
          WHERE tenantId = @tenantId
          ORDER BY name ASC
        `);
      return result.recordset;
    } catch (err) {
      console.warn('DB getTags failed, falling back to memory:', err.message);
    }
  }
  return inMemoryTags.filter(t => t.tenantId === tenantId);
}

async function createTag(tenantId, { name, color = '#6B7280' }) {
  const now = new Date().toISOString();
  const newTag = { id: uuidv4(), tenantId, name, color, createdAt: now, updatedAt: now };

  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      await pool.request()
        .input('id',       db.mssql.NVarChar(50),  newTag.id)
        .input('tenantId', db.mssql.NVarChar(50),  tenantId)
        .input('name',     db.mssql.NVarChar(100), name)
        .input('color',    db.mssql.NVarChar(20),  color)
        .query(`
          INSERT INTO dbo.tags(id, tenantId, name, color)
          VALUES (@id, @tenantId, @name, @color)
        `);
      return newTag;
    } catch (err) {
      console.warn('DB createTag failed, falling back to memory:', err.message);
    }
  }
  inMemoryTags.push(newTag);
  return newTag;
}

async function updateTag(tagId, tenantId, { name, color }) {
  const now = new Date().toISOString();

  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      await pool.request()
        .input('id',       db.mssql.NVarChar(50),  tagId)
        .input('tenantId', db.mssql.NVarChar(50),  tenantId)
        .input('name',     db.mssql.NVarChar(100), name  ?? null)
        .input('color',    db.mssql.NVarChar(20),  color ?? null)
        .input('updatedAt',db.mssql.DateTime2,     new Date(now))
        .query(`
          UPDATE dbo.tags
          SET
            name      = COALESCE(@name,  name),
            color     = COALESCE(@color, color),
            updatedAt = @updatedAt
          WHERE id = @id AND tenantId = @tenantId
        `);
      const res = await pool.request()
        .input('id', db.mssql.NVarChar(50), tagId)
        .query('SELECT id, tenantId, name, color, createdAt, updatedAt FROM dbo.tags WHERE id = @id');
      return res.recordset[0] ?? null;
    } catch (err) {
      console.warn('DB updateTag failed, falling back to memory:', err.message);
    }
  }
  const idx = inMemoryTags.findIndex(t => t.id === tagId && t.tenantId === tenantId);
  if (idx === -1) return null;
  if (name)  inMemoryTags[idx].name  = name;
  if (color) inMemoryTags[idx].color = color;
  inMemoryTags[idx].updatedAt = now;
  return inMemoryTags[idx];
}

// Removes associations scoped to the tenant — JOIN prevents cross-tenant cascade.
async function deleteTagAssociationsInDb(tx, tagId, tenantId) {
  await tx.request()
    .input('tagId',    db.mssql.NVarChar(50), tagId)
    .input('tenantId', db.mssql.NVarChar(50), tenantId)
    .query(`
      DELETE ct
      FROM dbo.conversation_tags ct
      JOIN dbo.tags t ON ct.tagId = t.id
      WHERE ct.tagId = @tagId AND t.tenantId = @tenantId
    `);
}

async function deleteTagRowInDb(tx, tagId, tenantId) {
  const res = await tx.request()
    .input('id',       db.mssql.NVarChar(50), tagId)
    .input('tenantId', db.mssql.NVarChar(50), tenantId)
    .query('DELETE FROM dbo.tags WHERE id = @id AND tenantId = @tenantId');
  return (res.rowsAffected[0] ?? 0) > 0;
}

// AUDIT-MEDIO Hallazgo 2: the association DELETE and the tag DELETE used to run
// as two independent statements — if the second failed, the first stayed applied,
// leaving conversation_tags rows orphaned from a tag that still existed nowhere
// else. Wrapping both in one transaction makes the operation all-or-nothing.
async function deleteTagInDb(pool, tagId, tenantId) {
  const tx = pool.transaction();
  await tx.begin();
  try {
    await deleteTagAssociationsInDb(tx, tagId, tenantId);
    const deleted = await deleteTagRowInDb(tx, tagId, tenantId);
    await tx.commit();
    return deleted;
  } catch (txErr) {
    try { await tx.rollback(); } catch (_) { /* already rolled back */ }
    throw txErr;
  }
}

async function deleteTag(tagId, tenantId) {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      return await deleteTagInDb(pool, tagId, tenantId);
    } catch (err) {
      console.warn('DB deleteTag failed, falling back to memory:', err.message);
    }
  }
  const idx = inMemoryTags.findIndex(t => t.id === tagId && t.tenantId === tenantId);
  if (idx === -1) return false;
  inMemoryTags.splice(idx, 1);
  const ctIdx = inMemoryConversationTags.findIndex(ct => ct.tagId === tagId);
  if (ctIdx !== -1) inMemoryConversationTags.splice(ctIdx, 1);
  return true;
}

// ---------------------------------------------------------------------------
// Conversation ↔ Tag associations
// ---------------------------------------------------------------------------

async function getTagsForConversation(conversationId, tenantId) {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const result = await pool.request()
        .input('conversationId', db.mssql.NVarChar(50), conversationId)
        .input('tenantId',       db.mssql.NVarChar(50), tenantId)
        .query(`
          SELECT t.id, t.tenantId, t.name, t.color
          FROM dbo.conversation_tags ct
          JOIN dbo.tags t ON ct.tagId = t.id
          WHERE ct.conversationId = @conversationId AND t.tenantId = @tenantId
          ORDER BY t.name ASC
        `);
      return result.recordset;
    } catch (err) {
      console.warn('DB getTagsForConversation failed, falling back to memory:', err.message);
    }
  }
  const tagIds = inMemoryConversationTags
    .filter(ct => ct.conversationId === conversationId)
    .map(ct => ct.tagId);
  return inMemoryTags.filter(t => tagIds.includes(t.id) && t.tenantId === tenantId);
}

async function addTagToConversation(conversationId, tagId, tenantId) {
  const now = new Date().toISOString();
  const id = uuidv4();

  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      // Idempotent — ignore if the association already exists
      await pool.request()
        .input('id',             db.mssql.NVarChar(50), id)
        .input('conversationId', db.mssql.NVarChar(50), conversationId)
        .input('tagId',          db.mssql.NVarChar(50), tagId)
        .input('tenantId',       db.mssql.NVarChar(50), tenantId)
        .query(`
          IF NOT EXISTS (
            SELECT 1 FROM dbo.conversation_tags
            WHERE conversationId = @conversationId AND tagId = @tagId
          )
            INSERT INTO dbo.conversation_tags(id, conversationId, tagId, tenantId)
            VALUES (@id, @conversationId, @tagId, @tenantId)
        `);
      return { id, conversationId, tagId, tenantId, createdAt: now };
    } catch (err) {
      console.warn('DB addTagToConversation failed, falling back to memory:', err.message);
    }
  }
  const exists = inMemoryConversationTags.some(
    ct => ct.conversationId === conversationId && ct.tagId === tagId,
  );
  if (exists) return null;
  const record = { id, conversationId, tagId, tenantId, createdAt: now };
  inMemoryConversationTags.push(record);
  return record;
}

async function removeTagFromConversation(conversationId, tagId) {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const res = await pool.request()
        .input('conversationId', db.mssql.NVarChar(50), conversationId)
        .input('tagId',          db.mssql.NVarChar(50), tagId)
        .query(`
          DELETE FROM dbo.conversation_tags
          WHERE conversationId = @conversationId AND tagId = @tagId
        `);
      return (res.rowsAffected[0] ?? 0) > 0;
    } catch (err) {
      console.warn('DB removeTagFromConversation failed, falling back to memory:', err.message);
    }
  }
  const idx = inMemoryConversationTags.findIndex(
    ct => ct.conversationId === conversationId && ct.tagId === tagId,
  );
  if (idx === -1) return false;
  inMemoryConversationTags.splice(idx, 1);
  return true;
}

async function getConversationsByTag(tagId, tenantId, { page = 0, pageSize = 20 } = {}) {
  const MAX_PAGE_SIZE = 100;
  const safePage = Math.max(0, page);
  const safeSize = Math.min(MAX_PAGE_SIZE, Math.max(1, pageSize));

  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const result = await pool.request()
        .input('tagId',    db.mssql.NVarChar(50), tagId)
        .input('tenantId', db.mssql.NVarChar(50), tenantId)
        .input('offset',   db.mssql.Int,          safePage * safeSize)
        .input('pageSize', db.mssql.Int,          safeSize)
        .query(`
          SELECT c.id, c.name, c.channel, c.status, c.lastMessage, c.createdAt
          FROM dbo.conversations c
          JOIN dbo.conversation_tags ct ON ct.conversationId = c.id
          WHERE ct.tagId = @tagId AND c.tenantId = @tenantId
          ORDER BY c.createdAt DESC
          OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY
        `);
      return result.recordset;
    } catch (err) {
      console.warn('DB getConversationsByTag failed, falling back to memory:', err.message);
    }
  }
  const convIds = inMemoryConversationTags
    .filter(ct => ct.tagId === tagId && ct.tenantId === tenantId)
    .map(ct => ct.conversationId);
  return convIds.slice(safePage * safeSize, safePage * safeSize + safeSize).map(id => ({ id }));
}

module.exports = {
  getTags,
  createTag,
  updateTag,
  deleteTag,
  getTagsForConversation,
  addTagToConversation,
  removeTagFromConversation,
  getConversationsByTag,
};
