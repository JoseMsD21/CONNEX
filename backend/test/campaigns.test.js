/**
 * campaigns.test.js — Integration tests for /api/campaigns endpoints and service.
 *
 * QA-03: Cobertura requerida:
 *   1. CRUD completo de campañas vía HTTP (crear, leer, eliminar).
 *   2. addRecipients agrega destinatarios a una campaña (testeado a nivel de servicio).
 *   3. POST /api/campaigns/:id/send devuelve 400 sin destinatarios con teléfono
 *      (GAP-CAMPAIGNS-01), y 200 con { started: true } cuando sí los hay.
 *   4. GET /api/campaigns/:id/stats devuelve la shape correcta con campos esperados.
 *
 * Uses in-memory fallback — no SQL Server required.
 * Run: node --test test/campaigns.test.js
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

// ─── Auth guard ───────────────────────────────────────────────────────────────

describe('campaigns — auth guards', () => {
  test('GET /api/campaigns → 401 sin JWT', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/campaigns' });
    assert.equal(res.statusCode, 401);
  });

  test('POST /api/campaigns → 401 sin JWT', async () => {
    const res = await app.inject({
      method:  'POST',
      url:     '/api/campaigns',
      headers: { 'content-type': 'application/json' },
      payload: { name: 'Test', message: 'Hola' },
    });
    assert.equal(res.statusCode, 401);
  });
});

// ─── CRUD — crear campaña ─────────────────────────────────────────────────────

describe('POST /api/campaigns — crear borrador', () => {
  test('201 con payload válido — devuelve campaña creada', async () => {
    const res = await app.inject({
      method:  'POST',
      url:     '/api/campaigns',
      headers: {
        cookie:         `connex_access=${authCookie}`,
        'content-type': 'application/json',
      },
      payload: { name: 'Promo Julio QA-03', message: 'Hola, tenemos oferta para ti!' },
    });
    assert.equal(res.statusCode, 201, `POST debe devolver 201, recibió ${res.statusCode}: ${res.body}`);
    const body = JSON.parse(res.body);
    assert.ok(body.success, 'success debe ser true');
    assert.ok(body.id, 'debe incluir id de la campaña');
    assert.equal(body.name, 'Promo Julio QA-03', 'name debe coincidir');
    assert.equal(body.status, 'draft', 'status inicial debe ser draft');
    assert.ok(body.createdAt, 'debe incluir createdAt');
  });

  test('400 sin name — campo requerido faltante', async () => {
    const res = await app.inject({
      method:  'POST',
      url:     '/api/campaigns',
      headers: {
        cookie:         `connex_access=${authCookie}`,
        'content-type': 'application/json',
      },
      payload: { message: 'Solo mensaje sin nombre' },
    });
    assert.equal(res.statusCode, 400, 'debe devolver 400 sin name');
  });

  test('400 sin message — campo requerido faltante', async () => {
    const res = await app.inject({
      method:  'POST',
      url:     '/api/campaigns',
      headers: {
        cookie:         `connex_access=${authCookie}`,
        'content-type': 'application/json',
      },
      payload: { name: 'Sin mensaje' },
    });
    assert.equal(res.statusCode, 400, 'debe devolver 400 sin message');
  });

  test('campaña con channel y scheduledAt opcionales', async () => {
    const res = await app.inject({
      method:  'POST',
      url:     '/api/campaigns',
      headers: {
        cookie:         `connex_access=${authCookie}`,
        'content-type': 'application/json',
      },
      payload: {
        name:        'Campaign con opcionales',
        message:     'Mensaje de prueba',
        channel:     'whatsapp',
        scheduledAt: new Date(Date.now() + 3600000).toISOString(),
      },
    });
    assert.equal(res.statusCode, 201, `POST con opcionales debe devolver 201, recibió ${res.statusCode}`);
    const body = JSON.parse(res.body);
    assert.equal(body.channel, 'whatsapp', 'channel debe ser whatsapp');
    assert.ok(body.scheduledAt, 'scheduledAt debe estar presente');
  });
});

// ─── CRUD — listar campañas ───────────────────────────────────────────────────

describe('GET /api/campaigns — listar campañas', () => {
  test('200 con JWT — devuelve array de campañas', async () => {
    const res = await app.inject({
      method:  'GET',
      url:     '/api/campaigns',
      headers: { cookie: `connex_access=${authCookie}` },
    });
    assert.equal(res.statusCode, 200, `GET debe devolver 200, recibió ${res.statusCode}: ${res.body}`);
    const body = JSON.parse(res.body);
    assert.ok(body.success, 'success debe ser true');
    assert.ok(Array.isArray(body.campaigns), 'campaigns debe ser array');
  });

  test('200 — las campañas creadas aparecen en el listado', async () => {
    // Create one to be sure
    await app.inject({
      method:  'POST',
      url:     '/api/campaigns',
      headers: { cookie: `connex_access=${authCookie}`, 'content-type': 'application/json' },
      payload: { name: 'Campaña Listado Test', message: 'Test de listado' },
    });

    const res = await app.inject({
      method:  'GET',
      url:     '/api/campaigns',
      headers: { cookie: `connex_access=${authCookie}` },
    });
    const body = JSON.parse(res.body);
    assert.ok(body.campaigns.length >= 1, 'debe haber al menos una campaña');
  });
});

// ─── CRUD — eliminar campaña ──────────────────────────────────────────────────

describe('DELETE /api/campaigns/:id — eliminar borrador', () => {
  test('200 — elimina campaña en estado draft', async () => {
    // Create a campaign first
    const createRes = await app.inject({
      method:  'POST',
      url:     '/api/campaigns',
      headers: { cookie: `connex_access=${authCookie}`, 'content-type': 'application/json' },
      payload: { name: 'Para eliminar QA-03', message: 'Se va a borrar' },
    });
    const created = JSON.parse(createRes.body);
    const campaignId = created.id;

    const deleteRes = await app.inject({
      method:  'DELETE',
      url:     `/api/campaigns/${campaignId}`,
      headers: { cookie: `connex_access=${authCookie}` },
    });
    assert.equal(deleteRes.statusCode, 200, `DELETE debe devolver 200, recibió ${deleteRes.statusCode}: ${deleteRes.body}`);
    const body = JSON.parse(deleteRes.body);
    assert.ok(body.success, 'success debe ser true');
    assert.equal(body.deleted, true, 'deleted debe ser true');
  });

  test('404 — campaña inexistente', async () => {
    const res = await app.inject({
      method:  'DELETE',
      url:     '/api/campaigns/nonexistent-campaign-id',
      headers: { cookie: `connex_access=${authCookie}` },
    });
    assert.ok(
      res.statusCode === 404 || res.statusCode === 400,
      `debe devolver 4xx para campaña inexistente, recibió ${res.statusCode}`
    );
  });
});

// ─── addRecipients — nivel de servicio ────────────────────────────────────────
// No hay endpoint HTTP para addRecipients — se testa directamente en el service
// igual que se testea chatService en channels.test.js.

describe('campaignService.addRecipients — nivel de servicio', () => {
  const campaignService = require('../src/services/campaignService');
  const TENANT_ID = 'default';

  test('agrega destinatarios a una campaña y devuelve recipientCount', async () => {
    const campaign = await campaignService.createCampaign(TENANT_ID, {
      name:    'Campaña con destinatarios QA-03',
      message: 'Mensaje para N destinatarios',
    });

    const contactIds = ['contact-001', 'contact-002', 'contact-003'];
    const result = await campaignService.addRecipients(TENANT_ID, campaign.id, contactIds);

    assert.ok(result, 'addRecipients debe devolver un objeto');
    assert.equal(typeof result.recipientCount, 'number', 'recipientCount debe ser número');
    assert.equal(result.recipientCount, contactIds.length, `recipientCount debe ser ${contactIds.length}`);
  });

  test('agrega destinatarios a campaña con 0 previos — recipientCount se actualiza', async () => {
    const campaign = await campaignService.createCampaign(TENANT_ID, {
      name:    'Campaña recipients desde cero',
      message: 'Mensaje',
    });

    assert.equal(campaign.recipientCount, 0, 'recipientCount inicial debe ser 0');

    await campaignService.addRecipients(TENANT_ID, campaign.id, ['c-a', 'c-b']);

    // Verify via getCampaignStats that the count is updated
    const stats = await campaignService.getCampaignStats(TENANT_ID, campaign.id);
    assert.ok(stats, 'getCampaignStats debe devolver stats');
    assert.ok(stats.recipientCount >= 2, `recipientCount debe ser >= 2, encontrado: ${stats.recipientCount}`);
  });

  test('addRecipients con lista vacía — retorna recipientCount = 0', async () => {
    const campaign = await campaignService.createCampaign(TENANT_ID, {
      name:    'Campaña sin destinatarios',
      message: 'Mensaje sin nadie',
    });
    const result = await campaignService.addRecipients(TENANT_ID, campaign.id, []);
    assert.equal(result.recipientCount, 0, 'recipientCount debe ser 0 con lista vacía');
  });
});

// ─── POST /api/campaigns/:id/send — disparo async ────────────────────────────

describe('POST /api/campaigns/:id/send — fire-and-forget', () => {
  test('400 — sin destinatarios con teléfono, el envío se rechaza (GAP-CAMPAIGNS-01)', async () => {
    // Create a draft campaign first
    const createRes = await app.inject({
      method:  'POST',
      url:     '/api/campaigns',
      headers: { cookie: `connex_access=${authCookie}`, 'content-type': 'application/json' },
      payload: { name: 'Campaign Send Test QA-03', message: 'Mensaje de send test' },
    });
    assert.equal(createRes.statusCode, 201);
    const campaign = JSON.parse(createRes.body);

    // First configure WhatsApp so whatsapp isConnected = true (in-memory)
    // Without this, sendCampaign throws 'WhatsApp channel is not connected'
    const whatsappService = require('../src/services/whatsappService');
    const origWarn = console.warn;
    console.warn = () => {};
    await whatsappService.persistChannelConfig({
      phoneNumberId:     'test-send-phone-id',
      businessAccountId: 'test-send-biz-id',
      accessToken:       'test-send-access-token',
      verifyToken:       'test-send-verify-token',
      appSecret:         '',
    });
    console.warn = origWarn;

    // GAP-CAMPAIGNS-01: this campaign has zero recipients (never called
    // POST /:id/recipients), so sendCampaign() must reject it instead of
    // silently starting a background job that always ends in 'failed'.
    const sendRes = await app.inject({
      method:  'POST',
      url:     `/api/campaigns/${campaign.id}/send`,
      headers: { cookie: `connex_access=${authCookie}` },
    });

    // Restore empty WhatsApp config
    const origWarn2 = console.warn;
    console.warn = () => {};
    await whatsappService.persistChannelConfig({
      phoneNumberId: '', businessAccountId: '', accessToken: '', verifyToken: '', appSecret: '',
    });
    console.warn = origWarn2;

    assert.equal(sendRes.statusCode, 400, `send sin destinatarios debe devolver 400, recibió ${sendRes.statusCode}: ${sendRes.body}`);
    const body = JSON.parse(sendRes.body);
    assert.equal(body.success, false, 'success debe ser false');
    assert.match(body.error, /destinatarios/i, 'error debe mencionar la falta de destinatarios');
  });

  test('4xx para campaña inexistente', async () => {
    const whatsappService = require('../src/services/whatsappService');
    const origWarn = console.warn;
    console.warn = () => {};
    await whatsappService.persistChannelConfig({
      phoneNumberId:     'test-phone',
      businessAccountId: 'test-biz',
      accessToken:       'test-token',
      verifyToken:       'test-verify',
      appSecret:         '',
    });
    console.warn = origWarn;

    const res = await app.inject({
      method:  'POST',
      url:     '/api/campaigns/nonexistent-id-for-send/send',
      headers: { cookie: `connex_access=${authCookie}` },
    });

    const origWarn2 = console.warn;
    console.warn = () => {};
    await whatsappService.persistChannelConfig({
      phoneNumberId: '', businessAccountId: '', accessToken: '', verifyToken: '', appSecret: '',
    });
    console.warn = origWarn2;

    assert.ok(
      res.statusCode === 404 || res.statusCode === 400,
      `debe devolver 4xx, recibió ${res.statusCode}: ${res.body}`
    );
  });
});

// ─── GET /api/campaigns/:id/stats — shape correcta ───────────────────────────

describe('GET /api/campaigns/:id/stats — shape de respuesta', () => {
  test('200 con los campos esperados', async () => {
    // Create and get stats immediately (draft)
    const createRes = await app.inject({
      method:  'POST',
      url:     '/api/campaigns',
      headers: { cookie: `connex_access=${authCookie}`, 'content-type': 'application/json' },
      payload: { name: 'Campaign Stats QA-03', message: 'Mensaje para stats' },
    });
    const campaign = JSON.parse(createRes.body);

    const statsRes = await app.inject({
      method:  'GET',
      url:     `/api/campaigns/${campaign.id}/stats`,
      headers: { cookie: `connex_access=${authCookie}` },
    });
    assert.equal(statsRes.statusCode, 200, `stats debe devolver 200, recibió ${statsRes.statusCode}: ${statsRes.body}`);
    const body = JSON.parse(statsRes.body);
    assert.ok(body.success, 'success debe ser true');

    // Verify required shape fields — documented in DOC-02 correction
    assert.ok('id'             in body, 'stats debe incluir id');
    assert.ok('name'           in body, 'stats debe incluir name');
    assert.ok('status'         in body, 'stats debe incluir status');
    assert.ok('recipientCount' in body, 'stats debe incluir recipientCount');
    assert.ok('sentCount'      in body, 'stats debe incluir sentCount');
    assert.ok('failedCount'    in body, 'stats debe incluir failedCount');
    assert.ok('createdAt'      in body, 'stats debe incluir createdAt');

    // Type checks
    assert.equal(typeof body.recipientCount, 'number', 'recipientCount debe ser número');
    assert.equal(typeof body.sentCount,      'number', 'sentCount debe ser número');
    assert.equal(typeof body.failedCount,    'number', 'failedCount debe ser número');
  });

  test('404 para campaña inexistente', async () => {
    const res = await app.inject({
      method:  'GET',
      url:     '/api/campaigns/nonexistent-id-stats/stats',
      headers: { cookie: `connex_access=${authCookie}` },
    });
    assert.equal(res.statusCode, 404, `debe devolver 404, recibió ${res.statusCode}`);
  });
});

// ─── sendAllRecipients — fix N+1 de opt-outs (AUDIT-BAJO 2026-07-03) ─────────
// Antes del fix, isOptedOut(tenantId, phone) se llamaba una vez POR destinatario
// (N queries para N destinatarios). Ahora getOptOutPhoneSet(tenantId) precarga
// todos los opt-outs del tenant en UNA sola query antes del loop de batches.
//
// Este test usa un mockPool (mismo patrón que audit_medio_integrity.test.js) que
// cuenta cuántas veces se ejecuta la query SELECT phone FROM campaign_optouts.
// Todos los destinatarios se configuran como opted-out para que el loop nunca
// llegue a sendOneRecipient/sendWhatsAppMessage — así el test no depende de red.

describe('sendAllRecipients — la query de opt-outs se ejecuta 1 sola vez, no N', () => {
  const RECIPIENT_COUNT = 25; // > BATCH_SIZE (10) para cubrir múltiples batches

  const buildOptedOutRecipients = () =>
    Array.from({ length: RECIPIENT_COUNT }, (_, i) => ({
      id:         `recipient-n1-${i}`,
      campaignId: 'campaign-n1-test',
      contactId:  `contact-n1-${i}`,
      phone:      `+57300000${String(i).padStart(4, '0')}`,
      status:     'pending',
    }));

  // Builds a mock pool that answers every query sendAllRecipients can issue
  // (opt-outs, hourly rate count, cancelRequested) and counts opt-out queries.
  const buildMockPoolCountingOptOutQueries = (optedOutPhones) => {
    let optOutQueryCount = 0;
    const pool = {
      request: () => {
        const req = {
          input() { return req; },
          query: async (sql) => {
            if (sql.includes('campaign_optouts')) {
              optOutQueryCount++;
              return { recordset: optedOutPhones.map((phone) => ({ phone })) };
            }
            if (sql.includes('sentAt >')) {
              return { recordset: [{ cnt: 0 }] }; // hourly rate never trips
            }
            if (sql.includes('cancelRequested')) {
              return { recordset: [{ cancelRequested: false }] };
            }
            return { recordset: [] };
          },
        };
        return req;
      },
      getOptOutQueryCount: () => optOutQueryCount,
    };
    return pool;
  };

  test(`${RECIPIENT_COUNT} destinatarios opted-out → 1 sola query de opt-outs (no ${RECIPIENT_COUNT})`, async () => {
    const campaignService = require('../src/services/campaignService');
    const db = require('../src/db/sqlServer');
    const originalIsConfigured = db.isConfigured;
    const originalConnect      = db.connect;

    const recipients = buildOptedOutRecipients();
    const mockPool   = buildMockPoolCountingOptOutQueries(recipients.map((r) => r.phone));

    db.isConfigured = true;
    db.connect      = async () => mockPool;

    try {
      const result = await campaignService.sendAllRecipients(
        recipients, 'Mensaje de prueba N+1', {}, mockPool,
        'campaign-n1-test', 'tenant-n1-test', 1000, null
      );

      assert.equal(result.totalSent, 0, 'ningún destinatario opted-out debe marcarse como enviado');
      assert.equal(result.totalFailed, 0, 'ningún destinatario opted-out debe marcarse como fallido');
      assert.equal(
        mockPool.getOptOutQueryCount(), 1,
        `la query de opt-outs debe ejecutarse 1 vez sin importar ${RECIPIENT_COUNT} destinatarios, se ejecutó ${mockPool.getOptOutQueryCount()} veces`
      );
    } finally {
      db.isConfigured = originalIsConfigured;
      db.connect      = originalConnect;
    }
  });

  test('getOptOutPhoneSet en memoria devuelve un Set con los teléfonos del tenant', async () => {
    const campaignService = require('../src/services/campaignService');
    const db = require('../src/db/sqlServer');
    const originalIsConfigured = db.isConfigured;
    db.isConfigured = false;

    const tenantId = 'tenant-optoutset-memory-test';
    await campaignService.addOptOut(tenantId, '+573001111111', 'test');
    await campaignService.addOptOut(tenantId, '+573002222222', 'test');

    const optOutSet = await campaignService.getOptOutPhoneSet(tenantId);

    db.isConfigured = originalIsConfigured;

    assert.ok(optOutSet instanceof Set, 'debe devolver un Set');
    assert.ok(optOutSet.has('+573001111111'), 'debe incluir el primer teléfono opted-out');
    assert.ok(optOutSet.has('+573002222222'), 'debe incluir el segundo teléfono opted-out');
    assert.equal(optOutSet.has('+573009999999'), false, 'no debe incluir un teléfono que no hizo opt-out');
  });
});
