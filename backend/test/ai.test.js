/**
 * ai.test.js — Integration tests for /api/ai endpoints.
 * Uses in-memory fallback — no SQL Server required.
 * All tests use Node's built-in test runner (no Jest).
 */

const { test } = require('node:test');
const assert   = require('node:assert/strict');
const { buildAppPhase3, TEST_USER_EMAIL, TEST_USER_PASSWORD } = require('./helpers/buildAppPhase3');

// ─── Shared state ─────────────────────────────────────────────────────────────

let app;
let accessCookie;

// Login once, share cookie across all subtests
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

test('GET /api/ai/config → 401 sin JWT', async () => {
  await setup();
  const res = await app.inject({ method: 'GET', url: '/api/ai/config' });
  assert.equal(res.statusCode, 401);
});

test('GET /api/ai/config → 200 con JWT y config por defecto', async () => {
  const res = await app.inject({
    method: 'GET',
    url: '/api/ai/config',
    headers: { cookie: accessCookie },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.ok(body.success);
  assert.ok(body.config);
  assert.equal(body.config.isEnabled, false);
  assert.equal(body.config.autoReplyEnabled, false);
  assert.ok(Array.isArray(body.config.escalationKeywords));
});

test('PUT /api/ai/config → 401 sin JWT', async () => {
  const res = await app.inject({
    method: 'PUT',
    url: '/api/ai/config',
    payload: { isEnabled: true },
  });
  assert.equal(res.statusCode, 401);
});

test('PUT /api/ai/config → 200 guarda config y la devuelve actualizada', async () => {
  const payload = {
    isEnabled: true,
    autoReplyEnabled: true,
    systemPrompt: 'Eres un asistente de soporte al cliente.',
    escalationKeywords: ['urgente', 'cancelar'],
    monthlyTokenLimit: 50000,
  };

  const res = await app.inject({
    method: 'PUT',
    url: '/api/ai/config',
    headers: { cookie: accessCookie, 'content-type': 'application/json' },
    payload,
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.ok(body.success);
  assert.equal(body.config.isEnabled, true);
  assert.equal(body.config.autoReplyEnabled, true);
  assert.equal(body.config.systemPrompt, payload.systemPrompt);
  assert.deepEqual(body.config.escalationKeywords, payload.escalationKeywords);
  assert.equal(body.config.monthlyTokenLimit, 50000);
});

test('PUT /api/ai/config → 400 sin campos válidos', async () => {
  const res = await app.inject({
    method: 'PUT',
    url: '/api/ai/config',
    headers: { cookie: accessCookie, 'content-type': 'application/json' },
    payload: { campoDesconocido: 'valor' },
  });
  assert.equal(res.statusCode, 400);
});

test('GET /api/ai/usage → 401 sin JWT', async () => {
  const res = await app.inject({ method: 'GET', url: '/api/ai/usage' });
  assert.equal(res.statusCode, 401);
});

test('GET /api/ai/usage → 200 con JWT retorna estructura de uso', async () => {
  const res = await app.inject({
    method: 'GET',
    url: '/api/ai/usage',
    headers: { cookie: accessCookie },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.ok(body.success);
  assert.equal(typeof body.tokensUsed, 'number');
  assert.equal(typeof body.limit, 'number');
  assert.equal(typeof body.percentage, 'number');
  assert.ok(body.resetDate);
  assert.ok(body.tokensUsed >= 0);
  assert.ok(body.percentage >= 0 && body.percentage <= 100);
});
