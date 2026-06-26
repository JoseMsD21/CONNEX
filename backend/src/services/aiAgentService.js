/**
 * aiAgentService.js — CRUD for AI agent personas per tenant (Phase 6B).
 *
 * Each tenant can define named AI personas with custom system prompts.
 * getActiveAgent() returns the first isActive=1 agent for the tenant
 * (caller decides how to surface it — no constraint enforced at DB level).
 *
 * Dual-mode: SQL Server when db.isConfigured, in-memory Map otherwise.
 */

const { v4: uuidv4 } = require('uuid');
const db = require('../db/sqlServer');

// ─── In-memory fallback store ─────────────────────────────────────────────────

// Map<agentId, agentObject>
const agentsMemory = new Map();

// ─── DB helpers ───────────────────────────────────────────────────────────────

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

const serializeAgent = (row) => ({
  id: row.id,
  tenantId: row.tenantId,
  name: row.name,
  systemPrompt: row.systemPrompt,
  isActive: Boolean(row.isActive),
  createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : row.createdAt,
});

// ─── createAgent ──────────────────────────────────────────────────────────────

/**
 * Creates a new AI agent for the tenant.
 *
 * @param {string} tenantId
 * @param {{ name: string, systemPrompt: string }} data
 * @returns {Promise<object>}
 */
const createAgent = async (tenantId, { name, systemPrompt }) => {
  const agent = {
    id: uuidv4(),
    tenantId,
    name,
    systemPrompt,
    isActive: true,
    createdAt: new Date().toISOString(),
  };

  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      await insertAgentInDb(pool, agent);
      return agent;
    } catch (err) {
      console.warn('aiAgentService.createAgent DB error, using memory:', err.message);
    }
  }

  agentsMemory.set(agent.id, agent);
  return agent;
};

// ─── getAgents ────────────────────────────────────────────────────────────────

/**
 * Lists all agents for a tenant ordered by creation date.
 *
 * @param {string} tenantId
 * @returns {Promise<object[]>}
 */
const getAgents = async (tenantId) => {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const result = await pool.request()
        .input('tenantId', db.mssql.NVarChar(36), tenantId)
        .query(`
          SELECT id, tenantId, name, systemPrompt, isActive, createdAt
          FROM dbo.ai_agents
          WHERE tenantId = @tenantId
          ORDER BY createdAt ASC
        `);
      return result.recordset.map(serializeAgent);
    } catch (err) {
      console.warn('aiAgentService.getAgents DB error, using memory:', err.message);
    }
  }

  return Array.from(agentsMemory.values())
    .filter((a) => a.tenantId === tenantId)
    .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
};

// ─── getActiveAgent ───────────────────────────────────────────────────────────

/**
 * Returns the first active agent for a tenant.
 * Returns null when no active agent exists.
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
          SELECT TOP 1 id, tenantId, name, systemPrompt, isActive, createdAt
          FROM dbo.ai_agents
          WHERE tenantId = @tenantId AND isActive = 1
          ORDER BY createdAt ASC
        `);
      if (result.recordset.length === 0) return null;
      return serializeAgent(result.recordset[0]);
    } catch (err) {
      console.warn('aiAgentService.getActiveAgent DB error, using memory:', err.message);
    }
  }

  const found = Array.from(agentsMemory.values()).find(
    (a) => a.tenantId === tenantId && a.isActive
  );
  return found || null;
};

// ─── updateAgent ──────────────────────────────────────────────────────────────

/**
 * Updates name, systemPrompt or isActive of an agent.
 *
 * @param {string} tenantId
 * @param {string} agentId
 * @param {{ name?: string, systemPrompt?: string, isActive?: boolean }} updates
 * @returns {Promise<object|null>} Updated agent or null when not found
 */
const updateAgent = async (tenantId, agentId, updates) => {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const current = await fetchAgentFromDb(pool, tenantId, agentId);
      if (!current) return null;

      const merged = mergeAgentUpdates(current, updates);
      await pool.request()
        .input('id',           db.mssql.NVarChar(36),         agentId)
        .input('tenantId',     db.mssql.NVarChar(36),         tenantId)
        .input('name',         db.mssql.NVarChar(200),        merged.name)
        .input('systemPrompt', db.mssql.NVarChar(db.mssql.MAX), merged.systemPrompt)
        .input('isActive',     db.mssql.Bit,                  merged.isActive ? 1 : 0)
        .query(`
          UPDATE dbo.ai_agents
          SET name = @name, systemPrompt = @systemPrompt, isActive = @isActive
          WHERE id = @id AND tenantId = @tenantId
        `);
      return merged;
    } catch (err) {
      console.warn('aiAgentService.updateAgent DB error, using memory:', err.message);
    }
  }

  const existing = agentsMemory.get(agentId);
  if (!existing || existing.tenantId !== tenantId) return null;
  const merged = mergeAgentUpdates(existing, updates);
  agentsMemory.set(agentId, merged);
  return merged;
};

// ─── deleteAgent ──────────────────────────────────────────────────────────────

/**
 * Hard-deletes an agent from the tenant's roster.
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
  return true;
};

// ─── Private helpers ──────────────────────────────────────────────────────────

const fetchAgentFromDb = async (pool, tenantId, agentId) => {
  const result = await pool.request()
    .input('id',       db.mssql.NVarChar(36), agentId)
    .input('tenantId', db.mssql.NVarChar(36), tenantId)
    .query(`
      SELECT id, tenantId, name, systemPrompt, isActive, createdAt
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
});

// ─── Public API ───────────────────────────────────────────────────────────────

module.exports = {
  createAgent,
  getAgents,
  getActiveAgent,
  updateAgent,
  deleteAgent,
};
