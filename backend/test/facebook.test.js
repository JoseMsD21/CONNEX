/**
 * facebook.test.js — Integration tests for /api/facebook endpoints.
 *
 * QA-02: Cobertura requerida:
 *   1. GET /api/facebook/config excluye pageAccessToken, appSecret, verifyToken.
 *   2. PUT /api/facebook/config guarda la configuración y devuelve config segura.
 *   3. POST /api/facebook/webhook — HMAC-SHA256: firma válida pasa, inválida es rechazada.
 *
 * Uses in-memory fallback — no SQL Server required.
 * Run: node --test test/facebook.test.js
 */

'use strict';

const crypto = require('crypto');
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

// ─── GET /api/facebook/config ─────────────────────────────────────────────────

describe('GET /api/facebook/config — exclusión de campos sensibles', () => {
  test('401 sin JWT', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/facebook/config' });
    assert.equal(res.statusCode, 401);
  });

  test('200 con JWT — pageAccessToken ausente en la respuesta', async () => {
    const res = await app.inject({
      method:  'GET',
      url:     '/api/facebook/config',
      headers: { cookie: `connex_access=${authCookie}` },
    });
    assert.equal(res.statusCode, 200, `GET config debe devolver 200, recibió ${res.statusCode}: ${res.body}`);
    const body = JSON.parse(res.body);
    assert.ok(body.success, 'success debe ser true');
    assert.ok(body.config, 'debe incluir objeto config');
    assert.equal(body.config.pageAccessToken, undefined, 'pageAccessToken NO debe estar en la respuesta');
  });

  test('200 con JWT — appSecret ausente en la respuesta', async () => {
    const res = await app.inject({
      method:  'GET',
      url:     '/api/facebook/config',
      headers: { cookie: `connex_access=${authCookie}` },
    });
    const body = JSON.parse(res.body);
    assert.equal(body.config.appSecret, undefined, 'appSecret NO debe estar en la respuesta');
  });

  test('200 con JWT — verifyToken ausente en la respuesta', async () => {
    const res = await app.inject({
      method:  'GET',
      url:     '/api/facebook/config',
      headers: { cookie: `connex_access=${authCookie}` },
    });
    const body = JSON.parse(res.body);
    assert.equal(body.config.verifyToken, undefined, 'verifyToken NO debe estar en la respuesta');
  });

  test('200 con JWT — isConnected y pageId presentes en la respuesta', async () => {
    const res = await app.inject({
      method:  'GET',
      url:     '/api/facebook/config',
      headers: { cookie: `connex_access=${authCookie}` },
    });
    const body = JSON.parse(res.body);
    assert.equal(typeof body.config.isConnected, 'boolean', 'isConnected debe ser boolean');
    // pageId can be empty string (no config yet) — just must be present
    assert.ok('pageId' in body.config, 'pageId debe estar en la respuesta (puede ser vacío)');
  });
});

// ─── PUT /api/facebook/config ─────────────────────────────────────────────────

describe('PUT /api/facebook/config — guardar configuración', () => {
  const VALID_CONFIG = {
    pageId:          'test-page-id-12345',
    pageAccessToken: 'EAATestToken0000000000000000000000',
    appSecret:       'test-app-secret-abc123',
    verifyToken:     'test-verify-token-xyz',
  };

  test('401 sin JWT', async () => {
    const res = await app.inject({
      method:  'PUT',
      url:     '/api/facebook/config',
      headers: { 'content-type': 'application/json' },
      payload: VALID_CONFIG,
    });
    assert.equal(res.statusCode, 401);
  });

  test('200 con JWT y payload válido — guarda y devuelve config segura', async () => {
    const res = await app.inject({
      method:  'PUT',
      url:     '/api/facebook/config',
      headers: {
        cookie:         `connex_access=${authCookie}`,
        'content-type': 'application/json',
      },
      payload: VALID_CONFIG,
    });
    assert.equal(res.statusCode, 200, `PUT config debe devolver 200, recibió ${res.statusCode}: ${res.body}`);
    const body = JSON.parse(res.body);
    assert.ok(body.success, 'success debe ser true');
    assert.ok(body.config, 'debe incluir objeto config');
    // Sensitive fields must not appear in the PUT response either
    assert.equal(body.config.pageAccessToken, undefined, 'pageAccessToken NO debe estar en la respuesta PUT');
    assert.equal(body.config.appSecret, undefined, 'appSecret NO debe estar en la respuesta PUT');
    assert.equal(body.config.verifyToken, undefined, 'verifyToken NO debe estar en la respuesta PUT');
    // pageId should be persisted and returned
    assert.equal(body.config.pageId, VALID_CONFIG.pageId, 'pageId debe coincidir con el valor guardado');
  });

  test('400 sin pageId — campo requerido faltante', async () => {
    const res = await app.inject({
      method:  'PUT',
      url:     '/api/facebook/config',
      headers: {
        cookie:         `connex_access=${authCookie}`,
        'content-type': 'application/json',
      },
      payload: { pageAccessToken: 'token', verifyToken: 'vtoken' },
    });
    assert.equal(res.statusCode, 400, 'debe devolver 400 cuando falta pageId');
  });

  test('400 sin pageAccessToken — campo requerido faltante', async () => {
    const res = await app.inject({
      method:  'PUT',
      url:     '/api/facebook/config',
      headers: {
        cookie:         `connex_access=${authCookie}`,
        'content-type': 'application/json',
      },
      payload: { pageId: 'page123', verifyToken: 'vtoken' },
    });
    assert.equal(res.statusCode, 400, 'debe devolver 400 cuando falta pageAccessToken');
  });

  test('GET config tras PUT — refleja los campos guardados (sin sensibles)', async () => {
    // PUT first
    await app.inject({
      method:  'PUT',
      url:     '/api/facebook/config',
      headers: { cookie: `connex_access=${authCookie}`, 'content-type': 'application/json' },
      payload: VALID_CONFIG,
    });

    // GET to verify persistence
    const getRes = await app.inject({
      method:  'GET',
      url:     '/api/facebook/config',
      headers: { cookie: `connex_access=${authCookie}` },
    });
    const body = JSON.parse(getRes.body);
    assert.equal(body.config.pageId, VALID_CONFIG.pageId, 'GET debe mostrar el pageId guardado');
    assert.equal(body.config.pageAccessToken, undefined, 'GET no debe exponer pageAccessToken');
  });
});

// ─── POST /api/facebook/webhook — HMAC-SHA256 ────────────────────────────────

describe('POST /api/facebook/webhook — HMAC-SHA256 signature validation', () => {
  const TEST_APP_SECRET  = 'qa02-test-app-secret-facebook-hmac';
  const VALID_PAGE_TOKEN = 'EAATestTokenForWebhook000000000000';
  const VERIFY_TOKEN     = 'qa02-verify-token-facebook';

  // Store and restore facebookService memory to isolate tests
  const facebookService = require('../src/services/facebookService');

  const silenceWarn = () => {
    const orig = console.warn;
    console.warn = () => {};
    return orig;
  };

  const buildFbWebhookBody = (senderId, text, mid = `mid-${Date.now()}`) => ({
    object: 'page',
    entry: [{
      messaging: [{
        sender:  { id: senderId },
        message: { mid, text },
      }],
    }],
  });

  test('firma válida HMAC-SHA256 → 200', async () => {
    const originalWarn = silenceWarn();
    await facebookService.persistChannelConfig({
      pageId:          'test-page-id',
      pageAccessToken: VALID_PAGE_TOKEN,
      appSecret:       TEST_APP_SECRET,
      verifyToken:     VERIFY_TOKEN,
    });
    console.warn = originalWarn;

    const rawBody     = JSON.stringify(buildFbWebhookBody('user-sender-001', 'Hola desde QA'));
    const signature   = 'sha256=' + crypto
      .createHmac('sha256', TEST_APP_SECRET)
      .update(Buffer.from(rawBody))
      .digest('hex');

    const res = await app.inject({
      method:  'POST',
      url:     '/api/facebook/webhook',
      headers: {
        'content-type':        'application/json',
        'x-hub-signature-256': signature,
      },
      payload: rawBody,
    });

    // Restore empty config to avoid polluting subsequent tests
    const origWarn2 = silenceWarn();
    await facebookService.persistChannelConfig({
      pageId: '', pageAccessToken: '', appSecret: '', verifyToken: '',
    });
    console.warn = origWarn2;

    assert.equal(res.statusCode, 200, `firma válida debe retornar 200, recibió ${res.statusCode}: ${res.body}`);
  });

  test('firma inválida con appSecret configurado → 403', async () => {
    const originalWarn = silenceWarn();
    await facebookService.persistChannelConfig({
      pageId:          'test-page-id',
      pageAccessToken: VALID_PAGE_TOKEN,
      appSecret:       TEST_APP_SECRET,
      verifyToken:     VERIFY_TOKEN,
    });
    console.warn = originalWarn;

    const rawBody = JSON.stringify(buildFbWebhookBody('user-sender-002', 'Hola invalido'));

    const res = await app.inject({
      method:  'POST',
      url:     '/api/facebook/webhook',
      headers: {
        'content-type':        'application/json',
        'x-hub-signature-256': 'sha256=invalidhmacsignature000000000000000000000000',
      },
      payload: rawBody,
    });

    // Restore empty config
    const origWarn2 = silenceWarn();
    await facebookService.persistChannelConfig({
      pageId: '', pageAccessToken: '', appSecret: '', verifyToken: '',
    });
    console.warn = origWarn2;

    assert.equal(res.statusCode, 403, `firma inválida debe retornar 403, recibió ${res.statusCode}: ${res.body}`);
    const body = JSON.parse(res.body);
    assert.equal(body.error, 'Invalid signature', 'debe incluir mensaje "Invalid signature"');
  });

  test('sin appSecret configurado → 200 (modo testing sin validación)', async () => {
    // In-memory default: appSecret = '' → validation is skipped with a console.warn
    const originalWarn = silenceWarn();
    await facebookService.persistChannelConfig({
      pageId: '', pageAccessToken: '', appSecret: '', verifyToken: '',
    });
    console.warn = originalWarn;

    const rawBody = JSON.stringify({ object: 'page', entry: [] });

    const res = await app.inject({
      method:  'POST',
      url:     '/api/facebook/webhook',
      headers: {
        'content-type':        'application/json',
        'x-hub-signature-256': 'sha256=anyvalue',
      },
      payload: rawBody,
    });

    assert.equal(res.statusCode, 200, 'sin appSecret debe retornar 200 (skip mode)');
  });
});

// ─── AUDIT-ALTO-06: idempotencia de mensajes entrantes (BACK-07 pattern) ──────
//
// Replica el patrón de channels.test.js "QA-06: Message idempotency by
// externalId" para el canal Facebook: entregar el mismo webhook dos veces no
// debe crear 2 mensajes/conversaciones — facebookService.processIncomingWebhook
// ya usa isExternalIdDuplicate/markExternalIdSeen de utils/channelBase.js.

describe('AUDIT-ALTO-06: Facebook — idempotencia por externalId', () => {
  const facebookService = require('../src/services/facebookService');

  const buildIdemWebhookBody = (senderId, text, mid) => ({
    object: 'page',
    entry: [{
      messaging: [{
        sender:  { id: senderId },
        message: { mid, text },
      }],
    }],
  });

  test('mismo webhook entregado dos veces → solo 1 mensaje en la conversación', async () => {
    const chatService = require('../src/services/chatService');
    const mid = `fb-idem-${Date.now()}`;
    const senderId = 'fb-sender-idem-001';
    const webhookBody = buildIdemWebhookBody(senderId, 'Hola, mensaje duplicado', mid);

    const firstResult = await facebookService.processIncomingWebhook(webhookBody);
    assert.ok(firstResult !== null, 'primer webhook debe ser aceptado');
    assert.ok(firstResult.message, 'debe retornar el mensaje creado');
    assert.ok(firstResult.conversation, 'debe retornar la conversación');

    const secondResult = await facebookService.processIncomingWebhook(webhookBody);
    assert.equal(secondResult, null, 'webhook duplicado debe retornar null (ignorado)');

    const updatedConv = await chatService.getConversationById(
      firstResult.conversation.id,
      firstResult.conversation.tenantId
    );
    const externalId = `fb:${mid}`;
    const duplicateMessages = (updatedConv.messages || []).filter((m) => m.externalId === externalId);
    assert.equal(
      duplicateMessages.length,
      1,
      `externalId=${externalId} debe aparecer exactamente 1 vez, encontrado: ${duplicateMessages.length}`
    );
  });

  test('dos webhooks con mid distintos del mismo remitente → 2 mensajes independientes', async () => {
    const chatService = require('../src/services/chatService');
    const ts = Date.now();
    const senderId = 'fb-sender-idem-002';
    const mid1 = `fb-idem-multi-1-${ts}`;
    const mid2 = `fb-idem-multi-2-${ts + 1}`;

    const result1 = await facebookService.processIncomingWebhook(buildIdemWebhookBody(senderId, 'Mensaje uno', mid1));
    const result2 = await facebookService.processIncomingWebhook(buildIdemWebhookBody(senderId, 'Mensaje dos', mid2));

    assert.ok(result1 !== null, 'primer webhook con mid1 debe ser aceptado');
    assert.ok(result2 !== null, 'segundo webhook con mid2 debe ser aceptado');

    const conv = await chatService.getConversationById(result1.conversation.id, result1.conversation.tenantId);
    const newMessages = (conv.messages || []).filter(
      (m) => m.externalId === `fb:${mid1}` || m.externalId === `fb:${mid2}`
    );
    assert.equal(newMessages.length, 2, 'deben existir exactamente 2 mensajes con externalIds distintos');
  });
});
