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

// ─────────────────────────────────────────────────────────────────────────────
// AUDIT-MT-03: Cross-tenant channel config isolation
//
// Before the fix, GET/PUT /api/{whatsapp,telegram,instagram,facebook}/config only
// had `auth` as preHandler (no `resolveTenant`), and instagram/facebook stored their
// config in a single scalar variable (not keyed by tenant). Any authenticated user
// of ANY tenant could read or overwrite the WhatsApp accessToken / Telegram botToken /
// Instagram & Facebook pageAccessToken belonging to every other tenant.
//
// This suite proves, per channel:
//   1. tenantB reading /config never sees a value written by tenantA.
//   2. tenantB writing /config never overwrites tenantA's stored value
//      (tenantA's config is re-read afterwards and must be unchanged).
// ─────────────────────────────────────────────────────────────────────────────

describe('Cross-tenant channel config isolation (AUDIT-MT-03)', () => {
  let app;
  let authCookiesTenantA;
  let tokenTenantB;

  const TENANT_B_ID = 'tenant-b-channel-config';

  before(async () => {
    app = await buildApp();

    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: TEST_USER_EMAIL, password: TEST_USER_PASSWORD },
    });
    authCookiesTenantA = loginRes.headers['set-cookie'];

    if (!JWT_SECRET) return;

    const tenantMembersService = require('../src/services/tenantMembersService');
    await tenantMembersService.addMember(TENANT_B_ID, 'user-channel-b-001', 'agent');

    tokenTenantB = jwt.sign(
      { sub: 'user-channel-b-001', email: 'chanb@tenantb.com', role: 'user', tenantId: TENANT_B_ID, tenantRole: 'agent' },
      JWT_SECRET,
      { expiresIn: '15m' }
    );
  });

  after(async () => { await app.close(); });

  // ─── WhatsApp ─────────────────────────────────────────────────────────────

  test('WhatsApp: tenantB no puede leer ni sobrescribir el accessToken de tenantA', async () => {
    if (!JWT_SECRET) return;

    const putA = await app.inject({
      method: 'PUT',
      url: '/api/whatsapp/config',
      headers: { cookie: authCookiesTenantA },
      payload: {
        phoneNumberId: 'phone-tenantA-wa',
        businessAccountId: 'baid-tenantA',
        accessToken: 'secret-token-tenantA-wa',
        verifyToken: 'verify-tenantA-wa',
      },
    });
    assert.equal(putA.statusCode, 200, 'tenantA debe poder guardar su config de WhatsApp');

    // tenantB reads /config — must not see tenantA's phoneNumberId
    const getB = await app.inject({
      method: 'GET',
      url: '/api/whatsapp/config',
      headers: { cookie: `connex_access=${tokenTenantB}` },
    });
    assert.equal(getB.statusCode, 200, 'tenantB con membership válido debe recibir 200');
    const bodyB = getB.json();
    assert.notEqual(bodyB.config.phoneNumberId, 'phone-tenantA-wa',
      'tenantB no debe ver el phoneNumberId de tenantA');

    // tenantB writes its own config
    const putB = await app.inject({
      method: 'PUT',
      url: '/api/whatsapp/config',
      headers: { cookie: `connex_access=${tokenTenantB}` },
      payload: {
        phoneNumberId: 'phone-tenantB-wa',
        businessAccountId: 'baid-tenantB',
        accessToken: 'secret-token-tenantB-wa',
        verifyToken: 'verify-tenantB-wa',
      },
    });
    assert.equal(putB.statusCode, 200, 'tenantB debe poder guardar su propia config de WhatsApp');

    // tenantA re-reads its config — must be unaffected by tenantB's write
    const getA = await app.inject({
      method: 'GET',
      url: '/api/whatsapp/config',
      headers: { cookie: authCookiesTenantA },
    });
    assert.equal(getA.json().config.phoneNumberId, 'phone-tenantA-wa',
      'la config de WhatsApp de tenantA no debe ser sobrescrita por el PUT de tenantB');
  });

  // ─── Instagram ────────────────────────────────────────────────────────────

  test('Instagram: tenantB no puede leer ni sobrescribir el pageAccessToken de tenantA', async () => {
    if (!JWT_SECRET) return;

    const putA = await app.inject({
      method: 'PUT',
      url: '/api/instagram/config',
      headers: { cookie: authCookiesTenantA },
      payload: {
        pageId: 'page-tenantA-ig',
        pageAccessToken: 'secret-token-tenantA-ig',
        verifyToken: 'verify-tenantA-ig',
      },
    });
    assert.equal(putA.statusCode, 200, 'tenantA debe poder guardar su config de Instagram');

    const getB = await app.inject({
      method: 'GET',
      url: '/api/instagram/config',
      headers: { cookie: `connex_access=${tokenTenantB}` },
    });
    assert.equal(getB.statusCode, 200);
    assert.notEqual(getB.json().config.pageId, 'page-tenantA-ig',
      'tenantB no debe ver el pageId de tenantA');

    const putB = await app.inject({
      method: 'PUT',
      url: '/api/instagram/config',
      headers: { cookie: `connex_access=${tokenTenantB}` },
      payload: {
        pageId: 'page-tenantB-ig',
        pageAccessToken: 'secret-token-tenantB-ig',
        verifyToken: 'verify-tenantB-ig',
      },
    });
    assert.equal(putB.statusCode, 200, 'tenantB debe poder guardar su propia config de Instagram');

    const getA = await app.inject({
      method: 'GET',
      url: '/api/instagram/config',
      headers: { cookie: authCookiesTenantA },
    });
    assert.equal(getA.json().config.pageId, 'page-tenantA-ig',
      'la config de Instagram de tenantA no debe ser sobrescrita por el PUT de tenantB');
  });

  // ─── Facebook ─────────────────────────────────────────────────────────────

  test('Facebook: tenantB no puede leer ni sobrescribir el pageAccessToken de tenantA', async () => {
    if (!JWT_SECRET) return;

    const putA = await app.inject({
      method: 'PUT',
      url: '/api/facebook/config',
      headers: { cookie: authCookiesTenantA },
      payload: {
        pageId: 'page-tenantA-fb',
        pageAccessToken: 'secret-token-tenantA-fb',
        verifyToken: 'verify-tenantA-fb',
      },
    });
    assert.equal(putA.statusCode, 200, 'tenantA debe poder guardar su config de Facebook');

    const getB = await app.inject({
      method: 'GET',
      url: '/api/facebook/config',
      headers: { cookie: `connex_access=${tokenTenantB}` },
    });
    assert.equal(getB.statusCode, 200);
    assert.notEqual(getB.json().config.pageId, 'page-tenantA-fb',
      'tenantB no debe ver el pageId de tenantA');

    const putB = await app.inject({
      method: 'PUT',
      url: '/api/facebook/config',
      headers: { cookie: `connex_access=${tokenTenantB}` },
      payload: {
        pageId: 'page-tenantB-fb',
        pageAccessToken: 'secret-token-tenantB-fb',
        verifyToken: 'verify-tenantB-fb',
      },
    });
    assert.equal(putB.statusCode, 200, 'tenantB debe poder guardar su propia config de Facebook');

    const getA = await app.inject({
      method: 'GET',
      url: '/api/facebook/config',
      headers: { cookie: authCookiesTenantA },
    });
    assert.equal(getA.json().config.pageId, 'page-tenantA-fb',
      'la config de Facebook de tenantA no debe ser sobrescrita por el PUT de tenantB');
  });

  // ─── Telegram ─────────────────────────────────────────────────────────────
  // saveConfig calls the real Telegram API (getBotInfo) to validate the token,
  // so PUT cannot be exercised over HTTP without network mocking. Config is
  // seeded directly through the service (same Map-based storage the controller
  // uses) to prove per-tenant isolation at both the route (GET) and storage layer.

  test('Telegram: tenantB no puede leer el botToken/botUsername de tenantA; el storage está aislado por tenant', async () => {
    if (!JWT_SECRET) return;

    const telegramService = require('../src/services/telegramService');
    await telegramService.persistChannelConfig({
      botToken: 'secret-token-tenantA-tg',
      botUsername: 'tenantA_bot',
      secretToken: 'webhook-secret-tenantA',
    }, 'default');
    await telegramService.persistChannelConfig({
      botToken: 'secret-token-tenantB-tg',
      botUsername: 'tenantB_bot',
      secretToken: 'webhook-secret-tenantB',
    }, TENANT_B_ID);

    // Route-level isolation: tenantB's GET must reflect only its own config
    const getB = await app.inject({
      method: 'GET',
      url: '/api/telegram/config',
      headers: { cookie: `connex_access=${tokenTenantB}` },
    });
    assert.equal(getB.statusCode, 200);
    assert.notEqual(getB.json().config.botUsername, 'tenantA_bot',
      'tenantB no debe ver el botUsername de tenantA');

    const getA = await app.inject({
      method: 'GET',
      url: '/api/telegram/config',
      headers: { cookie: authCookiesTenantA },
    });
    assert.equal(getA.json().config.botUsername, 'tenantA_bot',
      'tenantA debe seguir viendo su propio botUsername, sin cruce con tenantB');

    // Storage-level isolation: full config (with secrets) must never cross tenants
    const fullA = await telegramService.getFullConfig('default');
    const fullB = await telegramService.getFullConfig(TENANT_B_ID);
    assert.equal(fullA.botToken, 'secret-token-tenantA-tg');
    assert.equal(fullB.botToken, 'secret-token-tenantB-tg');
    assert.notEqual(fullA.botToken, fullB.botToken,
      'el botToken de cada tenant debe mantenerse independiente en el Map por tenantId');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// QA-KB-01: Cross-tenant isolation for the trainable KB (/api/kb/documents,
// /api/kb/agents — Phase 6B).
//
// knowledgeBaseDocumentService.test.js and aiAgentService.test.js already prove
// tenant filtering at the service layer (calling the service directly with
// hardcoded tenantIds). What was still unverified end-to-end is that a real
// HTTP request — JWT → resolveTenant → controller → service — never leaks a
// document/agent created by one tenant into another tenant's GET response.
// tenantB uses the 'agent' role deliberately: SEC-KB-01 keeps GET open to every
// role, so this also confirms isolation holds even for the least-privileged
// role that can reach these endpoints.
// ─────────────────────────────────────────────────────────────────────────────

describe('Cross-tenant KB isolation (QA-KB-01)', () => {
  let app;
  let authCookiesTenantA;
  let tokenTenantB;

  const TENANT_B_ID = 'tenant-b-kb-isolation';

  before(async () => {
    app = await buildApp();

    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: TEST_USER_EMAIL, password: TEST_USER_PASSWORD },
    });
    authCookiesTenantA = loginRes.headers['set-cookie'];

    if (!JWT_SECRET) return;

    const tenantMembersService = require('../src/services/tenantMembersService');
    await tenantMembersService.addMember(TENANT_B_ID, 'user-kb-b-001', 'agent');

    tokenTenantB = jwt.sign(
      { sub: 'user-kb-b-001', email: 'kbb@tenantb.com', role: 'user', tenantId: TENANT_B_ID, tenantRole: 'agent' },
      JWT_SECRET,
      { expiresIn: '15m' }
    );
  });

  after(async () => { await app.close(); });

  test('Documentos KB: tenantB no ve los documentos de tenantA en el listado', async () => {
    if (!JWT_SECRET) return;

    const createRes = await app.inject({
      method: 'POST',
      url: '/api/kb/documents',
      headers: { cookie: authCookiesTenantA },
      payload: { title: 'Doc privado tenantA QA-KB-01', sourceType: 'text', content: 'contenido confidencial de tenantA' },
    });
    assert.equal(createRes.statusCode, 201, 'tenantA debe poder crear su documento KB');
    const tenantADocId = createRes.json().document.id;

    const listRes = await app.inject({
      method: 'GET',
      url: '/api/kb/documents',
      headers: { cookie: `connex_access=${tokenTenantB}` },
    });
    assert.equal(listRes.statusCode, 200, 'tenantB (rol agent) debe poder leer su propio listado');
    const body = listRes.json();
    assert.ok(Array.isArray(body.documents), 'la respuesta debe tener array documents');
    const hasLeakedDoc = body.documents.some((d) => d.id === tenantADocId);
    assert.equal(hasLeakedDoc, false, 'el documento de tenantA no debe aparecer en el listado de tenantB');
  });

  test('Agentes IA: tenantB no ve los agentes IA de tenantA en el listado', async () => {
    if (!JWT_SECRET) return;

    const createRes = await app.inject({
      method: 'POST',
      url: '/api/kb/agents',
      headers: { cookie: authCookiesTenantA },
      payload: { name: 'Agente privado tenantA QA-KB-01', systemPrompt: 'Instrucciones confidenciales de tenantA' },
    });
    assert.equal(createRes.statusCode, 201, 'tenantA debe poder crear su agente IA');
    const tenantAAgentId = createRes.json().agent.id;

    const listRes = await app.inject({
      method: 'GET',
      url: '/api/kb/agents',
      headers: { cookie: `connex_access=${tokenTenantB}` },
    });
    assert.equal(listRes.statusCode, 200, 'tenantB (rol agent) debe poder leer su propio listado');
    const body = listRes.json();
    assert.ok(Array.isArray(body.agents), 'la respuesta debe tener array agents');
    const hasLeakedAgent = body.agents.some((a) => a.id === tenantAAgentId);
    assert.equal(hasLeakedAgent, false, 'el agente IA de tenantA no debe aparecer en el listado de tenantB');
  });

  test('Agentes IA: tenantB no puede actualizar ni eliminar un agente de tenantA por id (404, no cross-tenant leak)', async () => {
    if (!JWT_SECRET) return;

    const createRes = await app.inject({
      method: 'POST',
      url: '/api/kb/agents',
      headers: { cookie: authCookiesTenantA },
      payload: { name: 'Agente protegido tenantA QA-KB-01', systemPrompt: 'Prompt protegido de tenantA' },
    });
    assert.equal(createRes.statusCode, 201);
    const tenantAAgentId = createRes.json().agent.id;

    // tenantB is only 'agent' role there, which already gets 403 via requireRole —
    // this specifically checks that even if a write role existed, the tenantId
    // filter in aiAgentService would still return 404, not tenantA's agent.
    const tenantMembersService = require('../src/services/tenantMembersService');
    await tenantMembersService.addMember(TENANT_B_ID, 'user-kb-b-owner-001', 'owner');
    const tokenTenantBOwner = jwt.sign(
      { sub: 'user-kb-b-owner-001', email: 'kbb-owner@tenantb.com', role: 'user', tenantId: TENANT_B_ID, tenantRole: 'owner' },
      JWT_SECRET,
      { expiresIn: '15m' }
    );

    const updateRes = await app.inject({
      method: 'PUT',
      url: `/api/kb/agents/${tenantAAgentId}`,
      headers: { cookie: `connex_access=${tokenTenantBOwner}` },
      payload: { name: 'Hackeado' },
    });
    assert.equal(updateRes.statusCode, 404, 'tenantB owner no debe poder actualizar el agente de tenantA por id');

    const deleteRes = await app.inject({
      method: 'DELETE',
      url: `/api/kb/agents/${tenantAAgentId}`,
      headers: { cookie: `connex_access=${tokenTenantBOwner}` },
    });
    assert.equal(deleteRes.statusCode, 404, 'tenantB owner no debe poder eliminar el agente de tenantA por id');

    // tenantA's agent must still be intact
    const getA = await app.inject({
      method: 'GET',
      url: '/api/kb/agents',
      headers: { cookie: authCookiesTenantA },
    });
    const stillThere = getA.json().agents.some((a) => a.id === tenantAAgentId);
    assert.ok(stillThere, 'el agente de tenantA debe seguir existiendo tras los intentos cross-tenant');
  });
});
