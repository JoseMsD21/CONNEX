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

const preHandler = [auth, resolveTenant];

// AUDIT-ALTO-01: max field lengths — prevents oversized payloads from reaching the controller.
const MAX_TOKEN_NAME_LENGTH  = 100;
const MAX_PERMISSION_LENGTH  = 100;
const MAX_PERMISSIONS_COUNT  = 50;
const MAX_ID_LENGTH          = 50; // IDs are uuidv4

// AUDIT-ALTO-01: schema for POST / — enforces required fields, max lengths and no extra props.
// expiresAt uses format: 'date-time' (ajv built into Fastify's default schema compiler,
// no other route in this project uses it yet, but it validates correctly out of the box).
const createTokenSchema = {
  body: {
    type: 'object',
    required: ['name'],
    additionalProperties: false,
    properties: {
      name: { type: 'string', minLength: 1, maxLength: MAX_TOKEN_NAME_LENGTH },
      permissions: {
        type: 'array',
        maxItems: MAX_PERMISSIONS_COUNT,
        items: { type: 'string', maxLength: MAX_PERMISSION_LENGTH },
      },
      expiresAt: { type: 'string', format: 'date-time' },
    },
  },
};

// AUDIT-ALTO-01: schema for DELETE /:id — bounds the id param length (uuidv4 length is fixed).
const revokeTokenSchema = {
  params: {
    type: 'object',
    required: ['id'],
    additionalProperties: false,
    properties: {
      id: { type: 'string', maxLength: MAX_ID_LENGTH },
    },
  },
};

module.exports = async function apiTokensRoutes(fastify) {
  fastify.get('/',       { preHandler }, ctrl.listTokens);
  fastify.post('/',      { preHandler, schema: createTokenSchema }, ctrl.createToken);
  fastify.delete('/:id', { preHandler, schema: revokeTokenSchema }, ctrl.revokeToken);
};
