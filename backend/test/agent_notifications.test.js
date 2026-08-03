/**
 * Integration tests — Agent status + Notification items
 *
 * Covers:
 *   Suite 1: GET  /api/agent/status
 *   Suite 2: GET  /api/notifications
 *   Suite 3: PATCH /api/notifications/read-all
 *   Suite 4: PATCH /api/notifications/:id/read
 *   Suite 5: DELETE /api/notifications/:id
 *
 * All tests run against the in-memory fallback (no SQL Server required).
 * Run: node --test test/agent_notifications.test.js
 */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { buildApp, extractCookieValue } = require('./helpers/buildApp');
const notificationsItemService = require('../src/services/notificationsItemService');

let app;
let authCookie;
let authUserId;

before(async () => {
  app = await buildApp();

  const loginRes = await app.inject({
    method:  'POST',
    url:     '/api/auth/login',
    payload: { email: 'testuser@connex.test', password: 'TestPass123!' },
  });

  assert.equal(loginRes.statusCode, 200, 'login seed debe devolver 200');
  authCookie = extractCookieValue(loginRes.headers['set-cookie'], 'connex_access');
  assert.ok(authCookie, 'connex_access cookie debe estar presente tras login');

  // Decode (not verify — same secret is used, but we only need the payload here)
  // so tests can seed notifications directly via the service for this exact user.
  authUserId = jwt.decode(authCookie)?.sub;
  assert.ok(authUserId, 'JWT decodificado debe tener sub (userId)');
});

after(async () => { await app.close(); });

// ─── Suite 1: GET /api/agent/status ───────────────────────────────────────────

test('GET /api/agent/status → 401 sin JWT', async () => {
  const res = await app.inject({
    method: 'GET',
    url:    '/api/agent/status',
  });
  assert.equal(res.statusCode, 401);
});

test('GET /api/agent/status → 200 devuelve shape correcto con JWT válido', async () => {
  const res = await app.inject({
    method:  'GET',
    url:     '/api/agent/status',
    headers: { cookie: `connex_access=${authCookie}` },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.payload);
  assert.equal(body.success, true, 'success debe ser true');

  // Campos obligatorios del contrato
  assert.ok('memberId'  in body, 'body debe tener memberId');
  assert.ok('tenantId'  in body, 'body debe tener tenantId');
  assert.ok('status'    in body, 'body debe tener status');
  assert.ok('updatedAt' in body, 'body debe tener updatedAt');

  // status sólo puede ser uno de los tres valores válidos
  const VALID_STATUSES = ['online', 'away', 'offline'];
  assert.ok(
    VALID_STATUSES.includes(body.status),
    `status debe ser uno de: ${VALID_STATUSES.join(', ')} — recibido: ${body.status}`,
  );
});

test('GET /api/agent/status → devuelve away después de PUT away', async () => {
  // Set status to 'away'
  const putRes = await app.inject({
    method:  'PUT',
    url:     '/api/agent/status',
    headers: { cookie: `connex_access=${authCookie}` },
    payload: { status: 'away' },
  });
  assert.equal(putRes.statusCode, 200, 'PUT /api/agent/status debe devolver 200');

  // Verify GET reflects the change
  const getRes = await app.inject({
    method:  'GET',
    url:     '/api/agent/status',
    headers: { cookie: `connex_access=${authCookie}` },
  });
  assert.equal(getRes.statusCode, 200);
  const body = JSON.parse(getRes.payload);
  assert.equal(body.status, 'away', 'GET debe reflejar status=away tras el PUT');

  // Restore to online so later tests have a clean slate
  await app.inject({
    method:  'PUT',
    url:     '/api/agent/status',
    headers: { cookie: `connex_access=${authCookie}` },
    payload: { status: 'online' },
  });
});

// ─── Suite 2: GET /api/notifications ──────────────────────────────────────────

test('GET /api/notifications → 401 sin JWT', async () => {
  const res = await app.inject({
    method: 'GET',
    url:    '/api/notifications',
  });
  assert.equal(res.statusCode, 401);
});

test('GET /api/notifications → 200 usuario nuevo tiene array vacío y unreadCount=0', async () => {
  const res = await app.inject({
    method:  'GET',
    url:     '/api/notifications',
    headers: { cookie: `connex_access=${authCookie}` },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.payload);
  assert.equal(body.success, true, 'success debe ser true');
  assert.ok(Array.isArray(body.notifications), 'notifications debe ser array');
  assert.equal(body.notifications.length, 0,   'array debe estar vacío para usuario nuevo');
  assert.equal(body.unreadCount, 0,             'unreadCount debe ser 0');
});

test('GET /api/notifications?limit=5 → 200 responde con parámetro limit válido', async () => {
  const res = await app.inject({
    method:  'GET',
    url:     '/api/notifications?limit=5',
    headers: { cookie: `connex_access=${authCookie}` },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.payload);
  assert.equal(body.success, true, 'success debe ser true');
  assert.ok(Array.isArray(body.notifications), 'notifications debe ser array');
  // Array may be empty — just verify the endpoint responds without error
  assert.ok(typeof body.unreadCount === 'number', 'unreadCount debe ser número');
});

// ─── Suite 3: PATCH /api/notifications/read-all ───────────────────────────────

test('PATCH /api/notifications/read-all → 401 sin JWT', async () => {
  const res = await app.inject({
    method: 'PATCH',
    url:    '/api/notifications/read-all',
  });
  assert.equal(res.statusCode, 401);
});

test('PATCH /api/notifications/read-all → 200 devuelve updatedCount cuando no hay notificaciones', async () => {
  const res = await app.inject({
    method:  'PATCH',
    url:     '/api/notifications/read-all',
    headers: { cookie: `connex_access=${authCookie}` },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.payload);
  assert.equal(body.success, true, 'success debe ser true');
  assert.ok('updatedCount' in body, 'body debe tener updatedCount');
  assert.equal(typeof body.updatedCount, 'number', 'updatedCount debe ser número');
  // No notifications exist for this user yet, so count must be 0
  assert.equal(body.updatedCount, 0, 'updatedCount debe ser 0 cuando no hay notificaciones');
});

// ─── Suite 4: PATCH /api/notifications/:id/read ───────────────────────────────

test('PATCH /api/notifications/:id/read → 401 sin JWT', async () => {
  const res = await app.inject({
    method: 'PATCH',
    url:    '/api/notifications/00000000-0000-0000-0000-000000000001/read',
  });
  assert.equal(res.statusCode, 401);
});

test('PATCH /api/notifications/:id/read → 404 cuando el ID no existe', async () => {
  // In-memory store is empty for this user, so any UUID returns 404
  const nonExistentId = '00000000-0000-0000-0000-000000000099';
  const res = await app.inject({
    method:  'PATCH',
    url:     `/api/notifications/${nonExistentId}/read`,
    headers: { cookie: `connex_access=${authCookie}` },
  });
  assert.equal(res.statusCode, 404);
  const body = JSON.parse(res.payload);
  assert.equal(body.success, false, 'success debe ser false en 404');
});

// ─── Suite 5: DELETE /api/notifications/:id ───────────────────────────────────

test('DELETE /api/notifications/:id → 401 sin JWT', async () => {
  const res = await app.inject({
    method: 'DELETE',
    url:    '/api/notifications/00000000-0000-0000-0000-000000000001',
  });
  assert.equal(res.statusCode, 401);
});

test('DELETE /api/notifications/:id → 404 cuando el ID no existe', async () => {
  const nonExistentId = '00000000-0000-0000-0000-000000000098';
  const res = await app.inject({
    method:  'DELETE',
    url:     `/api/notifications/${nonExistentId}`,
    headers: { cookie: `connex_access=${authCookie}` },
  });
  assert.equal(res.statusCode, 404);
  const body = JSON.parse(res.payload);
  assert.equal(body.success, false, 'success debe ser false en 404');
});

test('DELETE /api/notifications/:id → 200 elimina una notificación propia (happy path)', async () => {
  // Seed directly via the service — there is no HTTP endpoint that creates a
  // notification on demand, so we call createNotification the same way
  // commentsService/chatController do internally.
  const seeded = await notificationsItemService.createNotification(
    'default', authUserId, 'mention', 'Test mention', 'Body de prueba', { conversationId: 'conv-1' },
  );

  const res = await app.inject({
    method:  'DELETE',
    url:     `/api/notifications/${seeded.id}`,
    headers: { cookie: `connex_access=${authCookie}` },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.payload);
  assert.equal(body.success, true, 'success debe ser true');
  assert.equal(body.id, seeded.id, 'debe devolver el id eliminado');

  // Double delete of the same id → 404 (already gone)
  const secondDelete = await app.inject({
    method:  'DELETE',
    url:     `/api/notifications/${seeded.id}`,
    headers: { cookie: `connex_access=${authCookie}` },
  });
  assert.equal(secondDelete.statusCode, 404, 'un segundo DELETE del mismo id debe devolver 404');
});

test('DELETE /api/notifications/:id → 404 (no 403) al intentar borrar una notificación de otro usuario', async () => {
  // Seed a notification for a different, unrelated userId.
  const otherUsersNotification = await notificationsItemService.createNotification(
    'default', 'some-other-user-id', 'assignment', 'Otra notificación', 'No es tuya', {},
  );

  const res = await app.inject({
    method:  'DELETE',
    url:     `/api/notifications/${otherUsersNotification.id}`,
    headers: { cookie: `connex_access=${authCookie}` },
  });
  // Must be 404, never 403 — the service never reveals that the id exists
  // for a different user (enumeration protection).
  assert.equal(res.statusCode, 404);
  const body = JSON.parse(res.payload);
  assert.equal(body.success, false, 'success debe ser false en 404');
});
