/**
 * Integration tests — Channels: status endpoint, webhookQueue, retryWithBackoff
 * Run: node --test test/channels.test.js
 *
 * All tests use in-memory fallback (db.isConfigured = false).
 * No SQL Server required.
 */

const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const { buildApp, TEST_USER_EMAIL, TEST_USER_PASSWORD } = require('./helpers/buildApp');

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
  const cookies = res.headers['set-cookie'];
  const accessCookie = Array.isArray(cookies)
    ? cookies.find(c => c.startsWith('connex_access='))
    : null;
  authToken = accessCookie?.split(';')[0].replace('connex_access=', '');
  assert.ok(authToken, 'before(): login debe setear la cookie connex_access');
});

after(async () => { await app.close(); });

// ─── channelStatusService ────────────────────────────────────────────────────

describe('channelStatusService', () => {
  test('getChannelsStatus() retorna array con 2 canales y estructura correcta', async () => {
    // Force in-memory mode — require after buildApp forces db.isConfigured = false
    const channelStatusService = require('../src/services/channelStatusService');
    const status = await channelStatusService.getChannelsStatus();

    assert.ok(Array.isArray(status.channels), 'channels debe ser un array');
    assert.equal(status.channels.length, 2, 'debe haber exactamente 2 canales');

    for (const ch of status.channels) {
      assert.ok(typeof ch.name === 'string' && ch.name.length > 0, `${ch.name}: name debe ser string no vacío`);
      assert.ok(typeof ch.isConnected === 'boolean',               `${ch.name}: isConnected debe ser boolean`);
      assert.ok(ch.lastMessageAt === null || typeof ch.lastMessageAt === 'string', `${ch.name}: lastMessageAt debe ser string o null`);
      assert.ok(ch.lastError     === null || typeof ch.lastError     === 'string', `${ch.name}: lastError debe ser string o null`);
      assert.ok(typeof ch.sharedQueueDepth === 'number' && ch.sharedQueueDepth >= 0, `${ch.name}: sharedQueueDepth debe ser número >= 0`);
    }

    const names = status.channels.map((c) => c.name);
    assert.ok(names.includes('whatsapp'), 'debe incluir canal whatsapp');
    assert.ok(names.includes('telegram'), 'debe incluir canal telegram');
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
    assert.equal(body.channels.length, 2);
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
