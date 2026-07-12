/**
 * Unit tests — aiAgentService (Phase 6B, AUDIT-ALTO-06; extended for COMP-01)
 * Run: node --test test/aiAgentService.test.js
 *
 * aiAgentService is a dual-mode CRUD service (SQL Server when db.isConfigured,
 * in-memory Map/array otherwise). These tests force db.isConfigured = false so
 * the whole suite exercises the in-memory fallback — no SQL Server required.
 *
 * Coverage:
 *   1. createAgent — happy path, defaults isActive=false (COMP-01), generates UUID v4
 *   2. getAgents — lists only the tenant's own agents (tenant isolation)
 *   3. updateAgent — partial update of systemPrompt, activate/deactivate
 *   4. updateAgent — returns null for unknown id or cross-tenant id
 *   5. deleteAgent — removes the agent; returns false when already gone
 *   6. COMP-01 — unicidad de agente activo: activar uno desactiva los demás del tenant
 *   7. COMP-01 — getActiveAgent(tenantId): null sin agente activo, retorna el correcto
 *   8. COMP-01 — actions[] siempre trae las 5 entradas de ACTION_TYPES con defaults
 *   9. COMP-01 — actions omitidas en un update no se resetean (merge parcial)
 */

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');

// Force in-memory fallback before requiring the service (BACKEND_GUIDE.md pattern)
const db = require('../src/db/sqlServer');
db.isConfigured = false;

const aiAgentService = require('../src/services/aiAgentService');
const { ACTION_TYPES } = require('../src/config/constants');

const UUID_V4_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// Unique tenant ids per describe block avoid cross-test pollution in the
// shared in-memory Map (module cache persists across test files in the run).
const buildTenantId = (label) => `aiagent-${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

describe('aiAgentService.createAgent — happy path', () => {
  test('crea un agente con isActive=false por defecto (COMP-01) y UUID v4 válido', async () => {
    const tenantId = buildTenantId('create');
    const agent = await aiAgentService.createAgent(tenantId, {
      name: 'Soporte Técnico',
      systemPrompt: 'Eres un experto en soporte técnico.',
    });

    assert.match(agent.id, UUID_V4_REGEX, 'debe generar un UUID v4 válido');
    assert.equal(agent.tenantId, tenantId);
    assert.equal(agent.name, 'Soporte Técnico');
    assert.equal(agent.systemPrompt, 'Eres un experto en soporte técnico.');
    assert.equal(agent.isActive, false, 'COMP-01: un agente nuevo nace inactivo salvo isActive=true explícito');
    assert.ok(typeof agent.createdAt === 'string', 'createdAt debe ser ISO string');
  });

  test('crea un agente con isActive=true explícito', async () => {
    const tenantId = buildTenantId('create-active');
    const agent = await aiAgentService.createAgent(tenantId, {
      name: 'Agente Activo',
      systemPrompt: 'Prompt activo',
      isActive: true,
    });
    assert.equal(agent.isActive, true);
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
      isActive: true,
    });
    assert.equal(created.isActive, true);

    const deactivated = await aiAgentService.updateAgent(tenantId, created.id, { isActive: false });
    assert.equal(deactivated.isActive, false);

    const reactivated = await aiAgentService.updateAgent(tenantId, created.id, { isActive: true });
    assert.equal(reactivated.isActive, true);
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

// ─── COMP-01: unicidad de agente activo ──────────────────────────────────────────

describe('COMP-01 — unicidad de agente activo', () => {
  test('crear un segundo agente con isActive=true desactiva el primero', async () => {
    const tenantId = buildTenantId('unique-create');
    const first = await aiAgentService.createAgent(tenantId, {
      name: 'Primero', systemPrompt: 'P1', isActive: true,
    });
    assert.equal(first.isActive, true);

    const second = await aiAgentService.createAgent(tenantId, {
      name: 'Segundo', systemPrompt: 'P2', isActive: true,
    });
    assert.equal(second.isActive, true);

    const agents = await aiAgentService.getAgents(tenantId);
    const firstAfter = agents.find((a) => a.id === first.id);
    assert.equal(firstAfter.isActive, false, 'el primer agente debe quedar desactivado');
  });

  test('activar un agente vía updateAgent desactiva los demás del mismo tenant', async () => {
    const tenantId = buildTenantId('unique-update');
    const a = await aiAgentService.createAgent(tenantId, { name: 'A', systemPrompt: 'PA', isActive: true });
    const b = await aiAgentService.createAgent(tenantId, { name: 'B', systemPrompt: 'PB' });

    await aiAgentService.updateAgent(tenantId, b.id, { isActive: true });

    const agents = await aiAgentService.getAgents(tenantId);
    const aAfter = agents.find((x) => x.id === a.id);
    const bAfter = agents.find((x) => x.id === b.id);
    assert.equal(aAfter.isActive, false, 'A debe quedar desactivado al activar B');
    assert.equal(bAfter.isActive, true, 'B debe quedar activado');
  });

  test('activar un agente no afecta agentes de otro tenant', async () => {
    const tenantX = buildTenantId('cross-x');
    const tenantY = buildTenantId('cross-y');
    const agentX = await aiAgentService.createAgent(tenantX, { name: 'X', systemPrompt: 'PX', isActive: true });
    const agentY = await aiAgentService.createAgent(tenantY, { name: 'Y', systemPrompt: 'PY', isActive: true });

    const agentsX = await aiAgentService.getAgents(tenantX);
    const agentsY = await aiAgentService.getAgents(tenantY);
    assert.equal(agentsX.find((a) => a.id === agentX.id).isActive, true, 'tenantX conserva su agente activo');
    assert.equal(agentsY.find((a) => a.id === agentY.id).isActive, true, 'tenantY conserva su agente activo');
  });
});

// ─── COMP-01: getActiveAgent(tenantId) ───────────────────────────────────────────

describe('COMP-01 — getActiveAgent(tenantId)', () => {
  test('retorna null cuando el tenant no tiene ningún agente activo', async () => {
    const tenantId = buildTenantId('active-none');
    await aiAgentService.createAgent(tenantId, { name: 'Inactivo', systemPrompt: 'P' });

    const active = await aiAgentService.getActiveAgent(tenantId);
    assert.equal(active, null);
  });

  test('retorna el único agente activo del tenant', async () => {
    const tenantId = buildTenantId('active-one');
    const created = await aiAgentService.createAgent(tenantId, {
      name: 'El activo', systemPrompt: 'P', isActive: true,
    });

    const active = await aiAgentService.getActiveAgent(tenantId);
    assert.equal(active.id, created.id);
    assert.equal(active.isActive, true);
  });

  test('tras reactivar otro agente, getActiveAgent retorna el nuevo', async () => {
    const tenantId = buildTenantId('active-switch');
    const first = await aiAgentService.createAgent(tenantId, { name: 'F', systemPrompt: 'PF', isActive: true });
    const second = await aiAgentService.createAgent(tenantId, { name: 'S', systemPrompt: 'PS', isActive: true });

    const active = await aiAgentService.getActiveAgent(tenantId);
    assert.equal(active.id, second.id, 'debe retornar el agente activado más recientemente');
    assert.notEqual(active.id, first.id);
  });
});

// ─── COMP-01: actions[] embebido ──────────────────────────────────────────────────

describe('COMP-01 — actions[] embebido en createAgent/getAgents/updateAgent', () => {
  test('createAgent sin actions materializa las 5 entradas por defecto', async () => {
    const tenantId = buildTenantId('actions-default');
    const agent = await aiAgentService.createAgent(tenantId, { name: 'Sin acciones', systemPrompt: 'P' });

    assert.equal(agent.actions.length, ACTION_TYPES.length);
    assert.deepEqual(
      agent.actions.map((a) => a.actionType).sort(),
      [...ACTION_TYPES].sort(),
    );
    assert.ok(agent.actions.every((a) => a.isEnabled === false && a.instructions === null));
  });

  test('createAgent con actions parciales materializa defaults para las omitidas', async () => {
    const tenantId = buildTenantId('actions-partial');
    const agent = await aiAgentService.createAgent(tenantId, {
      name: 'Con acciones',
      systemPrompt: 'P',
      actions: [
        { actionType: 'close_conversation', isEnabled: true, instructions: 'Cierra si el usuario confirma.' },
      ],
    });

    assert.equal(agent.actions.length, ACTION_TYPES.length, 'siempre deben venir las 5 entradas');
    const closeAction = agent.actions.find((a) => a.actionType === 'close_conversation');
    assert.equal(closeAction.isEnabled, true);
    assert.equal(closeAction.instructions, 'Cierra si el usuario confirma.');

    const otherActions = agent.actions.filter((a) => a.actionType !== 'close_conversation');
    assert.ok(otherActions.every((a) => a.isEnabled === false && a.instructions === null));
  });

  test('getAgents incluye actions[] embebido para cada agente', async () => {
    const tenantId = buildTenantId('actions-list');
    await aiAgentService.createAgent(tenantId, {
      name: 'Listado',
      systemPrompt: 'P',
      actions: [{ actionType: 'update_tags', isEnabled: true, instructions: 'Etiqueta según el tema.' }],
    });

    const agents = await aiAgentService.getAgents(tenantId);
    assert.equal(agents.length, 1);
    assert.equal(agents[0].actions.length, ACTION_TYPES.length);
    const tagAction = agents[0].actions.find((a) => a.actionType === 'update_tags');
    assert.equal(tagAction.isEnabled, true);
  });

  test('updateAgent con actions omitidas NO resetea las acciones ya configuradas', async () => {
    const tenantId = buildTenantId('actions-merge');
    const created = await aiAgentService.createAgent(tenantId, {
      name: 'Merge',
      systemPrompt: 'P',
      actions: [
        { actionType: 'close_conversation', isEnabled: true, instructions: 'Instrucción A' },
        { actionType: 'update_tags', isEnabled: true, instructions: 'Instrucción B' },
      ],
    });

    // Update sends only 1 of the 2 previously configured actions, plus a 3rd.
    const updated = await aiAgentService.updateAgent(tenantId, created.id, {
      actions: [
        { actionType: 'assign_to_agent', isEnabled: true, instructions: 'Instrucción C' },
      ],
    });

    const close = updated.actions.find((a) => a.actionType === 'close_conversation');
    const tags = updated.actions.find((a) => a.actionType === 'update_tags');
    const assign = updated.actions.find((a) => a.actionType === 'assign_to_agent');

    assert.equal(close.isEnabled, true, 'close_conversation no fue enviado en el update, debe conservar su estado previo');
    assert.equal(close.instructions, 'Instrucción A');
    assert.equal(tags.isEnabled, true, 'update_tags no fue enviado en el update, debe conservar su estado previo');
    assert.equal(assign.isEnabled, true, 'assign_to_agent sí fue enviado y debe reflejar el nuevo valor');
    assert.equal(assign.instructions, 'Instrucción C');
  });

  test('getAgentActions() retorna las 5 entradas para un agente recién creado', async () => {
    const tenantId = buildTenantId('actions-direct');
    const created = await aiAgentService.createAgent(tenantId, { name: 'Directo', systemPrompt: 'P' });

    const actions = await aiAgentService.getAgentActions(tenantId, created.id);
    assert.equal(actions.length, ACTION_TYPES.length);
  });
});
