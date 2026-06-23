/**
 * Integration tests — Pipeline: CRUD de etapas y asignación de conversaciones
 * Run: node --test test/pipeline.test.js
 *
 * All tests use in-memory fallback (db.isConfigured = false).
 * No SQL Server required.
 *
 * The default tenant runs in MULTI_TENANT_STRICT=false mode, so
 * request.tenantRole defaults to 'owner' — all stage mutations are allowed.
 */

const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const { buildApp, TEST_USER_EMAIL, TEST_USER_PASSWORD, extractCookieValue } = require('./helpers/buildApp');

let app;
let authToken;
let createdStageId;

before(async () => {
  app = await buildApp();
  const res = await app.inject({
    method:  'POST',
    url:     '/api/auth/login',
    payload: { email: TEST_USER_EMAIL, password: TEST_USER_PASSWORD },
  });
  authToken = extractCookieValue(res.headers['set-cookie'], 'connex_access');
  assert.ok(authToken, 'before(): login debe setear la cookie connex_access');
});

after(async () => { await app.close(); });

// ─── GET /api/pipeline/stages ────────────────────────────────────────────────

describe('GET /api/pipeline/stages', () => {
  test('→ 401 sin JWT', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/pipeline/stages' });
    assert.equal(res.statusCode, 401);
  });

  test('→ 200 con JWT; devuelve las 6 etapas predeterminadas del tenant default', async () => {
    const res = await app.inject({
      method:  'GET',
      url:     '/api/pipeline/stages',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    assert.equal(res.statusCode, 200);
    const body = JSON.parse(res.body);
    assert.equal(body.success, true, 'success debe ser true');
    assert.ok(Array.isArray(body.stages), 'stages debe ser un array');
    assert.equal(body.stages.length, 6, 'deben existir exactamente 6 etapas predeterminadas');

    const names = body.stages.map((s) => s.name);
    assert.ok(names.includes('Lead'),        'debe incluir etapa Lead');
    assert.ok(names.includes('Calificado'),  'debe incluir etapa Calificado');
    assert.ok(names.includes('Propuesta'),   'debe incluir etapa Propuesta');
    assert.ok(names.includes('Negociación'), 'debe incluir etapa Negociación');
    assert.ok(names.includes('Ganado'),      'debe incluir etapa Ganado');
    assert.ok(names.includes('Perdido'),     'debe incluir etapa Perdido');

    // Verify structure of a single stage
    const [first] = body.stages;
    assert.ok(typeof first.id       === 'string', 'stage.id debe ser string');
    assert.ok(typeof first.name     === 'string', 'stage.name debe ser string');
    assert.ok(typeof first.color    === 'string', 'stage.color debe ser string');
    assert.ok(typeof first.sortOrder === 'number', 'stage.sortOrder debe ser number');
  });
});

// ─── POST /api/pipeline/stages ───────────────────────────────────────────────

describe('POST /api/pipeline/stages', () => {
  test('→ 400 sin campo name', async () => {
    const res = await app.inject({
      method:  'POST',
      url:     '/api/pipeline/stages',
      headers: { Authorization: `Bearer ${authToken}` },
      payload: { color: '#FF0000' },
    });
    assert.equal(res.statusCode, 400);
    const body = JSON.parse(res.body);
    assert.equal(body.success, false);
  });

  test('→ 201 crea etapa nueva y la devuelve', async () => {
    const res = await app.inject({
      method:  'POST',
      url:     '/api/pipeline/stages',
      headers: { Authorization: `Bearer ${authToken}` },
      payload: { name: 'Demo', color: '#FF6600', sortOrder: 10 },
    });
    assert.equal(res.statusCode, 201);
    const body = JSON.parse(res.body);
    assert.equal(body.success, true);
    assert.ok(body.stage,                       'body.stage debe existir');
    assert.equal(body.stage.name, 'Demo',       'stage.name debe ser Demo');
    assert.equal(body.stage.color, '#FF6600',   'stage.color debe coincidir');
    assert.ok(typeof body.stage.id === 'string', 'stage.id debe ser string');

    // Save for subsequent tests
    createdStageId = body.stage.id;
  });
});

// ─── PUT /api/pipeline/stages/:id ────────────────────────────────────────────

describe('PUT /api/pipeline/stages/:id', () => {
  test('→ 200 actualiza nombre y color de la etapa creada', async () => {
    assert.ok(createdStageId, 'createdStageId debe estar definido del test anterior');

    const res = await app.inject({
      method:  'PUT',
      url:     `/api/pipeline/stages/${createdStageId}`,
      headers: { Authorization: `Bearer ${authToken}` },
      payload: { name: 'Demo Actualizado', color: '#0099FF', sortOrder: 10 },
    });
    assert.equal(res.statusCode, 200);
    const body = JSON.parse(res.body);
    assert.equal(body.success, true);
    assert.equal(body.stage.name, 'Demo Actualizado', 'name debe haberse actualizado');
    assert.equal(body.stage.color, '#0099FF',          'color debe haberse actualizado');
  });

  test('→ 404 con id inexistente', async () => {
    const res = await app.inject({
      method:  'PUT',
      url:     '/api/pipeline/stages/id-que-no-existe',
      headers: { Authorization: `Bearer ${authToken}` },
      payload: { name: 'X', color: '#000000', sortOrder: 0 },
    });
    assert.equal(res.statusCode, 404);
  });
});

// ─── DELETE /api/pipeline/stages/:id ─────────────────────────────────────────

describe('DELETE /api/pipeline/stages/:id', () => {
  test('→ 200 elimina la etapa creada', async () => {
    assert.ok(createdStageId, 'createdStageId debe estar definido del test anterior');

    const res = await app.inject({
      method:  'DELETE',
      url:     `/api/pipeline/stages/${createdStageId}`,
      headers: { Authorization: `Bearer ${authToken}` },
    });
    assert.equal(res.statusCode, 200);
    const body = JSON.parse(res.body);
    assert.equal(body.success, true);
    assert.equal(body.id, createdStageId, 'body.id debe ser el id eliminado');
  });
});
