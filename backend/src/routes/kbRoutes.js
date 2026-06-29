/**
 * kbRoutes.js — Routes for the trainable KB (documents + AI agents).
 *
 * Registered under prefix /api/kb in index.js.
 * All routes require JWT authentication and tenant resolution.
 */

const auth          = require('../middleware/auth');
const resolveTenant = require('../middleware/resolveTenant');
const kbController  = require('../controllers/knowledgeBaseDocumentController');

const preHandler = [auth, resolveTenant];

// Maximum field lengths — prevents oversized input from reaching the controller (SEC-NEW-01).
const MAX_TITLE_LENGTH         = 200;
const MAX_CONTENT_LENGTH       = 100000; // KB documents may be longer than regular content
const MAX_SOURCE_TYPE_LENGTH   = 20;
const MAX_SOURCE_URL_LENGTH    = 2048;
const MAX_AGENT_NAME_LENGTH    = 100;
const MAX_SYSTEM_PROMPT_LENGTH = 10000;

// SEC-NEW-01: Schema for POST /documents — enforces required fields and max lengths.
const addDocumentSchema = {
  body: {
    type: 'object',
    required: ['title', 'content', 'sourceType'],
    additionalProperties: false,
    properties: {
      title:      { type: 'string', maxLength: MAX_TITLE_LENGTH },
      sourceType: { type: 'string', maxLength: MAX_SOURCE_TYPE_LENGTH },
      content:    { type: 'string', maxLength: MAX_CONTENT_LENGTH },
      sourceUrl:  { type: 'string', maxLength: MAX_SOURCE_URL_LENGTH },
    },
  },
};

// SEC-NEW-01: Schema for POST /agents — enforces required fields and max lengths.
const createAgentSchema = {
  body: {
    type: 'object',
    required: ['name', 'systemPrompt'],
    additionalProperties: false,
    properties: {
      name:         { type: 'string', maxLength: MAX_AGENT_NAME_LENGTH },
      systemPrompt: { type: 'string', maxLength: MAX_SYSTEM_PROMPT_LENGTH },
    },
  },
};

// SEC-NEW-01: Schema for PUT /agents/:id — none required on update.
const updateAgentSchema = {
  body: {
    type: 'object',
    additionalProperties: false,
    properties: {
      name:         { type: 'string', maxLength: MAX_AGENT_NAME_LENGTH },
      systemPrompt: { type: 'string', maxLength: MAX_SYSTEM_PROMPT_LENGTH },
      isActive:     { type: 'boolean' },
    },
  },
};

module.exports = async (fastify) => {
  // Documents
  fastify.get('/documents',        { preHandler }, kbController.listDocuments);
  fastify.post('/documents',       { preHandler, schema: addDocumentSchema }, kbController.addDocument);
  fastify.delete('/documents/:id', { preHandler }, kbController.deleteDocument);

  // AI Agents
  fastify.get('/agents',        { preHandler }, kbController.listAgents);
  fastify.post('/agents',       { preHandler, schema: createAgentSchema }, kbController.createAgent);
  fastify.put('/agents/:id',    { preHandler, schema: updateAgentSchema }, kbController.updateAgent);
  fastify.delete('/agents/:id', { preHandler }, kbController.deleteAgent);
};
