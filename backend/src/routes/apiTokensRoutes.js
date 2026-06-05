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
  fastify.get('/',       { preHandler: [auth, resolveTenant] }, ctrl.listTokens);
  fastify.post('/',      { preHandler: [auth, resolveTenant] }, ctrl.createToken);
  fastify.delete('/:id', { preHandler: [auth, resolveTenant] }, ctrl.revokeToken);
};
