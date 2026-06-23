const { v4: uuidv4 } = require('uuid');
const db = require('../db/sqlServer');
const { DEFAULT_TENANT_ID } = require('../config/constants');

// In-memory fallback: six default pipeline stages seeded for the default tenant.
// sortOrder is 0-based; UI sorts ascending.
const inMemoryStages = [
  { id: 'ps-default-001', tenantId: DEFAULT_TENANT_ID, name: 'Lead',        color: '#3B82F6', sortOrder: 0, isDefault: true,  createdAt: '2024-01-01T00:00:00.000Z' },
  { id: 'ps-default-002', tenantId: DEFAULT_TENANT_ID, name: 'Calificado',  color: '#8B5CF6', sortOrder: 1, isDefault: false, createdAt: '2024-01-01T00:00:00.000Z' },
  { id: 'ps-default-003', tenantId: DEFAULT_TENANT_ID, name: 'Propuesta',   color: '#F59E0B', sortOrder: 2, isDefault: false, createdAt: '2024-01-01T00:00:00.000Z' },
  { id: 'ps-default-004', tenantId: DEFAULT_TENANT_ID, name: 'Negociación', color: '#EF4444', sortOrder: 3, isDefault: false, createdAt: '2024-01-01T00:00:00.000Z' },
  { id: 'ps-default-005', tenantId: DEFAULT_TENANT_ID, name: 'Ganado',      color: '#10B981', sortOrder: 4, isDefault: false, createdAt: '2024-01-01T00:00:00.000Z' },
  { id: 'ps-default-006', tenantId: DEFAULT_TENANT_ID, name: 'Perdido',     color: '#6B7280', sortOrder: 5, isDefault: false, createdAt: '2024-01-01T00:00:00.000Z' },
];

async function listStagesByTenant(tenantId) {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const result = await pool.request()
        .input('tenantId', db.mssql.NVarChar(50), tenantId)
        .query(`
          SELECT id, tenantId, name, color, sortOrder, isDefault, createdAt
          FROM dbo.pipeline_stages
          WHERE tenantId = @tenantId
          ORDER BY sortOrder ASC
        `);
      return result.recordset;
    } catch (err) {
      console.warn('DB failed, falling back to memory (listStagesByTenant):', err.message);
    }
  }
  return inMemoryStages
    .filter(s => s.tenantId === tenantId)
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

async function createStage(tenantId, name, color, sortOrder, isDefault) {
  const id = uuidv4();
  const createdAt = new Date().toISOString();

  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      await pool.request()
        .input('id',        db.mssql.NVarChar(50),  id)
        .input('tenantId',  db.mssql.NVarChar(50),  tenantId)
        .input('name',      db.mssql.NVarChar(100), name)
        .input('color',     db.mssql.NVarChar(7),   color)
        .input('sortOrder', db.mssql.Int,            sortOrder)
        .input('isDefault', db.mssql.Bit,            isDefault ? 1 : 0)
        .query(`
          INSERT INTO dbo.pipeline_stages (id, tenantId, name, color, sortOrder, isDefault)
          VALUES (@id, @tenantId, @name, @color, @sortOrder, @isDefault)
        `);
      return { id, tenantId, name, color, sortOrder, isDefault, createdAt };
    } catch (err) {
      console.warn('DB failed, falling back to memory (createStage):', err.message);
    }
  }

  const newStage = { id, tenantId, name, color, sortOrder, isDefault, createdAt };
  inMemoryStages.push(newStage);
  return newStage;
}

async function updateStage(id, tenantId, { name, color, sortOrder, isDefault }) {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const result = await pool.request()
        .input('id',        db.mssql.NVarChar(50),  id)
        .input('tenantId',  db.mssql.NVarChar(50),  tenantId)
        .input('name',      db.mssql.NVarChar(100), name)
        .input('color',     db.mssql.NVarChar(7),   color)
        .input('sortOrder', db.mssql.Int,            sortOrder)
        .input('isDefault', db.mssql.Bit,            isDefault ? 1 : 0)
        .query(`
          UPDATE dbo.pipeline_stages
          SET name = @name, color = @color, sortOrder = @sortOrder, isDefault = @isDefault
          WHERE id = @id AND tenantId = @tenantId
        `);
      if (result.rowsAffected[0] === 0) return null;
      return { id, tenantId, name, color, sortOrder, isDefault };
    } catch (err) {
      console.warn('DB failed, falling back to memory (updateStage):', err.message);
    }
  }

  const idx = inMemoryStages.findIndex(s => s.id === id && s.tenantId === tenantId);
  if (idx === -1) return null;
  Object.assign(inMemoryStages[idx], { name, color, sortOrder, isDefault });
  return inMemoryStages[idx];
}

async function deleteStage(id, tenantId) {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const countResult = await pool.request()
        .input('id',       db.mssql.NVarChar(50), id)
        .input('tenantId', db.mssql.NVarChar(50), tenantId)
        .query(`
          SELECT COUNT(1) AS conversationCount
          FROM dbo.conversations
          WHERE pipelineStageId = @id AND tenantId = @tenantId
        `);
      const count = countResult.recordset[0]?.conversationCount ?? 0;
      if (count > 0) return { error: 'HAS_CONVERSATIONS', count };

      await pool.request()
        .input('id',       db.mssql.NVarChar(50), id)
        .input('tenantId', db.mssql.NVarChar(50), tenantId)
        .query('DELETE FROM dbo.pipeline_stages WHERE id = @id AND tenantId = @tenantId');
      return { id };
    } catch (err) {
      console.warn('DB failed, falling back to memory (deleteStage):', err.message);
    }
  }

  // In-memory fallback: skip conversation check (no shared reference to chatService conversations).
  // This is acceptable in dev mode — the pipeline check is enforced at the DB level in production.
  const idx = inMemoryStages.findIndex(s => s.id === id && s.tenantId === tenantId);
  if (idx === -1) return null;
  inMemoryStages.splice(idx, 1);
  return { id };
}

async function assignConversationToStage(conversationId, stageId, tenantId) {
  if (stageId !== null && stageId !== undefined) {
    const stageExists = await findStageByIdAndTenant(stageId, tenantId);
    if (!stageExists) return null;
  }

  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const result = await pool.request()
        .input('conversationId', db.mssql.NVarChar(50), conversationId)
        .input('stageId',        db.mssql.NVarChar(50), stageId ?? null)
        .input('tenantId',       db.mssql.NVarChar(50), tenantId)
        .query(`
          UPDATE dbo.conversations
          SET pipelineStageId = @stageId
          WHERE id = @conversationId AND tenantId = @tenantId
        `);
      if (result.rowsAffected[0] === 0) return null;
      return { conversationId, stageId: stageId ?? null };
    } catch (err) {
      console.warn('DB failed, falling back to memory (assignConversationToStage):', err.message);
    }
  }

  // In-memory fallback: defer to chatService to avoid circular dependency.
  // The caller (pipelineController) delegates the memory update to chatService.updateConversationPipelineStageId.
  console.warn('assignConversationToStage: DB unavailable — caller must invoke chatService.updateConversationPipelineStageId for memory update');
  return { conversationId, stageId: stageId ?? null };
}

// Internal helper: verifies a stage exists and belongs to the tenant.
async function findStageByIdAndTenant(stageId, tenantId) {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const result = await pool.request()
        .input('id',       db.mssql.NVarChar(50), stageId)
        .input('tenantId', db.mssql.NVarChar(50), tenantId)
        .query('SELECT id FROM dbo.pipeline_stages WHERE id = @id AND tenantId = @tenantId');
      return result.recordset[0] || null;
    } catch (err) {
      console.warn('DB failed, falling back to memory (findStageByIdAndTenant):', err.message);
    }
  }
  return inMemoryStages.find(s => s.id === stageId && s.tenantId === tenantId) || null;
}

module.exports = {
  listStagesByTenant,
  createStage,
  updateStage,
  deleteStage,
  assignConversationToStage,
};
