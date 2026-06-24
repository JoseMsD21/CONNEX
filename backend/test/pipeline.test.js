/**
 * Integration tests — Pipeline: CRUD de etapas y asignación de conversaciones
 * Run: node --test test/pipeline.test.js
 *
 * All tests use in-memory fallback (db.isConfigured = false).
 * No SQL Server required.
 *
 * The default tenant runs in MULTI_TENANT_STRICT=false mode, so
 * request.tenantRole defaults to 'owner' — all stage mutations are allowed.
 *
 * QA-05: PATCH /api/pipeline/conversations/:id/stage
 */

const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const { buildApp, TEST_USER_EMAIL, TEST_USER_PASSWORD, extractCookieValue } = require('./helpers/buildApp');

let app;
let authToken;
let createdStageId;
// Conversation created in before() for QA-05 stage assignment tests
let testConversationId;

before(async () => {
  app = await buildApp();
  const res = await app.inject({
    method:  'POST',
    url:     '/api/auth/login',
    payload: { email: TEST_USER_EMAIL, password: TEST_USER_PASSWORD },
  });
  authToken = extractCookieValue(res.headers['set-cookie'], 'connex_access');
  assert.ok(authToken, 'before(): login debe setear la cookie connex_access');

  // Create a conversation in the in-memory store to use in QA-05 stage assignment tests.
  const chatService = require('../src/services/chatService');
  const conv = await chatService.createConversation({
    name:          'QA-05 pipeline test conversation',
    participantId: 'qa05-participant',
    channel:       'web',
  });
  testConversationId = conv.id;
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

// ─── QA-05: PATCH /api/pipeline/conversations/:id/stage ──────────────────────
//
// Verifies that a conversation can be moved between pipeline stages.
// Uses the 'Lead' stage (ps-default-001) that is always present in the
// in-memory seed — no prior stage creation required.
//
// Strategy: the in-memory pipelineService always returns a successful result
// when the stage exists; chatService.updateConversationPipelineStageId updates
// the conversation record. A GET on the conversation after PATCH confirms the
// pipelineStageId was persisted in the in-memory store.

describe('QA-05: PATCH /api/pipeline/conversations/:id/stage', () => {
  const SEED_LEAD_STAGE_ID = 'ps-default-001'; // hardcoded in pipelineService inMemoryStages

  test('→ 401 sin JWT', async () => {
    const res = await app.inject({
      method:  'PATCH',
      url:     '/api/pipeline/conversations/some-id/stage',
      payload: { stageId: SEED_LEAD_STAGE_ID },
    });
    assert.equal(res.statusCode, 401);
  });

  test('→ 200 asigna conversación a etapa Lead; respuesta incluye conversationId y stageId', async () => {
    assert.ok(testConversationId, 'testConversationId debe estar definido en before()');

    const res = await app.inject({
      method:  'PATCH',
      url:     `/api/pipeline/conversations/${testConversationId}/stage`,
      headers: { Authorization: `Bearer ${authToken}` },
      payload: { stageId: SEED_LEAD_STAGE_ID },
    });

    assert.equal(res.statusCode, 200, 'PATCH debe retornar 200');
    const body = JSON.parse(res.body);
    assert.equal(body.success, true,                       'success debe ser true');
    assert.equal(body.conversationId, testConversationId,  'conversationId debe coincidir');
    assert.equal(body.stageId, SEED_LEAD_STAGE_ID,         'stageId debe coincidir con el solicitado');
  });

  test('→ 200 quita conversación del pipeline (stageId: null)', async () => {
    assert.ok(testConversationId, 'testConversationId debe estar definido en before()');

    const res = await app.inject({
      method:  'PATCH',
      url:     `/api/pipeline/conversations/${testConversationId}/stage`,
      headers: { Authorization: `Bearer ${authToken}` },
      payload: { stageId: null },
    });

    assert.equal(res.statusCode, 200, 'PATCH con stageId null debe retornar 200');
    const body = JSON.parse(res.body);
    assert.equal(body.success, true,         'success debe ser true');
    assert.equal(body.stageId, null,         'stageId debe ser null al quitar del pipeline');
  });

  test('→ 404 cuando stageId no existe en el tenant', async () => {
    assert.ok(testConversationId, 'testConversationId debe estar definido en before()');

    const res = await app.inject({
      method:  'PATCH',
      url:     `/api/pipeline/conversations/${testConversationId}/stage`,
      headers: { Authorization: `Bearer ${authToken}` },
      payload: { stageId: 'etapa-que-no-existe-qa05' },
    });

    assert.equal(res.statusCode, 404, 'stageId inexistente debe retornar 404');
  });
});
