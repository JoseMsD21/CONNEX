/**
 * Builds a configured Fastify instance for integration tests.
 * Does NOT call listen() — uses fastify.inject() instead.
 * Does NOT register rate-limit to avoid hitting limits during tests.
 *
 * Forces db.isConfigured = false so all services use the in-memory fallback.
 * This makes tests self-contained and independent of SQL Server availability.
 */
const fastify = require('fastify');
const bcrypt  = require('bcryptjs');

const TEST_BCRYPT_ROUNDS = 1;

const TEST_USER_EMAIL    = 'testuser@connex.test';
const TEST_USER_PASSWORD = 'TestPass123!';
const TEST_USER_ID       = 'test-user-001';

/**
 * Registers shared JSON schemas that routes reference via $ref.
 * Must be called before registering routes that use those schemas.
 *
 * @param {import('fastify').FastifyInstance} app
 */
function registerApiSchemas(app) {
  app.addSchema({
    $id: 'ApiToken',
    type: 'object',
    properties: {
      id:          { type: 'string' },
      tenantId:    { type: 'string' },
      name:        { type: 'string' },
      permissions: { type: 'array', items: { type: 'string' } },
      lastUsedAt:  { type: 'string', nullable: true },
      expiresAt:   { type: 'string', nullable: true },
      createdBy:   { type: 'string', nullable: true },
      isActive:    { type: 'boolean' },
      createdAt:   { type: 'string' },
    },
  });
}

/**
 * Registers all application routes on the Fastify instance.
 *
 * @param {import('fastify').FastifyInstance} app
 */
function registerRoutes(app) {
  const authRoutes             = require('../../src/routes/authRoutes');
  const chatRoutes             = require('../../src/routes/chatRoutes');
  const exportRoutes           = require('../../src/routes/exportRoutes');
  const contactsRoutes         = require('../../src/routes/contactsRoutes');
  const crmContactsRoutes      = require('../../src/routes/crmContactsRoutes');
  const channelsRoutes         = require('../../src/routes/channelsRoutes');
  const emailRoutes            = require('../../src/routes/emailRoutes');
  const whatsappRoutes         = require('../../src/routes/whatsappRoutes');
  const telegramRoutes         = require('../../src/routes/telegramRoutes');
  const instagramRoutes        = require('../../src/routes/instagramRoutes');
  const facebookRoutes         = require('../../src/routes/facebookRoutes');
  const notificationsRoutes    = require('../../src/routes/notificationsRoutes');
  const tagsRoutes             = require('../../src/routes/tagsRoutes');
  const conversationTagsRoutes = require('../../src/routes/conversationTagsRoutes');
  const assignmentRoutes       = require('../../src/routes/assignmentRoutes');
  const pqrRoutes              = require('../../src/routes/pqrRoutes');
  const usersRoutes            = require('../../src/routes/usersRoutes');
  const tenantMembersRoutes    = require('../../src/routes/tenantMembersRoutes');
  const analyticsRoutes            = require('../../src/routes/analyticsRoutes');
  const apiTokensRoutes            = require('../../src/routes/apiTokensRoutes');
  const quickRepliesRoutes         = require('../../src/routes/quickRepliesRoutes');
  const conversationStatusesRoutes = require('../../src/routes/conversationStatusesRoutes');
  const pipelineRoutes             = require('../../src/routes/pipelineRoutes');
  const reportsRoutes              = require('../../src/routes/reportsRoutes');
  const onboardingRoutes           = require('../../src/routes/onboardingRoutes');
  const billingRoutes              = require('../../src/routes/billingRoutes');
  const kbRoutes                   = require('../../src/routes/kbRoutes');

  app.register(authRoutes,             { prefix: '/api/auth' });
  app.register(chatRoutes,             { prefix: '/api/chat' });
  app.register(exportRoutes,           { prefix: '/api/chat' });
  app.register(conversationTagsRoutes, { prefix: '/api/chat' });
  app.register(contactsRoutes,         { prefix: '/api/contacts' });
  app.register(crmContactsRoutes,      { prefix: '/api/contacts' });
  app.register(channelsRoutes,         { prefix: '/api/channels' });
  app.register(emailRoutes,            { prefix: '/api/channels' });
  app.register(whatsappRoutes,         { prefix: '/api/whatsapp' });
  app.register(telegramRoutes,         { prefix: '/api/telegram' });
  app.register(instagramRoutes,        { prefix: '/api/instagram' });
  app.register(facebookRoutes,         { prefix: '/api/facebook' });
  app.register(notificationsRoutes,    { prefix: '/api/notifications' });
  app.register(tagsRoutes,             { prefix: '/api/tags' });
  app.register(assignmentRoutes,       { prefix: '/api' });
  app.register(pqrRoutes,              { prefix: '/api/pqr' });
  app.register(usersRoutes,            { prefix: '/api/users' });
  app.register(tenantMembersRoutes,    { prefix: '/api/tenants' });
  app.register(analyticsRoutes,            { prefix: '/api/analytics' });
  app.register(apiTokensRoutes,            { prefix: '/api/tokens' });
  app.register(quickRepliesRoutes,         { prefix: '/api/chat' });
  app.register(conversationStatusesRoutes, { prefix: '/api/chat' });
  app.register(pipelineRoutes,             { prefix: '/api/pipeline' });
  app.register(reportsRoutes,              { prefix: '/api/reports' });
  app.register(onboardingRoutes,           { prefix: '/api/onboarding' });
  app.register(billingRoutes,              { prefix: '/api/billing' });
  app.register(kbRoutes,                   { prefix: '/api/kb' });

  app.get('/api/health', async () => ({
    status: 'OK',
    service: 'CONNEX Backend',
    timestamp: new Date().toISOString(),
  }));
}

async function buildApp() {
  // Force in-memory mode on the db module before any controller reads db.isConfigured
  const db = require('../../src/db/sqlServer');
  db.isConfigured = false;

  // Stub the HaveIBeenPwned (Pwned Passwords) check for the whole test suite.
  // authController calls pwnedPasswordChecker.isPasswordPwned(...) via the module
  // object (never destructured), so this assignment is visible everywhere it's
  // used. Without this, every test that registers a user or changes a password
  // makes a real network call to api.pwnedpasswords.com — slow, dependent on
  // network availability in CI, and liable to fail unpredictably whenever a
  // hardcoded test password (e.g. 'Register123!') happens to be a real known
  // breach. Individual tests can still override this per-case (see
  // auth.test.js's HIBP describe block) and must restore it to `false` after.
  const pwnedPasswordChecker = require('../../src/utils/pwnedPasswordChecker');
  pwnedPasswordChecker.isPasswordPwned = async () => false;

  const errorHandler          = require('../../src/middleware/errorHandler');
  const { inMemoryUsers }     = require('../../src/services/authService');
  const tenantMembersService  = require('../../src/services/tenantMembersService');
  const { DEFAULT_TENANT_ID } = require('../../src/config/constants');

  const app = fastify({ logger: false });

  await app.register(require('@fastify/cors'), { origin: '*' });
  // Cookie plugin must be registered before routes so auth middleware can read cookies
  await app.register(require('@fastify/cookie'));

  // SEC-AUDIT-04: same helmet/hsts/Permissions-Policy config as index.js, reused
  // via middleware/securityHeaders.js so tests exercise real response headers
  // instead of assuming they exist.
  const { registerSecurityHeaders } = require('../../src/middleware/securityHeaders');
  registerSecurityHeaders(app);

  // Schemas must be registered before the routes that reference them via $ref
  registerApiSchemas(app);
  registerRoutes(app);

  app.setErrorHandler(errorHandler);

  // Seed test user if not already present (guard for shared module cache)
  const alreadySeeded = inMemoryUsers.some(u => u.email === TEST_USER_EMAIL);
  if (!alreadySeeded) {
    const hash = await bcrypt.hash(TEST_USER_PASSWORD, TEST_BCRYPT_ROUNDS);
    inMemoryUsers.push({
      id:       TEST_USER_ID,
      email:    TEST_USER_EMAIL,
      name:     'Test User',
      password: hash,
      role:     'user',
    });
  }

  await seedDefaultTenantMembership(tenantMembersService, DEFAULT_TENANT_ID);

  await app.ready();
  return app;
}

/**
 * Seeds an active 'owner' membership for the test user on the 'default' tenant.
 * resolveTenant (and, in strict mode, every read-only lookup in
 * tenantMembersService) depends on this record existing — without it, every
 * request made with the default-tenant test login gets rejected by
 * resolveTenant with 403 before it ever reaches a controller.
 *
 * Pushes the record directly into tenantMembersService.inMemoryMembers instead
 * of calling addMember(), because addMember() intentionally rejects tenantId
 * 'default' when MULTI_TENANT_STRICT=true (AUDIT-MT-01) — that guard targets
 * real API calls that expand the legacy tenant, not test fixture setup.
 *
 * @param {import('../../src/services/tenantMembersService')} tenantMembersService
 * @param {string} tenantId
 */
async function seedDefaultTenantMembership(tenantMembersService, tenantId) {
  const alreadyMember = await tenantMembersService.getMemberByUserId(tenantId, TEST_USER_ID);
  if (alreadyMember) return;
  const member = tenantMembersService.buildMemberRecord(tenantId, TEST_USER_ID, 'owner');
  tenantMembersService.inMemoryMembers.push(member);
}

/**
 * Normalizes Set-Cookie headers to an array regardless of whether Fastify
 * returns a single string or an array (depends on how many cookies are set).
 *
 * @param {string|string[]|undefined} setCookieHeaders
 * @returns {string[]}
 */
function normalizeCookieHeaders(setCookieHeaders) {
  if (!setCookieHeaders) return [];
  return Array.isArray(setCookieHeaders) ? setCookieHeaders : [setCookieHeaders];
}

/**
 * Extracts the value of a named cookie from the Set-Cookie response headers.
 *
 * Fastify may return Set-Cookie as a single string or as an array depending on
 * how many cookies are set in the response. This helper normalises both shapes.
 *
 * @param {string|string[]|undefined} setCookieHeaders - Value of res.headers['set-cookie']
 * @param {string} cookieName - Cookie name to look up (e.g. 'connex_access')
 * @returns {string|null} Cookie value without attributes, or null if not found
 */
function extractCookieValue(setCookieHeaders, cookieName) {
  const cookies = normalizeCookieHeaders(setCookieHeaders);
  const match = cookies.find(c => c.startsWith(`${cookieName}=`));
  if (!match) return null;
  return match.split(';')[0].replace(`${cookieName}=`, '');
}

module.exports = {
  buildApp,
  TEST_USER_EMAIL,
  TEST_USER_PASSWORD,
  normalizeCookieHeaders,
  extractCookieValue,
};
