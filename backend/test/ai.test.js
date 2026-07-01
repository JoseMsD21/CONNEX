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

// ─── POST /api/ai/suggest-reply ───────────────────────────────────────────────

test('POST /api/ai/suggest-reply → 401 sin JWT', async () => {
  // No cookie sent — auth middleware must reject before reaching the handler
  const res = await app.inject({
    method: 'POST',
    url: '/api/ai/suggest-reply',
    headers: { 'content-type': 'application/json' },
    payload: { conversationId: '00000000-0000-0000-0000-000000000001' },
  });
  assert.equal(res.statusCode, 401);
});

test('POST /api/ai/suggest-reply → 400 sin conversationId', async () => {
  // Body sent without conversationId — handler returns 400 before throttle check
  const res = await app.inject({
    method: 'POST',
    url: '/api/ai/suggest-reply',
    headers: { cookie: accessCookie, 'content-type': 'application/json' },
    payload: {},
  });
  assert.equal(res.statusCode, 400);
  const body = JSON.parse(res.body);
  // sendError() serializes under 'error', not 'message'
  assert.ok(body.error.includes('conversationId'));
});

test('POST /api/ai/suggest-reply → 200 con suggestions array (modo sin API key)', async () => {
  // Wait for throttle window to clear before this call so the request is not suppressed
  await new Promise((resolve) => setTimeout(resolve, 1600));

  const res = await app.inject({
    method: 'POST',
    url: '/api/ai/suggest-reply',
    headers: { cookie: accessCookie, 'content-type': 'application/json' },
    payload: { conversationId: '00000000-0000-0000-0000-000000000001', currentDraft: 'Hola' },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.ok(body.success);
  // Without ANTHROPIC_API_KEY the service returns an empty array — that is the expected fallback
  assert.ok(Array.isArray(body.suggestions));
});

// ─── QA-04: BYOK (Bring Your Own Key) — hasCustomKey en GET /api/ai/config ───
//
// Security rules verified:
//   a) GET /api/ai/config nunca expone customApiKey — solo el booleano hasCustomKey.
//   b) PUT /api/ai/config con campo desconocido customApiKey → 400 (schema Fastify —
//      additionalProperties: false protege el endpoint antes de llegar al controller).
//   c) El aiService.saveAiConfig persiste customApiKey en memoria y el controller
//      lo omite en la respuesta GET devolviendo hasCustomKey: true/false.
//
// Nota: el campo customApiKey solo puede guardarse mediante aiService directamente
// (la capa de controller + schema lo filtra antes de llegar al business logic).
// El test verifica el comportamiento de seguridad — no exponer la key en GET.

test('QA-04 — PUT /api/ai/config con campo customApiKey → 400 por schema (additionalProperties:false)', async () => {
  // The Fastify schema for PUT /config has additionalProperties: false
  // and does NOT include customApiKey — it is rejected before reaching the controller.
  // This is the correct behaviour: callers cannot set BYOK directly via this HTTP endpoint
  // without the schema being updated by an admin decision.
  const res = await app.inject({
    method: 'PUT',
    url: '/api/ai/config',
    headers: { cookie: accessCookie, 'content-type': 'application/json' },
    payload: { customApiKey: 'sk-ant-some-test-key-12345' },
  });
  assert.equal(res.statusCode, 400, `customApiKey no está en el schema — debe devolver 400, recibió ${res.statusCode}: ${res.body}`);
});

test('QA-04 — GET /api/ai/config nunca expone customApiKey — solo hasCustomKey boolean', async () => {
  // Verify that regardless of internal state, customApiKey never leaks into GET responses.
  const res = await app.inject({
    method: 'GET',
    url: '/api/ai/config',
    headers: { cookie: accessCookie },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.ok(body.config, 'debe incluir config');
  // customApiKey must never appear — only the boolean indicator is exposed
  assert.equal(body.config.customApiKey, undefined, 'customApiKey NUNCA debe aparecer en GET /api/ai/config');
  assert.equal(typeof body.config.hasCustomKey, 'boolean', 'hasCustomKey debe ser boolean');
});

test('QA-04 — aiService.saveAiConfig con customApiKey → GET hasCustomKey: true sin exponer la key', async () => {
  // Test at the service level to verify the omission logic in omitSensitiveFields()
  // without going through the HTTP schema restriction.
  // Simulates the scenario where an admin sets BYOK through an internal mechanism.
  const aiService = require('../src/services/aiService');

  // Save a synthetic encrypted key directly via the service layer.
  // tenantId 'default' matches what resolveTenant middleware assigns to the test JWT.
  const FAKE_ENCRYPTED_KEY = 'aabbccddeeff00112233445566778899:aabbccddeeff0011223344556677889900112233445566778899aabbccddeeff';
  await aiService.saveAiConfig('default', { customApiKey: FAKE_ENCRYPTED_KEY });

  // Now verify via HTTP that GET does not expose the raw (or encrypted) key
  const getRes = await app.inject({
    method: 'GET',
    url: '/api/ai/config',
    headers: { cookie: accessCookie },
  });
  assert.equal(getRes.statusCode, 200);
  const body = JSON.parse(getRes.body);
  assert.equal(body.config.customApiKey, undefined, 'la key encriptada NO debe estar en la respuesta HTTP');
  assert.equal(body.config.hasCustomKey, true, 'hasCustomKey debe ser true cuando la key está configurada en el service');

  // Cleanup: clear the key so other tests see hasCustomKey: false
  await aiService.saveAiConfig('default', { customApiKey: null });

  const cleanGetRes = await app.inject({
    method: 'GET',
    url: '/api/ai/config',
    headers: { cookie: accessCookie },
  });
  const cleanBody = JSON.parse(cleanGetRes.body);
  assert.equal(cleanBody.config.hasCustomKey, false, 'hasCustomKey debe ser false tras limpiar la key');
});
