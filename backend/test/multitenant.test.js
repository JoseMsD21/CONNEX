'use strict';

// Load .env so JWT_SECRET is available when authController loads
require('dotenv').config({ path: require('path').join(__dirname, '../.env') });

const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { buildApp, TEST_USER_EMAIL, TEST_USER_PASSWORD } = require('./helpers/buildApp');

const JWT_SECRET = process.env.JWT_SECRET;

describe('Multi-tenant isolation (MT-08)', () => {
  let app;
  let authCookies;
  let loginBody;

  before(async () => {
    app = await buildApp();
    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: TEST_USER_EMAIL, password: TEST_USER_PASSWORD },
    });
    authCookies = loginRes.headers['set-cookie'];
    loginBody = loginRes.json();
  });

  after(async () => { await app.close(); });

  // ─── 1. JWT includes tenantId after login ─────────────────────────────────

  test('Login → respuesta incluye tenantId en objeto usuario', () => {
    assert.ok(loginBody.success, 'login debe ser exitoso');
    // sendSuccess spreads data — user is at top level: { success, user: {...}, timestamp }
    const user = loginBody.user;
    assert.ok(user, 'debe devolver objeto user');
    assert.ok(user.tenantId, 'user.tenantId debe estar definido');
    assert.equal(typeof user.tenantId, 'string');
  });

  // ─── 2. Valid JWT with tenantId='default' → 200 in non-strict mode ────────

  test('GET /api/chat/conversations con JWT válido (tenantId default) → 200', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/chat/conversations',
      headers: { cookie: authCookies },
    });
    assert.equal(res.statusCode, 200);
    const body = res.json();
    assert.ok(body.success);
    // sendSuccess spreads { total, items, page, pageSize } — items is at top level
    assert.ok(Array.isArray(body.items));
  });

  // ─── 3. JWT without tenantId → 400 from resolveTenant ────────────────────

  test('GET /api/chat/conversations con JWT sin tenantId → 400', async () => {
    if (!JWT_SECRET) {
      // Skip if JWT_SECRET not available — cannot craft a custom token
      return;
    }
    const tokenWithoutTenant = jwt.sign(
      { sub: 'any-user', email: 'x@test.com', role: 'user' /* no tenantId */ },
      JWT_SECRET,
      { expiresIn: '15m' }
    );
    const res = await app.inject({
      method: 'GET',
      url: '/api/chat/conversations',
      headers: { cookie: `connex_access=${tokenWithoutTenant}` },
    });
    assert.equal(res.statusCode, 400, 'debe rechazar JWT sin tenantId');
    // sendError returns { success: false, error: message }
    const body = res.json();
    assert.ok(body.error?.toLowerCase().includes('tenant'));
  });

  // ─── 4. switch-tenant with valid tenantId → 200 ───────────────────────────

  test('POST /api/auth/switch-tenant con tenantId válido → 200', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/switch-tenant',
      headers: { cookie: authCookies },
      payload: { tenantId: 'default' },
    });
    assert.equal(res.statusCode, 200);
    const body = res.json();
    assert.ok(body.success);
    // sendSuccess spreads { tenantId, tenantRole } — top level
    assert.equal(body.tenantId, 'default');
    assert.ok(body.tenantRole);
  });

  // ─── 5. switch-tenant missing tenantId → 400 ─────────────────────────────

  test('POST /api/auth/switch-tenant sin tenantId → 400', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/switch-tenant',
      headers: { cookie: authCookies },
      payload: {},
    });
    assert.equal(res.statusCode, 400);
  });

  // ─── 6. switch-tenant to unknown tenant → 403 ────────────────────────────

  test('POST /api/auth/switch-tenant con tenant desconocido → 403', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/switch-tenant',
      headers: { cookie: authCookies },
      payload: { tenantId: 'tenant-que-no-existe-xyz' },
    });
    assert.equal(res.statusCode, 403);
  });

  // ─── 7. Cross-tenant data isolation (in-memory) ───────────────────────────

  test('Aislamiento cross-tenant: conversaciones de tenant-default no aparecen para tenant-b', async () => {
    if (!JWT_SECRET) return; // skip if secret not available

    // Create a conversation as tenant 'default'
    const createRes = await app.inject({
      method: 'POST',
      url: '/api/chat/conversations',
      headers: { cookie: authCookies },
      payload: { name: 'Conv Tenant Default', participantId: 'p-default', channel: 'web' },
    });
    assert.equal(createRes.statusCode, 201);

    // Craft a JWT claiming tenantId='tenant-b'
    const tokenTenantB = jwt.sign(
      { sub: 'other-user', email: 'b@b.com', role: 'user', tenantId: 'tenant-b', tenantRole: 'agent' },
      JWT_SECRET,
      { expiresIn: '15m' }
    );

    const listRes = await app.inject({
      method: 'GET',
      url: '/api/chat/conversations',
      headers: { cookie: `connex_access=${tokenTenantB}` },
    });

    // In non-strict mode with a non-default, non-member tenant → 403
    // In strict mode → 403 as well
    // If somehow 200: verify no cross-tenant data leaks
    if (listRes.statusCode === 200) {
      const body = listRes.json();
      const items = body.items ?? [];
      const crossLeak = items.some(c => c.tenantId === 'default');
      assert.equal(crossLeak, false, 'datos de tenant default no deben aparecer para tenant-b');
    } else {
      assert.ok([400, 403].includes(listRes.statusCode), `esperaba 400/403, recibió ${listRes.statusCode}`);
    }
  });

  // ─── 8. Tampered JWT → 401 ───────────────────────────────────────────────

  test('JWT firmado con secret incorrecto → 401', async () => {
    const badToken = jwt.sign(
      { sub: 'hacker', email: 'hacker@evil.com', role: 'admin', tenantId: 'default' },
      'wrong-secret-absolutely-not-valid',
      { expiresIn: '15m' }
    );
    const res = await app.inject({
      method: 'GET',
      url: '/api/chat/conversations',
      headers: { cookie: `connex_access=${badToken}` },
    });
    assert.equal(res.statusCode, 401);
  });
});
