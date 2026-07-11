/**
 * campaignRecipients.test.js — Integration tests for POST /api/campaigns/:id/recipients.
 *
 * Closes the gap identified by product-owner--architect-superior--connex: campaignService's
 * addRecipients() existed but had no HTTP endpoint invoking it, so a campaign could be
 * created and sent with zero recipients and no visible error.
 *
 * Coverage:
 *   1. Happy path — contact with a resolvable WhatsApp phone is added as a recipient.
 *   2. 400 — contactId that is not a valid UUID.
 *   3. 404 — campaign does not exist.
 *   4. 409 — campaign is not in 'draft' status.
 *   5. Contact without any connected WhatsApp channel is skipped, not failed.
 *
 * Uses in-memory fallback — no SQL Server required.
 * Run: node --test test/campaignRecipients.test.js
 */

'use strict';

const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const {
  buildAppPhase6,
  TEST_USER_EMAIL,
  TEST_USER_PASSWORD,
  extractCookieValue,
} = require('./helpers/buildAppPhase6');

const contactsService  = require('../src/services/contactsService');
const whatsappService  = require('../src/services/whatsappService');

const TENANT_ID = 'default';

// ─── Shared state ─────────────────────────────────────────────────────────────

let app;
let authCookie;

before(async () => {
  app = await buildAppPhase6();

  const loginRes = await app.inject({
    method:  'POST',
    url:     '/api/auth/login',
    payload: { email: TEST_USER_EMAIL, password: TEST_USER_PASSWORD },
  });
  authCookie = extractCookieValue(loginRes.headers['set-cookie'], 'connex_access');
  assert.ok(authCookie, 'before(): login debe setear cookie connex_access');
});

after(async () => { await app.close(); });

// ─── Helpers ───────────────────────────────────────────────────────────────────

const createDraftCampaign = async (name) => {
  const res = await app.inject({
    method:  'POST',
    url:     '/api/campaigns',
    headers: { cookie: `connex_access=${authCookie}`, 'content-type': 'application/json' },
    payload: { name, message: 'Mensaje de prueba para recipients' },
  });
  assert.equal(res.statusCode, 201, `debe crear la campaña draft, recibió ${res.statusCode}: ${res.body}`);
  return JSON.parse(res.body);
};

const postRecipients = (campaignId, contactIds) => app.inject({
  method:  'POST',
  url:     `/api/campaigns/${campaignId}/recipients`,
  headers: { cookie: `connex_access=${authCookie}`, 'content-type': 'application/json' },
  payload: { contactIds },
});

// ─── Happy path ────────────────────────────────────────────────────────────────

describe('POST /api/campaigns/:id/recipients — happy path', () => {
  test('201 — contacto con whatsappPhone resuelto se agrega como destinatario', async () => {
    const campaign = await createDraftCampaign('Campaña Recipients Happy Path');
    const contact  = await contactsService.createContact({
      name: 'Contacto Con WhatsApp',
      whatsappPhone: '+573001112233',
      tenantId: TENANT_ID,
    });

    const res = await postRecipients(campaign.id, [contact.id]);
    assert.equal(res.statusCode, 201, `debe devolver 201, recibió ${res.statusCode}: ${res.body}`);

    const body = JSON.parse(res.body);
    assert.ok(body.success, 'success debe ser true');
    assert.equal(body.recipientCount, 1, 'recipientCount acumulado debe ser 1');
    assert.equal(body.added, 1, 'added debe ser 1');
    assert.equal(body.skippedNoWhatsAppChannel, 0, 'skippedNoWhatsAppChannel debe ser 0');
  });

  test('recipientCount se acumula correctamente en llamadas sucesivas', async () => {
    const campaign = await createDraftCampaign('Campaña Recipients Acumulado');
    const contactA = await contactsService.createContact({
      name: 'Contacto A', whatsappPhone: '+573001110001', tenantId: TENANT_ID,
    });
    const contactB = await contactsService.createContact({
      name: 'Contacto B', whatsappPhone: '+573001110002', tenantId: TENANT_ID,
    });

    const firstRes = await postRecipients(campaign.id, [contactA.id]);
    assert.equal(JSON.parse(firstRes.body).recipientCount, 1, 'tras la 1ra llamada recipientCount debe ser 1');

    const secondRes = await postRecipients(campaign.id, [contactB.id]);
    const secondBody = JSON.parse(secondRes.body);
    assert.equal(secondBody.added, 1, 'la 2da llamada agrega 1 destinatario nuevo');
    assert.equal(
      secondBody.recipientCount, 2,
      `recipientCount debe acumularse a 2 tras 2 llamadas, encontrado: ${secondBody.recipientCount}`
    );
  });
});

// ─── 400 — contactId inválido ──────────────────────────────────────────────────

describe('POST /api/campaigns/:id/recipients — 400 contactId inválido', () => {
  test('400 — contactIds con un elemento que no es UUID', async () => {
    const campaign = await createDraftCampaign('Campaña Recipients UUID Inválido');

    const res = await postRecipients(campaign.id, ['no-es-un-uuid']);
    assert.equal(res.statusCode, 400, `debe devolver 400, recibió ${res.statusCode}: ${res.body}`);

    const body = JSON.parse(res.body);
    assert.equal(body.success, false, 'success debe ser false');
  });

  test('400 — contactIds vacío', async () => {
    const campaign = await createDraftCampaign('Campaña Recipients Array Vacío');
    const res = await postRecipients(campaign.id, []);
    assert.equal(res.statusCode, 400, `debe devolver 400 con array vacío, recibió ${res.statusCode}`);
  });

  test('400 — contactIds ausente en el body', async () => {
    const campaign = await createDraftCampaign('Campaña Recipients Sin Body');
    const res = await app.inject({
      method:  'POST',
      url:     `/api/campaigns/${campaign.id}/recipients`,
      headers: { cookie: `connex_access=${authCookie}`, 'content-type': 'application/json' },
      payload: {},
    });
    assert.equal(res.statusCode, 400, `debe devolver 400 sin contactIds, recibió ${res.statusCode}`);
  });
});

// ─── 404 — campaña no encontrada ───────────────────────────────────────────────

describe('POST /api/campaigns/:id/recipients — 404 campaña inexistente', () => {
  test('404 para un campaignId que no existe', async () => {
    const contact = await contactsService.createContact({
      name: 'Contacto Huérfano', whatsappPhone: '+573009998877', tenantId: TENANT_ID,
    });

    const res = await postRecipients('campaign-inexistente-id', [contact.id]);
    assert.equal(res.statusCode, 404, `debe devolver 404, recibió ${res.statusCode}: ${res.body}`);
  });
});

// ─── 409 — campaña no está en draft ────────────────────────────────────────────

describe('POST /api/campaigns/:id/recipients — 409 campaña no-draft', () => {
  test('409 — campaña que ya fue enviada (status != draft)', async () => {
    const campaign = await createDraftCampaign('Campaña Recipients No-Draft');

    // Configure WhatsApp so sendCampaign transitions the campaign out of 'draft'
    // synchronously (markCampaignAsSending runs before the fire-and-forget job).
    const origWarn = console.warn;
    console.warn = () => {};
    await whatsappService.persistChannelConfig({
      phoneNumberId:     'test-recipients-phone-id',
      businessAccountId: 'test-recipients-biz-id',
      accessToken:       'test-recipients-access-token',
      verifyToken:       'test-recipients-verify-token',
      appSecret:         '',
    });

    // GAP-CAMPAIGNS-01: sendCampaign() now rejects a send with zero phone
    // recipients, so at least one resolvable recipient must exist before
    // send is called here — otherwise the campaign never leaves 'draft' and
    // this 409 assertion (which depends on it) would fail for the wrong reason.
    const earlyContact = await contactsService.createContact({
      name: 'Contacto Temprano', whatsappPhone: '+573001112233', tenantId: TENANT_ID,
    });
    await postRecipients(campaign.id, [earlyContact.id]);

    const sendRes = await app.inject({
      method:  'POST',
      url:     `/api/campaigns/${campaign.id}/send`,
      headers: { cookie: `connex_access=${authCookie}` },
    });
    assert.equal(sendRes.statusCode, 200, `send debe devolver 200, recibió ${sendRes.statusCode}: ${sendRes.body}`);

    const contact = await contactsService.createContact({
      name: 'Contacto Tardío', whatsappPhone: '+573005554433', tenantId: TENANT_ID,
    });
    const res = await postRecipients(campaign.id, [contact.id]);

    // Restore empty WhatsApp config so other tests are unaffected.
    await whatsappService.persistChannelConfig({
      phoneNumberId: '', businessAccountId: '', accessToken: '', verifyToken: '', appSecret: '',
    });
    console.warn = origWarn;

    assert.equal(res.statusCode, 409, `debe devolver 409 para campaña no-draft, recibió ${res.statusCode}: ${res.body}`);
  });
});

// ─── Contacto sin canal WhatsApp — se excluye, no falla la llamada ────────────

describe('POST /api/campaigns/:id/recipients — contacto sin WhatsApp conectado', () => {
  test('201 con skippedNoWhatsAppChannel — contacto sin whatsappPhone ni canal', async () => {
    const campaign = await createDraftCampaign('Campaña Recipients Sin WhatsApp');
    const contactSinWhatsApp = await contactsService.createContact({
      name: 'Contacto Sin WhatsApp', tenantId: TENANT_ID,
    });

    const res = await postRecipients(campaign.id, [contactSinWhatsApp.id]);
    assert.equal(res.statusCode, 201, `debe devolver 201 (no falla la llamada), recibió ${res.statusCode}: ${res.body}`);

    const body = JSON.parse(res.body);
    assert.equal(body.added, 0, 'added debe ser 0 — el contacto no tiene WhatsApp conectado');
    assert.equal(body.skippedNoWhatsAppChannel, 1, 'skippedNoWhatsAppChannel debe ser 1');
    assert.equal(body.recipientCount, 0, 'recipientCount acumulado debe seguir en 0');
  });

  test('201 mixto — un contacto con WhatsApp y otro sin él en la misma llamada', async () => {
    const campaign = await createDraftCampaign('Campaña Recipients Mixta');
    const contactConWhatsApp = await contactsService.createContact({
      name: 'Con WhatsApp', whatsappPhone: '+573006667788', tenantId: TENANT_ID,
    });
    const contactSinWhatsApp = await contactsService.createContact({
      name: 'Sin WhatsApp', tenantId: TENANT_ID,
    });

    const res = await postRecipients(campaign.id, [contactConWhatsApp.id, contactSinWhatsApp.id]);
    assert.equal(res.statusCode, 201, `debe devolver 201, recibió ${res.statusCode}: ${res.body}`);

    const body = JSON.parse(res.body);
    assert.equal(body.added, 1, 'added debe ser 1 — solo el contacto con WhatsApp');
    assert.equal(body.skippedNoWhatsAppChannel, 1, 'skippedNoWhatsAppChannel debe ser 1');
    assert.equal(body.recipientCount, 1, 'recipientCount acumulado debe ser 1');
  });
});

// ─── Auth guard ─────────────────────────────────────────────────────────────────

describe('POST /api/campaigns/:id/recipients — auth guard', () => {
  test('401 sin JWT', async () => {
    const res = await app.inject({
      method:  'POST',
      url:     '/api/campaigns/any-id/recipients',
      headers: { 'content-type': 'application/json' },
      payload: { contactIds: ['9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d'] },
    });
    assert.equal(res.statusCode, 401);
  });
});
