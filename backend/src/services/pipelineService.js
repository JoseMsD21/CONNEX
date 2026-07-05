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

// Internal helper: counts conversations still pinned to this stage (conversations.pipelineStageId FK).
async function countConversationsInStage(pool, id, tenantId) {
  const result = await pool.request()
    .input('id',       db.mssql.NVarChar(50), id)
    .input('tenantId', db.mssql.NVarChar(50), tenantId)
    .query(`
      SELECT COUNT(1) AS conversationCount
      FROM dbo.conversations
      WHERE pipelineStageId = @id AND tenantId = @tenantId
    `);
  return result.recordset[0]?.conversationCount ?? 0;
}

// AUDIT-MEDIO Hallazgo 1: contact_pipeline.stageId has a real FK to
// pipeline_stages.id with no ON DELETE CASCADE. Deleting a stage still
// referenced there used to fail with a raw SQL Server FK violation (500).
// Counting first lets the controller map this to a clean 409.
async function countContactsInStage(pool, id, tenantId) {
  const result = await pool.request()
    .input('id',       db.mssql.NVarChar(50), id)
    .input('tenantId', db.mssql.NVarChar(50), tenantId)
    .query(`
      SELECT COUNT(1) AS contactCount
      FROM dbo.contact_pipeline
      WHERE stageId = @id AND tenantId = @tenantId
    `);
  return result.recordset[0]?.contactCount ?? 0;
}

function countContactsInStageMemory(id, tenantId) {
  return inMemoryContactPipeline.filter(cp => cp.stageId === id && cp.tenantId === tenantId).length;
}

async function deleteStage(id, tenantId) {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const conversationCount = await countConversationsInStage(pool, id, tenantId);
      if (conversationCount > 0) return { error: 'HAS_CONVERSATIONS', count: conversationCount };
      const contactCount = await countContactsInStage(pool, id, tenantId);
      if (contactCount > 0) return { error: 'HAS_CONTACTS', count: contactCount };

      await pool.request()
        .input('id',       db.mssql.NVarChar(50), id)
        .input('tenantId', db.mssql.NVarChar(50), tenantId)
        .query('DELETE FROM dbo.pipeline_stages WHERE id = @id AND tenantId = @tenantId');
      return { id };
    } catch (err) {
      console.warn('DB failed, falling back to memory (deleteStage):', err.message);
    }
  }

  // In-memory fallback: contact_pipeline rows live in this same file
  // (inMemoryContactPipeline), so the HAS_CONTACTS guard can be enforced here too
  // (conversations stay DB-only, as before — chatService owns that array).
  const idx = inMemoryStages.findIndex(s => s.id === id && s.tenantId === tenantId);
  if (idx === -1) return null;
  const contactCount = countContactsInStageMemory(id, tenantId);
  if (contactCount > 0) return { error: 'HAS_CONTACTS', count: contactCount };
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

// In-memory fallback: contact → stageId mapping used when DB is unavailable.
const inMemoryContactPipeline = [];

/**
 * Moves a contact to a pipeline stage (UPSERT semantics — one row per contact/tenant).
 * Creates a new entry or replaces the existing one.
 */
async function moveContact(tenantId, contactId, stageId, notes) {
  const id = uuidv4();
  const movedAt = new Date().toISOString();

  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      await pool.request()
        .input('id',        db.mssql.NVarChar(36),           id)
        .input('tenantId',  db.mssql.NVarChar(36),           tenantId)
        .input('contactId', db.mssql.NVarChar(36),           contactId)
        .input('stageId',   db.mssql.NVarChar(36),           stageId)
        .input('notes',     db.mssql.NVarChar(db.mssql.MAX), notes ?? null)
        .query(`
          MERGE dbo.contact_pipeline WITH (HOLDLOCK) AS target
          USING (SELECT @tenantId AS tenantId, @contactId AS contactId) AS source
            ON (target.tenantId = source.tenantId AND target.contactId = source.contactId)
          WHEN MATCHED THEN
            UPDATE SET stageId = @stageId, notes = @notes, movedAt = SYSUTCDATETIME()
          WHEN NOT MATCHED THEN
            INSERT (id, tenantId, contactId, stageId, notes)
            VALUES (@id, @tenantId, @contactId, @stageId, @notes);
        `);
      return { id, tenantId, contactId, stageId, notes: notes ?? null, movedAt };
    } catch (err) {
      console.warn('DB failed, falling back to memory (moveContact):', err.message);
    }
  }

  const idx = inMemoryContactPipeline.findIndex(
    cp => cp.tenantId === tenantId && cp.contactId === contactId,
  );
  const record = { id, tenantId, contactId, stageId, notes: notes ?? null, movedAt };
  if (idx !== -1) { inMemoryContactPipeline[idx] = record; }
  else { inMemoryContactPipeline.push(record); }
  return record;
}

/**
 * Returns all pipeline stages with their associated contacts.
 * Each stage includes a contacts array for Kanban board rendering.
 */
async function getKanbanBoard(tenantId) {
  const stages = await listStagesByTenant(tenantId);

  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      return await buildKanbanFromDb(pool, tenantId, stages);
    } catch (err) {
      console.warn('DB failed, falling back to memory (getKanbanBoard):', err.message);
    }
  }

  return buildKanbanFromMemory(tenantId, stages);
}

async function buildKanbanFromDb(pool, tenantId, stages) {
  const result = await pool.request()
    .input('tenantId', db.mssql.NVarChar(36), tenantId)
    .query(`
      SELECT cp.stageId, cp.contactId, cp.notes, cp.movedAt,
             c.name, c.email, c.phone, c.status
      FROM dbo.contact_pipeline cp
      JOIN dbo.contacts c ON c.id = cp.contactId
      WHERE cp.tenantId = @tenantId AND c.deletedAt IS NULL
      ORDER BY cp.movedAt DESC
    `);

  return attachContactsToStages(stages, result.recordset);
}

function buildKanbanFromMemory(tenantId, stages) {
  const contactRows = inMemoryContactPipeline
    .filter(cp => cp.tenantId === tenantId)
    .map(cp => ({ ...cp }));
  return attachContactsToStages(stages, contactRows);
}

function attachContactsToStages(stages, contactRows) {
  const byStage = new Map();
  for (const row of contactRows) {
    if (!byStage.has(row.stageId)) byStage.set(row.stageId, []);
    byStage.get(row.stageId).push(row);
  }
  return {
    stages: stages.map(stage => ({
      ...stage,
      contacts: byStage.get(stage.id) ?? [],
    })),
  };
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
  moveContact,
  getKanbanBoard,
};
