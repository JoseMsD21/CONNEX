/**
 * campaign_message_length.test.js — WhatsApp 1024-character limit on campaigns.message (SEC-NEW-03).
 *
 * campaignService.createCampaign() now validates message.length against
 * WHATSAPP_MAX_MESSAGE_LENGTH (1024 — WhatsApp Business API's hard limit for free-form
 * text) BEFORE persisting the campaign (DB or in-memory). campaignController.createCampaign
 * maps that validation error to HTTP 400.
 *
 * Covers:
 *   1. HTTP: POST /api/campaigns with message > 1024 chars → 400, and no campaign is
 *      created (verified via GET /api/campaigns — the oversized campaign never appears).
 *   2. HTTP: message of exactly 1024 chars (boundary) → 201.
 *   3. Service: campaignService.createCampaign throws for an over-limit message, and
 *      campaignService.addRecipients is never reached because the campaign object that
 *      would carry a campaignId is never created.
 *
 * Uses in-memory fallback — no SQL Server required.
 * Run: node --test test/campaign_message_length.test.js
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
const campaignService = require('../src/services/campaignService');

const { WHATSAPP_MAX_MESSAGE_LENGTH } = campaignService;
const TENANT_ID = 'default';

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

// ─── HTTP — POST /api/campaigns ──────────────────────────────────────────────

describe('POST /api/campaigns — límite de 1024 caracteres de WhatsApp', () => {
  test('400 con mensaje de 1025 caracteres — no crea la campaña', async () => {
    const oversizedMessage = 'a'.repeat(WHATSAPP_MAX_MESSAGE_LENGTH + 1);
    const campaignName = 'Campaña mensaje excedido QA-SEC-NEW-03';

    const res = await app.inject({
      method:  'POST',
      url:     '/api/campaigns',
      headers: {
        cookie:         `connex_access=${authCookie}`,
        'content-type': 'application/json',
      },
      payload: { name: campaignName, message: oversizedMessage },
    });

    assert.equal(res.statusCode, 400, `debe devolver 400, recibió ${res.statusCode}: ${res.body}`);
    const body = JSON.parse(res.body);
    assert.equal(body.success, false, 'success debe ser false');
    assert.match(body.message || body.error, /1024/, 'el mensaje de error debe mencionar el límite de 1024');

    // Explicitly verify no campaign (and therefore no possible recipient) was created.
    const listRes = await app.inject({
      method:  'GET',
      url:     '/api/campaigns',
      headers: { cookie: `connex_access=${authCookie}` },
    });
    const { campaigns } = JSON.parse(listRes.body);
    const found = campaigns.find((c) => c.name === campaignName);
    assert.equal(found, undefined, 'la campaña con mensaje excedido NO debe existir en el listado');
  });

  test('201 con mensaje de exactamente 1024 caracteres (límite válido)', async () => {
    const boundaryMessage = 'b'.repeat(WHATSAPP_MAX_MESSAGE_LENGTH);

    const res = await app.inject({
      method:  'POST',
      url:     '/api/campaigns',
      headers: {
        cookie:         `connex_access=${authCookie}`,
        'content-type': 'application/json',
      },
      payload: { name: 'Campaña límite exacto QA-SEC-NEW-03', message: boundaryMessage },
    });

    assert.equal(res.statusCode, 201, `debe devolver 201 en el límite exacto, recibió ${res.statusCode}: ${res.body}`);
    const body = JSON.parse(res.body);
    assert.equal(body.message.length, WHATSAPP_MAX_MESSAGE_LENGTH);
  });
});

// ─── Service — campaignService.createCampaign ────────────────────────────────

describe('campaignService.createCampaign — validación a nivel de servicio', () => {
  test('lanza error para mensaje > 1024 caracteres y no persiste la campaña', async () => {
    const oversizedMessage = 'x'.repeat(WHATSAPP_MAX_MESSAGE_LENGTH + 100);

    await assert.rejects(
      () => campaignService.createCampaign(TENANT_ID, {
        name: 'Campaña servicio excedida QA-SEC-NEW-03',
        message: oversizedMessage,
      }),
      /1024/,
      'debe lanzar un error mencionando el límite de 1024',
    );

    const campaigns = await campaignService.listCampaigns(TENANT_ID);
    const found = campaigns.find((c) => c.name === 'Campaña servicio excedida QA-SEC-NEW-03');
    assert.equal(found, undefined, 'no debe existir ninguna campaña con ese nombre tras el rechazo');
  });

  test('acepta mensaje de 1024 caracteres exactos a nivel de servicio', async () => {
    const boundaryMessage = 'y'.repeat(WHATSAPP_MAX_MESSAGE_LENGTH);
    const campaign = await campaignService.createCampaign(TENANT_ID, {
      name: 'Campaña servicio límite exacto QA-SEC-NEW-03',
      message: boundaryMessage,
    });
    assert.equal(campaign.message.length, WHATSAPP_MAX_MESSAGE_LENGTH);
  });
});
