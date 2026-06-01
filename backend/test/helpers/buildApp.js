/**
 * Builds a configured Fastify instance for integration tests.
 * Does NOT call listen() — uses fastify.inject() instead.
 * Does NOT register rate-limit to avoid hitting limits during tests.
 */
const fastify = require('fastify');
const bcrypt  = require('bcryptjs');

const TEST_BCRYPT_ROUNDS = 1;

async function buildApp() {
  const app = fastify({ logger: false });

  // CORS permissive for tests
  await app.register(require('@fastify/cors'), { origin: '*' });

  // Routes — same prefixes as production
  await app.register(require('../../src/routes/authRoutes'),     { prefix: '/api/auth' });
  await app.register(require('../../src/routes/chatRoutes'),     { prefix: '/api/chat' });
  await app.register(require('../../src/routes/contactsRoutes'), { prefix: '/api/contacts' });

  app.get('/api/health', async () => ({
    status: 'OK',
    service: 'CONNEX Backend',
    timestamp: new Date().toISOString(),
  }));

  app.setErrorHandler(require('../../src/middleware/errorHandler'));

  // Seed one test user into the in-memory store before the app is ready
  const { inMemoryUsers } = require('../../src/controllers/authController');
  const hash = await bcrypt.hash('TestPass123!', TEST_BCRYPT_ROUNDS);
  inMemoryUsers.push({
    id:       'test-user-001',
    email:    'testuser@connex.test',
    name:     'Test User',
    password: hash,
    role:     'user',
  });

  await app.ready();
  return app;
}

module.exports = { buildApp };
