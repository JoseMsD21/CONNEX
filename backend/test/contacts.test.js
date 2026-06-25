/**
 * Integration tests — Contacts endpoints
 * Run: node --test test/contacts.test.js
 */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { buildApp, extractCookieValue } = require('./helpers/buildApp');

let app;
let authToken;
let createdContactId;

before(async () => {
  app = await buildApp();
  const loginRes = await app.inject({
    method:  'POST',
    url:     '/api/auth/login',
    payload: { email: 'testuser@connex.test', password: 'TestPass123!' },
  });
  // Login sets HttpOnly cookies — extract token from Set-Cookie to use as Bearer fallback in tests
  authToken = extractCookieValue(loginRes.headers['set-cookie'], 'connex_access');
});

after(async () => { await app.close(); });

// ─── GET contacts ────────────────────────────────────────────────────────────

test('GET /api/contacts → 401 sin JWT', async () => {
  const res = await app.inject({ method: 'GET', url: '/api/contacts' });
  assert.equal(res.statusCode, 401);
});

test('GET /api/contacts → 200 con JWT retorna items y total', async () => {
  const res = await app.inject({
    method:  'GET',
    url:     '/api/contacts',
    headers: { authorization: `Bearer ${authToken}` },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.ok(Array.isArray(body.items),         'debe retornar array items');
  assert.ok(typeof body.total === 'number',    'debe retornar total numérico');
  assert.ok(typeof body.page === 'number',     'debe retornar page');
  assert.ok(typeof body.pageSize === 'number', 'debe retornar pageSize');
});

test('GET /api/contacts → 200 búsqueda por search filtra resultados', async () => {
  const res = await app.inject({
    method:  'GET',
    url:     '/api/contacts?search=María',
    headers: { authorization: `Bearer ${authToken}` },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  // Ensure the search actually returned results — in-memory fallback has 'María García'
  assert.ok(body.items.length > 0, 'la búsqueda debe retornar al menos 1 resultado (María García en fallback)');
  const allMatch = body.items.every(c =>
    c.name.toLowerCase().includes('maría') ||
    (c.email   && c.email.toLowerCase().includes('maría')) ||
    (c.company && c.company.toLowerCase().includes('maría'))
  );
  assert.ok(allMatch, 'todos los resultados deben coincidir con la búsqueda');
});

// ─── POST contact ─────────────────────────────────────────────────────────────

test('POST /api/contacts → 201 crea contacto con datos completos', async () => {
  const res = await app.inject({
    method:  'POST',
    url:     '/api/contacts',
    headers: { authorization: `Bearer ${authToken}` },
    payload: {
      name:    'Carlos Ramírez',
      email:   'carlos@empresa.co',
      phone:   '+57 310 555 6677',
      company: 'Empresa Test',
    },
  });
  assert.equal(res.statusCode, 201);
  const body = JSON.parse(res.body);
  assert.ok(body.contact?.id,           'debe retornar id');
  assert.equal(body.contact.name, 'Carlos Ramírez');
  assert.equal(body.contact.email, 'carlos@empresa.co');
  createdContactId = body.contact.id;
});

test('POST /api/contacts → 201 crea contacto solo con nombre', async () => {
  const res = await app.inject({
    method:  'POST',
    url:     '/api/contacts',
    headers: { authorization: `Bearer ${authToken}` },
    payload: { name: 'Solo Nombre' },
  });
  assert.equal(res.statusCode, 201);
  assert.ok(JSON.parse(res.body).contact?.id);
});

test('POST /api/contacts → 400 sin nombre', async () => {
  const res = await app.inject({
    method:  'POST',
    url:     '/api/contacts',
    headers: { authorization: `Bearer ${authToken}` },
    payload: { email: 'sinnombre@email.com' },
  });
  assert.equal(res.statusCode, 400);
});

test('POST /api/contacts → 401 sin JWT', async () => {
  const res = await app.inject({
    method:  'POST',
    url:     '/api/contacts',
    payload: { name: 'Sin auth' },
  });
  assert.equal(res.statusCode, 401);
});

// ─── GET contact by id ────────────────────────────────────────────────────────

test('GET /api/contacts/:id → 200 retorna el contacto creado', async () => {
  assert.ok(createdContactId, 'requiere contacto creado previamente');
  const res = await app.inject({
    method:  'GET',
    url:     `/api/contacts/${createdContactId}`,
    headers: { authorization: `Bearer ${authToken}` },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.equal(body.contact?.id, createdContactId);
});

test('GET /api/contacts/:id → 404 con id inexistente', async () => {
  const res = await app.inject({
    method:  'GET',
    url:     '/api/contacts/id-que-no-existe',
    headers: { authorization: `Bearer ${authToken}` },
  });
  assert.equal(res.statusCode, 404);
});

// ─── PUT contact ──────────────────────────────────────────────────────────────

test('PUT /api/contacts/:id → 200 actualiza el contacto creado', async () => {
  assert.ok(createdContactId, 'requiere contacto creado previamente');
  const res = await app.inject({
    method:  'PUT',
    url:     `/api/contacts/${createdContactId}`,
    headers: { authorization: `Bearer ${authToken}` },
    payload: {
      name:    'Carlos Ramírez Actualizado',
      email:   'carlos.nuevo@empresa.co',
      phone:   '+57 310 999 0000',
      company: 'Empresa Actualizada',
    },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.ok(body.contact,                              'debe retornar contact');
  assert.equal(body.contact.name, 'Carlos Ramírez Actualizado');
});

test('PUT /api/contacts/:id → 404 con id inexistente', async () => {
  const res = await app.inject({
    method:  'PUT',
    url:     '/api/contacts/id-inexistente-para-update',
    headers: { authorization: `Bearer ${authToken}` },
    payload: { name: 'Nadie' },
  });
  assert.equal(res.statusCode, 404);
});

test('PUT /api/contacts/:id → 401 sin JWT', async () => {
  const res = await app.inject({
    method:  'PUT',
    url:     '/api/contacts/cualquier-id',
    payload: { name: 'Sin auth' },
  });
  assert.equal(res.statusCode, 401);
});

// ─── DELETE contact (QA-03) ───────────────────────────────────────────────────

test('DELETE /api/contacts/:id → 401 sin JWT', async () => {
  const res = await app.inject({
    method: 'DELETE',
    url:    '/api/contacts/cualquier-id',
  });
  assert.equal(res.statusCode, 401);
});

test('DELETE /api/contacts/:id → 200 elimina el contacto y GET posterior devuelve 404', async () => {
  assert.ok(createdContactId, 'requiere contacto creado previamente');

  // Delete the contact
  const deleteRes = await app.inject({
    method:  'DELETE',
    url:     `/api/contacts/${createdContactId}`,
    headers: { authorization: `Bearer ${authToken}` },
  });
  assert.equal(deleteRes.statusCode, 200, 'DELETE debe retornar 200');

  // Verify the contact no longer exists
  const getRes = await app.inject({
    method:  'GET',
    url:     `/api/contacts/${createdContactId}`,
    headers: { authorization: `Bearer ${authToken}` },
  });
  assert.equal(getRes.statusCode, 404, 'GET tras DELETE debe retornar 404');
});

test('DELETE /api/contacts/:id → 404 con id inexistente', async () => {
  const res = await app.inject({
    method:  'DELETE',
    url:     '/api/contacts/id-que-no-existe-para-delete',
    headers: { authorization: `Bearer ${authToken}` },
  });
  assert.equal(res.statusCode, 404);
});
