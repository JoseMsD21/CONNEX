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

// ─────────────────────────────────────────────────────────────────────────────
// QA-01: Cross-tenant service-level isolation
//
// Strategy: register user-b as an active member of 'tenant-b' in the shared
// in-memory store so resolveTenant lets requests through. This lets us verify
// that the isolation is enforced at the service layer (tenantId filter), not
// only at the middleware layer (403 rejection).
// ─────────────────────────────────────────────────────────────────────────────

describe('Cross-tenant data isolation (QA-01)', () => {
  let app;
  let authCookiesTenantA;
  let tokenTenantB;

  before(async () => {
    app = await buildApp();

    // Login as default-tenant user (tenantA)
    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: TEST_USER_EMAIL, password: TEST_USER_PASSWORD },
    });
    authCookiesTenantA = loginRes.headers['set-cookie'];

    if (!JWT_SECRET) return;

    // Add user-b as an active agent of 'tenant-b' so resolveTenant allows requests.
    // Modules are cached — this mutates the shared inMemoryMembers array.
    const tenantMembersService = require('../src/services/tenantMembersService');
    await tenantMembersService.addMember('tenant-b', 'user-b-001', 'agent');

    tokenTenantB = jwt.sign(
      { sub: 'user-b-001', email: 'b@tenantb.com', role: 'user', tenantId: 'tenant-b', tenantRole: 'agent' },
      JWT_SECRET,
      { expiresIn: '15m' }
    );
  });

  after(async () => { await app.close(); });

  // ─── 9. Conversations list — tenantB cannot see tenantA conversations ──────

  test('Conversaciones: tenantB no recibe conversaciones de tenantA en el listado', async () => {
    if (!JWT_SECRET) return;

    // Create a conversation owned by tenantA (default)
    const createRes = await app.inject({
      method: 'POST',
      url: '/api/chat/conversations',
      headers: { cookie: authCookiesTenantA },
      payload: { name: 'Conv QA01 aislamiento', participantId: 'p-qa01-conv', channel: 'web' },
    });
    assert.equal(createRes.statusCode, 201);
    const tenantAConvId = createRes.json().id;
    assert.ok(tenantAConvId, 'debe devolver id de conversación');

    // tenantB agent lists their own conversations
    const listRes = await app.inject({
      method: 'GET',
      url: '/api/chat/conversations',
      headers: { cookie: `connex_access=${tokenTenantB}` },
    });

    assert.equal(listRes.statusCode, 200, 'tenantB con membership válido debe recibir 200');
    const body = listRes.json();
    assert.ok(Array.isArray(body.items), 'la respuesta debe tener items array');
    const hasLeakedConv = body.items.some(c => c.tenantId === 'default' || c.id === tenantAConvId);
    assert.equal(hasLeakedConv, false, 'conversaciones de tenantA no deben aparecer en el listado de tenantB');
  });

  // ─── 10. Messages — tenantB cannot access conversation owned by tenantA ────

  test('Mensajes: acceso a conversación de otro tenant devuelve 404', async () => {
    if (!JWT_SECRET) return;

    // TODO: GET /api/chat/conversations/:id/messages no existe como ruta independiente.
    // Los mensajes están embebidos en GET /api/chat/conversations/:id.
    // Este test verifica el aislamiento a través del endpoint que los incluye.

    // Create a conversation owned by tenantA
    const createRes = await app.inject({
      method: 'POST',
      url: '/api/chat/conversations',
      headers: { cookie: authCookiesTenantA },
      payload: { name: 'Conv QA01 mensajes', participantId: 'p-qa01-msg', channel: 'web' },
    });
    assert.equal(createRes.statusCode, 201);
    const tenantAConvId = createRes.json().id;

    // tenantB tries to read that conversation (messages are embedded in the response)
    const getRes = await app.inject({
      method: 'GET',
      url: `/api/chat/conversations/${tenantAConvId}`,
      headers: { cookie: `connex_access=${tokenTenantB}` },
    });

    assert.equal(getRes.statusCode, 404,
      'un agente de tenantB no puede leer mensajes de una conversación de tenantA');
  });

  // ─── 11. Contacts — tenantB cannot see tenantA contacts ──────────────────

  test('Contactos: tenantB no recibe contactos de tenantA en el listado', async () => {
    if (!JWT_SECRET) return;

    const res = await app.inject({
      method: 'GET',
      url: '/api/contacts',
      headers: { cookie: `connex_access=${tokenTenantB}` },
    });

    assert.equal(res.statusCode, 200, 'tenantB con membership válido debe recibir 200');
    const body = res.json();
    assert.ok(Array.isArray(body.items), 'la respuesta debe tener items array');
    const hasLeakedContact = body.items.some(c => c.tenantId === 'default');
    assert.equal(hasLeakedContact, false,
      'contactos de tenantA (default) no deben aparecer en el listado de tenantB');
  });

  // ─── 12. Tags — tenantB only sees their own tenant tags ──────────────────

  test('Tags: tenantB solo ve etiquetas de su propio tenant', async () => {
    if (!JWT_SECRET) return;

    // Create a tag for tenantA so there is at least one tag in the shared store
    const createRes = await app.inject({
      method: 'POST',
      url: '/api/tags',
      headers: { cookie: authCookiesTenantA },
      payload: { name: 'QA01-tag-tenantA', color: '#FF0000' },
    });
    assert.equal(createRes.statusCode, 201, 'debe poder crear tag para tenantA');

    // tenantB lists their own tags
    const listRes = await app.inject({
      method: 'GET',
      url: '/api/tags',
      headers: { cookie: `connex_access=${tokenTenantB}` },
    });

    assert.equal(listRes.statusCode, 200, 'tenantB con membership válido debe recibir 200');
    const body = listRes.json();
    assert.ok(Array.isArray(body.tags), 'la respuesta debe tener array tags');
    const hasLeakedTag = body.tags.some(t => t.tenantId === 'default');
    assert.equal(hasLeakedTag, false,
      'tags de tenantA (default) no deben aparecer en el listado de tenantB');
  });
});
