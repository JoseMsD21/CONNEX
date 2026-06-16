const authController = require('../controllers/authController');
const auth = require('../middleware/auth');

// 20 attempts per 15 min in dev to avoid lockouts during testing.
// Production should enforce 5 via RATE_LIMIT_AUTH_MAX env var.
const MAX_AUTH_ATTEMPTS = process.env.NODE_ENV === 'production' ? 5 : 20;
const AUTH_RATE_WINDOW_MS = 15 * 60 * 1000;

module.exports = async function authRoutes(fastify, options) {
  fastify.post('/register', {
    config: { rateLimit: { max: MAX_AUTH_ATTEMPTS, timeWindow: AUTH_RATE_WINDOW_MS } },
    schema: { body: { type: 'object' } },
  }, authController.register);

  fastify.post('/login', {
    config: { rateLimit: { max: MAX_AUTH_ATTEMPTS, timeWindow: AUTH_RATE_WINDOW_MS } },
    schema: { body: { type: 'object' } },
  }, authController.login);

  // Refresh token uses the connex_refresh cookie as credential — no JWT middleware needed.
  // Higher limit than login because the app calls this silently on page load.
  fastify.post('/refresh', {
    config: { rateLimit: { max: MAX_AUTH_ATTEMPTS * 3, timeWindow: AUTH_RATE_WINDOW_MS } },
  }, authController.refresh);

  // Logout clears cookies server-side — no JWT middleware needed.
  fastify.post('/logout', authController.logout);

  fastify.post('/change-password', {
    preHandler: auth,
    schema: { body: { type: 'object' } },
  }, authController.changePassword);

  // MT-02: switch-tenant — issues new cookies with the selected tenantId in the JWT.
  // Requires a valid connex_access cookie (auth middleware). Does NOT use resolveTenant
  // because this endpoint IS the one that resolves the tenant for the session.
  fastify.post('/switch-tenant', {
    preHandler: auth,
    schema: { body: { type: 'object' } },
  }, authController.switchTenant);

  // MT-07: GET /tenants — returns all active tenant memberships for the authenticated user.
  // Used by TenantSwitcher.jsx to build the dropdown list.
  fastify.get('/tenants', { preHandler: auth }, authController.getTenants);
};
