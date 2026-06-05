/**
 * api_tokens.test.js — Integration tests for Bloque 3 (API-01/API-02).
 * Tests: CRUD for /api/tokens + authApiToken middleware (in-memory fallback).
 * No SQL Server required.
 */

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fastify = require('fastify');
const bcrypt  = require('bcryptjs');

// ─── App factory ─────────────────────────────────────────────────────────────

const TEST_USER_EMAIL    = 'apitokens@connex.test';
const TEST_USER_PASSWORD = 'TestPass123!';

async function buildTestApp() {
  const db = require('../src/db/sqlServer');
  db.isConfigured = false;

  const authRoutes         = require('../src/routes/authRoutes');
  const chatRoutes         = require('../src/routes/chatRoutes');
  const apiTokensRoutes    = require('../src/routes/apiTokensRoutes');
  const errorHandler       = require('../src/middleware/errorHandler');
  const { inMemoryUsers }  = require('../src/controllers/authController');

  const app = fastify({ logger: false });
  await app.register(require('@fastify/cors'), { origin: '*' });
  await app.register(require('@fastify/cookie'));

  // Register the ApiToken component schema so routes using $ref can resolve it.
  // In production index.js this is done by registerSwagger(); in tests we skip swagger UI.
  app.addSchema({
    $id: 'ApiToken',
    type: 'object',
    properties: {
      id:          { type: 'string' },
      tenantId:    { type: 'string' },
      name:        { type: 'string' },
      permissions: { type: 'array', items: { type: 'string' } },
      lastUsedAt:  { type: 'string', nullable: true },
      expiresAt:   { type: 'string', nullable: true },
      createdBy:   { type: 'string', nullable: true },
      isActive:    { type: 'boolean' },
      createdAt:   { type: 'string' },
    },
  });

  app.register(authRoutes,      { prefix: '/api/auth' });
  app.register(chatRoutes,      { prefix: '/api/chat' });
  app.register(apiTokensRoutes, { prefix: '/api/tokens' });
  app.setErrorHandler(errorHandler);

  const alreadySeeded = inMemoryUsers.some((u) => u.email === TEST_USER_EMAIL);
  if (!alreadySeeded) {
    const hash = await bcrypt.hash(TEST_USER_PASSWORD, 1);
    inMemoryUsers.push({
      id: 'test-apitoken-user-001', email: TEST_USER_EMAIL,
      name: 'ApiToken Test User', password: hash, role: 'user',
    });
  }

  await app.ready();
  return app;
}

// ─── Shared state ─────────────────────────────────────────────────────────────

let app;
let accessCookie;
let createdTokenId;
let createdRawToken;

const setup = async () => {
  app = await buildTestApp();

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
