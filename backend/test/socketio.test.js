/**
 * Integration tests — Socket.IO real connection (QA-ALTO-02)
 * Run: node --test test/socketio.test.js
 *
 * Uses a real TCP server (fastify.listen({ port: 0 })) because fastify.inject()
 * does not support WebSocket upgrades. Each test suite creates its own server
 * instance on a random OS-assigned port to avoid port conflicts.
 *
 * Socket.IO is initialized inline here (not imported from index.js) because
 * index.js is a self-executing module — it starts the server on require(). We
 * replicate only the subset of setupSocketIO needed by these tests: the JWT
 * authentication middleware plus the three event handlers under test.
 *
 * All tests run in in-memory mode (db.isConfigured = false) so SQL Server is
 * not required. The test user is seeded via buildApp()'s inMemoryUsers array.
 */

'use strict';

const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const jwt    = require('jsonwebtoken');
const { Server: SocketServer } = require('socket.io');
const { io: SocketClient }     = require('socket.io-client');

const {
  buildApp,
  TEST_USER_EMAIL,
  TEST_USER_PASSWORD,
  extractCookieValue,
} = require('./helpers/buildApp');
const { parseCookieValue } = require('../src/utils/cookieParser');

// ── Constants ────────────────────────────────────────────────────────────────

const SOCKET_TIMEOUT_MS      = 4000;
const SOCKET_CONNECT_TIMEOUT = 3000;
const LOCALHOST_URL          = 'http://127.0.0.1';

// ── Helpers ───────────────────────────────────────────────────────────────────

/**
 * Returns a Promise that resolves with the event payload when `eventName`
 * fires on `socket`, or rejects after `timeoutMs` milliseconds.
 * Prevents tests from hanging indefinitely when an expected event never arrives.
 */
function waitForEvent(socket, eventName, timeoutMs = SOCKET_TIMEOUT_MS) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`Timeout (${timeoutMs}ms) waiting for event: ${eventName}`)),
      timeoutMs
    );
    socket.once(eventName, (data) => {
      clearTimeout(timer);
      resolve(data);
    });
  });
}

/**
 * Returns a Promise that resolves when the socket emits 'connect',
 * or rejects when it emits 'connect_error'.
 * Used to assert that authentication succeeds.
 */
function waitForConnect(socket, timeoutMs = SOCKET_CONNECT_TIMEOUT) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`Timeout (${timeoutMs}ms) waiting for connect`)),
      timeoutMs
    );
    socket.once('connect', () => { clearTimeout(timer); resolve(); });
    socket.once('connect_error', (err) => { clearTimeout(timer); reject(err); });
  });
}

/**
 * Returns a Promise that resolves when the socket emits 'connect_error',
 * or rejects when it emits 'connect' (unexpected success).
 * Used to assert that authentication fails.
 */
function waitForConnectError(socket, timeoutMs = SOCKET_CONNECT_TIMEOUT) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`Timeout (${timeoutMs}ms) waiting for connect_error`)),
      timeoutMs
    );
    socket.once('connect_error', (err) => { clearTimeout(timer); resolve(err); });
    socket.once('connect', () => {
      clearTimeout(timer);
      reject(new Error('Expected connect_error but socket connected successfully'));
    });
  });
}

/**
 * Attaches Socket.IO to a Fastify server and wires the subset of event handlers
 * needed by these tests: JWT auth middleware, joinConversation, sendMessage.
 *
 * This function reimplements the logic from index.js setupSocketIO() without
 * the fastify.log / fastify.decorate calls that require a running Fastify app
 * singleton. It is intentionally kept minimal — it tests the protocol, not the
 * production wiring.
 *
 * @param {import('http').Server} httpServer - The raw Node HTTP server
 * @returns {import('socket.io').Server}
 */
function attachSocketIO(httpServer) {
  const io = new SocketServer(httpServer, {
    cors: { origin: '*', methods: ['GET', 'POST'] },
    // Disable reconnection so tests don't retry after intentional disconnects
    reconnection: false,
  });

  // Replicates authenticateSocketConnection from index.js:
  // reads connex_access cookie from the handshake, verifies JWT, injects user context.
  io.use((socket, next) => {
    const cookieHeader = socket.handshake.headers.cookie || '';
    const accessToken  = parseCookieValue(cookieHeader, 'connex_access');

    if (!accessToken) {
      return next(new Error('Authentication required'));
    }

    try {
      const decoded      = jwt.verify(accessToken, process.env.JWT_SECRET);
      socket.userId      = decoded.sub;
      socket.userEmail   = decoded.email;
      socket.userRole    = decoded.role;
      socket.tenantId    = decoded.tenantId   || 'default';
      socket.tenantRole  = decoded.tenantRole || 'agent';
      return next();
    } catch (_err) {
      return next(new Error('Invalid or expired token'));
    }
  });

  io.on('connection', (socket) => {
    // joinConversation: validates conversationId, then joins the tenant-scoped room.
    socket.on('joinConversation', async (data) => {
      const { conversationId } = data || {};
      if (!conversationId) {
        socket.emit('error', { message: 'conversationId is required' });
        return;
      }

      const tenantId = socket.tenantId || 'default';

      try {
        const chatService   = require('../src/services/chatService');
        const conversation  = await chatService.getConversationById(conversationId, tenantId);
        if (!conversation) {
          socket.emit('error', { message: 'Conversation not found' });
          return;
        }
        const room = `tenant:${tenantId}:conversation:${conversationId}`;
        socket.join(room);
        socket.emit('joinedConversation', { conversationId, room });
      } catch (err) {
        socket.emit('error', { message: 'Failed to join conversation' });
      }
    });

    // sendMessage: persists via chatService then broadcasts to the room.
    socket.on('sendMessage', async (data) => {
      const { conversationId, content } = data || {};
      if (!conversationId || !content) {
        socket.emit('error', { message: 'conversationId and content are required' });
        return;
      }

      const tenantId = socket.tenantId || 'default';
      const room     = `tenant:${tenantId}:conversation:${conversationId}`;

      try {
        const chatService = require('../src/services/chatService');
        const message     = await chatService.addMessage(conversationId, {
          content,
          senderId: socket.userId,
        }, tenantId);
        io.to(room).emit('message', { conversationId, message });
      } catch (err) {
        socket.emit('error', { message: 'Failed to send message' });
      }
    });
  });

  return io;
}

/**
 * Builds a Fastify app with Socket.IO attached, starts it on a random port,
 * and returns both the app instance and the server URL.
 *
 * Socket.IO must be set up BEFORE fastify.listen() — the raw HTTP server
 * (fastify.server) is available after app.ready() but before listen().
 *
 * @returns {{ app: import('fastify').FastifyInstance, serverUrl: string }}
 */
async function buildAppWithSocket() {
  const app = await buildApp();

  // Attach Socket.IO to the underlying Node HTTP server.
  // fastify.server is available post-ready() regardless of whether listen() ran.
  attachSocketIO(app.server);

  // Port 0 lets the OS pick a free port — eliminates port-in-use flakiness.
  await app.listen({ port: 0, host: '127.0.0.1' });

  const { port } = app.server.address();
  const serverUrl = `${LOCALHOST_URL}:${port}`;

  return { app, serverUrl };
}

/**
 * Logs in the test user via HTTP inject and returns the connex_access cookie value.
 * Used to construct authenticated Socket.IO connections.
 */
async function getValidAccessToken(app) {
  const res = await app.inject({
    method:  'POST',
    url:     '/api/auth/login',
    payload: { email: TEST_USER_EMAIL, password: TEST_USER_PASSWORD },
  });
  const token = extractCookieValue(res.headers['set-cookie'], 'connex_access');
  assert.ok(token, 'login must set connex_access cookie');
  return token;
}

/**
 * Creates a Socket.IO client connected to `serverUrl` with the given cookie.
 * `autoConnect: false` lets us call connect() manually inside the test so we
 * can attach listeners before any events fire.
 */
function createSocketClient(serverUrl, cookieValue) {
  const cookieHeader = cookieValue ? `connex_access=${cookieValue}` : '';
  return SocketClient(serverUrl, {
    transports:       ['websocket'],
    autoConnect:      false,
    reconnection:     false,
    extraHeaders:     { cookie: cookieHeader },
    timeout:          SOCKET_CONNECT_TIMEOUT,
  });
}

// ── Test suite ─────────────────────────────────────────────────────────────────

describe('Socket.IO integration (QA-ALTO-02)', () => {
  let app;
  let serverUrl;
  let validToken;

  before(async () => {
    ({ app, serverUrl } = await buildAppWithSocket());
    validToken = await getValidAccessToken(app);
  });

  after(async () => {
    // Close the Fastify server — also tears down the Socket.IO server
    await app.close();
  });

  // ── Test 1: valid JWT → connection accepted ──────────────────────────────

  test('handshake con JWT válido — conexión aceptada', async () => {
    const client = createSocketClient(serverUrl, validToken);

    try {
      client.connect();
      await waitForConnect(client);
      assert.ok(client.connected, 'el socket debe estar conectado');
    } finally {
      client.disconnect();
    }
  });

  // ── Test 2: invalid JWT → connection rejected ────────────────────────────

  test('handshake con JWT inválido — conexión rechazada', async () => {
    // Craft a syntactically valid JWT but signed with the wrong secret so
    // jsonwebtoken's verify() throws — the middleware must emit connect_error.
    const WRONG_SECRET = 'wrong-secret-that-will-never-match';
    const forgedToken  = jwt.sign(
      { sub: 'attacker-001', email: 'attacker@bad.io' },
      WRONG_SECRET
    );

    const client = createSocketClient(serverUrl, forgedToken);

    try {
      client.connect();
      const err = await waitForConnectError(client);
      assert.ok(err instanceof Error, 'debe emitir un Error en connect_error');
      assert.match(err.message, /invalid|expired|token/i,
        'el mensaje de error debe indicar token inválido');
    } finally {
      client.disconnect();
    }
  });

  // ── Test 3: no token → connection rejected ───────────────────────────────

  test('handshake sin token — conexión rechazada', async () => {
    // Pass empty string so createSocketClient sends Cookie: '' header,
    // which means parseCookieValue will return null (no connex_access cookie).
    const client = createSocketClient(serverUrl, '');

    try {
      client.connect();
      const err = await waitForConnectError(client);
      assert.ok(err instanceof Error, 'debe emitir un Error en connect_error');
      assert.match(err.message, /auth|token|required/i,
        'el mensaje debe indicar que se requiere autenticación');
    } finally {
      client.disconnect();
    }
  });

  // ── Test 4: joinConversation con sala válida ──────────────────────────────

  test('joinConversation con conversación válida — socket entra a la sala', async () => {
    // Create a conversation in the in-memory store so the service finds it
    const chatService   = require('../src/services/chatService');
    const conversation  = await chatService.createConversation({
      name:          'Socket Test Conv',
      participantId: 'participant-socket-001',
      channel:       'web',
    });

    const client = createSocketClient(serverUrl, validToken);

    try {
      client.connect();
      await waitForConnect(client);

      // Emit joinConversation and wait for the confirmation event
      client.emit('joinConversation', { conversationId: conversation.id });
      const payload = await waitForEvent(client, 'joinedConversation');

      assert.equal(payload.conversationId, conversation.id,
        'la confirmación debe incluir el conversationId correcto');
      assert.ok(typeof payload.room === 'string' && payload.room.length > 0,
        'la confirmación debe incluir el nombre de la sala');
      assert.ok(payload.room.includes(conversation.id),
        'el nombre de la sala debe contener el conversationId');
    } finally {
      client.disconnect();
    }
  });

  // ── Test 5: message broadcast to all clients in the room ─────────────────

  test('sendMessage — el evento message llega a todos los clientes en la sala', async () => {
    const chatService  = require('../src/services/chatService');
    const conversation = await chatService.createConversation({
      name:          'Socket Broadcast Test',
      participantId: 'participant-socket-002',
      channel:       'web',
    });

    // Two separate authenticated clients: sender and observer.
    // Both join the same conversation room. The observer verifies that the
    // broadcast reaches clients other than the sender.
    const sender   = createSocketClient(serverUrl, validToken);
    const observer = createSocketClient(serverUrl, validToken);

    try {
      sender.connect();
      observer.connect();

      await Promise.all([
        waitForConnect(sender),
        waitForConnect(observer),
      ]);

      // Both clients join the conversation room
      sender.emit('joinConversation',   { conversationId: conversation.id });
      observer.emit('joinConversation', { conversationId: conversation.id });

      await Promise.all([
        waitForEvent(sender,   'joinedConversation'),
        waitForEvent(observer, 'joinedConversation'),
      ]);

      // Set up observer listener BEFORE sender emits so no race condition
      const observerMessagePromise = waitForEvent(observer, 'message');

      sender.emit('sendMessage', {
        conversationId: conversation.id,
        content:        'Hola desde el test de broadcast',
      });

      const received = await observerMessagePromise;

      assert.equal(received.conversationId, conversation.id,
        'el evento message debe incluir el conversationId correcto');
      assert.ok(received.message,
        'el evento message debe incluir el objeto message');
      assert.equal(received.message.content, 'Hola desde el test de broadcast',
        'el contenido del mensaje debe coincidir con el enviado');
    } finally {
      sender.disconnect();
      observer.disconnect();
    }
  });

  // ── Test 6: joinConversation con ID inexistente → error emitido ───────────

  test('joinConversation con conversación inexistente — emite evento error', async () => {
    const client = createSocketClient(serverUrl, validToken);

    try {
      client.connect();
      await waitForConnect(client);

      client.emit('joinConversation', { conversationId: 'uuid-that-does-not-exist-xyz' });
      const errorPayload = await waitForEvent(client, 'error');

      assert.ok(typeof errorPayload.message === 'string',
        'el evento error debe incluir una propiedad message');
      assert.match(errorPayload.message, /not found|encontrada/i,
        'el mensaje de error debe indicar que la conversación no fue encontrada');
    } finally {
      client.disconnect();
    }
  });

  // ── Test 7: sendMessage sin conversationId → error emitido ───────────────

  test('sendMessage sin conversationId — emite evento error', async () => {
    const client = createSocketClient(serverUrl, validToken);

    try {
      client.connect();
      await waitForConnect(client);

      // Emit sendMessage with missing required fields
      client.emit('sendMessage', { content: 'mensaje sin conversación' });
      const errorPayload = await waitForEvent(client, 'error');

      assert.ok(typeof errorPayload.message === 'string',
        'el evento error debe incluir una propiedad message');
      assert.match(errorPayload.message, /conversationId|content|required/i,
        'el mensaje debe indicar qué campo falta');
    } finally {
      client.disconnect();
    }
  });
});
