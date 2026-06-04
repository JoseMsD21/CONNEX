/**
 * buildAppPhase3.js — Test app factory that includes Phase 3 routes.
 * Extends buildApp.js with AI, workflows, and knowledge-base routes.
 * Does NOT call listen() — uses fastify.inject() instead.
 * Forces db.isConfigured = false so all services use the in-memory fallback.
 */
const fastify = require('fastify');
const bcrypt  = require('bcryptjs');

const TEST_BCRYPT_ROUNDS = 1;
const TEST_USER_EMAIL    = 'testphase3@connex.test';
const TEST_USER_PASSWORD = 'TestPass123!';

async function buildAppPhase3() {
  // Force in-memory mode before any controller reads db.isConfigured
  const db = require('../../src/db/sqlServer');
  db.isConfigured = false;

  const authRoutes            = require('../../src/routes/authRoutes');
  const chatRoutes            = require('../../src/routes/chatRoutes');
  const aiRoutes              = require('../../src/routes/aiRoutes');
  const workflowsRoutes       = require('../../src/routes/workflowsRoutes');
  const knowledgeBaseRoutes   = require('../../src/routes/knowledgeBaseRoutes');
  const errorHandler          = require('../../src/middleware/errorHandler');
  const { inMemoryUsers }     = require('../../src/controllers/authController');

  const app = fastify({ logger: false });

  await app.register(require('@fastify/cors'), { origin: '*' });
  await app.register(require('@fastify/cookie'));

  app.register(authRoutes,          { prefix: '/api/auth' });
  app.register(chatRoutes,          { prefix: '/api/chat' });
  app.register(aiRoutes,            { prefix: '/api/ai' });
  app.register(workflowsRoutes,     { prefix: '/api/workflows' });
  app.register(knowledgeBaseRoutes, { prefix: '/api/knowledge-base' });

  app.setErrorHandler(errorHandler);

  // Seed isolated test user for Phase 3 tests
  const alreadySeeded = inMemoryUsers.some((u) => u.email === TEST_USER_EMAIL);
  if (!alreadySeeded) {
    const hash = await bcrypt.hash(TEST_USER_PASSWORD, TEST_BCRYPT_ROUNDS);
    inMemoryUsers.push({
      id:       'test-phase3-user-001',
      email:    TEST_USER_EMAIL,
      name:     'Phase3 Test User',
      password: hash,
      role:     'user',
    });
  }

  await app.ready();
  return app;
}

module.exports = { buildAppPhase3, TEST_USER_EMAIL, TEST_USER_PASSWORD };
