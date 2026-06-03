const { v4: uuidv4 } = require('uuid');
const db = require('../db/sqlServer');

// Stable hardcoded UUIDs v4 — must NOT be regenerated at runtime so that
// references to these IDs (e.g. conversation.assignedTo) remain consistent
// across server restarts when SQL Server is unavailable.
const FALLBACK_AGENT_DEMO_ID    = 'a1b2c3d4-0001-4000-8000-000000000001';
const FALLBACK_AGENT_SUPPORT_ID = 'a1b2c3d4-0002-4000-8000-000000000002';

const IN_MEMORY_AGENTS = [
  { id: FALLBACK_AGENT_DEMO_ID,    name: 'Agent Demo',    email: 'agent1@connex.io', status: 'available' },
  { id: FALLBACK_AGENT_SUPPORT_ID, name: 'Agent Support', email: 'agent2@connex.io', status: 'available' },
];

const fetchAllFromDb = async () => {
  const pool = await db.connect();
  const result = await pool.request()
    .query('SELECT id, name, email, status FROM dbo.agents ORDER BY name');
  return result.recordset;
};

const insertAgentInDb = async (pool, agent) => {
  await pool.request()
    .input('id', db.mssql.NVarChar(50), agent.id)
    .input('name', db.mssql.NVarChar(100), agent.name)
    .input('email', db.mssql.NVarChar(100), agent.email || null)
    .input('status', db.mssql.NVarChar(20), agent.status || 'available')
    .query('INSERT INTO dbo.agents (id, name, email, status) VALUES (@id, @name, @email, @status)');
};

const fetchByIdFromDb = async (pool, agentId) => {
  const result = await pool.request()
    .input('id', db.mssql.NVarChar(50), agentId)
    .query('SELECT id, name, email, status FROM dbo.agents WHERE id = @id');
  return result.recordset[0] || null;
};

const updateStatusInDb = async (pool, agentId, status) => {
  await pool.request()
    .input('id', db.mssql.NVarChar(50), agentId)
    .input('status', db.mssql.NVarChar(20), status)
    .query('UPDATE dbo.agents SET status = @status WHERE id = @id');
};

const agentService = {
  async getAllAgents() {
    if (db.isConfigured) {
      try {
        return await fetchAllFromDb();
      } catch (err) {
        console.warn('DB getAllAgents failed, using in-memory:', err.message);
      }
    }
    return IN_MEMORY_AGENTS;
  },

  async createAgent(agentPayload) {
    const agent = { id: uuidv4(), ...agentPayload, status: agentPayload.status || 'available' };
    if (db.isConfigured) {
      try {
        const pool = await db.connect();
        await insertAgentInDb(pool, agent);
        return { success: true, agent };
      } catch (err) {
        console.warn('DB createAgent failed, using in-memory:', err.message);
      }
    }
    IN_MEMORY_AGENTS.push(agent);
    return { success: true, agent };
  },

  async getAgentById(agentId) {
    if (db.isConfigured) {
      try {
        const pool = await db.connect();
        return await fetchByIdFromDb(pool, agentId);
      } catch (err) {
        console.warn('DB getAgentById failed, using in-memory:', err.message);
      }
    }
    return IN_MEMORY_AGENTS.find(a => a.id === agentId) || null;
  },

  async updateAgentStatus(agentId, status) {
    if (db.isConfigured) {
      try {
        const pool = await db.connect();
        await updateStatusInDb(pool, agentId, status);
        return { success: true };
      } catch (err) {
        console.warn('DB updateAgentStatus failed, using in-memory:', err.message);
      }
    }
    const agent = IN_MEMORY_AGENTS.find(a => a.id === agentId);
    if (agent) agent.status = status;
    return { success: true };
  },
};

module.exports = agentService;
