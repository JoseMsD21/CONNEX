/**
 * apiTokensRoutes.js — Routes for API token management.
 *
 * These routes use auth + resolveTenant middlewares (standard JWT flow).
 * The authApiToken middleware is NOT used here — it is used on the endpoints
 * that external clients call WITH an API token, not to manage the tokens themselves.
 *
 * Registered in index.js with prefix /api/tokens.
 */

'use strict';

const auth          = require('../middleware/auth');
const resolveTenant = require('../middleware/resolveTenant');
const ctrl          = require('../controllers/apiTokensController');

module.exports = async function apiTokensRoutes(fastify) {
  // GET /api/tokens — list active tokens (no tokenHash)
  fastify.get('/', { preHandler: [auth, resolveTenant] }, ctrl.listTokens);

  // POST /api/tokens — create token, returns rawToken once
  fastify.post('/', { preHandler: [auth, resolveTenant] }, ctrl.createToken);

  // DELETE /api/tokens/:id — revoke token (isActive=0)
  fastify.delete('/:id', { preHandler: [auth, resolveTenant] }, ctrl.revokeToken);
};
