const { v4: uuidv4 } = require('uuid');
const db = require('../db/sqlServer');
const cache = require('../utils/cacheManager');

const { DEFAULT_TENANT_ID } = require('../config/constants');

const buildQuickRepliesCacheKey = (tenantId) => `quick-replies:${tenantId}`;

// In-memory fallback: pre-seeded with the same three examples as the DB seed
// so the app behaves identically without SQL Server.
const inMemoryQuickReplies = [
  {
    id: 'qr-default-0001',
    tenantId: DEFAULT_TENANT_ID,
    shortcut: 'saludo',
    content: 'Hola, buen día. Gracias por contactarnos. ¿En qué podemos ayudarte hoy?',
    createdAt: '2024-01-01T00:00:00.000Z',
  },
  {
    id: 'qr-default-0002',
    tenantId: DEFAULT_TENANT_ID,
    shortcut: 'horario',
    content: 'Nuestro horario de atención es de lunes a viernes de 8:00 AM a 6:00 PM hora Colombia.',
    createdAt: '2024-01-01T00:00:00.000Z',
  },
  {
    id: 'qr-default-0003',
    tenantId: DEFAULT_TENANT_ID,
    shortcut: 'cierre',
    content: '¿Hay algo más en que pueda ayudarte? Ha sido un placer atenderte. ¡Hasta pronto!',
    createdAt: '2024-01-01T00:00:00.000Z',
  },
];

async function listQuickReplies(tenantId) {
  const cacheKey = buildQuickRepliesCacheKey(tenantId);
  const cached = await cache.get(cacheKey);
  if (cached) return cached;

  let result;
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const dbResult = await pool.request()
        .input('tenantId', db.mssql.NVarChar(50), tenantId)
        .query(`
          SELECT id, tenantId, shortcut, content, createdAt
          FROM dbo.quick_replies
          WHERE tenantId = @tenantId
          ORDER BY shortcut ASC
        `);
      result = dbResult.recordset;
    } catch (err) {
      console.warn('DB failed, falling back to memory (listQuickReplies):', err.message);
    }
  }

  if (!result) {
    result = inMemoryQuickReplies.filter(r => r.tenantId === tenantId);
  }

  await cache.set(cacheKey, result, cache.TTL_QUICK_REPLIES);
  return result;
}

async function createQuickReply(tenantId, shortcut, content) {
  const id = uuidv4();
  const createdAt = new Date().toISOString();

  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      await pool.request()
        .input('id',       db.mssql.NVarChar(50),  id)
        .input('tenantId', db.mssql.NVarChar(50),  tenantId)
        .input('shortcut', db.mssql.NVarChar(50),  shortcut)
        .input('content',  db.mssql.NVarChar(db.mssql.MAX), content)
        .query(`
          INSERT INTO dbo.quick_replies (id, tenantId, shortcut, content)
          VALUES (@id, @tenantId, @shortcut, @content)
        `);
      await cache.invalidate(buildQuickRepliesCacheKey(tenantId));
      return { id, tenantId, shortcut, content, createdAt };
    } catch (err) {
      console.warn('DB failed, falling back to memory (createQuickReply):', err.message);
    }
  }

  const newReply = { id, tenantId, shortcut, content, createdAt };
  inMemoryQuickReplies.push(newReply);
  await cache.invalidate(buildQuickRepliesCacheKey(tenantId));
  return newReply;
}

async function deleteQuickReply(id, tenantId) {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      // Verify ownership before deletion to return proper 404 vs success
      const found = await pool.request()
        .input('id',       db.mssql.NVarChar(50), id)
        .input('tenantId', db.mssql.NVarChar(50), tenantId)
        .query('SELECT id FROM dbo.quick_replies WHERE id = @id AND tenantId = @tenantId');
      if (!found.recordset[0]) return null;

      await pool.request()
        .input('id',       db.mssql.NVarChar(50), id)
        .input('tenantId', db.mssql.NVarChar(50), tenantId)
        .query('DELETE FROM dbo.quick_replies WHERE id = @id AND tenantId = @tenantId');
      await cache.invalidate(buildQuickRepliesCacheKey(tenantId));
      return { id };
    } catch (err) {
      console.warn('DB failed, falling back to memory (deleteQuickReply):', err.message);
    }
  }

  const index = inMemoryQuickReplies.findIndex(r => r.id === id && r.tenantId === tenantId);
  if (index === -1) return null;
  inMemoryQuickReplies.splice(index, 1);
  await cache.invalidate(buildQuickRepliesCacheKey(tenantId));
  return { id };
}

module.exports = { listQuickReplies, createQuickReply, deleteQuickReply };
