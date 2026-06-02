/**
 * Integration tests — Full end-to-end flow
 * Covers: register → login → create conversation → send message →
 *         list conversations → get messages → refresh token → logout →
 *         post-logout behavior (JWT stateless)
 *
 * Tests are sequential: each step depends on shared state from the previous one.
 * Variables prefixed with 'flow' accumulate state across the test sequence.
 *
 * Run: node --test test/integration.test.js
 */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { buildApp } = require('./helpers/buildApp');

// ─── Shared state across sequential steps ───────────────────────────────────

let app;

// Unique per run to avoid 409 conflicts from module cache across test suites
const RUN_ID = Date.now();
const FLOW_EMAIL    = `integration-${RUN_ID}@connex.test`;
const FLOW_PASSWORD = 'IntegrationPass123!';

let flowAccessToken  = null;
let flowRefreshToken = null;
let flowConversationId = null;
let flowMessageId      = null;

// ─── Cookie helpers (same pattern as auth.test.js) ──────────────────────────

/**
 * Normalizes Set-Cookie headers to an array regardless of whether Fastify
 * returns a single string or an array (depends on how many cookies are set).
 */
function normalizeCookieHeaders(setCookieHeaders) {
  if (!setCookieHeaders) return [];
  return Array.isArray(setCookieHeaders) ? setCookieHeaders : [setCookieHeaders];
}

/**
 * Extracts the value of a named cookie from Set-Cookie headers.
 * Returns null if the cookie is not present.
 */
function extractCookieValue(setCookieHeaders, cookieName) {
  const cookies = normalizeCookieHeaders(setCookieHeaders);
  const match   = cookies.find(c => c.startsWith(`${cookieName}=`));
  if (!match) return null;
  return match.split(';')[0].replace(`${cookieName}=`, '');
}

// ─── Setup / Teardown ────────────────────────────────────────────────────────

before(async () => {
  app = await buildApp();
});

after(async () => {
  await app.close();
});

// ─── Step 1: Register ────────────────────────────────────────────────────────

test('Paso 1 — POST /api/auth/register → 201, ambas cookies seteadas', async () => {
  const res = await app.inject({
    method:  'POST',
    url:     '/api/auth/register',
    payload: { email: FLOW_EMAIL, password: FLOW_PASSWORD, name: 'Integration User' },
  });

  assert.equal(res.statusCode, 201, `register debe devolver 201, recibió ${res.statusCode}: ${res.body}`);

  const cookies = res.headers['set-cookie'];
  assert.ok(
    extractCookieValue(cookies, 'connex_access'),
    'register debe setear cookie connex_access'
  );
  assert.ok(
    extractCookieValue(cookies, 'connex_refresh'),
    'register debe setear cookie connex_refresh'
  );
});

// ─── Step 2: Login ──────────────────────────────────────────────────────────

test('Paso 2 — POST /api/auth/login → 200, extrae access + refresh tokens', async () => {
  const res = await app.inject({
    method:  'POST',
    url:     '/api/auth/login',
    payload: { email: FLOW_EMAIL, password: FLOW_PASSWORD },
  });

  assert.equal(res.statusCode, 200, `login debe devolver 200, recibió ${res.statusCode}: ${res.body}`);

  const body = JSON.parse(res.body);
  assert.equal(body.token, undefined, 'login no debe exponer el token en el body');
  assert.ok(body.user?.email, 'login debe retornar datos del usuario');

  const cookies = res.headers['set-cookie'];
  flowAccessToken  = extractCookieValue(cookies, 'connex_access');
  flowRefreshToken = extractCookieValue(cookies, 'connex_refresh');

  assert.ok(flowAccessToken,  'login debe proveer connex_access en Set-Cookie');
  assert.ok(flowRefreshToken, 'login debe proveer connex_refresh en Set-Cookie');
});

// ─── Step 3: Create conversation ────────────────────────────────────────────

test('Paso 3 — POST /api/chat/conversations → 201, guarda conversationId', async () => {
  assert.ok(flowAccessToken, 'requiere accessToken del paso 2');

  const res = await app.inject({
    method:  'POST',
    url:     '/api/chat/conversations',
    headers: { authorization: `Bearer ${flowAccessToken}` },
    payload: { name: 'Conversación E2E', channel: 'web', participantId: 'e2e-participant' },
  });

  assert.equal(res.statusCode, 201, `crear conversación debe devolver 201, recibió ${res.statusCode}: ${res.body}`);

  const body = JSON.parse(res.body);
  assert.ok(body.id, 'debe retornar id de la conversación');
  assert.equal(body.channel, 'web', 'canal debe ser web');

  flowConversationId = body.id;
});

// ─── Step 4: Send message ────────────────────────────────────────────────────

test('Paso 4 — POST /api/chat/conversations/:id/messages → 201, guarda messageId', async () => {
  assert.ok(flowAccessToken,    'requiere accessToken del paso 2');
  assert.ok(flowConversationId, 'requiere conversationId del paso 3');

  const res = await app.inject({
    method:  'POST',
    url:     `/api/chat/conversations/${flowConversationId}/messages`,
    headers: { authorization: `Bearer ${flowAccessToken}` },
    payload: { content: 'Mensaje de prueba E2E', senderId: 'agent' },
  });

  assert.equal(res.statusCode, 201, `enviar mensaje debe devolver 201, recibió ${res.statusCode}: ${res.body}`);

  const body = JSON.parse(res.body);
  assert.ok(body.id,      'mensaje debe tener id');
  assert.equal(body.content, 'Mensaje de prueba E2E', 'contenido del mensaje debe coincidir');

  flowMessageId = body.id;
});

// ─── Step 5: List conversations — verify created conversation appears ────────

test('Paso 5 — GET /api/chat/conversations → conversación creada aparece en la lista', async () => {
  assert.ok(flowAccessToken,    'requiere accessToken del paso 2');
  assert.ok(flowConversationId, 'requiere conversationId del paso 3');

  const res = await app.inject({
    method:  'GET',
    url:     '/api/chat/conversations',
    headers: { authorization: `Bearer ${flowAccessToken}` },
  });

  assert.equal(res.statusCode, 200, `listar conversaciones debe devolver 200, recibió ${res.statusCode}: ${res.body}`);

  const body = JSON.parse(res.body);
  assert.ok(Array.isArray(body.items), 'debe retornar array items');

  const found = body.items.find(c => c.id === flowConversationId);
  assert.ok(found, `conversación ${flowConversationId} debe aparecer en la lista`);
});

// ─── Step 6: Get conversation — verify message is in history ────────────────

test('Paso 6 — GET /api/chat/conversations/:id → conversación contiene el mensaje enviado', async () => {
  assert.ok(flowAccessToken,    'requiere accessToken del paso 2');
  assert.ok(flowConversationId, 'requiere conversationId del paso 3');
  assert.ok(flowMessageId,      'requiere messageId del paso 4');

  const res = await app.inject({
    method:  'GET',
    url:     `/api/chat/conversations/${flowConversationId}`,
    headers: { authorization: `Bearer ${flowAccessToken}` },
  });

  assert.equal(res.statusCode, 200, `obtener conversación debe devolver 200, recibió ${res.statusCode}: ${res.body}`);

  const body = JSON.parse(res.body);
  assert.equal(body.id, flowConversationId, 'id de conversación debe coincidir');
  assert.ok(Array.isArray(body.messages), 'debe retornar array de mensajes');

  const foundMessage = body.messages.find(m => m.id === flowMessageId);
  assert.ok(foundMessage, `mensaje ${flowMessageId} debe estar en el historial`);
  assert.equal(foundMessage.content, 'Mensaje de prueba E2E', 'contenido del mensaje debe coincidir');
});

// ─── Step 7: Refresh token ──────────────────────────────────────────────────

test('Paso 7 — POST /api/auth/refresh → 200, emite nueva connex_access cookie', async () => {
  assert.ok(flowRefreshToken, 'requiere refreshToken del paso 2');

  const res = await app.inject({
    method:  'POST',
    url:     '/api/auth/refresh',
    headers: { cookie: `connex_refresh=${flowRefreshToken}` },
  });

  assert.equal(res.statusCode, 200, `refresh debe devolver 200, recibió ${res.statusCode}: ${res.body}`);

  const newAccessToken = extractCookieValue(res.headers['set-cookie'], 'connex_access');
  assert.ok(newAccessToken, 'refresh debe setear nueva cookie connex_access');
});

// ─── Step 8: Logout ─────────────────────────────────────────────────────────

test('Paso 8 — POST /api/auth/logout → 200, ambas cookies con Max-Age=0', async () => {
  assert.ok(flowAccessToken,  'requiere accessToken del paso 2');
  assert.ok(flowRefreshToken, 'requiere refreshToken del paso 2');

  const res = await app.inject({
    method:  'POST',
    url:     '/api/auth/logout',
    headers: { cookie: `connex_access=${flowAccessToken}; connex_refresh=${flowRefreshToken}` },
  });

  assert.equal(res.statusCode, 200, `logout debe devolver 200, recibió ${res.statusCode}: ${res.body}`);

  const cookies = normalizeCookieHeaders(res.headers['set-cookie']);
  assert.ok(cookies.length > 0, 'logout debe devolver Set-Cookie headers');

  const accessCleared  = cookies.some(c => c.startsWith('connex_access=')  && c.includes('Max-Age=0'));
  const refreshCleared = cookies.some(c => c.startsWith('connex_refresh=') && c.includes('Max-Age=0'));
  assert.ok(accessCleared,  'connex_access debe tener Max-Age=0 en logout');
  assert.ok(refreshCleared, 'connex_refresh debe tener Max-Age=0 en logout');
});

// ─── Step 9: Post-logout behavior (JWT stateless) ───────────────────────────

test('Paso 9 — GET /api/chat/conversations post-logout con Bearer sigue siendo 200 (JWT stateless)', async () => {
  // JWT stateless: the access token remains cryptographically valid after logout
  // because there is no server-side token blacklist. Logout only clears client cookies.
  // This is expected behavior until token blacklisting is implemented (Fase 3+).
  //
  // In a browser session, the client can no longer send the token because the cookie
  // was cleared (Max-Age=0). An attacker who captured the token before logout would
  // still be able to use it until it expires (15 minutes from issuance).
  //
  // The Authorization: Bearer fallback used here simulates that attacker scenario —
  // the token is still valid, so the server returns 200. This test documents the known
  // limitation of stateless JWT without a blacklist.
  assert.ok(flowAccessToken, 'requiere accessToken del paso 2');

  const res = await app.inject({
    method:  'GET',
    url:     '/api/chat/conversations',
    headers: { authorization: `Bearer ${flowAccessToken}` },
  });

  // Expected: 200 — the token has not expired (15-minute TTL) and there is no blacklist.
  // When token blacklisting is implemented, this assertion must change to 401.
  assert.equal(
    res.statusCode,
    200,
    'JWT stateless: el access token sigue siendo válido después del logout (sin blacklist). ' +
    'Cambiar a 401 cuando se implemente token blacklisting.'
  );
});
