/**
 * Integration tests — Chat endpoints
 * Run: node --test test/chat.test.js
 */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { buildApp } = require('./helpers/buildApp');

let app;
let authToken;
let createdConversationId;

before(async () => {
  app = await buildApp();
  const loginRes = await app.inject({
    method:  'POST',
    url:     '/api/auth/login',
    payload: { email: 'testuser@connex.test', password: 'TestPass123!' },
  });
  // Login sets HttpOnly cookies — extract token from Set-Cookie to use as Bearer fallback in tests
  const cookies = loginRes.headers['set-cookie'];
  const accessCookie = Array.isArray(cookies)
    ? cookies.find(c => c.startsWith('connex_access='))
    : null;
  authToken = accessCookie?.split(';')[0].replace('connex_access=', '');
});

after(async () => { await app.close(); });

// ─── Conversations ───────────────────────────────────────────────────────────

test('GET /api/chat/conversations → 401 sin JWT', async () => {
  const res = await app.inject({ method: 'GET', url: '/api/chat/conversations' });
  assert.equal(res.statusCode, 401);
});

test('GET /api/chat/conversations → 200 con JWT', async () => {
  const res = await app.inject({
    method:  'GET',
    url:     '/api/chat/conversations',
    headers: { authorization: `Bearer ${authToken}` },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.ok(Array.isArray(body.items), 'debe retornar un array items');
  assert.ok(typeof body.total === 'number', 'debe retornar total numérico');
});

test('POST /api/chat/conversations → 201 crea conversación', async () => {
  const res = await app.inject({
    method:  'POST',
    url:     '/api/chat/conversations',
    headers: { authorization: `Bearer ${authToken}` },
    payload: { name: 'Conversación de prueba', channel: 'web', participantId: 'test-participant' },
  });
  assert.equal(res.statusCode, 201);
  const body = JSON.parse(res.body);
  assert.ok(body.id, 'debe retornar id de la conversación');
  assert.equal(body.channel, 'web');
  createdConversationId = body.id;
});

test('POST /api/chat/conversations → 401 sin JWT', async () => {
  const res = await app.inject({
    method:  'POST',
    url:     '/api/chat/conversations',
    payload: { name: 'Sin auth', channel: 'web' },
  });
  assert.equal(res.statusCode, 401);
});

// ─── Messages ────────────────────────────────────────────────────────────────

test('POST /api/chat/conversations/:id/messages → 201 envía mensaje', async () => {
  assert.ok(createdConversationId, 'requiere conversación creada previamente');
  const res = await app.inject({
    method:  'POST',
    url:     `/api/chat/conversations/${createdConversationId}/messages`,
    headers: { authorization: `Bearer ${authToken}` },
    payload: { content: 'Hola desde el test', senderId: 'agent' },
  });
  assert.equal(res.statusCode, 201);
  const body = JSON.parse(res.body);
  assert.equal(body.content, 'Hola desde el test');
  assert.ok(body.id, 'mensaje debe tener id');
});

test('POST /api/chat/conversations/:id/messages → 400 sin contenido', async () => {
  assert.ok(createdConversationId);
  const res = await app.inject({
    method:  'POST',
    url:     `/api/chat/conversations/${createdConversationId}/messages`,
    headers: { authorization: `Bearer ${authToken}` },
    payload: { content: '' },
  });
  assert.equal(res.statusCode, 400);
});

test('POST /api/chat/conversations/:id/messages → 401 sin JWT', async () => {
  const res = await app.inject({
    method:  'POST',
    url:     '/api/chat/conversations/conv-1/messages',
    payload: { content: 'Sin auth' },
  });
  assert.equal(res.statusCode, 401);
});

test('GET /api/chat/conversations/:id → 200 retorna conversación con mensajes', async () => {
  assert.ok(createdConversationId);
  const res = await app.inject({
    method:  'GET',
    url:     `/api/chat/conversations/${createdConversationId}`,
    headers: { authorization: `Bearer ${authToken}` },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.equal(body.id, createdConversationId);
  assert.ok(Array.isArray(body.messages), 'debe retornar array de mensajes');
});

// ─── Status ──────────────────────────────────────────────────────────────────

test('PUT /api/chat/conversations/:id/status → 200 actualiza status a pending', async () => {
  assert.ok(createdConversationId, 'requiere conversación creada previamente');
  const res = await app.inject({
    method:  'PUT',
    url:     `/api/chat/conversations/${createdConversationId}/status`,
    headers: { authorization: `Bearer ${authToken}` },
    payload: { status: 'pending' },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.equal(body.id, createdConversationId, 'debe retornar el id de la conversación');
  assert.equal(body.status, 'pending', 'debe retornar el nuevo status');
});

test('PUT /api/chat/conversations/:id/status → 400 con status inválido', async () => {
  assert.ok(createdConversationId);
  const res = await app.inject({
    method:  'PUT',
    url:     `/api/chat/conversations/${createdConversationId}/status`,
    headers: { authorization: `Bearer ${authToken}` },
    payload: { status: 'invalido' },
  });
  assert.equal(res.statusCode, 400);
});

test('PUT /api/chat/conversations/:id/status → 401 sin JWT', async () => {
  const res = await app.inject({
    method:  'PUT',
    url:     '/api/chat/conversations/cualquier-id/status',
    payload: { status: 'closed' },
  });
  assert.equal(res.statusCode, 401);
});

test('PUT /api/chat/conversations/:id/status → 404 con id inexistente', async () => {
  const res = await app.inject({
    method:  'PUT',
    url:     '/api/chat/conversations/00000000-0000-0000-0000-000000000000/status',
    headers: { authorization: `Bearer ${authToken}` },
    payload: { status: 'closed' },
  });
  assert.equal(res.statusCode, 404);
});

// ─── PATCH assign (tenant member) ────────────────────────────────────────────

test('PATCH /api/chat/conversations/:id/assign → 200 asigna memberId válido', async () => {
  assert.ok(createdConversationId, 'requiere conversación creada previamente');
  const res = await app.inject({
    method:  'PATCH',
    url:     `/api/chat/conversations/${createdConversationId}/assign`,
    headers: { authorization: `Bearer ${authToken}` },
    payload: { memberId: 'member-test-001' },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  // sendSuccess spreads the payload: { success, conversation, timestamp }
  assert.ok(body.conversation, 'debe retornar el objeto conversation');
  assert.equal(body.conversation.assignedToMember, 'member-test-001', 'memberId debe quedar asignado');
});

test('PATCH /api/chat/conversations/:id/assign → 401 sin JWT', async () => {
  const res = await app.inject({
    method:  'PATCH',
    url:     '/api/chat/conversations/cualquier-id/assign',
    payload: { memberId: 'member-test-001' },
  });
  assert.equal(res.statusCode, 401);
});

test('PATCH /api/chat/conversations/:id/assign → 404 con id de conversación inexistente', async () => {
  const res = await app.inject({
    method:  'PATCH',
    url:     '/api/chat/conversations/00000000-0000-0000-0000-000000000000/assign',
    headers: { authorization: `Bearer ${authToken}` },
    payload: { memberId: 'member-test-001' },
  });
  assert.equal(res.statusCode, 404);
});

// ─── GET export CSV ───────────────────────────────────────────────────────────

test('GET /api/chat/conversations/export → 401 sin JWT', async () => {
  const res = await app.inject({
    method: 'GET',
    url:    '/api/chat/conversations/export',
  });
  assert.equal(res.statusCode, 401);
});

test('GET /api/chat/conversations/export → 200 con JWT, Content-Type text/csv y BOM UTF-8', async () => {
  const res = await app.inject({
    method:  'GET',
    url:     '/api/chat/conversations/export',
    headers: { authorization: `Bearer ${authToken}` },
  });
  assert.equal(res.statusCode, 200);
  assert.ok(
    res.headers['content-type'].includes('text/csv'),
    'Content-Type debe ser text/csv'
  );
  // UTF-8 BOM: EF BB BF — Excel needs it to detect encoding correctly
  const bodyBuffer = Buffer.from(res.rawPayload);
  assert.ok(
    bodyBuffer[0] === 0xEF && bodyBuffer[1] === 0xBB && bodyBuffer[2] === 0xBF,
    'debe comenzar con BOM UTF-8 (EF BB BF)'
  );
  // After the BOM the header row must be present
  assert.ok(res.body.includes('id,channel,status'), 'debe incluir headers de columna CSV');
});

test('GET /api/chat/conversations/export?status=open → 200 con filtro de status', async () => {
  const res = await app.inject({
    method:  'GET',
    url:     '/api/chat/conversations/export?status=open',
    headers: { authorization: `Bearer ${authToken}` },
  });
  assert.equal(res.statusCode, 200);
});

test('GET /api/chat/conversations/export?channel=whatsapp → 200 con filtro de canal', async () => {
  const res = await app.inject({
    method:  'GET',
    url:     '/api/chat/conversations/export?channel=whatsapp',
    headers: { authorization: `Bearer ${authToken}` },
  });
  assert.equal(res.statusCode, 200);
});
