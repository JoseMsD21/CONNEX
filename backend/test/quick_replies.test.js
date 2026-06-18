/**
 * Integration tests — Quick Replies endpoints (Feature 3.3)
 * Run: node --test test/quick_replies.test.js
 */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { buildApp, extractCookieValue } = require('./helpers/buildApp');

let app;
let authToken;
let createdReplyId;

before(async () => {
  app = await buildApp();
  const loginRes = await app.inject({
    method:  'POST',
    url:     '/api/auth/login',
    payload: { email: 'testuser@connex.test', password: 'TestPass123!' },
  });
  authToken = extractCookieValue(loginRes.headers['set-cookie'], 'connex_access');
});

after(async () => { await app.close(); });

test('GET /api/chat/quick-replies → 401 sin JWT', async () => {
  const res = await app.inject({ method: 'GET', url: '/api/chat/quick-replies' });
  assert.equal(res.statusCode, 401);
});

test('GET /api/chat/quick-replies → 200 con JWT retorna lista', async () => {
  const res = await app.inject({
    method:  'GET',
    url:     '/api/chat/quick-replies',
    headers: { authorization: `Bearer ${authToken}` },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.ok(Array.isArray(body.items), 'debe retornar array items');
  assert.ok(body.items.length >= 3, 'debe tener al menos los 3 predefinidos');
});

test('POST /api/chat/quick-replies → 201 crea respuesta rápida', async () => {
  const res = await app.inject({
    method:  'POST',
    url:     '/api/chat/quick-replies',
    headers: { authorization: `Bearer ${authToken}` },
    payload: { shortcut: 'prueba', content: 'Este es un mensaje de prueba.' },
  });
  assert.equal(res.statusCode, 201);
  const body = JSON.parse(res.body);
  assert.ok(body.item.id, 'debe retornar id');
  assert.equal(body.item.shortcut, 'prueba');
  assert.equal(body.item.content, 'Este es un mensaje de prueba.');
  createdReplyId = body.item.id;
});

test('POST /api/chat/quick-replies → 400 sin shortcut', async () => {
  const res = await app.inject({
    method:  'POST',
    url:     '/api/chat/quick-replies',
    headers: { authorization: `Bearer ${authToken}` },
    payload: { content: 'Sin atajo' },
  });
  assert.equal(res.statusCode, 400);
});

test('POST /api/chat/quick-replies → 400 sin content', async () => {
  const res = await app.inject({
    method:  'POST',
    url:     '/api/chat/quick-replies',
    headers: { authorization: `Bearer ${authToken}` },
    payload: { shortcut: 'sinatajo' },
  });
  assert.equal(res.statusCode, 400);
});

test('POST /api/chat/quick-replies → 400 shortcut con slash', async () => {
  const res = await app.inject({
    method:  'POST',
    url:     '/api/chat/quick-replies',
    headers: { authorization: `Bearer ${authToken}` },
    payload: { shortcut: '/conslash', content: 'Mensaje válido' },
  });
  assert.equal(res.statusCode, 400);
  const body = JSON.parse(res.body);
  assert.ok(body.error.includes('/'), 'error debe mencionar el carácter /');
});

test('DELETE /api/chat/quick-replies/:id → 200 elimina respuesta creada', async () => {
  const res = await app.inject({
    method:  'DELETE',
    url:     `/api/chat/quick-replies/${createdReplyId}`,
    headers: { authorization: `Bearer ${authToken}` },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.equal(body.id, createdReplyId);
});

test('DELETE /api/chat/quick-replies/:id → 404 para id inexistente', async () => {
  const res = await app.inject({
    method:  'DELETE',
    url:     '/api/chat/quick-replies/id-que-no-existe',
    headers: { authorization: `Bearer ${authToken}` },
  });
  assert.equal(res.statusCode, 404);
});

test('DELETE /api/chat/quick-replies/:id → 401 sin JWT', async () => {
  const res = await app.inject({
    method: 'DELETE',
    url:    '/api/chat/quick-replies/cualquier-id',
  });
  assert.equal(res.statusCode, 401);
});
