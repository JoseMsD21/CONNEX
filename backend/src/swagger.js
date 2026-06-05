/**
 * swagger.js — OpenAPI 3.0.3 documentation for CONNEX public API.
 *
 * Documents all endpoints that accept API token authentication (authApiToken middleware).
 * UI available at GET /api/docs (development only by default).
 * JSON spec available at GET /api/docs/json.
 *
 * Compatible with @fastify/swagger@8.x + @fastify/swagger-ui@4.x (Fastify 4.x).
 */

'use strict';

const swaggerPlugin   = require('@fastify/swagger');
const swaggerUiPlugin = require('@fastify/swagger-ui');

const SWAGGER_ROUTE_PREFIX = '/api/docs';

// OpenAPI 3.0.3 specification configuration
const openapiConfig = {
  openapi: '3.0.3',
  info: {
    title:       'CONNEX API',
    description: 'REST API for CONNEX omnichannel platform. Authenticate using an API token or a JWT cookie.',
    version:     '1.0.0',
    contact: {
      name:  'CONNEX Support',
      email: 'support@connex.app',
    },
  },
  servers: [
    { url: 'http://localhost:4000', description: 'Local development' },
  ],
  components: {
    securitySchemes: {
      BearerAuth: {
        type:        'http',
        scheme:      'bearer',
        description: 'API token obtained from POST /api/tokens. Pass as: Authorization: Bearer <token>',
      },
      CookieAuth: {
        type: 'apiKey',
        in:   'cookie',
        name: 'connex_access',
        description: 'JWT access token set automatically by POST /api/auth/login.',
      },
    },
  },
  security: [{ BearerAuth: [] }],
  tags: [
    { name: 'tokens',        description: 'API token management' },
    { name: 'conversations', description: 'Chat conversations' },
    { name: 'messages',      description: 'Conversation messages' },
    { name: 'contacts',      description: 'Contact management' },
  ],
};

// Route schemas for documented endpoints
const tokenSchemas = {
  listTokens: {
    tags:        ['tokens'],
    summary:     'List active API tokens',
    description: 'Returns active tokens for the authenticated tenant. tokenHash is never included.',
    security:    [{ CookieAuth: [] }],
    response: {
      200: {
        description: 'List of active tokens',
        type: 'object',
        properties: {
          success:   { type: 'boolean' },
          tokens:    { type: 'array', items: { $ref: '#/components/schemas/ApiToken' } },
          timestamp: { type: 'string', format: 'date-time' },
        },
      },
    },
  },

  createToken: {
    tags:        ['tokens'],
    summary:     'Create an API token',
    description: 'Creates a new API token. The rawToken is returned ONCE and cannot be retrieved again.',
    security:    [{ CookieAuth: [] }],
    body: {
      type:     'object',
      required: ['name'],
      properties: {
        name:        { type: 'string', description: 'Human-readable label for the token' },
        permissions: { type: 'array', items: { type: 'string' }, default: [] },
        expiresAt:   { type: 'string', format: 'date-time', nullable: true },
      },
    },
    response: {
      201: {
        description: 'Token created — rawToken shown once',
        type: 'object',
        properties: {
          success:   { type: 'boolean' },
          rawToken:  { type: 'string', description: 'Full token value — store it now, cannot be retrieved again' },
          tokenId:   { type: 'string' },
          name:      { type: 'string' },
          expiresAt: { type: 'string', format: 'date-time', nullable: true },
          createdAt: { type: 'string', format: 'date-time' },
          timestamp: { type: 'string', format: 'date-time' },
        },
      },
    },
  },

  revokeToken: {
    tags:    ['tokens'],
    summary: 'Revoke an API token',
    security: [{ CookieAuth: [] }],
    params: {
      type: 'object',
      properties: { id: { type: 'string' } },
      required:   ['id'],
    },
    response: {
      200: {
        description: 'Token revoked',
        type:        'object',
        properties: {
          success:   { type: 'boolean' },
          message:   { type: 'string' },
          timestamp: { type: 'string', format: 'date-time' },
        },
      },
    },
  },
};

// Reusable component schemas registered via @fastify/swagger addSchema
const componentSchemas = [
  {
    $id: 'ApiToken',
    type: 'object',
    properties: {
      id:          { type: 'string' },
      tenantId:    { type: 'string' },
      name:        { type: 'string' },
      permissions: { type: 'array', items: { type: 'string' } },
      lastUsedAt:  { type: 'string', format: 'date-time', nullable: true },
      expiresAt:   { type: 'string', format: 'date-time', nullable: true },
      createdBy:   { type: 'string', nullable: true },
      isActive:    { type: 'boolean' },
      createdAt:   { type: 'string', format: 'date-time' },
    },
  },
];

/**
 * Registers @fastify/swagger and @fastify/swagger-ui on the Fastify instance.
 * Must be called before routes are registered.
 * @param {import('fastify').FastifyInstance} fastify
 */
async function registerSwagger(fastify) {
  await fastify.register(swaggerPlugin, { openapi: openapiConfig });

  await fastify.register(swaggerUiPlugin, {
    routePrefix: SWAGGER_ROUTE_PREFIX,
    uiConfig: {
      docExpansion: 'list',
      deepLinking:  true,
    },
    staticCSP: true,
  });

  // Register reusable schemas so routes can reference them with $ref
  for (const schema of componentSchemas) {
    fastify.addSchema(schema);
  }
}

module.exports = { registerSwagger, tokenSchemas };
