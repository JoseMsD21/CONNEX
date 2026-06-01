/**
 * Integration tests — Auth endpoints
 * Run: node --test test/auth.test.js
 */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { buildApp, TEST_USER_EMAIL, TEST_USER_PASSWORD } = require('./helpers/buildApp');

let app;
let authToken;

// Unique suffix prevents 409 if the email was previously inserted into a real DB
const RUN_ID    = Date.now();
const NEW_EMAIL = `nuevo${RUN_ID}@connex.test`;

before(async () => {
  app = await buildApp();
  const res = await app.inject({
    method:  'POST',
    url:     '/api/auth/login',
    payload: { email: TEST_USER_EMAIL, password: TEST_USER_PASSWORD },
  });
  authToken = JSON.parse(res.body).token;
  assert.ok(authToken, 'before(): login debe devolver un token válido');
});

after(async () => { await app.close(); });

// ─── Health ─────────────────────────────────────────────────────────────────

test('GET /api/health → 200 con status OK', async () => {
  const res = await app.inject({ method: 'GET', url: '/api/health' });
  assert.equal(res.statusCode, 200);
  assert.equal(JSON.parse(res.body).status, 'OK');
});

// ─── Register ───────────────────────────────────────────────────────────────

test('POST /api/auth/register → 201 devuelve token y usuario', async () => {
  const res = await app.inject({
    method:  'POST',
    url:     '/api/auth/register',
    payload: { email: NEW_EMAIL, password: 'NuevoPass123!', name: 'Nuevo Usuario' },
  });
  assert.equal(res.statusCode, 201);
  const body = JSON.parse(res.body);
  assert.ok(body.token,        'debe retornar un JWT');
  assert.ok(body.user?.email,  'debe retornar datos del usuario');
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

test('POST /api/auth/login → 200 con credenciales válidas', async () => {
  const res = await app.inject({
    method:  'POST',
    url:     '/api/auth/login',
    payload: { email: TEST_USER_EMAIL, password: TEST_USER_PASSWORD },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.ok(body.token,            'debe retornar un JWT');
  assert.equal(body.user?.email, TEST_USER_EMAIL);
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

// ─── Change Password ──────────────────────────────────────────────────────────

test('POST /api/auth/change-password → 200 con JWT válido', async () => {
  const res = await app.inject({
    method:  'POST',
    url:     '/api/auth/change-password',
    headers: { authorization: `Bearer ${authToken}` },
    payload: { currentPassword: TEST_USER_PASSWORD, newPassword: 'NuevaPass456!' },
  });
  assert.equal(res.statusCode, 200);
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
