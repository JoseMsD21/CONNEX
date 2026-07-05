/**
 * Integration tests — AUDIT-ALTO-03 (contactsService.deleteContact soft-delete)
 * Run: node --test test/contacts_soft_delete.test.js
 *
 * contactsService.deleteContact used to be a hard DELETE. In production that
 * either violated FK_ContactChannels_Contacts / FK_ContactPipeline_Contacts when
 * a contact had linked channels or pipeline rows (silently falling back to
 * in-memory and misreporting success), or — when it had none — left
 * conversations.primaryContactId pointing at a contact that no longer existed
 * (no FK constraint on that column). It now soft-deletes via contacts.deletedAt.
 *
 * These tests verify: (1) deleting a contact WITH linked channels/pipeline data
 * does not fail and does not touch those relations, and (2) deleting a contact
 * WITHOUT any relations still behaves exactly like before from the caller's
 * point of view (200, then 404 on subsequent GET).
 *
 * All tests use in-memory fallback (db.isConfigured = false). No SQL Server required.
 */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { buildApp, extractCookieValue } = require('./helpers/buildApp');

let app;
let authToken;

before(async () => {
  app = await buildApp();
  const loginRes = await app.inject({
    method:  'POST',
    url:     '/api/auth/login',
    payload: { email: 'testuser@connex.test', password: 'TestPass123!' },
  });
  authToken = extractCookieValue(loginRes.headers['set-cookie'], 'connex_access');
  assert.ok(authToken, 'before(): login debe setear la cookie connex_access');
});

after(async () => { await app.close(); });

const authHeaders = () => ({ authorization: `Bearer ${authToken}` });

async function createContact(name) {
  const res = await app.inject({
    method:  'POST',
    url:     '/api/contacts',
    headers: authHeaders(),
    payload: { name },
  });
  assert.equal(res.statusCode, 201);
  return JSON.parse(res.body).contact.id;
}

test('DELETE /api/contacts/:id → contacto CON canal y pipeline vinculados: no falla, no deja huérfanos', async () => {
  const contactId = await createContact('Contacto Con Relaciones');

  // Link a WhatsApp channel identity to the contact.
  const channelRes = await app.inject({
    method:  'POST',
    url:     `/api/contacts/${contactId}/channels`,
    headers: authHeaders(),
    payload: { channel: 'whatsapp', channelUserId: '+57 300 000 0000', channelUserName: 'Canal Test' },
  });
  assert.equal(channelRes.statusCode, 201, 'debe poder vincular un canal al contacto');

  // Move the contact into a pipeline stage (contact_pipeline row).
  const stagesRes = await app.inject({ method: 'GET', url: '/api/pipeline/stages', headers: authHeaders() });
  assert.equal(stagesRes.statusCode, 200);
  const [stage] = JSON.parse(stagesRes.body).stages;
  assert.ok(stage?.id, 'debe existir al menos una etapa de pipeline por defecto');

  const moveRes = await app.inject({
    method:  'POST',
    url:     `/api/pipeline/contacts/${contactId}/move`,
    headers: authHeaders(),
    payload: { stageId: stage.id, notes: 'Test AUDIT-ALTO-03' },
  });
  assert.equal(moveRes.statusCode, 200, 'debe poder mover el contacto a una etapa del pipeline');

  // Delete the contact — must succeed despite the linked channel/pipeline rows.
  const deleteRes = await app.inject({
    method:  'DELETE',
    url:     `/api/contacts/${contactId}`,
    headers: authHeaders(),
  });
  assert.equal(deleteRes.statusCode, 200, 'DELETE no debe fallar por las relaciones vinculadas');

  // The contact must disappear from reads (soft-deleted, same observable contract as hard-delete).
  const getRes = await app.inject({
    method:  'GET',
    url:     `/api/contacts/${contactId}`,
    headers: authHeaders(),
  });
  assert.equal(getRes.statusCode, 404, 'GET tras DELETE debe retornar 404 aunque el contacto siga existiendo (soft-delete)');

  // The linked channel must NOT have been wiped out — soft-delete never touches contact_channels.
  const channelsAfter = await app.inject({
    method:  'GET',
    url:     `/api/contacts/${contactId}/channels`,
    headers: authHeaders(),
  });
  assert.equal(channelsAfter.statusCode, 200, 'la ruta de canales no debe romperse tras el soft-delete');
  const { channels } = JSON.parse(channelsAfter.body);
  assert.ok(channels.some(c => c.channelUserId === '+57 300 000 0000'), 'el canal vinculado no debe perderse (no huérfano, no borrado)');

  // The pipeline entry must NOT have been wiped out — soft-delete never touches contact_pipeline.
  const boardRes = await app.inject({ method: 'GET', url: '/api/pipeline/board', headers: authHeaders() });
  assert.equal(boardRes.statusCode, 200);
  const { stages } = JSON.parse(boardRes.body);
  const stillInStage = stages.some(s => s.contacts.some(c => c.contactId === contactId));
  assert.ok(stillInStage, 'la entrada de contact_pipeline no debe perderse tras el soft-delete');
});

test('DELETE /api/contacts/:id → contacto SIN relaciones funciona igual que antes (200 luego 404)', async () => {
  const contactId = await createContact('Contacto Sin Relaciones');

  const deleteRes = await app.inject({
    method:  'DELETE',
    url:     `/api/contacts/${contactId}`,
    headers: authHeaders(),
  });
  assert.equal(deleteRes.statusCode, 200);

  const getRes = await app.inject({
    method:  'GET',
    url:     `/api/contacts/${contactId}`,
    headers: authHeaders(),
  });
  assert.equal(getRes.statusCode, 404);
});

test('DELETE /api/contacts/:id → eliminar un contacto ya eliminado retorna 404 (idempotente)', async () => {
  const contactId = await createContact('Contacto Doble Delete');

  const firstDelete = await app.inject({
    method:  'DELETE',
    url:     `/api/contacts/${contactId}`,
    headers: authHeaders(),
  });
  assert.equal(firstDelete.statusCode, 200);

  const secondDelete = await app.inject({
    method:  'DELETE',
    url:     `/api/contacts/${contactId}`,
    headers: authHeaders(),
  });
  assert.equal(secondDelete.statusCode, 404, 'un contacto ya soft-eliminado no debe poder eliminarse de nuevo');
});
