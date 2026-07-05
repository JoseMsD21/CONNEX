/**
 * Unit tests — aiAgentService (Phase 6B, AUDIT-ALTO-06)
 * Run: node --test test/aiAgentService.test.js
 *
 * aiAgentService is a dual-mode CRUD service (SQL Server when db.isConfigured,
 * in-memory Map otherwise). These tests force db.isConfigured = false so the
 * whole suite exercises the in-memory fallback — no SQL Server required.
 *
 * Coverage:
 *   1. createAgent — happy path, defaults isActive=true, generates UUID v4
 *   2. getAgents — lists only the tenant's own agents (tenant isolation)
 *   3. updateAgent — partial update of systemPrompt, activate/deactivate
 *   4. updateAgent — returns null for unknown id or cross-tenant id
 *   5. deleteAgent — removes the agent; returns false when already gone
 *   6. getActiveAgent — returns first active agent or null
 */

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');

// Force in-memory fallback before requiring the service (BACKEND_GUIDE.md pattern)
const db = require('../src/db/sqlServer');
db.isConfigured = false;

const aiAgentService = require('../src/services/aiAgentService');

const UUID_V4_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// Unique tenant ids per describe block avoid cross-test pollution in the
// shared in-memory Map (module cache persists across test files in the run).
const buildTenantId = (label) => `aiagent-${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

describe('aiAgentService.createAgent — happy path', () => {
  test('crea un agente con isActive=true por defecto y UUID v4 válido', async () => {
    const tenantId = buildTenantId('create');
    const agent = await aiAgentService.createAgent(tenantId, {
      name: 'Soporte Técnico',
      systemPrompt: 'Eres un experto en soporte técnico.',
    });

    assert.match(agent.id, UUID_V4_REGEX, 'debe generar un UUID v4 válido');
    assert.equal(agent.tenantId, tenantId);
    assert.equal(agent.name, 'Soporte Técnico');
    assert.equal(agent.systemPrompt, 'Eres un experto en soporte técnico.');
    assert.equal(agent.isActive, true, 'un agente nuevo debe nacer activo');
    assert.ok(typeof agent.createdAt === 'string', 'createdAt debe ser ISO string');
  });
});

describe('aiAgentService.getAgents — aislamiento por tenant', () => {
  test('un tenant no ve los agentes de otro tenant', async () => {
    const tenantA = buildTenantId('tenant-a');
    const tenantB = buildTenantId('tenant-b');

    await aiAgentService.createAgent(tenantA, { name: 'Agente A1', systemPrompt: 'Prompt A1' });
    await aiAgentService.createAgent(tenantA, { name: 'Agente A2', systemPrompt: 'Prompt A2' });
    await aiAgentService.createAgent(tenantB, { name: 'Agente B1', systemPrompt: 'Prompt B1' });

    const agentsA = await aiAgentService.getAgents(tenantA);
    const agentsB = await aiAgentService.getAgents(tenantB);

    assert.equal(agentsA.length, 2, 'tenantA debe ver exactamente sus 2 agentes');
    assert.equal(agentsB.length, 1, 'tenantB debe ver exactamente su 1 agente');
    assert.ok(agentsA.every((a) => a.tenantId === tenantA), 'ningún agente de tenantB debe filtrarse en la lista de tenantA');
  });

  test('tenant sin agentes → getAgents retorna array vacío', async () => {
    const emptyTenant = buildTenantId('empty');
    const agents = await aiAgentService.getAgents(emptyTenant);
    assert.deepEqual(agents, []);
  });
});

describe('aiAgentService.updateAgent — actualizar systemPrompt', () => {
  test('actualiza solo systemPrompt y conserva name sin cambios', async () => {
    const tenantId = buildTenantId('update-prompt');
    const created = await aiAgentService.createAgent(tenantId, {
      name: 'Agente Ventas',
      systemPrompt: 'Prompt original',
    });

    const updated = await aiAgentService.updateAgent(tenantId, created.id, {
      systemPrompt: 'Prompt actualizado para ventas',
    });

    assert.equal(updated.systemPrompt, 'Prompt actualizado para ventas');
    assert.equal(updated.name, 'Agente Ventas', 'name no debe cambiar si no se envía en el update');
  });

  test('retorna null cuando el agentId no existe', async () => {
    const tenantId = buildTenantId('update-missing');
    const result = await aiAgentService.updateAgent(tenantId, 'id-inexistente-xyz', { name: 'X' });
    assert.equal(result, null);
  });

  test('retorna null cuando el agentId pertenece a otro tenant', async () => {
    const tenantOwner = buildTenantId('owner');
    const tenantIntruder = buildTenantId('intruder');
    const created = await aiAgentService.createAgent(tenantOwner, {
      name: 'Agente Privado',
      systemPrompt: 'Prompt privado',
    });

    const result = await aiAgentService.updateAgent(tenantIntruder, created.id, { name: 'Hackeado' });
    assert.equal(result, null, 'un tenant no debe poder actualizar el agente de otro tenant');
  });
});

describe('aiAgentService.updateAgent — activar/desactivar', () => {
  test('desactiva un agente activo y luego lo reactiva', async () => {
    const tenantId = buildTenantId('toggle');
    const created = await aiAgentService.createAgent(tenantId, {
      name: 'Agente Toggle',
      systemPrompt: 'Prompt toggle',
    });
    assert.equal(created.isActive, true);

    const deactivated = await aiAgentService.updateAgent(tenantId, created.id, { isActive: false });
    assert.equal(deactivated.isActive, false);

    const reactivated = await aiAgentService.updateAgent(tenantId, created.id, { isActive: true });
    assert.equal(reactivated.isActive, true);
  });
});

describe('aiAgentService.getActiveAgent', () => {
  test('retorna el primer agente activo del tenant', async () => {
    const tenantId = buildTenantId('active');
    const first = await aiAgentService.createAgent(tenantId, { name: 'Primero', systemPrompt: 'P1' });
    await aiAgentService.createAgent(tenantId, { name: 'Segundo', systemPrompt: 'P2' });

    const active = await aiAgentService.getActiveAgent(tenantId);
    assert.ok(active, 'debe existir un agente activo');
    assert.equal(active.id, first.id, 'debe retornar el primero creado (orden por createdAt ASC)');
  });

  test('retorna null cuando ningún agente del tenant está activo', async () => {
    const tenantId = buildTenantId('no-active');
    const created = await aiAgentService.createAgent(tenantId, { name: 'Solo Uno', systemPrompt: 'P' });
    await aiAgentService.updateAgent(tenantId, created.id, { isActive: false });

    const active = await aiAgentService.getActiveAgent(tenantId);
    assert.equal(active, null);
  });
});

describe('aiAgentService.deleteAgent', () => {
  test('elimina un agente existente y deja de aparecer en getAgents', async () => {
    const tenantId = buildTenantId('delete');
    const created = await aiAgentService.createAgent(tenantId, { name: 'A eliminar', systemPrompt: 'P' });

    const deleted = await aiAgentService.deleteAgent(tenantId, created.id);
    assert.equal(deleted, true);

    const remaining = await aiAgentService.getAgents(tenantId);
    assert.ok(!remaining.some((a) => a.id === created.id), 'el agente eliminado no debe aparecer en la lista');
  });

  test('retorna false si el agente ya fue eliminado', async () => {
    const tenantId = buildTenantId('delete-twice');
    const created = await aiAgentService.createAgent(tenantId, { name: 'Doble borrado', systemPrompt: 'P' });

    await aiAgentService.deleteAgent(tenantId, created.id);
    const secondDelete = await aiAgentService.deleteAgent(tenantId, created.id);
    assert.equal(secondDelete, false);
  });

  test('retorna false cuando se intenta borrar el agente de otro tenant', async () => {
    const tenantOwner = buildTenantId('delete-owner');
    const tenantIntruder = buildTenantId('delete-intruder');
    const created = await aiAgentService.createAgent(tenantOwner, { name: 'Protegido', systemPrompt: 'P' });

    const result = await aiAgentService.deleteAgent(tenantIntruder, created.id);
    assert.equal(result, false, 'un tenant no debe poder borrar el agente de otro tenant');

    const stillThere = await aiAgentService.getAgents(tenantOwner);
    assert.ok(stillThere.some((a) => a.id === created.id), 'el agente del owner debe seguir existiendo');
  });
});
