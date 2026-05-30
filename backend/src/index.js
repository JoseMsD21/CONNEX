require('dotenv').config();
const fastify = require('fastify')({ logger: true });

// Routes
const chatRoutes = require('./routes/chatRoutes');
const authRoutes = require('./routes/authRoutes');
fastify.register(authRoutes, { prefix: '/api/auth' });
fastify.register(chatRoutes, { prefix: '/api/chat' });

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
  } catch (err) {
    fastify.log.error(err);
    process.exit(1);
  }
};

start();
