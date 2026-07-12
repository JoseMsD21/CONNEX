/**
 * aiAgentService.js — CRUD for AI agent personas per tenant (Phase 6B),
 * extended with structured actions per agent (COMP-01).
 *
 * Each tenant can define named AI personas with custom system prompts.
 * Each persona can also have up to ACTION_TYPES.length structured actions
 * (close_conversation, assign_to_agent, update_lifecycle, update_tags,
 * add_internal_comment) it is allowed to trigger autonomously, each with
 * its own isEnabled flag and free-text instructions.
 *
 * Only one agent per tenant can be isActive=true at a time (COMP-01 business
 * rule) — activating an agent deactivates every other agent for that tenant.
 *
 * Dual-mode: SQL Server when db.isConfigured, in-memory Map/array otherwise.
 */

const { v4: uuidv4 } = require('uuid');
const db = require('../db/sqlServer');
const { ACTION_TYPES } = require('../config/constants');

// ─── In-memory fallback stores ─────────────────────────────────────────────────

// Map<agentId, agentObject>
const agentsMemory = new Map();

// Flat array — one entry per (agentId, actionType), mirrors dbo.ai_agent_actions.
// Fields: { id, tenantId, agentId, actionType, isEnabled, instructions, createdAt, updatedAt }
const agentActionsMemory = [];

// ─── Serialization helpers ──────────────────────────────────────────────────────

const toIsoString = (value) => (value instanceof Date ? value.toISOString() : value);

const serializeAgent = (row) => ({
  id: row.id,
  tenantId: row.tenantId,
  name: row.name,
  systemPrompt: row.systemPrompt,
  isActive: Boolean(row.isActive),
  createdAt: toIsoString(row.createdAt),
  updatedAt: toIsoString(row.updatedAt),
});

const serializeActionRow = (row) => ({
  actionType: row.actionType,
  isEnabled: Boolean(row.isEnabled),
  instructions: row.instructions ?? null,
});

// Guarantees the frontend always sees all ACTION_TYPES.length entries, in a
// stable order, even when the agent has no row yet for some actionType.
const materializeDefaultActions = (actionRows) => {
  const byType = new Map(actionRows.map((row) => [row.actionType, row]));
  return ACTION_TYPES.map((actionType) => {
    const row = byType.get(actionType);
    return row ? serializeActionRow(row) : { actionType, isEnabled: false, instructions: null };
  });
};

const buildNewAgent = (tenantId, name, systemPrompt, isActive) => {
  const now = new Date().toISOString();
  return {
    id: uuidv4(),
    tenantId,
    name,
    systemPrompt,
    isActive: Boolean(isActive),
    createdAt: now,
    updatedAt: now,
  };
};

// ─── ai_agents DB helpers ───────────────────────────────────────────────────────

const insertAgentInDb = async (pool, agent) => {
  await pool.request()
    .input('id',           db.mssql.NVarChar(36),         agent.id)
    .input('tenantId',     db.mssql.NVarChar(36),         agent.tenantId)
    .input('name',         db.mssql.NVarChar(200),        agent.name)
    .input('systemPrompt', db.mssql.NVarChar(db.mssql.MAX), agent.systemPrompt)
    .input('isActive',     db.mssql.Bit,                  agent.isActive ? 1 : 0)
    .query(`
      INSERT INTO dbo.ai_agents (id, tenantId, name, systemPrompt, isActive)
      VALUES (@id, @tenantId, @name, @systemPrompt, @isActive)
    `);
};

const persistAgentUpdateInDb = async (pool, tenantId, agentId, merged) => {
  await pool.request()
    .input('id',           db.mssql.NVarChar(36),         agentId)
    .input('tenantId',     db.mssql.NVarChar(36),         tenantId)
    .input('name',         db.mssql.NVarChar(200),        merged.name)
    .input('systemPrompt', db.mssql.NVarChar(db.mssql.MAX), merged.systemPrompt)
    .input('isActive',     db.mssql.Bit,                  merged.isActive ? 1 : 0)
    .query(`
      UPDATE dbo.ai_agents
      SET name = @name, systemPrompt = @systemPrompt, isActive = @isActive, updatedAt = SYSUTCDATETIME()
      WHERE id = @id AND tenantId = @tenantId
    `);
};

const fetchAgentFromDb = async (pool, tenantId, agentId) => {
  const result = await pool.request()
    .input('id',       db.mssql.NVarChar(36), agentId)
    .input('tenantId', db.mssql.NVarChar(36), tenantId)
    .query(`
      SELECT id, tenantId, name, systemPrompt, isActive, createdAt, updatedAt
      FROM dbo.ai_agents WHERE id = @id AND tenantId = @tenantId
    `);
  if (result.recordset.length === 0) return null;
  return serializeAgent(result.recordset[0]);
};

const mergeAgentUpdates = (existing, updates) => ({
  ...existing,
  name:         updates.name         !== undefined ? updates.name         : existing.name,
  systemPrompt: updates.systemPrompt !== undefined ? updates.systemPrompt : existing.systemPrompt,
  isActive:     updates.isActive     !== undefined ? Boolean(updates.isActive) : existing.isActive,
  updatedAt:    new Date().toISOString(),
});

// ─── Unicidad de agente activo (COMP-01, regla 1) ────────────────────────────────

const deactivateOtherAgentsInDb = async (pool, tenantId, agentId) => {
  await pool.request()
    .input('tenantId', db.mssql.NVarChar(36), tenantId)
    .input('agentId',  db.mssql.NVarChar(36), agentId)
    .query(`
      UPDATE dbo.ai_agents SET isActive = 0, updatedAt = SYSUTCDATETIME()
      WHERE tenantId = @tenantId AND id != @agentId
    `);
};

const deactivateOtherAgentsInMemory = (tenantId, agentId) => {
  const now = new Date().toISOString();
  for (const [id, agent] of agentsMemory) {
    if (agent.tenantId === tenantId && id !== agentId) {
      agentsMemory.set(id, { ...agent, isActive: false, updatedAt: now });
    }
  }
};

// Deactivates every other agent of the tenant. Called BEFORE persisting the
// agent being activated, so a crash mid-way never leaves two active agents.
const deactivateOtherAgents = async (tenantId, agentId) => {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      await deactivateOtherAgentsInDb(pool, tenantId, agentId);
      return;
    } catch (err) {
      console.warn('aiAgentService.deactivateOtherAgents DB error, using memory:', err.message);
    }
  }
  deactivateOtherAgentsInMemory(tenantId, agentId);
};

// ─── ai_agent_actions helpers (COMP-01, regla 4) ─────────────────────────────────

const upsertAgentActionsInDb = async (pool, tenantId, agentId, actions) => {
  for (const action of actions) {
    await pool.request()
      .input('id',           db.mssql.NVarChar(36),         uuidv4())
      .input('tenantId',     db.mssql.NVarChar(50),         tenantId)
      .input('agentId',      db.mssql.NVarChar(36),         agentId)
      .input('actionType',   db.mssql.NVarChar(50),         action.actionType)
      .input('isEnabled',    db.mssql.Bit,                  action.isEnabled ? 1 : 0)
      .input('instructions', db.mssql.NVarChar(db.mssql.MAX), action.instructions ?? null)
      .query(`
        MERGE dbo.ai_agent_actions WITH (HOLDLOCK) AS target
        USING (SELECT @agentId AS agentId, @actionType AS actionType) AS source
          ON (target.agentId = source.agentId AND target.actionType = source.actionType)
        WHEN MATCHED THEN
          UPDATE SET isEnabled = @isEnabled, instructions = @instructions, updatedAt = SYSUTCDATETIME()
        WHEN NOT MATCHED THEN
          INSERT (id, tenantId, agentId, actionType, isEnabled, instructions)
          VALUES (@id, @tenantId, @agentId, @actionType, @isEnabled, @instructions);
      `);
  }
};

const upsertAgentActionsInMemory = (tenantId, agentId, actions) => {
  const now = new Date().toISOString();
  for (const action of actions) {
    const idx = agentActionsMemory.findIndex(
      (a) => a.agentId === agentId && a.actionType === action.actionType,
    );
    const isEnabled = Boolean(action.isEnabled);
    const instructions = action.instructions ?? null;
    if (idx !== -1) {
      agentActionsMemory[idx] = { ...agentActionsMemory[idx], isEnabled, instructions, updatedAt: now };
    } else {
      agentActionsMemory.push({
        id: uuidv4(), tenantId, agentId, actionType: action.actionType,
        isEnabled, instructions, createdAt: now, updatedAt: now,
      });
    }
  }
};

// Upserts each item of `actions` by (agentId, actionType). Never deletes rows
// for actionTypes omitted from the array — omitted actions keep their
// previously stored state (COMP-01, regla 4: "nunca resetear lo omitido").
const upsertAgentActions = async (tenantId, agentId, actions) => {
  if (!actions || actions.length === 0) return;

  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      await upsertAgentActionsInDb(pool, tenantId, agentId, actions);
      return;
    } catch (err) {
      console.warn('aiAgentService.upsertAgentActions DB error, using memory:', err.message);
    }
  }
  upsertAgentActionsInMemory(tenantId, agentId, actions);
};

/**
 * Returns the 5 ACTION_TYPES entries for an agent, materializing defaults
 * ({ isEnabled: false, instructions: null }) for any actionType without a row.
 *
 * @param {string} tenantId
 * @param {string} agentId
 * @returns {Promise<object[]>}
 */
const getAgentActions = async (tenantId, agentId) => {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const result = await pool.request()
        .input('tenantId', db.mssql.NVarChar(50), tenantId)
        .input('agentId',  db.mssql.NVarChar(36), agentId)
        .query(`
          SELECT actionType, isEnabled, instructions
          FROM dbo.ai_agent_actions
          WHERE tenantId = @tenantId AND agentId = @agentId
        `);
      return materializeDefaultActions(result.recordset);
    } catch (err) {
      console.warn('aiAgentService.getAgentActions DB error, using memory:', err.message);
    }
  }

  const rows = agentActionsMemory.filter((a) => a.tenantId === tenantId && a.agentId === agentId);
  return materializeDefaultActions(rows);
};

const attachActions = async (agent, tenantId) => ({
  ...agent,
  actions: await getAgentActions(tenantId, agent.id),
});

const removeAgentActionsFromMemory = (agentId) => {
  for (let i = agentActionsMemory.length - 1; i >= 0; i -= 1) {
    if (agentActionsMemory[i].agentId === agentId) agentActionsMemory.splice(i, 1);
  }
};

// ─── createAgent ──────────────────────────────────────────────────────────────

/**
 * Creates a new AI agent for the tenant. Defaults to isActive=false unless
 * the caller explicitly passes isActive=true (COMP-01, regla 2) — in which
 * case every other agent of the tenant is deactivated first (regla 1).
 *
 * @param {string} tenantId
 * @param {{ name: string, systemPrompt: string, isActive?: boolean, actions?: object[] }} data
 * @returns {Promise<object>}
 */
const createAgent = async (tenantId, { name, systemPrompt, isActive, actions }) => {
  const agent = buildNewAgent(tenantId, name, systemPrompt, isActive);
  if (agent.isActive) await deactivateOtherAgents(tenantId, agent.id);

  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      await insertAgentInDb(pool, agent);
      await upsertAgentActions(tenantId, agent.id, actions);
      // Awaited (not a bare return) so a rejection here is caught by the local
      // catch below and falls back to memory — same bug class QA found in
      // aiPipeline.js's runAgentActionStage (bare return let a rejection escape
      // the local try/catch and abort the caller instead of falling back).
      return await attachActions(agent, tenantId);
    } catch (err) {
      console.warn('aiAgentService.createAgent DB error, using memory:', err.message);
    }
  }

  agentsMemory.set(agent.id, agent);
  await upsertAgentActions(tenantId, agent.id, actions);
  return attachActions(agent, tenantId);
};

// ─── getAgents ────────────────────────────────────────────────────────────────

/**
 * Lists all agents for a tenant ordered by creation date, each with its
 * `actions` array embedded (always ACTION_TYPES.length entries).
 *
 * @param {string} tenantId
 * @returns {Promise<object[]>}
 */
const getAgents = async (tenantId) => {
  let agents = null;

  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const result = await pool.request()
        .input('tenantId', db.mssql.NVarChar(36), tenantId)
        .query(`
          SELECT id, tenantId, name, systemPrompt, isActive, createdAt, updatedAt
          FROM dbo.ai_agents
          WHERE tenantId = @tenantId
          ORDER BY createdAt ASC
        `);
      agents = result.recordset.map(serializeAgent);
    } catch (err) {
      console.warn('aiAgentService.getAgents DB error, using memory:', err.message);
    }
  }

  if (!agents) {
    agents = Array.from(agentsMemory.values())
      .filter((a) => a.tenantId === tenantId)
      .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
  }

  return Promise.all(agents.map((agent) => attachActions(agent, tenantId)));
};

// ─── getActiveAgent (COMP-01, regla 3) ───────────────────────────────────────────

/**
 * Returns the single active agent for a tenant, or null if none is active.
 * Consumed by aiPipeline.js to pick which persona drives a conversation.
 * ORDER BY updatedAt DESC breaks ties deterministically if dirty pre-existing
 * data somehow has more than one isActive=1 row for the same tenant.
 *
 * @param {string} tenantId
 * @returns {Promise<object|null>}
 */
const getActiveAgent = async (tenantId) => {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const result = await pool.request()
        .input('tenantId', db.mssql.NVarChar(36), tenantId)
        .query(`
          SELECT id, tenantId, name, systemPrompt, isActive, createdAt, updatedAt
          FROM dbo.ai_agents
          WHERE tenantId = @tenantId AND isActive = 1
          ORDER BY updatedAt DESC
        `);
      return result.recordset.length > 0 ? serializeAgent(result.recordset[0]) : null;
    } catch (err) {
      console.warn('aiAgentService.getActiveAgent DB error, using memory:', err.message);
    }
  }

  const candidates = Array.from(agentsMemory.values())
    .filter((a) => a.tenantId === tenantId && a.isActive === true)
    .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
  return candidates[0] || null;
};

// ─── updateAgent ──────────────────────────────────────────────────────────────

/**
 * Updates name, systemPrompt, isActive and/or actions of an agent.
 * When isActive is set to true, every other agent of the tenant is
 * deactivated first (COMP-01, regla 1).
 *
 * @param {string} tenantId
 * @param {string} agentId
 * @param {{ name?: string, systemPrompt?: string, isActive?: boolean, actions?: object[] }} updates
 * @returns {Promise<object|null>} Updated agent (with actions[] embedded) or null when not found
 */
const updateAgent = async (tenantId, agentId, updates) => {
  if (updates.isActive === true) await deactivateOtherAgents(tenantId, agentId);

  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const current = await fetchAgentFromDb(pool, tenantId, agentId);
      if (!current) return null;

      const merged = mergeAgentUpdates(current, updates);
      await persistAgentUpdateInDb(pool, tenantId, agentId, merged);
      await upsertAgentActions(tenantId, agentId, updates.actions);
      // Same fix as createAgent above — await inside the try so a rejection
      // falls back to memory instead of escaping to the controller as a 500.
      return await attachActions(merged, tenantId);
    } catch (err) {
      console.warn('aiAgentService.updateAgent DB error, using memory:', err.message);
    }
  }

  const existing = agentsMemory.get(agentId);
  if (!existing || existing.tenantId !== tenantId) return null;
  const merged = mergeAgentUpdates(existing, updates);
  agentsMemory.set(agentId, merged);
  await upsertAgentActions(tenantId, agentId, updates.actions);
  return attachActions(merged, tenantId);
};

// ─── deleteAgent ──────────────────────────────────────────────────────────────

/**
 * Hard-deletes an agent from the tenant's roster. In DB mode, associated
 * ai_agent_actions rows cascade-delete via FK_AiAgentActions_Agent. In
 * memory mode, the equivalent cleanup is done explicitly.
 *
 * @param {string} tenantId
 * @param {string} agentId
 * @returns {Promise<boolean>}
 */
const deleteAgent = async (tenantId, agentId) => {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const result = await pool.request()
        .input('id',       db.mssql.NVarChar(36), agentId)
        .input('tenantId', db.mssql.NVarChar(36), tenantId)
        .query(`DELETE FROM dbo.ai_agents WHERE id = @id AND tenantId = @tenantId`);
      return result.rowsAffected[0] > 0;
    } catch (err) {
      console.warn('aiAgentService.deleteAgent DB error, using memory:', err.message);
    }
  }

  const existing = agentsMemory.get(agentId);
  if (!existing || existing.tenantId !== tenantId) return false;
  agentsMemory.delete(agentId);
  removeAgentActionsFromMemory(agentId);
  return true;
};

// ─── Public API ───────────────────────────────────────────────────────────────

module.exports = {
  createAgent,
  getAgents,
  updateAgent,
  deleteAgent,
  getActiveAgent,
  getAgentActions,
};
