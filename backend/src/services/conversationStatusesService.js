const { v4: uuidv4 } = require('uuid');
const db = require('../db/sqlServer');

const { DEFAULT_TENANT_ID } = require('../config/constants');

// In-memory fallback: the six statuses seeded in the DB for the default tenant.
// sortOrder matches the DB seed values — UI renders them in this order.
const inMemoryStatuses = [
  { id: 'cs-default-001', tenantId: DEFAULT_TENANT_ID, name: 'Abierta',      color: '#3B82F6', isDefault: true,  sortOrder: 1, createdAt: '2024-01-01T00:00:00.000Z' },
  { id: 'cs-default-002', tenantId: DEFAULT_TENANT_ID, name: 'En progreso',  color: '#8B5CF6', isDefault: false, sortOrder: 2, createdAt: '2024-01-01T00:00:00.000Z' },
  { id: 'cs-default-003', tenantId: DEFAULT_TENANT_ID, name: 'En revisión',  color: '#F59E0B', isDefault: false, sortOrder: 3, createdAt: '2024-01-01T00:00:00.000Z' },
  { id: 'cs-default-004', tenantId: DEFAULT_TENANT_ID, name: 'En espera',    color: '#92400E', isDefault: false, sortOrder: 4, createdAt: '2024-01-01T00:00:00.000Z' },
  { id: 'cs-default-005', tenantId: DEFAULT_TENANT_ID, name: 'Dependencia',  color: '#06B6D4', isDefault: false, sortOrder: 5, createdAt: '2024-01-01T00:00:00.000Z' },
  { id: 'cs-default-006', tenantId: DEFAULT_TENANT_ID, name: 'Cerrada',      color: '#10B981', isDefault: true,  sortOrder: 6, createdAt: '2024-01-01T00:00:00.000Z' },
];

async function listConversationStatuses(tenantId) {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const result = await pool.request()
        .input('tenantId', db.mssql.NVarChar(50), tenantId)
        .query(`
          SELECT id, tenantId, name, color, isDefault, sortOrder, createdAt
          FROM dbo.conversation_statuses
          WHERE tenantId = @tenantId
          ORDER BY sortOrder ASC
        `);
      return result.recordset;
    } catch (err) {
      console.warn('DB failed, falling back to memory (listConversationStatuses):', err.message);
    }
  }
  return inMemoryStatuses
    .filter(s => s.tenantId === tenantId)
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

async function createConversationStatus(tenantId, name, color) {
  const id = uuidv4();
  const createdAt = new Date().toISOString();

  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      await pool.request()
        .input('id',       db.mssql.NVarChar(50),  id)
        .input('tenantId', db.mssql.NVarChar(50),  tenantId)
        .input('name',     db.mssql.NVarChar(100), name)
        .input('color',    db.mssql.NVarChar(7),   color)
        .query(`
          INSERT INTO dbo.conversation_statuses (id, tenantId, name, color)
          VALUES (@id, @tenantId, @name, @color)
        `);
      return { id, tenantId, name, color, isDefault: false, sortOrder: 0, createdAt };
    } catch (err) {
      console.warn('DB failed, falling back to memory (createConversationStatus):', err.message);
    }
  }

  const newStatus = { id, tenantId, name, color, isDefault: false, sortOrder: 0, createdAt };
  inMemoryStatuses.push(newStatus);
  return newStatus;
}

// Returns the status row if it exists and belongs to the tenant; null otherwise.
async function findStatusByIdAndTenant(statusId, tenantId) {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const result = await pool.request()
        .input('id',       db.mssql.NVarChar(50), statusId)
        .input('tenantId', db.mssql.NVarChar(50), tenantId)
        .query(`
          SELECT id FROM dbo.conversation_statuses
          WHERE id = @id AND tenantId = @tenantId
        `);
      return result.recordset[0] || null;
    } catch (err) {
      console.warn('DB failed, falling back to memory (findStatusByIdAndTenant):', err.message);
    }
  }
  return inMemoryStatuses.find(s => s.id === statusId && s.tenantId === tenantId) || null;
}

// Checks whether any conversation in the tenant is currently using this status.
// Only runs when DB is configured — in-memory mode skips this guard since
// in-memory conversations do not track statusId.
async function countConversationsWithStatus(statusId, tenantId) {
  const pool = await db.connect();
  const result = await pool.request()
    .input('statusId',  db.mssql.NVarChar(50), statusId)
    .input('tenantId',  db.mssql.NVarChar(50), tenantId)
    .query(`
      SELECT COUNT(*) AS cnt
      FROM dbo.conversations
      WHERE statusId = @statusId AND tenantId = @tenantId
    `);
  return result.recordset[0]?.cnt || 0;
}

// Deletes a conversation status after verifying no conversations reference it.
// Throws an AppError-style error (plain Error with descriptive message) when
// referenced by one or more conversations so the controller can return 409.
async function deleteConversationStatus(statusId, tenantId) {
  if (db.isConfigured) {
    try {
      const inUse = await countConversationsWithStatus(statusId, tenantId);
      if (inUse > 0) {
        throw new Error(
          `Cannot delete status — ${inUse} conversation(s) are currently assigned to it. Reassign them first.`
        );
      }
      const pool = await db.connect();
      await pool.request()
        .input('id',       db.mssql.NVarChar(50), statusId)
        .input('tenantId', db.mssql.NVarChar(50), tenantId)
        .query('DELETE FROM dbo.conversation_statuses WHERE id = @id AND tenantId = @tenantId');
      return true;
    } catch (err) {
      // Re-throw referential-integrity errors so the controller can return 409.
      // Only fall back to memory for genuine DB connection failures.
      if (err.message.startsWith('Cannot delete status')) throw err;
      console.warn('DB failed, falling back to memory (deleteConversationStatus):', err.message);
    }
  }

  const idx = inMemoryStatuses.findIndex(s => s.id === statusId && s.tenantId === tenantId);
  if (idx === -1) return false;
  inMemoryStatuses.splice(idx, 1);
  return true;
}

module.exports = { listConversationStatuses, createConversationStatus, findStatusByIdAndTenant, deleteConversationStatus };
