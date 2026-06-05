/**
 * Integration tests — User profile endpoint
 * Run: node --test test/users.test.js
 *
 * Covers:
 *   PATCH /api/users/me — 401 without JWT
 *   PATCH /api/users/me — 200 updates username
 *   PATCH /api/users/me — 200 updates email
 *   PATCH /api/users/me — 200 with empty body (no-op, returns profile)
 *   PATCH /api/users/me — 200 unknown fields are silently ignored
 */

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { buildApp, TEST_USER_EMAIL, TEST_USER_PASSWORD } = require('./helpers/buildApp');

let app;
let authToken;

before(async () => {
  app = await buildApp();

  const loginRes = await app.inject({
    method:  'POST',
    url:     '/api/auth/login',
    payload: { email: TEST_USER_EMAIL, password: TEST_USER_PASSWORD },
  });

  // Login sets HttpOnly cookies — extract token from Set-Cookie to use as Bearer fallback
  const cookies = loginRes.headers['set-cookie'];
  const accessCookie = Array.isArray(cookies)
    ? cookies.find(c => c.startsWith('connex_access='))
    : (typeof cookies === 'string' && cookies.startsWith('connex_access=') ? cookies : null);
  authToken = accessCookie?.split(';')[0].replace('connex_access=', '');
});

after(async () => {
  await app.close();
});

// ---------------------------------------------------------------------------

test('PATCH /api/users/me → 401 sin JWT', async () => {
  const res = await app.inject({
    method:  'PATCH',
    url:     '/api/users/me',
    payload: { username: 'NuevoNombre' },
  });
  assert.equal(res.statusCode, 401);
});

test('PATCH /api/users/me → 200 actualiza username', async () => {
  const res = await app.inject({
    method:  'PATCH',
    url:     '/api/users/me',
    headers: { Authorization: `Bearer ${authToken}` },
    payload: { username: 'NombreActualizado' },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.equal(body.success, true);
  // sendSuccess spreads data: { success, user, timestamp } — no nested data.user
  assert.ok(body.user, 'user debe estar presente en la respuesta');
  assert.equal(body.user.username, 'NombreActualizado');
});

test('PATCH /api/users/me → 200 actualiza email', async () => {
  const res = await app.inject({
    method:  'PATCH',
    url:     '/api/users/me',
    headers: { Authorization: `Bearer ${authToken}` },
    payload: { email: 'nuevo@connex.test' },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.equal(body.success, true);
  assert.equal(body.user.email, 'nuevo@connex.test');
});

test('PATCH /api/users/me → 200 body vacío no rompe el servicio', async () => {
  const res = await app.inject({
    method:  'PATCH',
    url:     '/api/users/me',
    headers: { Authorization: `Bearer ${authToken}` },
    payload: {},
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.equal(body.success, true);
  assert.ok(body.user, 'user debe estar presente incluso con body vacío');
});

test('PATCH /api/users/me → 200 campos desconocidos son ignorados', async () => {
  const res = await app.inject({
    method:  'PATCH',
    url:     '/api/users/me',
    headers: { Authorization: `Bearer ${authToken}` },
    payload: { role: 'admin', passwordHash: 'hack', id: 'otro-id', username: 'ValidField' },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.equal(body.success, true);
  // Sensitive fields must not be altered — only username is a known allowed field
  assert.equal(body.user.username, 'ValidField');
  // id and role must not change to values sent by the attacker
  assert.notEqual(body.user.id, 'otro-id');
  assert.notEqual(body.user.role, 'admin');
});
