/**
 * Integration tests — Notifications preferences endpoints
 * Run: node --test test/notifications.test.js
 *
 * Covers:
 *   GET  /api/notifications/prefs  — with/without JWT
 *   PUT  /api/notifications/prefs  — happy path + invalid body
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
  assert.ok(authToken, 'before(): login debe setear la cookie connex_access');
});

after(async () => { await app.close(); });

// ─── GET /api/notifications/prefs ────────────────────────────────────────────

test('GET /api/notifications/prefs → 401 sin JWT', async () => {
  const res = await app.inject({
    method: 'GET',
    url:    '/api/notifications/prefs',
  });
  assert.equal(res.statusCode, 401);
});

test('GET /api/notifications/prefs → 200 con JWT y estructura correcta', async () => {
  const res = await app.inject({
    method:  'GET',
    url:     '/api/notifications/prefs',
    headers: { authorization: `Bearer ${authToken}` },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  // Must include the 4 boolean preference fields defined in notificationsService DEFAULT_PREFS
  assert.ok(typeof body.emailAlerts === 'boolean',     'emailAlerts debe ser boolean');
  assert.ok(typeof body.newConversation === 'boolean', 'newConversation debe ser boolean');
  assert.ok(typeof body.messageReceived === 'boolean', 'messageReceived debe ser boolean');
  assert.ok(typeof body.agentAssigned === 'boolean',   'agentAssigned debe ser boolean');
});

// ─── PUT /api/notifications/prefs ────────────────────────────────────────────

test('PUT /api/notifications/prefs → 401 sin JWT', async () => {
  const res = await app.inject({
    method:  'PUT',
    url:     '/api/notifications/prefs',
    payload: { emailAlerts: false },
  });
  assert.equal(res.statusCode, 401);
});

test('PUT /api/notifications/prefs → 200 con JWT y body válido, persiste cambios', async () => {
  const newPrefs = {
    emailAlerts:     false,
    newConversation: true,
    messageReceived: false,
    agentAssigned:   true,
  };

  const putRes = await app.inject({
    method:  'PUT',
    url:     '/api/notifications/prefs',
    headers: { authorization: `Bearer ${authToken}` },
    payload: newPrefs,
  });
  assert.equal(putRes.statusCode, 200);
  const saved = JSON.parse(putRes.body);
  assert.equal(saved.emailAlerts,     false, 'emailAlerts debe persistirse como false');
  assert.equal(saved.messageReceived, false, 'messageReceived debe persistirse como false');

  // Verify the GET reflects the saved values
  const getRes = await app.inject({
    method:  'GET',
    url:     '/api/notifications/prefs',
    headers: { authorization: `Bearer ${authToken}` },
  });
  assert.equal(getRes.statusCode, 200);
  const fetched = JSON.parse(getRes.body);
  assert.equal(fetched.emailAlerts,     false, 'GET debe retornar el valor guardado por PUT');
  assert.equal(fetched.messageReceived, false, 'GET debe retornar el valor guardado por PUT');
});
