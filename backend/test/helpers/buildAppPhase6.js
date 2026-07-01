/**
 * buildAppPhase6.js — Test app factory that includes Phase 6 routes.
 * Extends buildApp.js with facebook, campaigns, and AI routes.
 * Does NOT call listen() — uses fastify.inject() instead.
 * Forces db.isConfigured = false so all services use the in-memory fallback.
 *
 * Used by: facebook.test.js, campaigns.test.js, ai.test.js (BYOK coverage).
 */

'use strict';

const fastify = require('fastify');
const bcrypt  = require('bcryptjs');

const TEST_BCRYPT_ROUNDS  = 1;
const TEST_USER_EMAIL     = 'testphase6@connex.test';
const TEST_USER_PASSWORD  = 'TestPass123!';

async function buildAppPhase6() {
  // Force in-memory mode before any route or controller reads db.isConfigured
  const db = require('../../src/db/sqlServer');
  db.isConfigured = false;

  const authRoutes         = require('../../src/routes/authRoutes');
  const chatRoutes         = require('../../src/routes/chatRoutes');
  const aiRoutes           = require('../../src/routes/aiRoutes');
  const facebookRoutes     = require('../../src/routes/facebookRoutes');
  const campaignRoutes     = require('../../src/routes/campaignRoutes');
  const whatsappRoutes     = require('../../src/routes/whatsappRoutes');
  const telegramRoutes     = require('../../src/routes/telegramRoutes');
  const tenantMembersRoutes = require('../../src/routes/tenantMembersRoutes');
  const errorHandler       = require('../../src/middleware/errorHandler');
  const { inMemoryUsers }  = require('../../src/services/authService');

  const app = fastify({ logger: false });

  await app.register(require('@fastify/cors'), { origin: '*' });
  await app.register(require('@fastify/cookie'));

  // facebookRoutes registers its own content-type parser — must be on a sub-scope.
  // Register as a separate plugin so the raw body parser stays isolated to /api/facebook.
  app.register(facebookRoutes,      { prefix: '/api/facebook' });
  app.register(authRoutes,          { prefix: '/api/auth' });
  app.register(chatRoutes,          { prefix: '/api/chat' });
  app.register(aiRoutes,            { prefix: '/api/ai' });
  app.register(campaignRoutes,      { prefix: '/api/campaigns' });
  app.register(whatsappRoutes,      { prefix: '/api/whatsapp' });
  app.register(telegramRoutes,      { prefix: '/api/telegram' });
  app.register(tenantMembersRoutes, { prefix: '/api/tenants' });

  app.setErrorHandler(errorHandler);

  // Seed isolated test user for Phase 6 tests
  const alreadySeeded = inMemoryUsers.some((u) => u.email === TEST_USER_EMAIL);
  if (!alreadySeeded) {
    const hash = await bcrypt.hash(TEST_USER_PASSWORD, TEST_BCRYPT_ROUNDS);
    inMemoryUsers.push({
      id:       'test-phase6-user-001',
      email:    TEST_USER_EMAIL,
      name:     'Phase6 Test User',
      password: hash,
      role:     'admin',
    });
  }

  await app.ready();
  return app;
}

/**
 * Extracts the value of a named cookie from the Set-Cookie response headers.
 */
function extractCookieValue(setCookieHeaders, cookieName) {
  const cookies = Array.isArray(setCookieHeaders) ? setCookieHeaders : [setCookieHeaders || ''];
  const match = cookies.find((c) => c.startsWith(`${cookieName}=`));
  if (!match) return null;
  return match.split(';')[0].replace(`${cookieName}=`, '');
}

module.exports = { buildAppPhase6, TEST_USER_EMAIL, TEST_USER_PASSWORD, extractCookieValue };
