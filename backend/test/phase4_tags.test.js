/**
 * Integration tests — Phase 4: F4-4 Tags & Conversation Tags
 * Run: node --test test/phase4_tags.test.js
 */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { buildApp } = require('./helpers/buildApp');

let app;
let authToken;
let createdTagId;
let conversationId;

before(async () => {
  app = await buildApp();
  const loginRes = await app.inject({
    method: 'POST', url: '/api/auth/login',
    payload: { email: 'testuser@connex.test', password: 'TestPass123!' },
  });
  const cookies = loginRes.headers['set-cookie'];
  const accessCookie = Array.isArray(cookies)
    ? cookies.find(c => c.startsWith('connex_access='))
    : null;
  authToken = accessCookie?.split(';')[0].replace('connex_access=', '');

  // Create a conversation to associate tags with
  const convRes = await app.inject({
    method: 'POST', url: '/api/chat/conversations',
    headers: { authorization: `Bearer ${authToken}` },
    payload: { name: 'Conversacion para tags', channel: 'web' },
  });
  conversationId = JSON.parse(convRes.body).id;
});

after(async () => { await app.close(); });

// ─── Tags CRUD ────────────────────────────────────────────────────────────────

test('GET /api/tags → 401 sin JWT', async () => {
  const res = await app.inject({ method: 'GET', url: '/api/tags' });
  assert.equal(res.statusCode, 401);
});

test('GET /api/tags → 200 lista vacía inicial', async () => {
  const res = await app.inject({
    method: 'GET', url: '/api/tags',
    headers: { authorization: `Bearer ${authToken}` },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.ok(Array.isArray(body.tags), 'body.tags debe ser array');
});

test('POST /api/tags → 400 sin nombre', async () => {
  const res = await app.inject({
    method: 'POST', url: '/api/tags',
    headers: { authorization: `Bearer ${authToken}` },
    payload: { color: '#FF0000' },
  });
  assert.equal(res.statusCode, 400);
});

test('POST /api/tags → 201 crea tag con nombre y color', async () => {
  const res = await app.inject({
    method: 'POST', url: '/api/tags',
    headers: { authorization: `Bearer ${authToken}` },
    payload: { name: 'Urgente', color: '#EF4444' },
  });
  assert.equal(res.statusCode, 201);
  const body = JSON.parse(res.body);
  assert.ok(body.tag?.id,                    'debe retornar tag.id');
  assert.equal(body.tag.name,  'Urgente',    'nombre correcto');
  assert.equal(body.tag.color, '#EF4444',    'color correcto');
  createdTagId = body.tag.id;
});

test('POST /api/tags → 201 crea tag solo con nombre (color default)', async () => {
  const res = await app.inject({
    method: 'POST', url: '/api/tags',
    headers: { authorization: `Bearer ${authToken}` },
    payload: { name: 'General' },
  });
  assert.equal(res.statusCode, 201);
  const body = JSON.parse(res.body);
  assert.ok(body.tag?.color, 'debe tener color por defecto');
});

test('PUT /api/tags/:id → 200 actualiza nombre del tag', async () => {
  assert.ok(createdTagId, 'requiere tag creado previamente');
  const res = await app.inject({
    method: 'PUT', url: `/api/tags/${createdTagId}`,
    headers: { authorization: `Bearer ${authToken}` },
    payload: { name: 'Muy Urgente', color: '#DC2626' },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.equal(body.tag?.name, 'Muy Urgente');
});

// ─── Conversation ↔ Tag associations ─────────────────────────────────────────

test('GET /api/chat/conversations/:id/tags → 200 lista tags de conversacion', async () => {
  assert.ok(conversationId, 'requiere conversacion creada');
  const res = await app.inject({
    method: 'GET', url: `/api/chat/conversations/${conversationId}/tags`,
    headers: { authorization: `Bearer ${authToken}` },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.ok(Array.isArray(body.tags), 'body.tags debe ser array');
});

test('POST /api/chat/conversations/:id/tags → 200 asocia tag a conversacion', async () => {
  assert.ok(conversationId, 'requiere conversacion');
  assert.ok(createdTagId,   'requiere tag creado');
  const res = await app.inject({
    method: 'POST', url: `/api/chat/conversations/${conversationId}/tags`,
    headers: { authorization: `Bearer ${authToken}` },
    payload: { tagId: createdTagId },
  });
  assert.equal(res.statusCode, 200);
});

test('POST /api/chat/conversations/:id/tags → 400 sin tagId', async () => {
  const res = await app.inject({
    method: 'POST', url: `/api/chat/conversations/${conversationId}/tags`,
    headers: { authorization: `Bearer ${authToken}` },
    payload: {},
  });
  assert.equal(res.statusCode, 400);
});

test('GET /api/tags/:id/conversations → 200 filtra conversaciones por tag', async () => {
  assert.ok(createdTagId, 'requiere tag creado');
  const res = await app.inject({
    method: 'GET', url: `/api/tags/${createdTagId}/conversations`,
    headers: { authorization: `Bearer ${authToken}` },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.ok(Array.isArray(body.conversations), 'body.conversations debe ser array');
});

test('DELETE /api/chat/conversations/:id/tags/:tagId → 200 desasocia tag', async () => {
  assert.ok(conversationId, 'requiere conversacion');
  assert.ok(createdTagId,   'requiere tag');
  const res = await app.inject({
    method: 'DELETE',
    url: `/api/chat/conversations/${conversationId}/tags/${createdTagId}`,
    headers: { authorization: `Bearer ${authToken}` },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.equal(body.removed, true);
});

test('DELETE /api/tags/:id → 200 elimina tag', async () => {
  assert.ok(createdTagId, 'requiere tag creado');
  const res = await app.inject({
    method: 'DELETE', url: `/api/tags/${createdTagId}`,
    headers: { authorization: `Bearer ${authToken}` },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.equal(body.deleted, true);
});

test('DELETE /api/tags/:id → 404 con id inexistente', async () => {
  const res = await app.inject({
    method: 'DELETE', url: '/api/tags/id-que-no-existe',
    headers: { authorization: `Bearer ${authToken}` },
  });
  assert.equal(res.statusCode, 404);
});
