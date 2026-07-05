'use strict';

const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { buildApp, TEST_USER_EMAIL, TEST_USER_PASSWORD } = require('./helpers/buildApp');

// sendSuccess spreads data at top level: { success: true, ...data, timestamp }
// so members → body.members, invitationId → body.invitationId, etc.

describe('Tenant Members — CRUD endpoints (MT-06)', () => {
  let app;
  let authCookies;
  const TENANT_ID = 'default';

  before(async () => {
    app = await buildApp();
    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: TEST_USER_EMAIL, password: TEST_USER_PASSWORD },
    });
    authCookies = loginRes.headers['set-cookie'];
  });

  after(async () => { await app.close(); });

  // ─── List members ─────────────────────────────────────────────────────────

  test('GET /api/tenants/:id/members → 401 sin JWT', async () => {
    const res = await app.inject({ method: 'GET', url: `/api/tenants/${TENANT_ID}/members` });
    assert.equal(res.statusCode, 401);
  });

  test('GET /api/tenants/:id/members → 200 con JWT válido', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/tenants/${TENANT_ID}/members`,
      headers: { cookie: authCookies },
    });
    assert.equal(res.statusCode, 200);
    const body = res.json();
    assert.ok(body.success);
    assert.ok(Array.isArray(body.members));
  });

  // ─── Invite member ────────────────────────────────────────────────────────

  test('POST /api/tenants/:id/members/invite → 401 sin JWT', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/tenants/${TENANT_ID}/members/invite`,
      payload: { email: 'nuevo@test.com', role: 'agent' },
    });
    assert.equal(res.statusCode, 401);
  });

  test('POST /api/tenants/:id/members/invite → 400 sin email', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/tenants/${TENANT_ID}/members/invite`,
      headers: { cookie: authCookies },
      payload: { role: 'agent' },
    });
    assert.equal(res.statusCode, 400);
  });

  test('POST /api/tenants/:id/members/invite → 400 con rol inválido', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/tenants/${TENANT_ID}/members/invite`,
      headers: { cookie: authCookies },
      payload: { email: 'x@test.com', role: 'superuser' },
    });
    assert.equal(res.statusCode, 400);
  });

  test('POST /api/tenants/:id/members/invite → 201 con token de invitación', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/tenants/${TENANT_ID}/members/invite`,
      headers: { cookie: authCookies },
      payload: { email: 'agente@empresa.com', role: 'agent' },
    });
    assert.equal(res.statusCode, 201);
    const body = res.json();
    assert.ok(body.success);
    assert.ok(body.invitationId);
    assert.ok(body.token);
    assert.ok(body.expiresAt);
  });

  // ─── Accept invitation ────────────────────────────────────────────────────

  test('POST /api/tenants/invitations/accept → 401 sin JWT', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/tenants/invitations/accept',
      payload: { token: 'fake-token' },
    });
    assert.equal(res.statusCode, 401);
  });

  test('POST /api/tenants/invitations/accept → 400 sin token', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/tenants/invitations/accept',
      headers: { cookie: authCookies },
      payload: {},
    });
    assert.equal(res.statusCode, 400);
  });

  test('POST /api/tenants/invitations/accept → 404 con token inválido', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/tenants/invitations/accept',
      headers: { cookie: authCookies },
      payload: { token: 'token-inexistente-xyz' },
    });
    assert.equal(res.statusCode, 404);
  });

  test('Happy path: invite → accept crea membresía', async () => {
    const inviteRes = await app.inject({
      method: 'POST',
      url: `/api/tenants/${TENANT_ID}/members/invite`,
      headers: { cookie: authCookies },
      payload: { email: 'nuevo@empresa.com', role: 'viewer' },
    });
    assert.equal(inviteRes.statusCode, 201);
    const { token } = inviteRes.json();

    const acceptRes = await app.inject({
      method: 'POST',
      url: '/api/tenants/invitations/accept',
      headers: { cookie: authCookies },
      payload: { token },
    });
    assert.equal(acceptRes.statusCode, 200);
    const body = acceptRes.json();
    assert.ok(body.success);
    assert.equal(body.membership?.tenantId, TENANT_ID);
    assert.equal(body.membership?.role, 'viewer');
  });

  // ─── Update role ──────────────────────────────────────────────────────────

  test('PATCH /api/tenants/:id/members/:membId/role → 400 con rol inválido', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: `/api/tenants/${TENANT_ID}/members/fake-id/role`,
      headers: { cookie: authCookies },
      payload: { role: 'god' },
    });
    assert.equal(res.statusCode, 400);
  });

  // SEC-AUDIT-04: the route now enforces an explicit enum schema (owner/admin/
  // agent/viewer) with additionalProperties: false, at the Fastify validation
  // layer — before this, only a service-level check guarded against privilege
  // escalation via an out-of-whitelist role value.
  test('PATCH /api/tenants/:id/members/:membId/role → 400 con rol fuera del enum (SEC-AUDIT-04)', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: `/api/tenants/${TENANT_ID}/members/fake-id/role`,
      headers: { cookie: authCookies },
      payload: { role: 'superadmin' },
    });
    assert.equal(res.statusCode, 400, 'debe rechazar valores fuera de owner/admin/agent/viewer en la capa de schema');
  });

  // Fastify's default ajv-compiler options set removeAdditional: true, so
  // additionalProperties: false does not turn extra fields into a 400 — ajv
  // silently strips them from request.body before the handler runs instead.
  // The security value of additionalProperties: false here is that an extra
  // field (e.g. an attempted mass-assignment of an unrelated column) never
  // reaches the controller/service at all; it is not that the request is
  // rejected outright. This test documents that actual, verified behavior.
  test('PATCH /api/tenants/:id/members/:membId/role → 200 con role válido; campo extra es descartado silenciosamente', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: `/api/tenants/${TENANT_ID}/members/fake-id/role`,
      headers: { cookie: authCookies },
      payload: { role: 'admin', isSuperAdmin: true },
    });
    assert.equal(res.statusCode, 200, 'role válido debe pasar aunque el body traiga un campo extra no declarado');
    assert.ok(res.json().success, 'la respuesta debe indicar éxito');
  });

  test('PATCH /api/tenants/:id/members/:membId/role → 400 sin role en el body', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: `/api/tenants/${TENANT_ID}/members/fake-id/role`,
      headers: { cookie: authCookies },
      payload: {},
    });
    assert.equal(res.statusCode, 400, 'debe rechazar body sin el campo role requerido');
  });

  test('PATCH /api/tenants/:id/members/:membId/role → 200 actualiza rol', async () => {
    const inviteRes = await app.inject({
      method: 'POST',
      url: `/api/tenants/${TENANT_ID}/members/invite`,
      headers: { cookie: authCookies },
      payload: { email: 'upgrade@empresa.com', role: 'agent' },
    });
    const { token } = inviteRes.json();
    const acceptRes = await app.inject({
      method: 'POST',
      url: '/api/tenants/invitations/accept',
      headers: { cookie: authCookies },
      payload: { token },
    });
    const membId = acceptRes.json().membership?.id;
    assert.ok(membId, 'debe retornar membership.id');

    const updateRes = await app.inject({
      method: 'PATCH',
      url: `/api/tenants/${TENANT_ID}/members/${membId}/role`,
      headers: { cookie: authCookies },
      payload: { role: 'admin' },
    });
    assert.equal(updateRes.statusCode, 200);
    assert.ok(updateRes.json().success);
  });

  // ─── Remove member ────────────────────────────────────────────────────────

  test('DELETE /api/tenants/:id/members/:membId → 401 sin JWT', async () => {
    const res = await app.inject({
      method: 'DELETE',
      url: `/api/tenants/${TENANT_ID}/members/fake-id`,
    });
    assert.equal(res.statusCode, 401);
  });

  test('DELETE /api/tenants/:id/members/:membId → 200 con JWT válido', async () => {
    const inviteRes = await app.inject({
      method: 'POST',
      url: `/api/tenants/${TENANT_ID}/members/invite`,
      headers: { cookie: authCookies },
      payload: { email: 'todelete@empresa.com', role: 'agent' },
    });
    const { token } = inviteRes.json();
    const acceptRes = await app.inject({
      method: 'POST',
      url: '/api/tenants/invitations/accept',
      headers: { cookie: authCookies },
      payload: { token },
    });
    const membId = acceptRes.json().membership?.id;
    assert.ok(membId);

    const deleteRes = await app.inject({
      method: 'DELETE',
      url: `/api/tenants/${TENANT_ID}/members/${membId}`,
      headers: { cookie: authCookies },
    });
    assert.equal(deleteRes.statusCode, 200);
    assert.ok(deleteRes.json().success);
  });
});
