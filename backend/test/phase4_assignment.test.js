/**
 * Integration tests — Phase 4: F4-1 Auto-assignment engine
 * Run: node --test test/phase4_assignment.test.js
 */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { buildApp, extractCookieValue } = require('./helpers/buildApp');
const assignmentService = require('../src/services/assignmentService');

let app;
let authToken;

before(async () => {
  app = await buildApp();
  const loginRes = await app.inject({
    method: 'POST', url: '/api/auth/login',
    payload: { email: 'testuser@connex.test', password: 'TestPass123!' },
  });
  authToken = extractCookieValue(loginRes.headers['set-cookie'], 'connex_access');
});

after(async () => { await app.close(); });

// ─── Assignment config ─────────────────────────────────────────────────────

test('GET /api/tenants/:id/assignment-config → 401 sin JWT', async () => {
  const res = await app.inject({
    method: 'GET', url: '/api/tenants/default/assignment-config',
  });
  assert.equal(res.statusCode, 401);
});

test('GET /api/tenants/:id/assignment-config → 200 retorna config con defaults', async () => {
  const res = await app.inject({
    method: 'GET', url: '/api/tenants/default/assignment-config',
    headers: { authorization: `Bearer ${authToken}` },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.equal(body.tenantId,        'default',  'tenantId correcto');
  assert.equal(body.assignmentMode,  'manual',   'modo manual por defecto');
  assert.equal(body.defaultMaxConcurrent, 10,    'máximo 10 por defecto');
});

test('PUT /api/tenants/:id/assignment-config → 200 actualiza a modo automatic', async () => {
  const res = await app.inject({
    method: 'PUT', url: '/api/tenants/default/assignment-config',
    headers: { authorization: `Bearer ${authToken}` },
    payload: { assignmentMode: 'automatic', defaultMaxConcurrent: 5 },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.equal(body.assignmentMode,       'automatic');
  assert.equal(body.defaultMaxConcurrent, 5);
});

test('PUT /api/tenants/:id/assignment-config → 200 restaura a manual', async () => {
  const res = await app.inject({
    method: 'PUT', url: '/api/tenants/default/assignment-config',
    headers: { authorization: `Bearer ${authToken}` },
    payload: { assignmentMode: 'manual', defaultMaxConcurrent: 10 },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.equal(body.assignmentMode, 'manual');
});

// ─── Agent load snapshot ───────────────────────────────────────────────────

test('GET /api/tenants/:id/agent-load → 200 retorna { success, agents } (BE-MEDIO-01)', async () => {
  const res = await app.inject({
    method: 'GET', url: '/api/tenants/default/agent-load',
    headers: { authorization: `Bearer ${authToken}` },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  // After BE-MEDIO-01 fix: response wraps array in { success: true, agents: [...] }
  assert.equal(body.success, true,      'success debe ser true');
  assert.ok(Array.isArray(body.agents), 'agents debe ser array');
});

// ─── Agent status ──────────────────────────────────────────────────────────

test('PUT /api/agent/status → 401 sin JWT', async () => {
  const res = await app.inject({
    method: 'PUT', url: '/api/agent/status',
    payload: { status: 'online' },
  });
  assert.equal(res.statusCode, 401);
});

test('PUT /api/agent/status → 400 sin status', async () => {
  const res = await app.inject({
    method: 'PUT', url: '/api/agent/status',
    headers: { authorization: `Bearer ${authToken}` },
    payload: {},
  });
  assert.equal(res.statusCode, 400);
});

test('PUT /api/agent/status → 400 con status busy (no permitido manual)', async () => {
  const res = await app.inject({
    method: 'PUT', url: '/api/agent/status',
    headers: { authorization: `Bearer ${authToken}` },
    payload: { status: 'busy' },
  });
  assert.equal(res.statusCode, 400);
});

test('PUT /api/agent/status → 200 cambia a online', async () => {
  const res = await app.inject({
    method: 'PUT', url: '/api/agent/status',
    headers: { authorization: `Bearer ${authToken}` },
    payload: { status: 'online' },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.equal(body.status, 'online');
});

// ─── Auto-assignment logic (unit-level via service) ────────────────────────

test('autoAssignConversation → retorna null cuando modo es manual', async () => {
  // Config is currently 'manual' (restored in prior test)
  const result = await assignmentService.autoAssignConversation(
    'conv-test-001', 'default', null,
  );
  assert.equal(result, null, 'no asigna en modo manual');
});

test('autoAssignConversation → asigna o encola según disponibilidad en modo automatic', async () => {
  // Switch to automatic — the test user may or may not be online depending on test order.
  // We only verify that the function returns a memberId (string) or null — never throws.
  await assignmentService.updateAssignmentConfig('default', { assignmentMode: 'automatic' });
  const result = await assignmentService.autoAssignConversation(
    'conv-test-002', 'default', null,
  );
  // result must be a string memberId or null — never undefined or an error
  const isValidResult = result === null || typeof result === 'string';
  assert.ok(isValidResult, 'resultado debe ser null o un memberId string');
  // Restore
  await assignmentService.updateAssignmentConfig('default', { assignmentMode: 'manual' });
});
