/**
 * workflows.test.js — Integration tests for /api/workflows endpoints.
 * Uses in-memory fallback — no SQL Server required.
 * All tests use Node's built-in test runner (no Jest).
 */

const { test } = require('node:test');
const assert   = require('node:assert/strict');
const { buildAppPhase3, TEST_USER_EMAIL, TEST_USER_PASSWORD } = require('./helpers/buildAppPhase3');

// ─── Shared state ─────────────────────────────────────────────────────────────

let app;
let accessCookie;
let createdWorkflowId;

const setup = async () => {
  app = await buildAppPhase3();

  const loginRes = await app.inject({
    method: 'POST',
    url: '/api/auth/login',
    payload: { email: TEST_USER_EMAIL, password: TEST_USER_PASSWORD },
  });

  const setCookie = loginRes.headers['set-cookie'];
  const cookieStr = Array.isArray(setCookie) ? setCookie.join('; ') : setCookie || '';
  const match = cookieStr.match(/connex_access=([^;]+)/);
  accessCookie = match ? `connex_access=${match[1]}` : '';
};

// ─── Tests ────────────────────────────────────────────────────────────────────

test('POST /api/workflows → 401 sin JWT', async () => {
  await setup();
  const res = await app.inject({
    method: 'POST',
    url: '/api/workflows',
    payload: { name: 'Test', triggerType: 'all', actionType: 'auto_reply', actionValue: 'Hola' },
  });
  assert.equal(res.statusCode, 401);
});

test('POST /api/workflows → 201 crea workflow con datos válidos', async () => {
  const payload = {
    name: 'Respuesta de precios',
    triggerType: 'keyword',
    triggerValue: 'precio',
    actionType: 'auto_reply',
    actionValue: 'Consulta nuestro catálogo de precios en el sitio web.',
    isActive: true,
  };

  const res = await app.inject({
    method: 'POST',
    url: '/api/workflows',
    headers: { cookie: accessCookie, 'content-type': 'application/json' },
    payload,
  });
  assert.equal(res.statusCode, 201);
  const body = JSON.parse(res.body);
  assert.ok(body.success);
  assert.ok(body.workflow.id);
  assert.equal(body.workflow.name, payload.name);
  assert.equal(body.workflow.triggerType, 'keyword');
  assert.equal(body.workflow.isActive, true);
  createdWorkflowId = body.workflow.id;
});

test('POST /api/workflows → 400 con triggerType inválido', async () => {
  const res = await app.inject({
    method: 'POST',
    url: '/api/workflows',
    headers: { cookie: accessCookie, 'content-type': 'application/json' },
    payload: { name: 'Test', triggerType: 'invalid_type', actionType: 'auto_reply' },
  });
  assert.equal(res.statusCode, 400);
});

test('POST /api/workflows → 400 sin name', async () => {
  const res = await app.inject({
    method: 'POST',
    url: '/api/workflows',
    headers: { cookie: accessCookie, 'content-type': 'application/json' },
    payload: { triggerType: 'all', actionType: 'auto_reply' },
  });
  assert.equal(res.statusCode, 400);
});

test('GET /api/workflows → 401 sin JWT', async () => {
  const res = await app.inject({ method: 'GET', url: '/api/workflows' });
  assert.equal(res.statusCode, 401);
});

test('GET /api/workflows → 200 con JWT incluye el workflow creado', async () => {
  const res = await app.inject({
    method: 'GET',
    url: '/api/workflows',
    headers: { cookie: accessCookie },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.ok(body.success);
  assert.ok(Array.isArray(body.workflows));
  assert.ok(body.workflows.length > 0);
  const found = body.workflows.find((w) => w.id === createdWorkflowId);
  assert.ok(found, 'El workflow creado debe aparecer en la lista');
});

test('GET /api/workflows/:id → 200 retorna el workflow correcto', async () => {
  const res = await app.inject({
    method: 'GET',
    url: `/api/workflows/${createdWorkflowId}`,
    headers: { cookie: accessCookie },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.equal(body.workflow.id, createdWorkflowId);
});

test('GET /api/workflows/:id → 404 con id inexistente', async () => {
  const res = await app.inject({
    method: 'GET',
    url: '/api/workflows/id-que-no-existe',
    headers: { cookie: accessCookie },
  });
  assert.equal(res.statusCode, 404);
});

test('PUT /api/workflows/:id → 200 actualiza el workflow', async () => {
  const res = await app.inject({
    method: 'PUT',
    url: `/api/workflows/${createdWorkflowId}`,
    headers: { cookie: accessCookie, 'content-type': 'application/json' },
    payload: { name: 'Respuesta de precios (actualizada)' },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.equal(body.workflow.name, 'Respuesta de precios (actualizada)');
});

test('PATCH /api/workflows/:id/toggle → 200 invierte isActive', async () => {
  const beforeRes = await app.inject({
    method: 'GET',
    url: `/api/workflows/${createdWorkflowId}`,
    headers: { cookie: accessCookie },
  });
  const before = JSON.parse(beforeRes.body).workflow.isActive;

  const res = await app.inject({
    method: 'PATCH',
    url: `/api/workflows/${createdWorkflowId}/toggle`,
    headers: { cookie: accessCookie },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.equal(body.workflow.isActive, !before);
});

test('DELETE /api/workflows/:id → 200 elimina el workflow', async () => {
  const res = await app.inject({
    method: 'DELETE',
    url: `/api/workflows/${createdWorkflowId}`,
    headers: { cookie: accessCookie },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.ok(body.success);
});

test('GET /api/workflows/:id → 404 después de eliminar', async () => {
  const res = await app.inject({
    method: 'GET',
    url: `/api/workflows/${createdWorkflowId}`,
    headers: { cookie: accessCookie },
  });
  assert.equal(res.statusCode, 404);
});
