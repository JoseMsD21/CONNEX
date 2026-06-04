/**
 * knowledge_base.test.js — Integration tests for /api/knowledge-base endpoints.
 * Uses in-memory fallback — no SQL Server required.
 * All tests use Node's built-in test runner (no Jest).
 */

const { test } = require('node:test');
const assert   = require('node:assert/strict');
const { buildAppPhase3, TEST_USER_EMAIL, TEST_USER_PASSWORD } = require('./helpers/buildAppPhase3');

// ─── Shared state ─────────────────────────────────────────────────────────────

let app;
let accessCookie;
let createdArticleId;

const setup = async () => {
  app = await buildAppPhase3();

  const loginRes = await app.inject({
    method: 'POST',
    url: '/api/auth/login',
    payload: { email: TEST_USER_EMAIL, password: TEST_USER_PASSWORD },
  });

  const setCookie = loginRes.headers['set-cookie'];
  const cookieStr = Array.isArray(setCookie) ? setCookie.join('; ') : setCookie || '';
  const match = cookieStr.match(/connex_access=([^;]+)/);
  accessCookie = match ? `connex_access=${match[1]}` : '';
};

// ─── Tests ────────────────────────────────────────────────────────────────────

test('GET /api/knowledge-base → 401 sin JWT', async () => {
  await setup();
  const res = await app.inject({ method: 'GET', url: '/api/knowledge-base' });
  assert.equal(res.statusCode, 401);
});

test('POST /api/knowledge-base → 401 sin JWT', async () => {
  const res = await app.inject({
    method: 'POST',
    url: '/api/knowledge-base',
    payload: { title: 'Test', content: 'Contenido de prueba' },
  });
  assert.equal(res.statusCode, 401);
});

test('POST /api/knowledge-base → 400 sin title', async () => {
  const res = await app.inject({
    method: 'POST',
    url: '/api/knowledge-base',
    headers: { cookie: accessCookie, 'content-type': 'application/json' },
    payload: { content: 'Sin título' },
  });
  assert.equal(res.statusCode, 400);
});

test('POST /api/knowledge-base → 400 sin content', async () => {
  const res = await app.inject({
    method: 'POST',
    url: '/api/knowledge-base',
    headers: { cookie: accessCookie, 'content-type': 'application/json' },
    payload: { title: 'Sin contenido' },
  });
  assert.equal(res.statusCode, 400);
});

test('POST /api/knowledge-base → 201 crea artículo con datos válidos', async () => {
  const payload = {
    title: 'Política de devoluciones',
    content: 'Los clientes tienen 30 días para devolver productos en perfecto estado.',
    category: 'políticas',
  };

  const res = await app.inject({
    method: 'POST',
    url: '/api/knowledge-base',
    headers: { cookie: accessCookie, 'content-type': 'application/json' },
    payload,
  });
  assert.equal(res.statusCode, 201);
  const body = JSON.parse(res.body);
  assert.ok(body.success);
  assert.ok(body.article.id);
  assert.equal(body.article.title, payload.title);
  assert.equal(body.article.content, payload.content);
  assert.equal(body.article.category, payload.category);
  assert.equal(body.article.isActive, true);
  createdArticleId = body.article.id;
});

test('GET /api/knowledge-base → 200 con JWT lista artículos', async () => {
  const res = await app.inject({
    method: 'GET',
    url: '/api/knowledge-base',
    headers: { cookie: accessCookie },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.ok(body.success);
  assert.ok(Array.isArray(body.items));
  assert.ok(body.total >= 1);
  const found = body.items.find((a) => a.id === createdArticleId);
  assert.ok(found, 'El artículo creado debe aparecer en la lista');
});

test('GET /api/knowledge-base/:id → 200 retorna el artículo correcto', async () => {
  const res = await app.inject({
    method: 'GET',
    url: `/api/knowledge-base/${createdArticleId}`,
    headers: { cookie: accessCookie },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.equal(body.article.id, createdArticleId);
});

test('GET /api/knowledge-base/:id → 404 con id inexistente', async () => {
  const res = await app.inject({
    method: 'GET',
    url: '/api/knowledge-base/id-que-no-existe',
    headers: { cookie: accessCookie },
  });
  assert.equal(res.statusCode, 404);
});

test('POST /api/knowledge-base/search → 401 sin JWT', async () => {
  const res = await app.inject({
    method: 'POST',
    url: '/api/knowledge-base/search',
    payload: { query: 'devolución' },
  });
  assert.equal(res.statusCode, 401);
});

test('POST /api/knowledge-base/search → 200 retorna artículos que coinciden', async () => {
  const res = await app.inject({
    method: 'POST',
    url: '/api/knowledge-base/search',
    headers: { cookie: accessCookie, 'content-type': 'application/json' },
    payload: { query: 'devoluciones' },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.ok(body.success);
  assert.ok(Array.isArray(body.articles));
  assert.ok(body.articles.length > 0, 'La búsqueda debe encontrar el artículo creado');
});

test('POST /api/knowledge-base/search → 200 sin resultados para query sin coincidencias', async () => {
  const res = await app.inject({
    method: 'POST',
    url: '/api/knowledge-base/search',
    headers: { cookie: accessCookie, 'content-type': 'application/json' },
    payload: { query: 'zzz-termino-inexistente-zzz' },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.equal(body.articles.length, 0);
});

test('POST /api/knowledge-base/search → 400 sin query', async () => {
  const res = await app.inject({
    method: 'POST',
    url: '/api/knowledge-base/search',
    headers: { cookie: accessCookie, 'content-type': 'application/json' },
    payload: {},
  });
  assert.equal(res.statusCode, 400);
});

test('PUT /api/knowledge-base/:id → 200 actualiza el artículo', async () => {
  const res = await app.inject({
    method: 'PUT',
    url: `/api/knowledge-base/${createdArticleId}`,
    headers: { cookie: accessCookie, 'content-type': 'application/json' },
    payload: { title: 'Política de devoluciones (actualizada)' },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.equal(body.article.title, 'Política de devoluciones (actualizada)');
});

test('PUT /api/knowledge-base/:id → 404 con id inexistente', async () => {
  const res = await app.inject({
    method: 'PUT',
    url: '/api/knowledge-base/id-que-no-existe',
    headers: { cookie: accessCookie, 'content-type': 'application/json' },
    payload: { title: 'Nuevo título' },
  });
  assert.equal(res.statusCode, 404);
});

test('DELETE /api/knowledge-base/:id → 200 elimina el artículo (soft-delete)', async () => {
  const res = await app.inject({
    method: 'DELETE',
    url: `/api/knowledge-base/${createdArticleId}`,
    headers: { cookie: accessCookie },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.ok(body.success);
});

test('GET /api/knowledge-base/:id → 404 después del soft-delete', async () => {
  const res = await app.inject({
    method: 'GET',
    url: `/api/knowledge-base/${createdArticleId}`,
    headers: { cookie: accessCookie },
  });
  assert.equal(res.statusCode, 404);
});

test('DELETE /api/knowledge-base/:id → 404 con id inexistente', async () => {
  const res = await app.inject({
    method: 'DELETE',
    url: '/api/knowledge-base/id-que-no-existe',
    headers: { cookie: accessCookie },
  });
  assert.equal(res.statusCode, 404);
});
