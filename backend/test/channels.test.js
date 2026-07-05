/**
 * Integration tests — Channels: status endpoint, webhookQueue, retryWithBackoff
 * Run: node --test test/channels.test.js
 *
 * All tests use in-memory fallback (db.isConfigured = false).
 * No SQL Server required.
 */

const crypto = require('crypto');
const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const { buildApp, TEST_USER_EMAIL, TEST_USER_PASSWORD, extractCookieValue } = require('./helpers/buildApp');

// ─── Helpers ────────────────────────────────────────────────────────────────

let app;
let authToken;

before(async () => {
  app = await buildApp();
  const res = await app.inject({
    method:  'POST',
    url:     '/api/auth/login',
    payload: { email: TEST_USER_EMAIL, password: TEST_USER_PASSWORD },
  });
  // Login sets HttpOnly cookies — extract token from Set-Cookie to use as Bearer fallback in tests
  authToken = extractCookieValue(res.headers['set-cookie'], 'connex_access');
  assert.ok(authToken, 'before(): login debe setear la cookie connex_access');
});

after(async () => { await app.close(); });

// ─── channelStatusService ────────────────────────────────────────────────────

describe('channelStatusService', () => {
  test('getChannelsStatus() retorna array con 4 canales y estructura correcta', async () => {
    // Force in-memory mode — require after buildApp forces db.isConfigured = false
    const channelStatusService = require('../src/services/channelStatusService');
    const status = await channelStatusService.getChannelsStatus();

    assert.ok(Array.isArray(status.channels), 'channels debe ser un array');
    assert.ok(status.channels.length >= 4, `debe haber al menos 4 canales, encontrado: ${status.channels.length}`);

    for (const ch of status.channels) {
      assert.ok(typeof ch.name === 'string' && ch.name.length > 0, `${ch.name}: name debe ser string no vacío`);
      assert.ok(typeof ch.isConnected === 'boolean',               `${ch.name}: isConnected debe ser boolean`);
      assert.ok(ch.lastMessageAt === null || typeof ch.lastMessageAt === 'string', `${ch.name}: lastMessageAt debe ser string o null`);
      assert.ok(ch.lastError     === null || typeof ch.lastError     === 'string', `${ch.name}: lastError debe ser string o null`);
      assert.ok(typeof ch.sharedQueueDepth === 'number' && ch.sharedQueueDepth >= 0, `${ch.name}: sharedQueueDepth debe ser número >= 0`);
    }

    const names = status.channels.map((c) => c.name);
    assert.ok(names.includes('whatsapp'),  'debe incluir canal whatsapp');
    assert.ok(names.includes('telegram'),  'debe incluir canal telegram');
    assert.ok(names.includes('instagram'), 'debe incluir canal instagram');
    assert.ok(names.includes('facebook'),  'debe incluir canal facebook');
  });

  test('GET /api/channels/status → 401 sin JWT', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/channels/status' });
    assert.equal(res.statusCode, 401);
  });

  test('GET /api/channels/status → 200 con JWT y estructura válida', async () => {
    const res = await app.inject({
      method:  'GET',
      url:     '/api/channels/status',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    assert.equal(res.statusCode, 200);
    const body = JSON.parse(res.body);
    assert.equal(body.success, true);
    // sendSuccess spreads the payload — channels is at top level, not nested under data
    assert.ok(Array.isArray(body.channels), 'channels debe ser array en el body');
    assert.ok(body.channels.length >= 4, `debe haber al menos 4 canales, encontrado: ${body.channels.length}`);
  });
});

// ─── webhookQueue ────────────────────────────────────────────────────────────

describe('webhookQueue', () => {
  test('encola 3 funciones async y las ejecuta en orden', async () => {
    // Require fresh instance — reuse is fine since it's a module singleton
    const webhookQueue = require('../src/utils/webhookQueue');
    const executionOrder = [];

    await new Promise((resolve) => {
      let completed = 0;
      const done = () => { if (++completed === 3) resolve(); };

      webhookQueue.enqueue(async () => { executionOrder.push(1); done(); });
      webhookQueue.enqueue(async () => { executionOrder.push(2); done(); });
      webhookQueue.enqueue(async () => { executionOrder.push(3); done(); });
    });

    assert.deepEqual(executionOrder, [1, 2, 3], 'los jobs deben ejecutarse en orden FIFO');
  });

  test('getQueueDepth() llega a 0 después de procesar todos los jobs', async () => {
    const webhookQueue = require('../src/utils/webhookQueue');

    await new Promise((resolve) => {
      webhookQueue.enqueue(async () => {});
      webhookQueue.enqueue(async () => {});
      webhookQueue.enqueue(async () => resolve());
    });

    // Give setImmediate one more tick to finish
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(webhookQueue.getQueueDepth(), 0, 'cola debe estar vacía tras procesar todos los jobs');
  });

  test('un job que lanza error no bloquea el siguiente job', async () => {
    const webhookQueue = require('../src/utils/webhookQueue');
    const results = [];

    await new Promise((resolve) => {
      webhookQueue.enqueue(async () => { throw new Error('job intencional fallido'); });
      webhookQueue.enqueue(async () => { results.push('segundo'); resolve(); });
    });

    assert.deepEqual(results, ['segundo'], 'el segundo job debe ejecutarse aunque el primero falle');
  });
});

// ─── SEC-13: joinConversation access control (service layer) ─────────────────
// Socket.IO event handlers cannot be tested via fastify.inject() because they
// run over a WebSocket connection, not HTTP. These tests validate the chatService
// layer that joinConversation now relies on to reject invalid conversation IDs.
// The full Socket.IO behaviour (socket.emit('error', …) on missing conversation)
// is covered by the implementation in index.js and verified manually.

describe('joinConversation — chatService access guard (SEC-13)', () => {
  test('getConversationById retorna null para ID inexistente', async () => {
    const chatService = require('../src/services/chatService');
    const result = await chatService.getConversationById('non-existent-id-xyz');
    assert.equal(result, null, 'debe retornar null para conversación inexistente');
  });

  test('getConversationById retorna la conversación para ID válido', async () => {
    const chatService = require('../src/services/chatService');

    // Create a conversation in the in-memory store first
    const created = await chatService.createConversation({
      name: 'Test SEC-13',
      participantId: 'participant-sec13',
      channel: 'web',
    });

    const found = await chatService.getConversationById(created.id);
    assert.ok(found !== null, 'debe retornar la conversación para ID válido');
    assert.equal(found.id, created.id, 'el ID debe coincidir');
  });

  test('GET /api/chat/conversations/:id → 404 para conversación inexistente', async () => {
    const res = await app.inject({
      method:  'GET',
      url:     '/api/chat/conversations/does-not-exist-sec13',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    assert.equal(res.statusCode, 404, 'debe devolver 404 para conversación inexistente');
  });
});

// ─── retryWithBackoff ────────────────────────────────────────────────────────

describe('retryWithBackoff', () => {
  test('llama la función 3 veces cuando falla las primeras 2 y tiene éxito en la 3ra', async () => {
    const { retryWithBackoff } = require('../src/utils/channelBase');
    let callCount = 0;

    const result = await retryWithBackoff(
      async () => {
        callCount++;
        if (callCount < 3) throw new Error(`fallo intencional intento ${callCount}`);
        return 'exito';
      },
      3,   // maxRetries
      1    // baseDelayMs — 1ms para que el test sea rápido
    );

    assert.equal(callCount, 3,       'debe haberse llamado exactamente 3 veces');
    assert.equal(result,   'exito',  'debe retornar el valor del intento exitoso');
  });

  test('lanza el último error después de agotar todos los reintentos', async () => {
    const { retryWithBackoff } = require('../src/utils/channelBase');
    let callCount = 0;

    await assert.rejects(
      () => retryWithBackoff(
        async () => { callCount++; throw new Error(`error permanente ${callCount}`); },
        3,
        1
      ),
      (err) => {
        assert.match(err.message, /error permanente 3/, 'debe lanzar el error del último intento');
        return true;
      }
    );

    assert.equal(callCount, 3, 'debe haber intentado exactamente 3 veces antes de fallar');
  });

  test('tiene éxito en el primer intento sin delays', async () => {
    const { retryWithBackoff } = require('../src/utils/channelBase');
    let callCount = 0;

    const result = await retryWithBackoff(async () => { callCount++; return 42; }, 3, 1);

    assert.equal(callCount, 1,  'solo debe llamarse 1 vez si el primer intento tiene éxito');
    assert.equal(result,   42,  'debe retornar el valor correcto');
  });
});

// ─── QA-ALTO-01 / AUDIT-ALTO-02: Webhook signature validation ────────────────
//
// WhatsApp uses HMAC-SHA256 (x-hub-signature-256 header).
// Telegram uses a plain secret token (X-Telegram-Bot-Api-Secret-Token header).
//
// IMPORTANT — in-memory mode behaviour:
//   WhatsApp:  appSecret defaults to '' (empty string, falsy). AUDIT-ALTO-02 —
//              the controller now REJECTS (401) any webhook when appSecret is
//              not configured, instead of skipping HMAC verification. Without an
//              appSecret there is no way to prove the request came from Meta, so
//              silently accepting it would let anyone forge webhooks toward a
//              tenant that hasn't finished configuring WhatsApp yet.
//   Telegram:  secretToken defaults to '' (empty string). The controller ALWAYS
//              rejects when secretToken is falsy — any incoming request returns
//              403 until a valid secretToken is set. This is the secure default,
//              and WhatsApp now follows the same principle (reject when unset).

describe('Webhook signature validation (QA-ALTO-01)', () => {
  // ── WhatsApp ──────────────────────────────────────────────────────────────

  test('POST /api/whatsapp/webhook — returns 401 when appSecret not configured (AUDIT-ALTO-02)', async () => {
    // In-memory mode: appSecret = '' → controller must reject before even checking
    // the signature, since there is no secret to verify it against.
    const rawBody = JSON.stringify({ object: 'whatsapp_business_account' });
    const res = await app.inject({
      method:  'POST',
      url:     '/api/whatsapp/webhook',
      headers: {
        'content-type':         'application/json',
        'x-hub-signature-256':  'sha256=invalidsignature000000000000000000000000',
      },
      payload: rawBody,
    });
    assert.equal(res.statusCode, 401, 'debe retornar 401 cuando appSecret no está configurado');
    const body = JSON.parse(res.body);
    assert.match(body.error, /appSecret/i, 'el mensaje de error debe mencionar appSecret');
  });

  test('POST /api/whatsapp/webhook — returns 401 when appSecret not configured, even with no signature header at all', async () => {
    // Same rejection must apply when the caller sends no signature header whatsoever —
    // the appSecret check must run before any signature comparison.
    const rawBody = JSON.stringify({ object: 'whatsapp_business_account' });
    const res = await app.inject({
      method:  'POST',
      url:     '/api/whatsapp/webhook',
      headers: { 'content-type': 'application/json' },
      payload: rawBody,
    });
    assert.equal(res.statusCode, 401, 'debe retornar 401 sin importar si falta el header de firma');
  });

  test('POST /api/whatsapp/webhook — invalid HMAC signature returns 403 when appSecret is configured', async () => {
    // Temporarily set appSecret in the in-memory store so the controller enforces HMAC.
    // After the test, restore the original empty value to avoid polluting other tests.
    const whatsappService = require('../src/services/whatsappService');
    const TEST_APP_SECRET = 'test-app-secret-qa-alto-01';

    // Save current config and inject a real appSecret
    await whatsappService.persistChannelConfig({
      phoneNumberId:     'test-phone-id',
      businessAccountId: 'test-biz-id',
      accessToken:       'test-access-token',
      verifyToken:       'test-verify-token',
      appSecret:         TEST_APP_SECRET,
    });

    const rawBody = JSON.stringify({ object: 'whatsapp_business_account' });

    const res = await app.inject({
      method:  'POST',
      url:     '/api/whatsapp/webhook',
      headers: {
        'content-type':         'application/json',
        'x-hub-signature-256':  'sha256=invalidsignature000000000000000000000000',
      },
      payload: rawBody,
    });

    // Restore empty appSecret so subsequent tests stay in skip mode
    await whatsappService.persistChannelConfig({
      phoneNumberId:     '',
      businessAccountId: '',
      accessToken:       '',
      verifyToken:       '',
      appSecret:         '',
    });

    assert.equal(res.statusCode, 403, 'debe retornar 403 cuando la firma HMAC no coincide con appSecret configurado');
    const body = JSON.parse(res.body);
    assert.equal(body.error, 'Invalid signature', 'debe incluir mensaje de error "Invalid signature"');
  });

  test('POST /api/whatsapp/webhook — valid HMAC signature returns 200 when appSecret is configured', async () => {
    const whatsappService = require('../src/services/whatsappService');
    const TEST_APP_SECRET = 'test-app-secret-qa-alto-01-valid';

    await whatsappService.persistChannelConfig({
      phoneNumberId:     'test-phone-id',
      businessAccountId: 'test-biz-id',
      accessToken:       'test-access-token',
      verifyToken:       'test-verify-token',
      appSecret:         TEST_APP_SECRET,
    });

    const rawBody = JSON.stringify({ object: 'whatsapp_business_account' });
    // Compute the correct HMAC-SHA256 signature the same way the controller does
    const validSignature = 'sha256=' + crypto
      .createHmac('sha256', TEST_APP_SECRET)
      .update(Buffer.from(rawBody))
      .digest('hex');

    const res = await app.inject({
      method:  'POST',
      url:     '/api/whatsapp/webhook',
      headers: {
        'content-type':         'application/json',
        'x-hub-signature-256':  validSignature,
      },
      payload: rawBody,
    });

    // Restore empty appSecret
    await whatsappService.persistChannelConfig({
      phoneNumberId:     '',
      businessAccountId: '',
      accessToken:       '',
      verifyToken:       '',
      appSecret:         '',
    });

    assert.equal(res.statusCode, 200, 'debe retornar 200 cuando la firma HMAC es válida');
  });

  // ── Telegram ──────────────────────────────────────────────────────────────

  test('POST /api/telegram/webhook — missing secret token returns 403 when secretToken not configured', async () => {
    // In-memory mode: secretToken = '' → !config.secretToken is true → always 403.
    // This is the SECURE default: Telegram blocks ALL requests until a secretToken is set.
    // This is the opposite behaviour to WhatsApp (which skips validation when unconfigured).
    const res = await app.inject({
      method:  'POST',
      url:     '/api/telegram/webhook',
      headers: { 'content-type': 'application/json' },
      payload: { message: { text: 'hola' } },
    });
    assert.equal(res.statusCode, 403, 'debe retornar 403 cuando no hay secretToken configurado (secure default)');
    const body = JSON.parse(res.body);
    assert.equal(body.error, 'Forbidden', 'debe incluir mensaje de error "Forbidden"');
  });

  test('POST /api/telegram/webhook — invalid secret token returns 403 when secretToken is configured', async () => {
    const telegramService = require('../src/services/telegramService');
    const TEST_SECRET_TOKEN = 'test-secret-token-qa-alto-01';

    // persistChannelConfig merges with channelConfigMemory via buildUpdatedConfig.
    // We pass a synthetic botToken since DB is disabled — the service only stores in memory.
    // Silence console.warn from channelConfigBase (dev file store not available in test env).
    const originalWarn = console.warn;
    console.warn = () => {};
    await telegramService.persistChannelConfig({
      botToken:    'test-bot-token',
      botUsername: 'test_bot',
      webhookUrl:  '',
      secretToken: TEST_SECRET_TOKEN,
    });
    console.warn = originalWarn;

    const res = await app.inject({
      method:  'POST',
      url:     '/api/telegram/webhook',
      headers: {
        'content-type':                    'application/json',
        'x-telegram-bot-api-secret-token': 'wrong-secret-token',
      },
      payload: { message: { text: 'hola' } },
    });

    // Restore empty secretToken
    console.warn = () => {};
    await telegramService.persistChannelConfig({
      botToken:    '',
      botUsername: '',
      webhookUrl:  '',
      secretToken: '',
    });
    console.warn = originalWarn;

    assert.equal(res.statusCode, 403, 'debe retornar 403 cuando el secretToken no coincide');
    const body = JSON.parse(res.body);
    assert.equal(body.error, 'Forbidden', 'debe incluir mensaje de error "Forbidden"');
  });

  test('POST /api/telegram/webhook — valid secret token returns 200 when secretToken is configured', async () => {
    const telegramService = require('../src/services/telegramService');
    const TEST_SECRET_TOKEN = 'test-secret-token-qa-alto-01-valid';

    const originalWarn = console.warn;
    console.warn = () => {};
    await telegramService.persistChannelConfig({
      botToken:    'test-bot-token',
      botUsername: 'test_bot',
      webhookUrl:  '',
      secretToken: TEST_SECRET_TOKEN,
    });
    console.warn = originalWarn;

    const res = await app.inject({
      method:  'POST',
      url:     '/api/telegram/webhook',
      headers: {
        'content-type':                    'application/json',
        'x-telegram-bot-api-secret-token': TEST_SECRET_TOKEN,
      },
      payload: {
        message: {
          chat: { id: 123456789 },
          from: { id: 987, first_name: 'QA', last_name: 'Tester', username: 'qatester' },
          text: 'hola desde QA',
        },
      },
    });

    // Restore empty secretToken
    console.warn = () => {};
    await telegramService.persistChannelConfig({
      botToken:    '',
      botUsername: '',
      webhookUrl:  '',
      secretToken: '',
    });
    console.warn = originalWarn;

    assert.equal(res.statusCode, 200, 'debe retornar 200 cuando el secretToken coincide');
    const body = JSON.parse(res.body);
    assert.equal(body.status, 'ok', 'debe incluir status "ok"');
  });
});

// ─── QA-06: Message idempotency via externalId (BACK-07) ─────────────────────
//
// BACK-07 implemented isExternalIdDuplicate() + markExternalIdSeen() in channelBase.js
// and wired them into whatsappService and telegramService processIncomingMessage().
//
// These tests verify the idempotency guarantee at two levels:
//
//   Level 1 — Unit: channelBase functions directly (pure in-memory behaviour).
//             Sending the same externalId twice must be detected as a duplicate
//             and only one message must exist in the conversation.
//
//   Level 2 — Integration: full webhook flow via whatsappService.
//             Injecting the same parsed webhook payload twice must result in
//             exactly ONE message stored in the conversation.

describe('QA-06: Message idempotency by externalId (BACK-07)', () => {
  // ── Level 1: channelBase unit tests ────────────────────────────────────────

  describe('channelBase — isExternalIdDuplicate + markExternalIdSeen', () => {
    test('externalId null → isExternalIdDuplicate retorna false (no bloquea mensajes sin id)', async () => {
      const { isExternalIdDuplicate } = require('../src/utils/channelBase');
      const isDuplicate = await isExternalIdDuplicate(null);
      assert.equal(isDuplicate, false, 'null externalId no debe considerarse duplicado');
    });

    test('externalId nuevo → isExternalIdDuplicate retorna false antes de markExternalIdSeen', async () => {
      const { isExternalIdDuplicate } = require('../src/utils/channelBase');
      const freshId = `qa06-fresh-${Date.now()}`;
      const isDuplicate = await isExternalIdDuplicate(freshId);
      assert.equal(isDuplicate, false, 'externalId no registrado no debe ser duplicado');
    });

    test('mismo externalId → false antes de mark, true después de mark', async () => {
      const { isExternalIdDuplicate, markExternalIdSeen } = require('../src/utils/channelBase');
      const testId = `qa06-idempotency-${Date.now()}`;

      const beforeMark = await isExternalIdDuplicate(testId);
      assert.equal(beforeMark, false, 'antes de registrar: no debe ser duplicado');

      markExternalIdSeen(testId);

      const afterMark = await isExternalIdDuplicate(testId);
      assert.equal(afterMark, true, 'después de registrar: debe detectarse como duplicado');
    });
  });

  // ── Level 2: full webhook flow via whatsappService.processIncomingWebhook ───
  //
  // WhatsApp webhook format (Meta at-least-once delivery):
  // { object: 'whatsapp_business_account', entry: [{ changes: [{ value: {
  //   messages: [{ id, from, type: 'text', text: { body } }],
  //   contacts: [{ profile: { name } }]
  // }}]}]}

  describe('whatsappService — processIncomingWebhook idempotencia en memoria', () => {
    /**
     * Builds a WhatsApp-format webhook body for a text message.
     * @param {string} messageId - Provider-assigned message ID (externalId)
     * @param {string} fromPhone - Sender phone number
     * @param {string} text      - Message text
     * @param {string} name      - Sender display name
     * @returns {object} WhatsApp webhook body
     */
    const buildWhatsAppWebhookBody = (messageId, fromPhone, text, name) => ({
      object: 'whatsapp_business_account',
      entry: [{
        changes: [{
          value: {
            messages: [{ id: messageId, from: fromPhone, type: 'text', text: { body: text } }],
            contacts: [{ profile: { name } }],
          },
        }],
      }],
    });

    test('mismo webhook entregado dos veces → solo 1 mensaje en la conversación', async () => {
      const chatService     = require('../src/services/chatService');
      const whatsappService = require('../src/services/whatsappService');

      // Each test run uses a unique messageId to avoid cross-test pollution
      // with the global seenExternalIds Set in channelBase.js
      const messageId = `wa-qa06-idem-${Date.now()}`;
      const fromPhone  = '+573001234567';
      const webhookBody = buildWhatsAppWebhookBody(messageId, fromPhone, 'Hola, mensaje duplicado', 'QA Tester 06');

      // First delivery — must be accepted and stored
      const firstResult = await whatsappService.processIncomingWebhook(webhookBody);
      assert.ok(firstResult !== null,       'primer webhook debe ser aceptado');
      assert.ok(firstResult.message,        'debe retornar el mensaje creado');
      assert.ok(firstResult.conversation,   'debe retornar la conversación');

      // Second delivery — same messageId, must be silently dropped
      const secondResult = await whatsappService.processIncomingWebhook(webhookBody);
      assert.equal(secondResult, null, 'webhook duplicado debe retornar null (ignorado)');

      // Verify only 1 message with this externalId exists in the conversation
      const updatedConv = await chatService.getConversationById(
        firstResult.conversation.id,
        firstResult.conversation.tenantId
      );
      const duplicateMessages = (updatedConv.messages || []).filter(m => m.externalId === messageId);
      assert.equal(
        duplicateMessages.length,
        1,
        `externalId=${messageId} debe aparecer exactamente 1 vez, encontrado: ${duplicateMessages.length}`
      );
    });

    test('dos webhooks con messageId distintos → se crean 2 mensajes independientes', async () => {
      const chatService     = require('../src/services/chatService');
      const whatsappService = require('../src/services/whatsappService');

      const ts = Date.now();
      const messageId1 = `wa-qa06-msg1-${ts}`;
      const messageId2 = `wa-qa06-msg2-${ts + 1}`;
      const fromPhone   = '+573009876543';

      const result1 = await whatsappService.processIncomingWebhook(
        buildWhatsAppWebhookBody(messageId1, fromPhone, 'Mensaje uno', 'QA Tester Dos')
      );
      const result2 = await whatsappService.processIncomingWebhook(
        buildWhatsAppWebhookBody(messageId2, fromPhone, 'Mensaje dos', 'QA Tester Dos')
      );

      assert.ok(result1 !== null, 'primer webhook con messageId1 debe ser aceptado');
      assert.ok(result2 !== null, 'segundo webhook con messageId2 debe ser aceptado');

      // Both messages land in the same conversation (same fromPhone)
      const conv = await chatService.getConversationById(
        result1.conversation.id,
        result1.conversation.tenantId
      );
      const newMessages = (conv.messages || []).filter(
        m => m.externalId === messageId1 || m.externalId === messageId2
      );
      assert.equal(newMessages.length, 2, 'deben existir exactamente 2 mensajes con externalIds distintos');
    });
  });
});

// ─── QA-07: GET config — verificación de campos sensibles ────────────────────
//
// Regla de seguridad crítica (AGENTS_QUICK_REF.md):
//   accessToken WhatsApp → NUNCA en GET
//   botToken    Telegram  → NUNCA en GET
// Instagram ya verifica explícitamente — este bloque extiende la cobertura.

describe('QA-07 — GET config no expone campos sensibles', () => {
  // ── WhatsApp ──────────────────────────────────────────────────────────────

  test('GET /api/whatsapp/config → 401 sin JWT', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/whatsapp/config' });
    assert.equal(res.statusCode, 401);
  });

  test('GET /api/whatsapp/config → 200 con JWT — accessToken ausente en respuesta', async () => {
    const res = await app.inject({
      method:  'GET',
      url:     '/api/whatsapp/config',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    assert.equal(res.statusCode, 200, `GET whatsapp/config debe devolver 200, recibió ${res.statusCode}: ${res.body}`);
    const body = JSON.parse(res.body);
    assert.ok(body.success, 'success debe ser true');
    assert.ok(body.config, 'debe incluir objeto config');
    assert.equal(body.config.accessToken, undefined, 'accessToken NO debe estar en la respuesta GET whatsapp/config');
  });

  test('GET /api/whatsapp/config → appSecret ausente en respuesta', async () => {
    const res = await app.inject({
      method:  'GET',
      url:     '/api/whatsapp/config',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    const body = JSON.parse(res.body);
    assert.equal(body.config.appSecret, undefined, 'appSecret NO debe estar en la respuesta GET whatsapp/config');
  });

  test('GET /api/whatsapp/config → verifyToken ausente en respuesta', async () => {
    const res = await app.inject({
      method:  'GET',
      url:     '/api/whatsapp/config',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    const body = JSON.parse(res.body);
    assert.equal(body.config.verifyToken, undefined, 'verifyToken NO debe estar en la respuesta GET whatsapp/config');
  });

  test('GET /api/whatsapp/config → isConnected y phoneNumberId presentes', async () => {
    const res = await app.inject({
      method:  'GET',
      url:     '/api/whatsapp/config',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    const body = JSON.parse(res.body);
    assert.equal(typeof body.config.isConnected, 'boolean', 'isConnected debe ser boolean');
    assert.ok('phoneNumberId' in body.config, 'phoneNumberId debe estar presente (puede ser vacío)');
  });

  // ── Telegram ──────────────────────────────────────────────────────────────

  test('GET /api/telegram/config → 401 sin JWT', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/telegram/config' });
    assert.equal(res.statusCode, 401);
  });

  test('GET /api/telegram/config → 200 con JWT — botToken ausente en respuesta', async () => {
    const res = await app.inject({
      method:  'GET',
      url:     '/api/telegram/config',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    assert.equal(res.statusCode, 200, `GET telegram/config debe devolver 200, recibió ${res.statusCode}: ${res.body}`);
    const body = JSON.parse(res.body);
    assert.ok(body.success, 'success debe ser true');
    assert.ok(body.config, 'debe incluir objeto config');
    assert.equal(body.config.botToken, undefined, 'botToken NO debe estar en la respuesta GET telegram/config');
  });

  test('GET /api/telegram/config → secretToken ausente en respuesta', async () => {
    const res = await app.inject({
      method:  'GET',
      url:     '/api/telegram/config',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    const body = JSON.parse(res.body);
    assert.equal(body.config.secretToken, undefined, 'secretToken NO debe estar en la respuesta GET telegram/config');
  });

  test('GET /api/telegram/config → isConnected y botUsername presentes', async () => {
    const res = await app.inject({
      method:  'GET',
      url:     '/api/telegram/config',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    const body = JSON.parse(res.body);
    assert.equal(typeof body.config.isConnected, 'boolean', 'isConnected debe ser boolean');
    assert.ok('botUsername' in body.config, 'botUsername debe estar presente en la respuesta');
  });
});

// ─── Auditoria Integral 2026-07-03/04 — AUDIT-SEC-01 (CRITICO) y SEC-AUDIT-03 ──
//
// AUDIT-SEC-01 (CRITICO): PUT /api/telegram/config only omitted botToken from
// the response, leaking secretToken — the value that authenticates inbound
// Telegram webhooks. Any authenticated tenant client could read it and forge
// webhook calls impersonating Telegram. Fixed by routing the response through
// omitFields(saved, telegramService.SENSITIVE_FIELDS) instead of manual
// destructuring that only knew about botToken.
//
// SEC-AUDIT-03 (MEDIO): PUT /api/whatsapp/config omitted accessToken and
// appSecret but not verifyToken, which authenticates Meta's webhook
// verification GET request. Same fix applied via whatsappService.SENSITIVE_FIELDS.

describe('PUT config — SEC-AUDIT-01/03: secretToken y verifyToken nunca en la respuesta', () => {
  test('PUT /api/telegram/config → secretToken ausente en la respuesta (AUDIT-SEC-01 CRITICO)', async () => {
    // getBotInfo calls the real Telegram HTTPS API to validate the token — stub
    // it out so the test does not depend on network access or a real bot token.
    const telegramService = require('../src/services/telegramService');
    const originalGetBotInfo = telegramService.getBotInfo;
    telegramService.getBotInfo = async () => ({ username: 'test_sec_audit_01_bot' });

    const originalWarn = console.warn;
    console.warn = () => {};

    const res = await app.inject({
      method:  'PUT',
      url:     '/api/telegram/config',
      headers: { Authorization: `Bearer ${authToken}`, 'content-type': 'application/json' },
      payload: { botToken: 'test-bot-token-sec-audit-01' },
    });

    // Restore stubbed function and clear config so other tests are not polluted
    telegramService.getBotInfo = originalGetBotInfo;
    await telegramService.persistChannelConfig({ botToken: '', botUsername: '', webhookUrl: '', secretToken: '' });
    console.warn = originalWarn;

    assert.equal(res.statusCode, 200, `PUT telegram/config debe devolver 200, recibió ${res.statusCode}: ${res.body}`);
    const body = JSON.parse(res.body);
    assert.ok(body.success, 'success debe ser true');
    assert.ok(body.config, 'debe incluir objeto config');
    assert.equal(body.config.secretToken, undefined, 'AUDIT-SEC-01: secretToken NUNCA debe estar en la respuesta PUT');
    assert.equal(body.config.botToken, undefined, 'botToken NO debe estar en la respuesta PUT');
  });

  test('PUT /api/whatsapp/config → verifyToken ausente en la respuesta (SEC-AUDIT-03)', async () => {
    const whatsappService = require('../src/services/whatsappService');
    const originalWarn = console.warn;
    console.warn = () => {};

    const res = await app.inject({
      method:  'PUT',
      url:     '/api/whatsapp/config',
      headers: { Authorization: `Bearer ${authToken}`, 'content-type': 'application/json' },
      payload: {
        phoneNumberId:     'test-phone-sec-audit-03',
        businessAccountId: 'test-biz-sec-audit-03',
        accessToken:       'test-access-token-sec-audit-03',
        verifyToken:       'test-verify-token-sec-audit-03',
        appSecret:         'test-app-secret-sec-audit-03',
      },
    });

    // Restore empty config so other tests are not polluted
    await whatsappService.persistChannelConfig({
      phoneNumberId: '', businessAccountId: '', accessToken: '', verifyToken: '', appSecret: '',
    });
    console.warn = originalWarn;

    assert.equal(res.statusCode, 200, `PUT whatsapp/config debe devolver 200, recibió ${res.statusCode}: ${res.body}`);
    const body = JSON.parse(res.body);
    assert.ok(body.success, 'success debe ser true');
    assert.ok(body.config, 'debe incluir objeto config');
    assert.equal(body.config.verifyToken, undefined, 'SEC-AUDIT-03: verifyToken NUNCA debe estar en la respuesta PUT');
    assert.equal(body.config.accessToken, undefined, 'accessToken NO debe estar en la respuesta PUT');
    assert.equal(body.config.appSecret, undefined, 'appSecret NO debe estar en la respuesta PUT');
  });
});
