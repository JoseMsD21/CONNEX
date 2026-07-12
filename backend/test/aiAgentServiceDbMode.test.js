/**
 * Unit tests — aiAgentService in SQL-Server ("DB simulado") mode (COMP-01:
 * independent QA verification)
 * Run: node --test test/aiAgentServiceDbMode.test.js
 *
 * aiAgentService.test.js forces db.isConfigured = false for its whole suite,
 * so COMP-01 regla 1 ("unicidad de agente activo") is only proven against
 * the in-memory fallback. This file proves the same business rule against
 * the db.isConfigured = true code path, using a minimal mock mssql pool that
 * mimics the exact SQL text aiAgentService.js issues (INSERT/UPDATE/SELECT
 * against dbo.ai_agents and dbo.ai_agent_actions) — the same mocking
 * approach knowledgeBaseDocumentService.test.js already uses in this project.
 *
 * No real SQL Server is used or required.
 */

const { test, describe, after } = require('node:test');
const assert = require('node:assert/strict');

const db = require('../src/db/sqlServer');
const originalDbConnect = db.connect;
const originalIsConfigured = db.isConfigured;

const aiAgentService = require('../src/services/aiAgentService');

// ─── Minimal fake SQL Server pool — dbo.ai_agents + dbo.ai_agent_actions ──────

const buildFakePool = () => {
  const agentsTable = [];
  const actionsTable = [];

  const dispatchQuery = (sql, inputs) => {
    if (sql.includes('INSERT INTO dbo.ai_agents')) return insertAgent(inputs);
    if (sql.includes('SET isActive = 0')) return deactivateOthers(inputs);
    if (sql.includes('SET name = @name, systemPrompt = @systemPrompt')) return persistUpdate(inputs);
    if (sql.includes('FROM dbo.ai_agents WHERE id = @id AND tenantId = @tenantId')) return fetchOne(inputs);
    if (sql.includes('AND isActive = 1')) return fetchActive(inputs);
    if (sql.includes('MERGE dbo.ai_agent_actions')) return upsertAction(inputs);
    if (sql.includes('FROM dbo.ai_agent_actions')) return fetchActions(inputs);
    throw new Error(`Unexpected query in fake pool: ${sql}`);
  };

  const insertAgent = (i) => {
    agentsTable.push({
      id: i.id, tenantId: i.tenantId, name: i.name, systemPrompt: i.systemPrompt,
      isActive: Boolean(i.isActive), createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    });
    return { recordset: [] };
  };

  const deactivateOthers = (i) => {
    for (const row of agentsTable) {
      if (row.tenantId === i.tenantId && row.id !== i.agentId) {
        row.isActive = false;
        row.updatedAt = new Date().toISOString();
      }
    }
    return { recordset: [] };
  };

  const persistUpdate = (i) => {
    const row = agentsTable.find((a) => a.id === i.id && a.tenantId === i.tenantId);
    if (row) {
      Object.assign(row, { name: i.name, systemPrompt: i.systemPrompt, isActive: Boolean(i.isActive), updatedAt: new Date().toISOString() });
    }
    return { recordset: [] };
  };

  const fetchOne = (i) => {
    const row = agentsTable.find((a) => a.id === i.id && a.tenantId === i.tenantId);
    return { recordset: row ? [row] : [] };
  };

  const fetchActive = (i) => {
    const rows = agentsTable
      .filter((a) => a.tenantId === i.tenantId && a.isActive === true)
      .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
    return { recordset: rows };
  };

  const upsertAction = (i) => {
    const idx = actionsTable.findIndex((a) => a.agentId === i.agentId && a.actionType === i.actionType);
    const row = { tenantId: i.tenantId, agentId: i.agentId, actionType: i.actionType, isEnabled: Boolean(i.isEnabled), instructions: i.instructions ?? null };
    if (idx !== -1) actionsTable[idx] = row; else actionsTable.push(row);
    return { recordset: [] };
  };

  const fetchActions = (i) => {
    const rows = actionsTable.filter((a) => a.tenantId === i.tenantId && a.agentId === i.agentId);
    return { recordset: rows };
  };

  const buildRequest = () => {
    const inputs = {};
    return {
      input(name, _type, value) { inputs[name] = value; return this; },
      query: async (sql) => dispatchQuery(sql, inputs),
    };
  };

  return { request: () => buildRequest(), agentsTable, actionsTable };
};

const buildTenantId = (label) => `aiagent-db-${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

describe('aiAgentService — COMP-01 unicidad de agente activo (modo DB simulado)', () => {
  let pool;

  const useMockPool = () => {
    pool = buildFakePool();
    db.isConfigured = true;
    db.connect = async () => pool;
  };

  after(() => {
    db.isConfigured = originalIsConfigured;
    db.connect = originalDbConnect;
  });

  test('crear un segundo agente activo desactiva el primero (vía DB, no memoria)', async () => {
    useMockPool();
    const tenantId = buildTenantId('create');

    const first = await aiAgentService.createAgent(tenantId, { name: 'Primero', systemPrompt: 'P1', isActive: true });
    assert.equal(first.isActive, true);

    const second = await aiAgentService.createAgent(tenantId, { name: 'Segundo', systemPrompt: 'P2', isActive: true });
    assert.equal(second.isActive, true);

    const firstRow = pool.agentsTable.find((a) => a.id === first.id);
    assert.equal(firstRow.isActive, false, 'la fila real en el pool mock debe reflejar isActive=0 para el primer agente');

    const active = await aiAgentService.getActiveAgent(tenantId);
    assert.equal(active.id, second.id, 'getActiveAgent debe retornar únicamente el segundo agente');
  });

  test('activar un agente vía updateAgent desactiva los demás del mismo tenant (vía DB)', async () => {
    useMockPool();
    const tenantId = buildTenantId('update');

    const a = await aiAgentService.createAgent(tenantId, { name: 'A', systemPrompt: 'PA', isActive: true });
    const b = await aiAgentService.createAgent(tenantId, { name: 'B', systemPrompt: 'PB' });
    assert.equal(b.isActive, false, 'B nace inactivo por defecto');

    const updatedB = await aiAgentService.updateAgent(tenantId, b.id, { isActive: true });
    assert.equal(updatedB.isActive, true);

    const active = await aiAgentService.getActiveAgent(tenantId);
    assert.equal(active.id, b.id);
    assert.notEqual(active.id, a.id);

    const aRow = pool.agentsTable.find((row) => row.id === a.id);
    assert.equal(aRow.isActive, false, 'A debe haber quedado desactivado en la tabla simulada tras activar B');
  });

  test('activar un agente no afecta agentes de otro tenant (vía DB)', async () => {
    useMockPool();
    const tenantX = buildTenantId('cross-x');
    const tenantY = buildTenantId('cross-y');

    const agentX = await aiAgentService.createAgent(tenantX, { name: 'X', systemPrompt: 'PX', isActive: true });
    const agentY = await aiAgentService.createAgent(tenantY, { name: 'Y', systemPrompt: 'PY', isActive: true });

    const activeX = await aiAgentService.getActiveAgent(tenantX);
    const activeY = await aiAgentService.getActiveAgent(tenantY);
    assert.equal(activeX.id, agentX.id, 'tenantX conserva su agente activo tras crear el de tenantY');
    assert.equal(activeY.id, agentY.id, 'tenantY conserva su propio agente activo');
  });
});
