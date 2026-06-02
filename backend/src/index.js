require('dotenv').config();
const fastify = require('fastify')({ logger: true });
const { runSeed } = require('./db/seed');

// CORS — must be registered before routes
// Accept both localhost and 127.0.0.1 to handle IPv4/IPv6 Vite dev server variations
const ALLOWED_ORIGINS = process.env.CORS_ORIGIN
  ? [process.env.CORS_ORIGIN]
  : ['http://localhost:5173', 'http://127.0.0.1:5173'];

fastify.register(require('@fastify/cors'), {
  origin: ALLOWED_ORIGINS,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'Cookie'],
  credentials: true,
});

// Cookie plugin — must be registered before routes so auth middleware can read cookies
fastify.register(require('@fastify/cookie'));

// Rate limiting — global: false means limits only apply to routes that set config.rateLimit.
// errorResponseBuilder returns an Error with statusCode 429 so the centralized
// errorHandler can render the project-standard { success, message } shape.
const AUTH_RATE_LIMIT_MESSAGE = 'Demasiados intentos. Intenta de nuevo en 15 minutos.';

fastify.register(require('@fastify/rate-limit'), {
  global: false,
  errorResponseBuilder: (_req, _ctx) => {
    const err = new Error(AUTH_RATE_LIMIT_MESSAGE);
    err.statusCode = 429;
    return err;
  },
});

const messageQueue = require('./queues/messageQueue');

// Routes
const chatRoutes = require('./routes/chatRoutes');
const authRoutes = require('./routes/authRoutes');
const contactsRoutes = require('./routes/contactsRoutes');
const whatsappRoutes = require('./routes/whatsappRoutes');
const telegramRoutes = require('./routes/telegramRoutes');
const reportsRoutes = require('./routes/reportsRoutes');
const notificationsRoutes = require('./routes/notificationsRoutes');
const channelsRoutes = require('./routes/channelsRoutes');
const agentRoutes  = require('./routes/agentRoutes');
const exportRoutes = require('./routes/exportRoutes');
fastify.register(authRoutes,          { prefix: '/api/auth' });
fastify.register(chatRoutes,          { prefix: '/api/chat' });
fastify.register(exportRoutes,        { prefix: '/api/chat' });
fastify.register(contactsRoutes,      { prefix: '/api/contacts' });
fastify.register(whatsappRoutes,      { prefix: '/api/whatsapp' });
fastify.register(telegramRoutes,      { prefix: '/api/telegram' });
fastify.register(reportsRoutes,       { prefix: '/api/reports' });
fastify.register(notificationsRoutes, { prefix: '/api/notifications' });
fastify.register(channelsRoutes,      { prefix: '/api/channels' });
fastify.register(agentRoutes,         { prefix: '/api/agents' });

// Health check route
fastify.get('/api/health', async (request, reply) => {
  return {
    status: 'OK',
    service: 'CONNEX Backend',
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || 'development',
  };
});

// Centralized error handler (registered after routes)
const errorHandler = require('./middleware/errorHandler');
fastify.setErrorHandler(errorHandler);

const setupSocketIO = (server) => {
  const { Server } = require('socket.io');
  const io = new Server(server, {
    cors: {
      origin: process.env.CORS_ORIGIN || 'http://localhost:5173',
      methods: ['GET', 'POST'],
    },
    reconnection: true,
  });

  fastify.decorate('io', io);

  io.on('connection', (socket) => {
    fastify.log.info({ socketId: socket.id }, 'Socket connected');

    socket.on('joinConversation', (data) => {
      const room = `conversation:${data.conversationId}`;
      socket.join(room);
      fastify.log.info({ socketId: socket.id, room }, 'Socket joined room');
    });

    socket.on('leaveConversation', (data) => {
      const room = `conversation:${data.conversationId}`;
      socket.leave(room);
      fastify.log.info({ socketId: socket.id, room }, 'Socket left room');
    });

    socket.on('sendMessage', (data) => {
      const room = `conversation:${data.conversationId}`;
      io.to(room).emit('message', data);
      fastify.log.info({ room }, 'Message broadcast via socket');
    });

    socket.on('disconnect', () => {
      fastify.log.info({ socketId: socket.id }, 'Socket disconnected');
    });
  });

  fastify.log.info('Socket.IO initialized');
  return io;
};

const start = async () => {
  try {
    const port = process.env.PORT || 4000;
    const host = process.env.HOST || '127.0.0.1';
    await fastify.listen({ port, host });

    // Setup Socket.IO after server is listening to avoid race conditions
    try {
      setupSocketIO(fastify.server);
    } catch (err) {
      fastify.log.warn({ err: err.message }, 'Socket.IO initialization failed');
    }

    // Start message queue worker — falls back silently if Redis is unavailable
    try {
      await messageQueue.startWorker();
    } catch (err) {
      fastify.log.warn({ err: err.message }, 'messageQueue worker failed to start — using in-memory fallback');
    }

    // Seed initial users so in-memory fallback has working credentials
    try {
      await runSeed();
    } catch (err) {
      fastify.log.warn({ err: err.message }, 'Seed failed — proceeding without seed data');
    }
  } catch (err) {
    fastify.log.error(err);
    process.exit(1);
  }
};

start();
