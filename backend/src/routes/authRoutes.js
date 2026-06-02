const authController = require('../controllers/authController');
const auth = require('../middleware/auth');

const MAX_AUTH_ATTEMPTS = 5;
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
  // Rate-limited equally to login to prevent brute-forcing the refresh token.
  fastify.post('/refresh', {
    config: { rateLimit: { max: MAX_AUTH_ATTEMPTS, timeWindow: AUTH_RATE_WINDOW_MS } },
  }, authController.refresh);

  // Logout clears cookies server-side — no JWT middleware needed.
  fastify.post('/logout', authController.logout);

  fastify.post('/change-password', {
    preHandler: auth,
    schema: { body: { type: 'object' } },
  }, authController.changePassword);
};
