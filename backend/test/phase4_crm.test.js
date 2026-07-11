/**
 * Integration tests — Phase 4: F4-2 CRM Contacts 360°
 * Run: node --test test/phase4_crm.test.js
 */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { buildApp, extractCookieValue } = require('./helpers/buildApp');
const crmService = require('../src/services/crmContactsService');
const contactsService = require('../src/services/contactsService');

let app;
let authToken;
let createdContactId;
let addedChannelRecordId;

before(async () => {
  app = await buildApp();
  const loginRes = await app.inject({
    method: 'POST', url: '/api/auth/login',
    payload: { email: 'testuser@connex.test', password: 'TestPass123!' },
  });
  authToken = extractCookieValue(loginRes.headers['set-cookie'], 'connex_access');

  // Create a contact to use across tests
  const contactRes = await app.inject({
    method: 'POST', url: '/api/contacts',
    headers: { authorization: `Bearer ${authToken}` },
    payload: { name: 'Pedro CRM', email: 'pedro@crm.test', phone: '+57 300 000 0001' },
  });
  createdContactId = JSON.parse(contactRes.body).contact?.id;
});

after(async () => { await app.close(); });

// ─── Channel identity ────────────────────────────────────────────────────────

test('GET /api/contacts/:id/channels → 401 sin JWT', async () => {
  const res = await app.inject({
    method: 'GET', url: `/api/contacts/any-id/channels`,
  });
  assert.equal(res.statusCode, 401);
});

test('GET /api/contacts/:id/channels → 200 lista canales (inicialmente vacío)', async () => {
  assert.ok(createdContactId, 'requiere contacto creado');
  const res = await app.inject({
    method: 'GET', url: `/api/contacts/${createdContactId}/channels`,
    headers: { authorization: `Bearer ${authToken}` },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.ok(Array.isArray(body.channels), 'debe retornar array en body.channels');
});

test('POST /api/contacts/:id/channels → 400 sin channel o channelUserId', async () => {
  const res = await app.inject({
    method: 'POST', url: `/api/contacts/${createdContactId}/channels`,
    headers: { authorization: `Bearer ${authToken}` },
    payload: { channel: 'whatsapp' },
  });
  assert.equal(res.statusCode, 400);
});

test('POST /api/contacts/:id/channels → 201 vincula canal whatsapp al contacto', async () => {
  assert.ok(createdContactId, 'requiere contacto');
  const res = await app.inject({
    method: 'POST', url: `/api/contacts/${createdContactId}/channels`,
    headers: { authorization: `Bearer ${authToken}` },
    payload: {
      channel: 'whatsapp',
      channelUserId: '+573001234567',
      channelUserName: 'Pedro WhatsApp',
    },
  });
  assert.equal(res.statusCode, 201);
  const body = JSON.parse(res.body);
  assert.ok(body.id,                          'debe retornar id del registro canal');
  assert.equal(body.channel,     'whatsapp',  'canal correcto');
  assert.equal(body.contactId, createdContactId, 'contactId correcto');
  addedChannelRecordId = body.id;
});

test('DELETE /api/contacts/:id/channels/:channelId → 200 desvincula canal', async () => {
  assert.ok(addedChannelRecordId, 'requiere canal vinculado previamente');
  const res = await app.inject({
    method: 'DELETE',
    url: `/api/contacts/${createdContactId}/channels/${addedChannelRecordId}`,
    headers: { authorization: `Bearer ${authToken}` },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.equal(body.removed, true);
});

// ─── Contact conversations 360° ──────────────────────────────────────────────

test('GET /api/contacts/:id/conversations → 200 retorna array vacío sin conversaciones', async () => {
  assert.ok(createdContactId, 'requiere contacto');
  const res = await app.inject({
    method: 'GET', url: `/api/contacts/${createdContactId}/conversations`,
    headers: { authorization: `Bearer ${authToken}` },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.ok(Array.isArray(body.conversations), 'debe retornar array en body.conversations');
});

test('GET /api/contacts/:id/stats → 200 retorna métricas del contacto', async () => {
  assert.ok(createdContactId, 'requiere contacto');
  const res = await app.inject({
    method: 'GET', url: `/api/contacts/${createdContactId}/stats`,
    headers: { authorization: `Bearer ${authToken}` },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.ok(typeof body.totalConversations === 'number', 'totalConversations numérico');
  assert.ok(typeof body.openConversations   === 'number', 'openConversations numérico');
  assert.ok(body.channelBreakdown,                       'channelBreakdown presente');
});

// ─── Custom field definitions ────────────────────────────────────────────────

test('GET /api/tenants/:id/contact-fields → 200 lista campos custom (vacío)', async () => {
  const res = await app.inject({
    method: 'GET', url: '/api/tenants/default/contact-fields',
    headers: { authorization: `Bearer ${authToken}` },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.ok(Array.isArray(body.fieldDefinitions), 'debe retornar array en body.fieldDefinitions');
});

test('POST /api/tenants/:id/contact-fields → 400 sin fieldKey o label', async () => {
  const res = await app.inject({
    method: 'POST', url: '/api/tenants/default/contact-fields',
    headers: { authorization: `Bearer ${authToken}` },
    payload: { fieldType: 'text' },
  });
  assert.equal(res.statusCode, 400);
});

test('POST /api/tenants/:id/contact-fields → 201 crea definición de campo custom', async () => {
  const res = await app.inject({
    method: 'POST', url: '/api/tenants/default/contact-fields',
    headers: { authorization: `Bearer ${authToken}` },
    payload: {
      fieldKey:  'presupuesto',
      label:     'Presupuesto disponible',
      fieldType: 'number',
      isRequired: false,
    },
  });
  assert.equal(res.statusCode, 201);
  const body = JSON.parse(res.body);
  assert.equal(body.fieldKey, 'presupuesto');
  assert.equal(body.fieldType, 'number');
});

// ─── findOrCreateContactByChannel service (unit-level) ──────────────────────

test('findOrCreateContactByChannel → crea contacto nuevo en memoria', async () => {
  const contact = await crmService.findOrCreateContactByChannel(
    'default', 'telegram', 'tg-123456', 'Test User TG',
  );
  assert.ok(contact,                                  'retorna contacto');
  assert.equal(contact.sourceChannel, 'telegram',      'sourceChannel correcto');
  // AUDIT-ARCH-01: channel/channelUserId son columnas legacy retiradas
  // (DB-BALA-01) — el contacto nunca debe volver a traerlas, ni en modo DB
  // ni en el fallback de memoria.
  assert.equal(contact.channel, undefined,             'no debe traer el campo legacy channel');
  assert.equal(contact.channelUserId, undefined,       'no debe traer el campo legacy channelUserId');
});

test('findOrCreateContactByChannel → segunda llamada con misma identidad retorna el mismo contacto (memoria)', async () => {
  const first = await crmService.findOrCreateContactByChannel(
    'default', 'telegram', 'tg-999999', 'Usuario Repetido',
  );
  const second = await crmService.findOrCreateContactByChannel(
    'default', 'telegram', 'tg-999999', 'Usuario Repetido',
  );
  assert.ok(second,                        'no debe retornar null en la rama existing (BUG-FALLBACK-CONTACTS-01)');
  assert.equal(second.id, first.id,        'debe ser el mismo contacto, no uno nuevo');
  assert.equal(second.sourceChannel, 'telegram');
  // Forma canónica completa — visible para contactsService, no solo un id suelto.
  assert.equal(second.status, 'lead');
  assert.equal(second.email, null);
  assert.equal(second.deletedAt, null);
});

test('findOrCreateContactByChannel → contacto creado por canal es visible en contactsService.getContactById', async () => {
  const contact = await crmService.findOrCreateContactByChannel(
    'default', 'telegram', 'tg-888888', 'Usuario Visible',
  );
  const found = await contactsService.getContactById(contact.id, 'default');
  assert.ok(found, 'el contacto creado por canal debe existir en el store de contactsService.js');
  assert.equal(found.name, 'Usuario Visible');
});
