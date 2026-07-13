/**
 * Integration + unit tests — COMP-05: estrategias de asignación
 * Run: node --test test/assignmentStrategies.test.js
 *
 * All tests use in-memory fallback (db.isConfigured = false). No SQL Server
 * required — this entire file exercises assignmentService's memory branch.
 *
 * IMPORTANT — in-memory fallback details confirmed by reading assignmentService.js
 * before writing a single assertion:
 *
 *   1. assignmentConfigMemory has exactly ONE entry (tenantId: 'default'). Both
 *      getAssignmentConfig() and updateAssignmentConfig() fall back to that SAME
 *      shared object whenever a tenantId doesn't match an existing entry
 *      (`?? assignmentConfigMemory[0]`). All tests here use tenantId 'default'
 *      (the tenant the test user belongs to) and therefore share ONE mutable
 *      config record within this file/process — each block resets the fields it
 *      needs instead of assuming a clean slate, and restores them afterward.
 *
 *   2. 'customer_type' and 'language_based' need ctx.pool (a real SQL Server
 *      connection) to do their actual targeting (selectCustomerTypeAgent /
 *      selectLanguageBasedAgent). In memory mode — which is this entire file,
 *      since db.isConfigured=false — both strategies take the documented early
 *      return `if (!ctx.pool) return candidates[0];`, i.e. they silently degrade
 *      to 'load_based'. These tests assert that documented degradation, not a
 *      real customer-type/language match (which requires SQL Server to test).
 *
 *   3. agentCapacityMemory (private, not exported) is populated indirectly via
 *      the exported assignmentService.setAgentStatus(memberId, tenantId, 'online', null).
 *      It is also a module-level array shared across every test in this file, so
 *      each block creates its OWN freshly-named agent(s) and — where a leftover
 *      online agent could tie for "least busy" with a later block's fresh agent —
 *      explicitly sets it back to 'offline' afterward so it drops out of the
 *      eligible-candidates pool for subsequent tests.
 */
const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');

// Force in-memory fallback before requiring any service (BACKEND_GUIDE.md pattern)
const db = require('../src/db/sqlServer');
db.isConfigured = false;

const { buildApp, extractCookieValue } = require('./helpers/buildApp');
const assignmentService = require('../src/services/assignmentService');

const DEFAULT_TENANT_ID = 'default';

let app;
let authToken;

before(async () => {
  app = await buildApp();
  const loginRes = await app.inject({
    method: 'POST',
    url: '/api/auth/login',
    payload: { email: 'testuser@connex.test', password: 'TestPass123!' },
  });
  authToken = extractCookieValue(loginRes.headers['set-cookie'], 'connex_access');
  assert.ok(authToken, 'before(): login debe setear la cookie connex_access');
});

after(async () => {
  // Leaves the shared 'default' tenant config in the same safe state it
  // started in (manual mode, load_based) regardless of test execution order.
  await assignmentService.updateAssignmentConfig(DEFAULT_TENANT_ID, {
    assignmentMode: 'manual',
    assignmentStrategy: 'load_based',
    roundRobinLastMemberId: null,
    businessHours: null,
  });
  await app.close();
});

// ─── HTTP: PUT/GET /api/tenants/:id/assignment-config persiste assignmentStrategy ─

describe('PUT/GET /api/tenants/:id/assignment-config — assignmentStrategy (COMP-05)', () => {
  test('PUT → 200 persiste assignmentStrategy round_robin', async () => {
    const res = await app.inject({
      method: 'PUT',
      url: '/api/tenants/default/assignment-config',
      headers: { authorization: `Bearer ${authToken}` },
      payload: { assignmentStrategy: 'round_robin' },
    });
    assert.equal(res.statusCode, 200);
    const body = JSON.parse(res.body);
    assert.equal(body.assignmentStrategy, 'round_robin');
  });

  test('GET → 200 confirma assignmentStrategy persistido', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/tenants/default/assignment-config',
      headers: { authorization: `Bearer ${authToken}` },
    });
    assert.equal(res.statusCode, 200);
    const body = JSON.parse(res.body);
    assert.equal(body.assignmentStrategy, 'round_robin');
  });

  test('PUT → 400 assignmentStrategy fuera del enum permitido', async () => {
    const res = await app.inject({
      method: 'PUT',
      url: '/api/tenants/default/assignment-config',
      headers: { authorization: `Bearer ${authToken}` },
      payload: { assignmentStrategy: 'coin_flip' },
    });
    assert.equal(res.statusCode, 400);
  });

  test('restaura assignmentStrategy a load_based tras las pruebas HTTP', async () => {
    const res = await app.inject({
      method: 'PUT',
      url: '/api/tenants/default/assignment-config',
      headers: { authorization: `Bearer ${authToken}` },
      payload: { assignmentStrategy: 'load_based' },
    });
    assert.equal(res.statusCode, 200);
    const body = JSON.parse(res.body);
    assert.equal(body.assignmentStrategy, 'load_based');
  });
});

// ─── round_robin (direct service call) ──────────────────────────────────────

describe('assignmentService.autoAssignConversation — round_robin (COMP-05, sin HTTP)', () => {
  test('2 asignaciones consecutivas con 2 agentes elegibles rotan y no repiten agente', async () => {
    await assignmentService.updateAssignmentConfig(DEFAULT_TENANT_ID, {
      assignmentMode: 'automatic',
      assignmentStrategy: 'round_robin',
      roundRobinLastMemberId: null,
    });

    // Prefixes chosen so localeCompare sorts them deterministically (aaa < bbb) —
    // selectRoundRobinAgent() sorts candidates by memberId before rotating.
    await assignmentService.setAgentStatus('rr-agent-aaa', DEFAULT_TENANT_ID, 'online', null);
    await assignmentService.setAgentStatus('rr-agent-bbb', DEFAULT_TENANT_ID, 'online', null);

    const first = await assignmentService.autoAssignConversation('rr-conv-001', DEFAULT_TENANT_ID, null);
    const second = await assignmentService.autoAssignConversation('rr-conv-002', DEFAULT_TENANT_ID, null);

    assert.ok(['rr-agent-aaa', 'rr-agent-bbb'].includes(first), 'first debe ser uno de los 2 agentes elegibles');
    assert.ok(['rr-agent-aaa', 'rr-agent-bbb'].includes(second), 'second debe ser uno de los 2 agentes elegibles');
    assert.notEqual(first, second, 'round_robin no debe repetir agente cuando hay 2+ elegibles disponibles');
  });
});

// ─── shift_based (direct service call) ──────────────────────────────────────

describe('assignmentService.autoAssignConversation — shift_based (COMP-05, sin HTTP)', () => {
  test('fuera de horario garantizado (todos los días enabled:false) no asigna a nadie', async () => {
    const allDaysDisabledSchedule = {
      monday:    { open: '08:00', close: '18:00', enabled: false },
      tuesday:   { open: '08:00', close: '18:00', enabled: false },
      wednesday: { open: '08:00', close: '18:00', enabled: false },
      thursday:  { open: '08:00', close: '18:00', enabled: false },
      friday:    { open: '08:00', close: '18:00', enabled: false },
      saturday:  { open: '08:00', close: '18:00', enabled: false },
      sunday:    { open: '08:00', close: '18:00', enabled: false },
    };

    await assignmentService.updateAssignmentConfig(DEFAULT_TENANT_ID, {
      assignmentMode: 'automatic',
      assignmentStrategy: 'shift_based',
      businessHours: allDaysDisabledSchedule,
      timezone: 'UTC',
    });

    // At least 1 online eligible agent, so a null result can only come from the
    // business-hours gate — never from an empty candidate pool.
    await assignmentService.setAgentStatus('shift-agent-001', DEFAULT_TENANT_ID, 'online', null);

    const result = await assignmentService.autoAssignConversation('shift-conv-001', DEFAULT_TENANT_ID, null);
    assert.equal(result, null, 'fuera de horario garantizado, shift_based no debe asignar a nadie aunque haya agentes online');

    // Drops this agent out of the eligible pool for later blocks in this file —
    // it would otherwise tie at 0 active conversations with a later block's
    // freshly-created agent and make candidates[0] non-deterministic.
    await assignmentService.setAgentStatus('shift-agent-001', DEFAULT_TENANT_ID, 'offline', null);

    await assignmentService.updateAssignmentConfig(DEFAULT_TENANT_ID, { businessHours: null });
  });
});

// ─── customer_type / language_based degrade a load_based en memoria ────────

describe('assignmentService.autoAssignConversation — customer_type y language_based degradan a load_based sin SQL Server (COMP-05)', () => {
  test('customer_type sin ctx.pool asigna al agente elegible disponible (fallback documentado a load_based)', async () => {
    await assignmentService.updateAssignmentConfig(DEFAULT_TENANT_ID, {
      assignmentMode: 'automatic',
      assignmentStrategy: 'customer_type',
      // Deliberately configured but must be IGNORED in memory mode — proves the
      // fallback bypasses this targeting config entirely (selectCustomerTypeAgent
      // returns candidates[0] before ever reading these fields when ctx.pool is null).
      newCustomerTeamMemberIds: ['some-agent-that-does-not-exist'],
      returningCustomerTeamMemberIds: [],
    });
    await assignmentService.setAgentStatus('ct-agent-fresh-001', DEFAULT_TENANT_ID, 'online', null);

    const result = await assignmentService.autoAssignConversation('ct-conv-001', DEFAULT_TENANT_ID, null);
    assert.equal(
      result,
      'ct-agent-fresh-001',
      'sin SQL Server, customer_type debe degradar a load_based y asignar al agente elegible disponible',
    );
  });

  test('language_based sin ctx.pool asigna al agente elegible disponible (fallback documentado a load_based)', async () => {
    await assignmentService.updateAssignmentConfig(DEFAULT_TENANT_ID, {
      assignmentMode: 'automatic',
      assignmentStrategy: 'language_based',
    });
    await assignmentService.setAgentStatus('lang-agent-fresh-001', DEFAULT_TENANT_ID, 'online', null);

    const result = await assignmentService.autoAssignConversation('lang-conv-001', DEFAULT_TENANT_ID, null);
    assert.equal(
      result,
      'lang-agent-fresh-001',
      'sin SQL Server, language_based debe degradar a load_based y asignar al agente elegible disponible',
    );
  });
});
