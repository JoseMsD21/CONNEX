/**
 * api_tokens.test.js — Integration tests for Bloque 3 (API-01/API-02).
 * Tests: CRUD for /api/tokens + authApiToken middleware (in-memory fallback).
 * No SQL Server required.
 */

const { test, after } = require('node:test');
const assert = require('node:assert/strict');

const { buildApp, TEST_USER_EMAIL, TEST_USER_PASSWORD } = require('./helpers/buildApp');

// ─── Shared state ─────────────────────────────────────────────────────────────

let app;
let accessCookie;
let createdTokenId;
let createdRawToken;

const setup = async () => {
  app = await buildApp();

  const loginRes = await app.inject({
    method: 'POST',
    url: '/api/auth/login',
    payload: { email: TEST_USER_EMAIL, password: TEST_USER_PASSWORD },
  });

  const cookieStr = [].concat(loginRes.headers['set-cookie'] || []).join('; ');
  const match = cookieStr.match(/connex_access=([^;]+)/);
  accessCookie = match ? `connex_access=${match[1]}` : '';
};

// ─── Tests ───────────────────────────────────────────────────────────────────

test('API Tokens — Bloque 3', async (t) => {
  await setup();
  after(async () => app.close());

  await t.test('GET /api/tokens → 401 sin JWT', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/tokens' });
    assert.equal(res.statusCode, 401);
  });

  await t.test('GET /api/tokens → 200 lista vacía inicial', async () => {
    const res = await app.inject({
      method: 'GET', url: '/api/tokens',
      headers: { cookie: accessCookie },
    });
    assert.equal(res.statusCode, 200);
    const body = JSON.parse(res.body);
    assert.ok(Array.isArray(body.tokens), 'tokens debe ser un array');
  });

  await t.test('POST /api/tokens → 401 sin JWT', async () => {
    const res = await app.inject({
      method: 'POST', url: '/api/tokens',
      payload: { name: 'mi token' },
    });
    assert.equal(res.statusCode, 401);
  });

  await t.test('POST /api/tokens → 400 sin name', async () => {
    const res = await app.inject({
      method: 'POST', url: '/api/tokens',
      headers: { cookie: accessCookie },
      payload: {},
    });
    assert.equal(res.statusCode, 400);
  });

  // AUDIT-ALTO-01: schema Fastify — name excede MAX_TOKEN_NAME_LENGTH (100).
  await t.test('POST /api/tokens → 400 con name de 200 caracteres (excede el límite)', async () => {
    const res = await app.inject({
      method: 'POST', url: '/api/tokens',
      headers: { cookie: accessCookie },
      payload: { name: 'x'.repeat(200) },
    });
    assert.equal(res.statusCode, 400);
  });

  // AUDIT-ALTO-01: schema Fastify — expiresAt debe cumplir formato date-time.
  await t.test('POST /api/tokens → 400 con expiresAt en formato inválido', async () => {
    const res = await app.inject({
      method: 'POST', url: '/api/tokens',
      headers: { cookie: accessCookie },
      payload: { name: 'Token expiración inválida', expiresAt: 'no-es-una-fecha' },
    });
    assert.equal(res.statusCode, 400);
  });

  // AUDIT-ALTO-01: schema Fastify — permissions debe ser un array de strings.
  // Fastify usa coerceTypes:'array' por defecto (ajv), que envuelve un valor escalar
  // (string/number) en un array de un elemento — 'read' se vuelve ['read'], no un error.
  // Un objeto, en cambio, no es coercionable a array y sí debe rechazarse con 400.
  await t.test('POST /api/tokens → 400 con permissions que es un objeto (no coercionable a array)', async () => {
    const res = await app.inject({
      method: 'POST', url: '/api/tokens',
      headers: { cookie: accessCookie },
      payload: { name: 'Token permissions inválido', permissions: { admin: true } },
    });
    assert.equal(res.statusCode, 400);
  });

  await t.test('POST /api/tokens → 201 con permissions como string escalar (coercionado a array)', async () => {
    const res = await app.inject({
      method: 'POST', url: '/api/tokens',
      headers: { cookie: accessCookie },
      payload: { name: 'Token permissions escalar', permissions: 'read' },
    });
    assert.equal(res.statusCode, 201);
  });

  // AUDIT-ALTO-01: Fastify usa removeAdditional:true por defecto (ver default-ajv-options.js
  // de @fastify/ajv-compiler) — con additionalProperties:false, los campos no declarados se
  // ELIMINAN silenciosamente antes de llegar al controller, en vez de rechazar la request con
  // 400. Es el mismo comportamiento que ya tiene contactsRoutes.js en este proyecto. El efecto
  // de seguridad buscado (que el controller nunca reciba `foo`) sí se cumple.
  await t.test('POST /api/tokens → 201 con campo extra no declarado; el campo se descarta', async () => {
    const res = await app.inject({
      method: 'POST', url: '/api/tokens',
      headers: { cookie: accessCookie },
      payload: { name: 'Token con campo extra', foo: 'bar' },
    });
    assert.equal(res.statusCode, 201);
    const body = JSON.parse(res.body);
    assert.equal(body.foo, undefined, 'el campo no declarado no debe llegar a la respuesta');
  });

  await t.test('POST /api/tokens → 201 crea token y devuelve rawToken', async () => {
    const res = await app.inject({
      method: 'POST', url: '/api/tokens',
      headers: { cookie: accessCookie },
      payload: { name: 'Token de integración', permissions: ['read'] },
    });
    assert.equal(res.statusCode, 201);
    const body = JSON.parse(res.body);
    assert.ok(body.rawToken, 'rawToken debe estar presente');
    assert.ok(body.tokenId,  'tokenId debe estar presente');
    assert.equal(body.name, 'Token de integración');
    // rawToken no debe ser el hash (hash bcrypt empieza con $2)
    assert.ok(!body.rawToken.startsWith('$2'), 'rawToken no debe ser un hash bcrypt');
    createdTokenId  = body.tokenId;
    createdRawToken = body.rawToken;
  });

  await t.test('GET /api/tokens → 200 incluye token creado sin rawToken ni tokenHash', async () => {
    const res = await app.inject({
      method: 'GET', url: '/api/tokens',
      headers: { cookie: accessCookie },
    });
    assert.equal(res.statusCode, 200);
    const body = JSON.parse(res.body);
    const found = body.tokens.find((tk) => tk.id === createdTokenId);
    assert.ok(found, 'token creado debe aparecer en la lista');
    assert.equal(found.rawToken, undefined,  'rawToken no debe estar en la lista');
    assert.equal(found.tokenHash, undefined, 'tokenHash no debe estar en la lista');
    assert.equal(found.name, 'Token de integración');
  });

  await t.test('authApiToken middleware → 401 con token inválido', async () => {
    const authApiToken = require('../src/middleware/authApiToken');
    const mockReq  = { headers: {} };
    let statusSent = null;
    let bodySent   = null;
    const mockReply = {
      status: (s) => { statusSent = s; return mockReply; },
      send:   (b) => { bodySent = b; return mockReply; },
    };
    await authApiToken(mockReq, mockReply);
    assert.equal(statusSent, 401);
    assert.ok(bodySent?.error?.includes('inválido') || bodySent?.error?.includes('expirado'),
      'mensaje de error debe indicar token inválido o expirado');
  });

  await t.test('authApiToken middleware → inyecta tenantId con rawToken válido', async () => {
    const authApiToken = require('../src/middleware/authApiToken');
    const mockReq  = {
      headers: { authorization: `Bearer ${createdRawToken}` },
    };
    let statusSent = null;
    const mockReply = {
      status: (s) => { statusSent = s; return mockReply; },
      send:   () => mockReply,
    };
    await authApiToken(mockReq, mockReply);
    assert.equal(statusSent, null, 'no debe enviar status de error para token válido');
    assert.ok(mockReq.tenantId,  'tenantId debe estar inyectado');
    assert.ok(mockReq.tenantRole, 'tenantRole debe estar inyectado');
    assert.ok(typeof mockReq.apiRateLimit === 'number', 'apiRateLimit debe ser numérico');
  });

  await t.test('DELETE /api/tokens/:id → 404 con id inexistente', async () => {
    const res = await app.inject({
      method: 'DELETE', url: '/api/tokens/id-que-no-existe',
      headers: { cookie: accessCookie },
    });
    assert.equal(res.statusCode, 404);
  });

  await t.test('DELETE /api/tokens/:id → 200 revoca el token', async () => {
    const res = await app.inject({
      method: 'DELETE', url: `/api/tokens/${createdTokenId}`,
      headers: { cookie: accessCookie },
    });
    assert.equal(res.statusCode, 200);
    const body = JSON.parse(res.body);
    assert.ok(body.message?.toLowerCase().includes('revoc'), 'mensaje debe confirmar revocación');
  });

  await t.test('GET /api/tokens → 200 token revocado ya no aparece', async () => {
    const res = await app.inject({
      method: 'GET', url: '/api/tokens',
      headers: { cookie: accessCookie },
    });
    assert.equal(res.statusCode, 200);
    const body = JSON.parse(res.body);
    const found = body.tokens.find((tk) => tk.id === createdTokenId);
    assert.equal(found, undefined, 'token revocado no debe aparecer en la lista');
  });

  await t.test('authApiToken middleware → 401 tras revocar el token', async () => {
    const authApiToken = require('../src/middleware/authApiToken');
    const mockReq  = {
      headers: { authorization: `Bearer ${createdRawToken}` },
    };
    let statusSent = null;
    const mockReply = {
      status: (s) => { statusSent = s; return mockReply; },
      send:   () => mockReply,
    };
    await authApiToken(mockReq, mockReply);
    assert.equal(statusSent, 401, 'token revocado debe retornar 401');
  });
});
