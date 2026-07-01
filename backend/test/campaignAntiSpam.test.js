/**
 * Integration + unit tests — Campaign anti-spam protections (NEG-03)
 * Run: node --test test/campaignAntiSpam.test.js
 *
 * Covers three test layers:
 *   NEG-03-A: Auth guard — unauthenticated requests must return 401.
 *   NEG-03-B: Anti-spam config endpoints — GET and PUT with valid/invalid values.
 *   NEG-03-C: Opt-out CRUD via HTTP — GET list and DELETE (idempotent).
 *   NEG-03-D: Opt-out in-memory fallback — unit tests against campaignService directly.
 *
 * All tests run in in-memory fallback mode (db.isConfigured = false).
 * No SQL Server required.
 *
 * Why a dedicated buildApp here:
 *   buildAppPhase6 registers campaignRoutes (CRUD) but not campaignAntiSpamRoutes.
 *   This file builds its own minimal Fastify instance that adds both route files
 *   under /api/campaigns so every anti-spam endpoint is reachable.
 */

'use strict';

const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const fastify = require('fastify');
const bcrypt  = require('bcryptjs');

// ─── Constants shared with the test user seed ────────────────────────────────

const TEST_USER_EMAIL    = 'antispam-test@connex.test';
const TEST_USER_PASSWORD = 'TestPass123!';
const TEST_BCRYPT_ROUNDS = 1;

// ─── Local buildApp — extends Phase 6 base with anti-spam routes ─────────────

async function buildAppAntiSpam() {
  // Force in-memory mode before any service module reads db.isConfigured.
  const db = require('../src/db/sqlServer');
  db.isConfigured = false;

  const authRoutes            = require('../src/routes/authRoutes');
  const campaignRoutes        = require('../src/routes/campaignRoutes');
  const campaignAntiSpamRoutes = require('../src/routes/campaignAntiSpamRoutes');
  const tenantMembersRoutes   = require('../src/routes/tenantMembersRoutes');
  const errorHandler          = require('../src/middleware/errorHandler');
  const { inMemoryUsers }     = require('../src/services/authService');

  const app = fastify({ logger: false });

  await app.register(require('@fastify/cors'),   { origin: '*' });
  await app.register(require('@fastify/cookie'));

  // Both campaign route files share the /api/campaigns prefix.
  app.register(authRoutes,             { prefix: '/api/auth' });
  app.register(campaignRoutes,         { prefix: '/api/campaigns' });
  app.register(campaignAntiSpamRoutes, { prefix: '/api/campaigns' });
  app.register(tenantMembersRoutes,    { prefix: '/api/tenants' });

  app.setErrorHandler(errorHandler);

  // Seed isolated test user so this suite does not collide with other test files.
  const alreadySeeded = inMemoryUsers.some((u) => u.email === TEST_USER_EMAIL);
  if (!alreadySeeded) {
    const hash = await bcrypt.hash(TEST_USER_PASSWORD, TEST_BCRYPT_ROUNDS);
    inMemoryUsers.push({
      id:       'antispam-test-user-001',
      email:    TEST_USER_EMAIL,
      name:     'AntiSpam Test User',
      password: hash,
      role:     'admin',
    });
  }

  await app.ready();
  return app;
}

/** Extracts a named cookie value from Set-Cookie headers. */
function extractCookieValue(setCookieHeaders, cookieName) {
  const cookies = Array.isArray(setCookieHeaders)
    ? setCookieHeaders
    : [setCookieHeaders || ''];
  const match = cookies.find((c) => c.startsWith(`${cookieName}=`));
  if (!match) return null;
  return match.split(';')[0].replace(`${cookieName}=`, '');
}

// ─── Shared state ─────────────────────────────────────────────────────────────

let app;
let authCookie;

before(async () => {
  app = await buildAppAntiSpam();

  const loginRes = await app.inject({
    method:  'POST',
    url:     '/api/auth/login',
    payload: { email: TEST_USER_EMAIL, password: TEST_USER_PASSWORD },
  });
  authCookie = extractCookieValue(loginRes.headers['set-cookie'], 'connex_access');
  assert.ok(authCookie, 'before(): login debe setear la cookie connex_access');
});

after(async () => { await app.close(); });

// ─── NEG-03-A: Auth guard ─────────────────────────────────────────────────────

describe('NEG-03-A — Auth guard', () => {

  test('GET /api/campaigns/anti-spam-config → 401 sin JWT', async () => {
    const res = await app.inject({
      method: 'GET',
      url:    '/api/campaigns/anti-spam-config',
    });
    assert.equal(res.statusCode, 401, 'debe rechazar GET anti-spam-config sin autenticación');
  });

  test('GET /api/campaigns/optouts → 401 sin JWT', async () => {
    const res = await app.inject({
      method: 'GET',
      url:    '/api/campaigns/optouts',
    });
    assert.equal(res.statusCode, 401, 'debe rechazar GET optouts sin autenticación');
  });

});

// ─── NEG-03-B: Anti-spam config endpoints ─────────────────────────────────────

describe('NEG-03-B — Anti-spam config endpoints', () => {

  test('GET /api/campaigns/anti-spam-config → 200 con JWT válido y hourlyRateLimit es número', async () => {
    const res = await app.inject({
      method:  'GET',
      url:     '/api/campaigns/anti-spam-config',
      headers: { Authorization: `Bearer ${authCookie}` },
    });
    assert.equal(
      res.statusCode, 200,
      `debe responder 200, recibió ${res.statusCode}: ${res.body}`
    );
    const body = JSON.parse(res.body);
    assert.equal(body.success, true, 'body.success debe ser true');
    assert.ok(
      typeof body.data?.hourlyRateLimit === 'number',
      `data.hourlyRateLimit debe ser un número, recibió: ${typeof body.data?.hourlyRateLimit}`
    );
  });

  test('PUT /api/campaigns/anti-spam-config con hourlyRateLimit:500 → 200 y valor persistido', async () => {
    const res = await app.inject({
      method:  'PUT',
      url:     '/api/campaigns/anti-spam-config',
      headers: { Authorization: `Bearer ${authCookie}` },
      payload: { hourlyRateLimit: 500 },
    });
    assert.equal(
      res.statusCode, 200,
      `debe responder 200, recibió ${res.statusCode}: ${res.body}`
    );
    const body = JSON.parse(res.body);
    assert.equal(body.success, true, 'body.success debe ser true');
    assert.equal(
      body.data?.hourlyRateLimit, 500,
      `data.hourlyRateLimit debe ser 500, recibió: ${body.data?.hourlyRateLimit}`
    );
  });

  test('PUT /api/campaigns/anti-spam-config con hourlyRateLimit:0 → 400 (fuera de rango mínimo)', async () => {
    const res = await app.inject({
      method:  'PUT',
      url:     '/api/campaigns/anti-spam-config',
      headers: { Authorization: `Bearer ${authCookie}` },
      payload: { hourlyRateLimit: 0 },
    });
    assert.equal(
      res.statusCode, 400,
      `hourlyRateLimit=0 debe ser rechazado con 400, recibió ${res.statusCode}: ${res.body}`
    );
  });

  test('PUT /api/campaigns/anti-spam-config con hourlyRateLimit:9999 → 400 (fuera de rango máximo)', async () => {
    const res = await app.inject({
      method:  'PUT',
      url:     '/api/campaigns/anti-spam-config',
      headers: { Authorization: `Bearer ${authCookie}` },
      payload: { hourlyRateLimit: 9999 },
    });
    assert.equal(
      res.statusCode, 400,
      `hourlyRateLimit=9999 debe ser rechazado con 400, recibió ${res.statusCode}: ${res.body}`
    );
  });

});

// ─── NEG-03-C: Opt-out CRUD vía HTTP ─────────────────────────────────────────

describe('NEG-03-C — Opt-out CRUD vía HTTP', () => {

  test('GET /api/campaigns/optouts → 200, data es un array', async () => {
    const res = await app.inject({
      method:  'GET',
      url:     '/api/campaigns/optouts',
      headers: { Authorization: `Bearer ${authCookie}` },
    });
    assert.equal(
      res.statusCode, 200,
      `debe responder 200, recibió ${res.statusCode}: ${res.body}`
    );
    const body = JSON.parse(res.body);
    assert.equal(body.success, true, 'body.success debe ser true');
    assert.ok(
      Array.isArray(body.data),
      `body.data debe ser un array, recibió: ${typeof body.data}`
    );
  });

  test('DELETE /api/campaigns/optouts/+573001234567 → 200, data.deleted=true (idempotente)', async () => {
    // Phone that does not exist in opt-outs — deleteOptOut is idempotent: never throws.
    const encodedPhone = encodeURIComponent('+573001234567');
    const res = await app.inject({
      method:  'DELETE',
      url:     `/api/campaigns/optouts/${encodedPhone}`,
      headers: { Authorization: `Bearer ${authCookie}` },
    });
    assert.equal(
      res.statusCode, 200,
      `DELETE de número no existente debe responder 200, recibió ${res.statusCode}: ${res.body}`
    );
    const body = JSON.parse(res.body);
    assert.equal(body.success, true, 'body.success debe ser true');
    assert.equal(
      body.data?.deleted, true,
      `data.deleted debe ser true, recibió: ${body.data?.deleted}`
    );
  });

});

// ─── NEG-03-D: Lógica de opt-out en memoria (unit — service layer) ────────────

describe('NEG-03-D — Opt-out en memoria del service (unit)', () => {
  // These tests call campaignService directly without going through HTTP.
  // They verify that the in-memory Map (optOutsMemory) behaves correctly
  // when db.isConfigured=false, which is the fallback path for all environments
  // without SQL Server.

  const TENANT_ID_UNIT = 'tenant-antispam-unit-test';
  const PHONE_UNIT     = '+573001234567';

  test('addOptOut → isOptedOut retorna true para el mismo tenantId+phone', async () => {
    const campaignService = require('../src/services/campaignService');

    await campaignService.addOptOut(TENANT_ID_UNIT, PHONE_UNIT, 'test-reason');
    const result = await campaignService.isOptedOut(TENANT_ID_UNIT, PHONE_UNIT);

    assert.equal(
      result, true,
      'isOptedOut debe ser true inmediatamente después de addOptOut'
    );
  });

  test('deleteOptOut → isOptedOut retorna false después de eliminar', async () => {
    const campaignService = require('../src/services/campaignService');

    // Ensure the entry exists before deleting (could already be there from previous test).
    await campaignService.addOptOut(TENANT_ID_UNIT, PHONE_UNIT, 'test-reason');
    await campaignService.deleteOptOut(TENANT_ID_UNIT, PHONE_UNIT);

    const result = await campaignService.isOptedOut(TENANT_ID_UNIT, PHONE_UNIT);
    assert.equal(
      result, false,
      'isOptedOut debe ser false después de deleteOptOut'
    );
  });

});
