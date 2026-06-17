/**
 * Integration tests — Phase 4: F4-3 PQR colombiano
 * Run: node --test test/phase4_pqr.test.js
 */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { buildApp, extractCookieValue } = require('./helpers/buildApp');
const pqrService = require('../src/services/pqrService');

let app;
let authToken;
let createdTicketId;
let createdRadicado;

before(async () => {
  app = await buildApp();
  const loginRes = await app.inject({
    method: 'POST', url: '/api/auth/login',
    payload: { email: 'testuser@connex.test', password: 'TestPass123!' },
  });
  authToken = extractCookieValue(loginRes.headers['set-cookie'], 'connex_access');
});

after(async () => { await app.close(); });

// ─── Create PQR ───────────────────────────────────────────────────────────────

test('POST /api/pqr → 401 sin JWT', async () => {
  const res = await app.inject({
    method: 'POST', url: '/api/pqr',
    payload: { type: 'queja', subject: 'Test', description: 'Test desc' },
  });
  assert.equal(res.statusCode, 401);
});

test('POST /api/pqr → 400 sin campos obligatorios', async () => {
  const res = await app.inject({
    method: 'POST', url: '/api/pqr',
    headers: { authorization: `Bearer ${authToken}` },
    payload: { type: 'queja', subject: 'Sin descripción' },
  });
  assert.equal(res.statusCode, 400);
});

test('POST /api/pqr → 400 con tipo inválido', async () => {
  const res = await app.inject({
    method: 'POST', url: '/api/pqr',
    headers: { authorization: `Bearer ${authToken}` },
    payload: { type: 'sugerencia', subject: 'Tipo raro', description: 'Descripción' },
  });
  assert.equal(res.statusCode, 400);
});

test('POST /api/pqr → 201 crea ticket de queja', async () => {
  const res = await app.inject({
    method: 'POST', url: '/api/pqr',
    headers: { authorization: `Bearer ${authToken}` },
    payload: {
      type:        'queja',
      subject:     'Servicio deficiente',
      description: 'El agente tardó más de 2 horas en responder',
    },
  });
  assert.equal(res.statusCode, 201);
  const body = JSON.parse(res.body);
  assert.ok(body.ticket,                             'debe retornar ticket');
  assert.ok(body.ticket.id,                          'debe retornar id');
  assert.ok(body.ticket.radicado,                    'debe retornar radicado');
  assert.ok(body.ticket.radicado.startsWith('PQR-'), 'radicado con formato correcto');
  assert.equal(body.ticket.type,   'queja',          'tipo correcto');
  assert.equal(body.ticket.status, 'recibido',       'estado inicial correcto');
  assert.ok(body.ticket.slaDeadline,                 'debe tener SLA deadline');
  createdTicketId = body.ticket.id;
  createdRadicado = body.ticket.radicado;
});

test('POST /api/pqr → 201 crea ticket de petición (SLA 30 días)', async () => {
  const res = await app.inject({
    method: 'POST', url: '/api/pqr',
    headers: { authorization: `Bearer ${authToken}` },
    payload: {
      type:        'peticion',
      subject:     'Solicitud de información',
      description: 'Necesito información sobre mis datos personales',
    },
  });
  assert.equal(res.statusCode, 201);
  const body = JSON.parse(res.body);
  assert.equal(body.ticket.type, 'peticion');
  // SLA de petición debe ser ~30 días hábiles en el futuro
  const slaDate = new Date(body.ticket.slaDeadline);
  const now     = new Date();
  const diffDays = (slaDate - now) / (1000 * 60 * 60 * 24);
  assert.ok(diffDays > 25, 'SLA de petición debe ser mayor a 25 días corridos');
});

test('POST /api/pqr → 201 crea ticket de reclamo (SLA 10 días)', async () => {
  const res = await app.inject({
    method: 'POST', url: '/api/pqr',
    headers: { authorization: `Bearer ${authToken}` },
    payload: {
      type:        'reclamo',
      subject:     'Cobro incorrecto',
      description: 'Me cobraron dos veces el mismo mes',
    },
  });
  assert.equal(res.statusCode, 201);
  const body = JSON.parse(res.body);
  assert.equal(body.ticket.type, 'reclamo');
  const slaDate = new Date(body.ticket.slaDeadline);
  const now     = new Date();
  const diffDays = (slaDate - now) / (1000 * 60 * 60 * 24);
  assert.ok(diffDays < 20, 'SLA de reclamo debe ser menor a 20 días corridos');
});

// ─── List tickets ──────────────────────────────────────────────────────────────

test('GET /api/pqr → 401 sin JWT', async () => {
  const res = await app.inject({ method: 'GET', url: '/api/pqr' });
  assert.equal(res.statusCode, 401);
});

test('GET /api/pqr → 200 lista tickets con total', async () => {
  const res = await app.inject({
    method: 'GET', url: '/api/pqr',
    headers: { authorization: `Bearer ${authToken}` },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.ok(typeof body.total === 'number',   'debe retornar total');
  assert.ok(Array.isArray(body.items),         'debe retornar items');
  assert.ok(body.total >= 3,                   'debe haber al menos 3 tickets creados');
});

test('GET /api/pqr?status=recibido → 200 filtra por estado', async () => {
  const res = await app.inject({
    method: 'GET', url: '/api/pqr?status=recibido',
    headers: { authorization: `Bearer ${authToken}` },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  const allRecibido = body.items.every(t => t.status === 'recibido');
  assert.ok(allRecibido, 'todos los tickets deben estar en estado recibido');
});

// ─── Public radicado lookup ────────────────────────────────────────────────────

test('GET /api/pqr/:radicado → 200 consulta pública sin JWT', async () => {
  assert.ok(createdRadicado, 'requiere radicado creado previamente');
  const res = await app.inject({
    method: 'GET', url: `/api/pqr/${createdRadicado}`,
    // No Authorization header — endpoint is public
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.equal(body.radicado, createdRadicado, 'radicado correcto');
  assert.ok(body.status,                       'debe retornar estado');
});

test('GET /api/pqr/:radicado → 404 con radicado inexistente', async () => {
  const res = await app.inject({
    method: 'GET', url: '/api/pqr/PQR-2099-xxxx-99999',
  });
  assert.equal(res.statusCode, 404);
});

// ─── Update status ─────────────────────────────────────────────────────────────

test('PATCH /api/pqr/:id/status → 401 sin JWT', async () => {
  const res = await app.inject({
    method: 'PATCH', url: `/api/pqr/any-id/status`,
    payload: { status: 'en_proceso' },
  });
  assert.equal(res.statusCode, 401);
});

test('PATCH /api/pqr/:id/status → 400 sin status', async () => {
  assert.ok(createdTicketId, 'requiere ticket creado');
  const res = await app.inject({
    method: 'PATCH', url: `/api/pqr/${createdTicketId}/status`,
    headers: { authorization: `Bearer ${authToken}` },
    payload: {},
  });
  assert.equal(res.statusCode, 400);
});

test('PATCH /api/pqr/:id/status → 400 estado inválido', async () => {
  const res = await app.inject({
    method: 'PATCH', url: `/api/pqr/${createdTicketId}/status`,
    headers: { authorization: `Bearer ${authToken}` },
    payload: { status: 'pendiente' },
  });
  assert.equal(res.statusCode, 400);
});

test('PATCH /api/pqr/:id/status → 200 cambia a en_proceso', async () => {
  assert.ok(createdTicketId, 'requiere ticket creado');
  const res = await app.inject({
    method: 'PATCH', url: `/api/pqr/${createdTicketId}/status`,
    headers: { authorization: `Bearer ${authToken}` },
    payload: { status: 'en_proceso' },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.equal(body.ticket.status, 'en_proceso');
});

test('PATCH /api/pqr/:id/status → 200 cierra ticket con resolución', async () => {
  assert.ok(createdTicketId, 'requiere ticket creado');
  const res = await app.inject({
    method: 'PATCH', url: `/api/pqr/${createdTicketId}/status`,
    headers: { authorization: `Bearer ${authToken}` },
    payload: {
      status:     'resuelto',
      resolution: 'Se contactó al cliente y se resolvió la queja satisfactoriamente',
    },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.equal(body.ticket.status, 'resuelto');
  assert.ok(body.ticket.resolvedAt, 'debe tener resolvedAt');
});

test('PATCH /api/pqr/:id/status → 404 con id inexistente', async () => {
  const res = await app.inject({
    method: 'PATCH', url: '/api/pqr/id-que-no-existe/status',
    headers: { authorization: `Bearer ${authToken}` },
    payload: { status: 'cerrado' },
  });
  assert.equal(res.statusCode, 404);
});

// ─── Notes (pqr_notes) ────────────────────────────────────────────────────────

test('GET /api/pqr/:id/notes → 401 sin JWT', async () => {
  assert.ok(createdTicketId, 'requiere ticket creado');
  const res = await app.inject({
    method: 'GET', url: `/api/pqr/${createdTicketId}/notes`,
  });
  assert.equal(res.statusCode, 401);
});

test('GET /api/pqr/:id/notes → 200 lista notas vacía al inicio', async () => {
  assert.ok(createdTicketId, 'requiere ticket creado');
  const res = await app.inject({
    method: 'GET', url: `/api/pqr/${createdTicketId}/notes`,
    headers: { authorization: `Bearer ${authToken}` },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.ok(Array.isArray(body.notes), 'debe retornar array notes');
});

test('POST /api/pqr/:id/notes → 401 sin JWT', async () => {
  const res = await app.inject({
    method: 'POST', url: `/api/pqr/${createdTicketId}/notes`,
    payload: { content: 'Nota sin auth' },
  });
  assert.equal(res.statusCode, 401);
});

test('POST /api/pqr/:id/notes → 400 sin contenido', async () => {
  assert.ok(createdTicketId, 'requiere ticket creado');
  const res = await app.inject({
    method: 'POST', url: `/api/pqr/${createdTicketId}/notes`,
    headers: { authorization: `Bearer ${authToken}` },
    payload: { content: '' },
  });
  assert.equal(res.statusCode, 400);
});

test('POST /api/pqr/:id/notes → 201 agrega nota interna', async () => {
  assert.ok(createdTicketId, 'requiere ticket creado');
  const res = await app.inject({
    method: 'POST', url: `/api/pqr/${createdTicketId}/notes`,
    headers: { authorization: `Bearer ${authToken}` },
    payload: { content: 'Cliente contactado por teléfono. Espera respuesta.', isInternal: true },
  });
  assert.equal(res.statusCode, 201);
  const body = JSON.parse(res.body);
  assert.ok(body.note?.id,          'debe retornar note.id');
  assert.ok(body.note?.authorName,   'debe retornar note.authorName');
  assert.equal(body.note?.isInternal, true, 'isInternal debe ser true');
  assert.ok(body.note?.content,      'debe retornar note.content');
});

test('GET /api/pqr/:id/notes → 200 retorna nota recién creada', async () => {
  assert.ok(createdTicketId, 'requiere ticket creado');
  const res = await app.inject({
    method: 'GET', url: `/api/pqr/${createdTicketId}/notes`,
    headers: { authorization: `Bearer ${authToken}` },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.ok(body.notes.length >= 1, 'debe haber al menos 1 nota');
  assert.ok(body.notes[0].content,   'la nota debe tener contenido');
});

test('POST /api/pqr/:id/notes → 404 con ticket inexistente', async () => {
  const res = await app.inject({
    method: 'POST', url: '/api/pqr/ticket-que-no-existe/notes',
    headers: { authorization: `Bearer ${authToken}` },
    payload: { content: 'Nota en ticket inexistente' },
  });
  assert.equal(res.statusCode, 404);
});

// ─── Service unit tests (radicado format + SLA calculation) ──────────────────

test('pqrService genera radicado con formato correcto', async () => {
  const ticket = await pqrService.createPqrTicket('default', {
    type: 'peticion', subject: 'Unit test', description: 'SLA test',
  });
  const pattern = /^PQR-\d{4}-[a-z0-9]{4}-\d{5}$/;
  assert.match(ticket.radicado, pattern, 'formato radicado válido');
});
