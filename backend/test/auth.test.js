/**
 * Integration tests — Auth endpoints
 * Run: node --test test/auth.test.js
 */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { buildApp, TEST_USER_EMAIL, TEST_USER_PASSWORD } = require('./helpers/buildApp');

let app;
// authToken extracted from Set-Cookie so tests can use Authorization: Bearer fallback
let authToken;

// Unique suffix prevents 409 if the email was previously inserted into a real DB
const RUN_ID    = Date.now();
const NEW_EMAIL = `nuevo${RUN_ID}@connex.test`;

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
  const match = cookies.find(c => c.startsWith(`${cookieName}=`));
  if (!match) return null;
  return match.split(';')[0].replace(`${cookieName}=`, '');
}

before(async () => {
  app = await buildApp();
  const res = await app.inject({
    method:  'POST',
    url:     '/api/auth/login',
    payload: { email: TEST_USER_EMAIL, password: TEST_USER_PASSWORD },
  });
  // Login no longer returns a token in the body — extract from Set-Cookie header
  const cookies = res.headers['set-cookie'];
  authToken = extractCookieValue(cookies, 'connex_access');
  assert.ok(authToken, 'before(): login debe setear la cookie connex_access');
});

after(async () => { await app.close(); });

// ─── Health ─────────────────────────────────────────────────────────────────

test('GET /api/health → 200 con status OK', async () => {
  const res = await app.inject({ method: 'GET', url: '/api/health' });
  assert.equal(res.statusCode, 200);
  assert.equal(JSON.parse(res.body).status, 'OK');
});

// ─── Register ───────────────────────────────────────────────────────────────

test('POST /api/auth/register → 201 setea cookie y devuelve usuario', async () => {
  const res = await app.inject({
    method:  'POST',
    url:     '/api/auth/register',
    payload: { email: NEW_EMAIL, password: 'NuevoPass123!', name: 'Nuevo Usuario' },
  });
  assert.equal(res.statusCode, 201);
  const body = JSON.parse(res.body);
  // sendSuccess spreads the payload — user is at top level, not nested under data
  assert.ok(body.user?.email, 'debe retornar datos del usuario');
  const cookies = res.headers['set-cookie'];
  assert.ok(extractCookieValue(cookies, 'connex_access'), 'debe setear connex_access cookie');
  assert.ok(extractCookieValue(cookies, 'connex_refresh'), 'debe setear connex_refresh cookie');
});

test('POST /api/auth/register → 409 si el email ya existe', async () => {
  const res = await app.inject({
    method:  'POST',
    url:     '/api/auth/register',
    payload: { email: TEST_USER_EMAIL, password: 'OtraPass123!' },
  });
  assert.equal(res.statusCode, 409);
});

test('POST /api/auth/register → 400 si faltan campos', async () => {
  const res = await app.inject({
    method:  'POST',
    url:     '/api/auth/register',
    payload: { email: 'solo@email.com' },
  });
  assert.equal(res.statusCode, 400);
});

// ─── Login ──────────────────────────────────────────────────────────────────

test('POST /api/auth/login → 200 setea cookies y devuelve usuario (sin token en body)', async () => {
  const res = await app.inject({
    method:  'POST',
    url:     '/api/auth/login',
    payload: { email: TEST_USER_EMAIL, password: TEST_USER_PASSWORD },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  // sendSuccess spreads the payload — user is at top level, not nested under data
  assert.ok(body.user?.email, 'debe retornar datos del usuario');
  assert.equal(body.token, undefined, 'no debe exponer el token en el body');
  const cookies = res.headers['set-cookie'];
  assert.ok(extractCookieValue(cookies, 'connex_access'), 'debe setear connex_access cookie');
  assert.ok(extractCookieValue(cookies, 'connex_refresh'), 'debe setear connex_refresh cookie');
});

test('POST /api/auth/login → 401 con contraseña incorrecta', async () => {
  const res = await app.inject({
    method:  'POST',
    url:     '/api/auth/login',
    payload: { email: TEST_USER_EMAIL, password: 'ContraseñaIncorrecta' },
  });
  assert.equal(res.statusCode, 401);
  assert.equal(JSON.parse(res.body).error, 'Credenciales inválidas');
});

test('POST /api/auth/login → 401 con email inexistente', async () => {
  const res = await app.inject({
    method:  'POST',
    url:     '/api/auth/login',
    payload: { email: 'noexiste@connex.test', password: 'cualquierPass' },
  });
  assert.equal(res.statusCode, 401);
  assert.equal(JSON.parse(res.body).error, 'Credenciales inválidas');
});

test('POST /api/auth/login → 400 si faltan campos', async () => {
  const res = await app.inject({
    method:  'POST',
    url:     '/api/auth/login',
    payload: { email: TEST_USER_EMAIL },
  });
  assert.equal(res.statusCode, 400);
});

// ─── Refresh ─────────────────────────────────────────────────────────────────

test('POST /api/auth/refresh → 401 sin cookie', async () => {
  const res = await app.inject({
    method: 'POST',
    url:    '/api/auth/refresh',
  });
  assert.equal(res.statusCode, 401);
});

test('POST /api/auth/refresh → 200 con refresh cookie válida', async () => {
  // Login fresh to get a valid refresh token
  const loginRes = await app.inject({
    method:  'POST',
    url:     '/api/auth/login',
    payload: { email: TEST_USER_EMAIL, password: TEST_USER_PASSWORD },
  });
  const loginCookies = loginRes.headers['set-cookie'];
  const refreshToken = extractCookieValue(loginCookies, 'connex_refresh');
  assert.ok(refreshToken, 'login debe proveer connex_refresh');

  const res = await app.inject({
    method:  'POST',
    url:     '/api/auth/refresh',
    headers: { cookie: `connex_refresh=${refreshToken}` },
  });
  assert.equal(res.statusCode, 200);
  // Fastify may return a string (not array) when only one cookie is set
  assert.ok(
    extractCookieValue(res.headers['set-cookie'], 'connex_access'),
    'refresh debe setear nueva connex_access cookie'
  );
});

// ─── Logout ──────────────────────────────────────────────────────────────────

test('POST /api/auth/logout → 200 y cookies con Max-Age=0', async () => {
  const res = await app.inject({
    method:  'POST',
    url:     '/api/auth/logout',
    headers: { cookie: `connex_access=${authToken}` },
  });
  assert.equal(res.statusCode, 200);
  const cookies = normalizeCookieHeaders(res.headers['set-cookie']);
  assert.ok(cookies.length > 0, 'debe devolver Set-Cookie headers');
  const accessCleared = cookies.some(c => c.startsWith('connex_access=') && c.includes('Max-Age=0'));
  const refreshCleared = cookies.some(c => c.startsWith('connex_refresh=') && c.includes('Max-Age=0'));
  assert.ok(accessCleared, 'connex_access debe tener Max-Age=0');
  assert.ok(refreshCleared, 'connex_refresh debe tener Max-Age=0');
});

// ─── Change Password ──────────────────────────────────────────────────────────

test('POST /api/auth/change-password → 200 con JWT válido (Bearer fallback)', async () => {
  const res = await app.inject({
    method:  'POST',
    url:     '/api/auth/change-password',
    headers: { authorization: `Bearer ${authToken}` },
    payload: { currentPassword: TEST_USER_PASSWORD, newPassword: 'NuevaPass456!' },
  });
  assert.equal(res.statusCode, 200);
  // sendSuccess spreads the payload — message is at top level, not nested under data
  assert.ok(JSON.parse(res.body).message);
});

test('POST /api/auth/change-password → 401 sin JWT', async () => {
  const res = await app.inject({
    method:  'POST',
    url:     '/api/auth/change-password',
    payload: { currentPassword: TEST_USER_PASSWORD, newPassword: 'NuevaPass456!' },
  });
  assert.equal(res.statusCode, 401);
});

test('POST /api/auth/change-password → 400 si faltan campos', async () => {
  const res = await app.inject({
    method:  'POST',
    url:     '/api/auth/change-password',
    headers: { authorization: `Bearer ${authToken}` },
    payload: { currentPassword: TEST_USER_PASSWORD },
  });
  assert.equal(res.statusCode, 400);
});

// ─── Get Tenants (MT-07) ──────────────────────────────────────────────────────

test('GET /api/auth/tenants → 200 con JWT válido, devuelve array de membresías', async () => {
  // Seed a membership in tenantMembersService for the test user so getUserMemberships
  // returns at least one entry. In production the login flow populates this via SQL JOIN.
  // In-memory mode the two stores (authController and tenantMembersService) are independent.
  const tenantMembersService = require('../src/services/tenantMembersService');
  await tenantMembersService.addMember('default', 'test-user-001', 'owner');

  const res = await app.inject({
    method:  'GET',
    url:     '/api/auth/tenants',
    headers: { authorization: `Bearer ${authToken}` },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.ok(Array.isArray(body.tenants), 'tenants debe ser un array');
  assert.ok(body.tenants.length >= 1, 'debe devolver al menos 1 membresía');
  const first = body.tenants[0];
  assert.ok(first.tenantId, 'cada membresía debe tener tenantId');
  assert.ok(first.role, 'cada membresía debe tener role');
});

test('GET /api/auth/tenants → 401 sin JWT', async () => {
  const res = await app.inject({
    method: 'GET',
    url:    '/api/auth/tenants',
  });
  assert.equal(res.statusCode, 401);
});
