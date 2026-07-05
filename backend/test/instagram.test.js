/**
 * Integration tests — Instagram DM channel
 * Run: node --test test/instagram.test.js
 *
 * All tests use in-memory fallback (db.isConfigured = false).
 * No SQL Server required.
 */

const crypto = require('crypto');
const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const { buildApp, TEST_USER_EMAIL, TEST_USER_PASSWORD, extractCookieValue } = require('./helpers/buildApp');

let app;
let authToken;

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

// ─── Webhook verification (GET) ──────────────────────────────────────────────

describe('Instagram GET /webhook — verificación', () => {
  test('GET /api/instagram/webhook con verify_token correcto → 200 con hub.challenge', async () => {
    // First configure a verifyToken in memory so the comparison succeeds
    const instagramService = require('../src/services/instagramService');
    const originalWarn = console.warn;
    console.warn = () => {};
    await instagramService.persistChannelConfig({
      pageId:          'test-page-id',
      pageAccessToken: 'test-page-access-token',
      verifyToken:     'mi_verify_token_ig',
    });
    console.warn = originalWarn;

    const res = await app.inject({
      method: 'GET',
      url:    '/api/instagram/webhook?hub.mode=subscribe&hub.verify_token=mi_verify_token_ig&hub.challenge=challenge_abc123',
    });

    assert.equal(res.statusCode, 200, 'debe responder 200 con verify_token correcto');
    assert.equal(res.body, 'challenge_abc123', 'debe devolver el hub.challenge como texto plano');

    // Restore empty config so other tests are not polluted
    console.warn = () => {};
    await instagramService.persistChannelConfig({ pageId: '', pageAccessToken: '', verifyToken: '', appSecret: '' });
    console.warn = originalWarn;
  });

  test('GET /api/instagram/webhook con verify_token incorrecto → 403', async () => {
    const res = await app.inject({
      method: 'GET',
      url:    '/api/instagram/webhook?hub.mode=subscribe&hub.verify_token=token_equivocado&hub.challenge=xyz',
    });

    assert.equal(res.statusCode, 403, 'debe responder 403 con verify_token incorrecto');
  });
});

// ─── Webhook reception (POST) ─────────────────────────────────────────────────

describe('Instagram POST /webhook — recepción', () => {
  test('POST /api/instagram/webhook sin x-hub-signature-256 cuando appSecret está configurado → 403', async () => {
    const instagramService = require('../src/services/instagramService');
    const TEST_APP_SECRET = 'test-app-secret-instagram-01';

    const originalWarn = console.warn;
    console.warn = () => {};
    await instagramService.persistChannelConfig({
      pageId:          'test-page-id',
      pageAccessToken: 'test-page-access-token',
      verifyToken:     'test-verify-token',
      appSecret:       TEST_APP_SECRET,
    });
    console.warn = originalWarn;

    const rawBody = JSON.stringify({ object: 'instagram', entry: [] });
    const res = await app.inject({
      method:  'POST',
      url:     '/api/instagram/webhook',
      headers: { 'content-type': 'application/json' },
      payload: rawBody,
    });

    // Restore empty config
    console.warn = () => {};
    await instagramService.persistChannelConfig({ pageId: '', pageAccessToken: '', verifyToken: '', appSecret: '' });
    console.warn = originalWarn;

    assert.equal(res.statusCode, 403, 'debe retornar 403 cuando falta la firma HMAC y appSecret está configurado');
    const body = JSON.parse(res.body);
    assert.equal(body.error, 'Invalid signature', 'debe incluir mensaje de error "Invalid signature"');
  });

  test('POST /api/instagram/webhook sin appSecret configurado → 200 (modo testing)', async () => {
    // In-memory mode: appSecret = '' → controller skips HMAC check
    const rawBody = JSON.stringify({ object: 'instagram', entry: [] });
    const res = await app.inject({
      method:  'POST',
      url:     '/api/instagram/webhook',
      headers: { 'content-type': 'application/json' },
      payload: rawBody,
    });

    assert.equal(res.statusCode, 200, 'debe retornar 200 en modo testing sin appSecret configurado');
  });

  test('POST /api/instagram/webhook con firma HMAC válida y appSecret configurado → 200', async () => {
    const instagramService = require('../src/services/instagramService');
    const TEST_APP_SECRET = 'test-app-secret-instagram-valid';

    const originalWarn = console.warn;
    console.warn = () => {};
    await instagramService.persistChannelConfig({
      pageId:          'test-page-id',
      pageAccessToken: 'test-page-access-token',
      verifyToken:     'test-verify-token',
      appSecret:       TEST_APP_SECRET,
    });
    console.warn = originalWarn;

    const rawBody = JSON.stringify({ object: 'instagram', entry: [] });
    const validSignature = 'sha256=' + crypto
      .createHmac('sha256', TEST_APP_SECRET)
      .update(Buffer.from(rawBody))
      .digest('hex');

    const res = await app.inject({
      method:  'POST',
      url:     '/api/instagram/webhook',
      headers: {
        'content-type':        'application/json',
        'x-hub-signature-256': validSignature,
      },
      payload: rawBody,
    });

    // Restore empty config
    console.warn = () => {};
    await instagramService.persistChannelConfig({ pageId: '', pageAccessToken: '', verifyToken: '', appSecret: '' });
    console.warn = originalWarn;

    assert.equal(res.statusCode, 200, 'debe retornar 200 cuando la firma HMAC es válida');
    const body = JSON.parse(res.body);
    assert.equal(body.status, 'ok', 'debe incluir status "ok"');
  });
});

// ─── Config endpoints ─────────────────────────────────────────────────────────

describe('Instagram config', () => {
  test('GET /api/instagram/config sin auth → 401', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/instagram/config' });
    assert.equal(res.statusCode, 401, 'debe retornar 401 sin autenticación');
  });

  test('GET /api/instagram/config con auth válida → 200, sin campos sensibles', async () => {
    const res = await app.inject({
      method:  'GET',
      url:     '/api/instagram/config',
      headers: { Authorization: `Bearer ${authToken}` },
    });

    assert.equal(res.statusCode, 200, 'debe retornar 200 con auth válida');
    const body = JSON.parse(res.body);
    assert.equal(body.success, true, 'debe incluir success: true');
    assert.ok(body.config, 'debe incluir objeto config');
    assert.equal(body.config.pageAccessToken, undefined, 'pageAccessToken NO debe estar en la respuesta');
    assert.equal(body.config.appSecret,       undefined, 'appSecret NO debe estar en la respuesta');
    assert.equal(body.config.verifyToken,     undefined, 'verifyToken NO debe estar en la respuesta');
  });

  test('PUT /api/instagram/config con auth válida → 200, isConnected refleja campos requeridos', async () => {
    const originalWarn = console.warn;
    console.warn = () => {};

    const res = await app.inject({
      method:  'PUT',
      url:     '/api/instagram/config',
      headers: {
        Authorization:  `Bearer ${authToken}`,
        'content-type': 'application/json',
      },
      payload: {
        pageId:          'my-page-id',
        pageAccessToken: 'EAAtest_token',
        verifyToken:     'my-verify-token',
        appSecret:       'my-app-secret',
      },
    });

    console.warn = originalWarn;

    assert.equal(res.statusCode, 200, 'debe retornar 200 con datos válidos');
    const body = JSON.parse(res.body);
    assert.equal(body.success, true, 'debe incluir success: true');
    assert.ok(body.config, 'debe incluir objeto config');
    assert.equal(body.config.isConnected, true, 'isConnected debe ser true cuando pageId, pageAccessToken y verifyToken están presentes');
    assert.equal(body.config.pageId, 'my-page-id', 'debe incluir pageId en la respuesta');
    assert.equal(body.config.pageAccessToken, undefined, 'pageAccessToken NO debe estar en la respuesta PUT');
    assert.equal(body.config.appSecret,       undefined, 'appSecret NO debe estar en la respuesta PUT');
    assert.equal(body.config.verifyToken,     undefined, 'verifyToken NO debe estar en la respuesta PUT');

    // Restore empty config
    console.warn = () => {};
    const instagramService = require('../src/services/instagramService');
    await instagramService.persistChannelConfig({ pageId: '', pageAccessToken: '', verifyToken: '', appSecret: '' });
    console.warn = originalWarn;
  });

  test('PUT /api/instagram/config sin campos requeridos → 400', async () => {
    const res = await app.inject({
      method:  'PUT',
      url:     '/api/instagram/config',
      headers: {
        Authorization:  `Bearer ${authToken}`,
        'content-type': 'application/json',
      },
      payload: { pageId: 'only-page-id' },
    });

    assert.equal(res.statusCode, 400, 'debe retornar 400 cuando faltan campos requeridos');
    const body = JSON.parse(res.body);
    assert.equal(body.success, false, 'debe incluir success: false');
  });
});

// ─── verifyInstagramSignature (unit) ─────────────────────────────────────────

describe('verifyInstagramSignature', () => {
  test('retorna true con firma HMAC válida', () => {
    const instagramService = require('../src/services/instagramService');
    const secret = 'my-app-secret';
    const rawBody = Buffer.from(JSON.stringify({ test: true }));
    const signature = 'sha256=' + crypto.createHmac('sha256', secret).update(rawBody).digest('hex');

    assert.equal(instagramService.verifyInstagramSignature(rawBody, signature, secret), true);
  });

  test('retorna false con firma HMAC incorrecta', () => {
    const instagramService = require('../src/services/instagramService');
    const rawBody = Buffer.from(JSON.stringify({ test: true }));

    assert.equal(
      instagramService.verifyInstagramSignature(rawBody, 'sha256=invalidsig0000000000000000000000000000000000000000000000000000000', 'my-secret'),
      false
    );
  });

  test('retorna false cuando appSecret está vacío', () => {
    const instagramService = require('../src/services/instagramService');
    assert.equal(
      instagramService.verifyInstagramSignature(Buffer.from('body'), 'sha256=abc', ''),
      false
    );
  });
});

// ─── AUDIT-ALTO-06: idempotencia de mensajes entrantes (BACK-07 pattern) ──────
//
// Replica el patrón de channels.test.js "QA-06: Message idempotency by
// externalId" para el canal Instagram: entregar el mismo webhook dos veces no
// debe crear 2 mensajes/conversaciones — instagramService.processIncomingWebhook
// ya usa isExternalIdDuplicate/markExternalIdSeen de utils/channelBase.js.

describe('AUDIT-ALTO-06: Instagram — idempotencia por externalId', () => {
  const instagramService = require('../src/services/instagramService');

  const buildIgWebhookBody = (senderId, text, mid) => ({
    object: 'instagram',
    entry: [{
      messaging: [{
        sender:  { id: senderId },
        message: { mid, text },
      }],
    }],
  });

  test('mismo webhook entregado dos veces → solo 1 mensaje en la conversación', async () => {
    const chatService = require('../src/services/chatService');
    const mid = `ig-idem-${Date.now()}`;
    const senderId = 'ig-sender-idem-001';
    const webhookBody = buildIgWebhookBody(senderId, 'Hola, mensaje duplicado', mid);

    const firstResult = await instagramService.processIncomingWebhook(webhookBody);
    assert.ok(firstResult !== null, 'primer webhook debe ser aceptado');
    assert.ok(firstResult.message, 'debe retornar el mensaje creado');
    assert.ok(firstResult.conversation, 'debe retornar la conversación');

    const secondResult = await instagramService.processIncomingWebhook(webhookBody);
    assert.equal(secondResult, null, 'webhook duplicado debe retornar null (ignorado)');

    const updatedConv = await chatService.getConversationById(
      firstResult.conversation.id,
      firstResult.conversation.tenantId
    );
    const externalId = `ig:${mid}`;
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
    const senderId = 'ig-sender-idem-002';
    const mid1 = `ig-idem-multi-1-${ts}`;
    const mid2 = `ig-idem-multi-2-${ts + 1}`;

    const result1 = await instagramService.processIncomingWebhook(buildIgWebhookBody(senderId, 'Mensaje uno', mid1));
    const result2 = await instagramService.processIncomingWebhook(buildIgWebhookBody(senderId, 'Mensaje dos', mid2));

    assert.ok(result1 !== null, 'primer webhook con mid1 debe ser aceptado');
    assert.ok(result2 !== null, 'segundo webhook con mid2 debe ser aceptado');

    const conv = await chatService.getConversationById(result1.conversation.id, result1.conversation.tenantId);
    const newMessages = (conv.messages || []).filter(
      (m) => m.externalId === `ig:${mid1}` || m.externalId === `ig:${mid2}`
    );
    assert.equal(newMessages.length, 2, 'deben existir exactamente 2 mensajes con externalIds distintos');
  });
});
