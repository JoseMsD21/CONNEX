/**
 * Integration tests — Conversation Statuses endpoints (Feature 3.4)
 * Run: node --test test/conversation_statuses.test.js
 */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { buildApp, extractCookieValue } = require('./helpers/buildApp');

let app;
let authToken;
let createdStatusId;
let createdConversationId;

before(async () => {
  app = await buildApp();
  const loginRes = await app.inject({
    method:  'POST',
    url:     '/api/auth/login',
    payload: { email: 'testuser@connex.test', password: 'TestPass123!' },
  });
  authToken = extractCookieValue(loginRes.headers['set-cookie'], 'connex_access');

  // Create a conversation to use in PATCH /status tests
  const convRes = await app.inject({
    method:  'POST',
    url:     '/api/chat/conversations',
    headers: { authorization: `Bearer ${authToken}` },
    payload: { name: 'Conv para status custom', channel: 'web', participantId: 'status-test-01' },
  });
  createdConversationId = JSON.parse(convRes.body).id;
});

after(async () => { await app.close(); });

test('GET /api/chat/conversation-statuses → 401 sin JWT', async () => {
  const res = await app.inject({ method: 'GET', url: '/api/chat/conversation-statuses' });
  assert.equal(res.statusCode, 401);
});

test('GET /api/chat/conversation-statuses → 200 con JWT retorna lista', async () => {
  const res = await app.inject({
    method:  'GET',
    url:     '/api/chat/conversation-statuses',
    headers: { authorization: `Bearer ${authToken}` },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.ok(Array.isArray(body.items), 'debe retornar array items');
  assert.ok(body.items.length >= 6, 'debe tener los 6 estados predefinidos');
});

test('POST /api/chat/conversation-statuses → 201 crea estado', async () => {
  const res = await app.inject({
    method:  'POST',
    url:     '/api/chat/conversation-statuses',
    headers: { authorization: `Bearer ${authToken}` },
    payload: { name: 'Estado Test', color: '#FF0000' },
  });
  assert.equal(res.statusCode, 201);
  const body = JSON.parse(res.body);
  assert.ok(body.item.id, 'debe retornar id');
  assert.equal(body.item.name, 'Estado Test');
  assert.equal(body.item.color, '#FF0000');
  createdStatusId = body.item.id;
});

test('POST /api/chat/conversation-statuses → 400 sin name', async () => {
  const res = await app.inject({
    method:  'POST',
    url:     '/api/chat/conversation-statuses',
    headers: { authorization: `Bearer ${authToken}` },
    payload: { color: '#00FF00' },
  });
  assert.equal(res.statusCode, 400);
});

test('POST /api/chat/conversation-statuses → 400 sin color', async () => {
  const res = await app.inject({
    method:  'POST',
    url:     '/api/chat/conversation-statuses',
    headers: { authorization: `Bearer ${authToken}` },
    payload: { name: 'Sin Color' },
  });
  assert.equal(res.statusCode, 400);
});

test('POST /api/chat/conversation-statuses → 400 color inválido (no hex)', async () => {
  const res = await app.inject({
    method:  'POST',
    url:     '/api/chat/conversation-statuses',
    headers: { authorization: `Bearer ${authToken}` },
    payload: { name: 'Color malo', color: 'rojo' },
  });
  assert.equal(res.statusCode, 400);
  const body = JSON.parse(res.body);
  assert.ok(body.error.toLowerCase().includes('hex'), 'error debe mencionar hex');
});

test('PATCH /api/chat/conversations/:id/status → 200 asigna statusId válido', async () => {
  const res = await app.inject({
    method:  'PATCH',
    url:     `/api/chat/conversations/${createdConversationId}/status`,
    headers: { authorization: `Bearer ${authToken}` },
    payload: { statusId: createdStatusId },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.equal(body.statusId, createdStatusId);
  assert.equal(body.id, createdConversationId);
});

test('PATCH /api/chat/conversations/:id/status → 200 limpia statusId con null', async () => {
  const res = await app.inject({
    method:  'PATCH',
    url:     `/api/chat/conversations/${createdConversationId}/status`,
    headers: { authorization: `Bearer ${authToken}` },
    payload: { statusId: null },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.equal(body.statusId, null);
});

test('PATCH /api/chat/conversations/:id/status → 404 statusId no pertenece al tenant', async () => {
  const res = await app.inject({
    method:  'PATCH',
    url:     `/api/chat/conversations/${createdConversationId}/status`,
    headers: { authorization: `Bearer ${authToken}` },
    payload: { statusId: 'uuid-inexistente-0000' },
  });
  assert.equal(res.statusCode, 404);
});

test('PATCH /api/chat/conversations/:id/status → 404 conversación no encontrada', async () => {
  const res = await app.inject({
    method:  'PATCH',
    url:     '/api/chat/conversations/conv-inexistente/status',
    headers: { authorization: `Bearer ${authToken}` },
    payload: { statusId: null },
  });
  assert.equal(res.statusCode, 404);
});

test('PATCH /api/chat/conversations/:id/status → 401 sin JWT', async () => {
  const res = await app.inject({
    method:  'PATCH',
    url:     `/api/chat/conversations/${createdConversationId}/status`,
    payload: { statusId: null },
  });
  assert.equal(res.statusCode, 401);
});
