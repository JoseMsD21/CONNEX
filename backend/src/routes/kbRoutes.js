/**
 * kbRoutes.js — Routes for the trainable KB (documents + AI agents + website crawler sources).
 *
 * Registered under prefix /api/kb in index.js.
 * All routes require JWT authentication and tenant resolution.
 */

const auth          = require('../middleware/auth');
const resolveTenant = require('../middleware/resolveTenant');
const requireRole   = require('../middleware/requireRole');
const kbController  = require('../controllers/knowledgeBaseDocumentController');
const { ACTION_TYPES, MAX_ACTION_INSTRUCTIONS_LENGTH } = require('../config/constants');

// SEC-KB-01: reads stay open to every tenant member (same convention as
// GET /api/knowledge-base and GET /api/workflows — docs/ROLES_AND_PERMISSIONS.md §3.8).
// Writes (create/update/delete documents and AI agents) are configuration of the
// AI/KB system, not day-to-day conversation data, so they require owner/admin —
// same convention as POST/PUT/DELETE on /api/knowledge-base and /api/workflows.
const preHandler   = [auth, resolveTenant];
const adminHandler = [auth, resolveTenant, requireRole(['owner', 'admin'])];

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

// COMP-01: Schema for one entry of the `actions` array — actionType is a closed
// enum (ACTION_TYPES, shared with aiAgentService.js via config/constants.js),
// instructions is free text capped at MAX_ACTION_INSTRUCTIONS_LENGTH and may be
// explicitly null (clears the instructions without disabling the action).
const agentActionItemSchema = {
  type: 'object',
  required: ['actionType'],
  additionalProperties: false,
  properties: {
    actionType:   { type: 'string', enum: ACTION_TYPES },
    isEnabled:    { type: 'boolean' },
    instructions: { type: ['string', 'null'], maxLength: MAX_ACTION_INSTRUCTIONS_LENGTH },
  },
};

// COMP-01: `actions` never has more entries than ACTION_TYPES itself — the
// controller additionally validates actionType/instructions before any DB call.
const agentActionsSchema = {
  type: 'array',
  maxItems: ACTION_TYPES.length,
  items: agentActionItemSchema,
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
      isActive:     { type: 'boolean' },
      actions:      agentActionsSchema,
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
      actions:      agentActionsSchema,
    },
  },
};

// COMP-02: website crawler source config — maxItems/maxLength on the glob
// arrays prevents an oversized body from reaching the controller (SEC-NEW-01).
const MAX_GLOB_LENGTH  = 200;
const MAX_GLOBS_ITEMS  = 20;
const MAX_CRAWL_DEPTH  = 10;
const RESYNC_SCHEDULES = ['never', 'daily', 'weekly'];

const globArraySchema = {
  type: 'array',
  maxItems: MAX_GLOBS_ITEMS,
  items: { type: 'string', maxLength: MAX_GLOB_LENGTH },
};

// SEC-NEW-01: Schema for POST /website-sources — only sourceUrl is required,
// everything else falls back to kbWebsiteSourceService defaults.
const createWebsiteSourceSchema = {
  body: {
    type: 'object',
    required: ['sourceUrl'],
    additionalProperties: false,
    properties: {
      sourceUrl:      { type: 'string', maxLength: MAX_SOURCE_URL_LENGTH },
      maxDepth:       { type: 'integer', minimum: 0, maximum: MAX_CRAWL_DEPTH },
      includeGlobs:   globArraySchema,
      excludeGlobs:   globArraySchema,
      resyncSchedule: { type: 'string', enum: RESYNC_SCHEDULES },
    },
  },
};

module.exports = async (fastify) => {
  // Documents — read: any tenant member. Write: owner/admin only (SEC-KB-01).
  fastify.get('/documents',        { preHandler },                                    kbController.listDocuments);
  fastify.post('/documents',       { preHandler: adminHandler, schema: addDocumentSchema }, kbController.addDocument);
  fastify.delete('/documents/:id', { preHandler: adminHandler },                       kbController.deleteDocument);

  // AI Agents — read: any tenant member. Write: owner/admin only (SEC-KB-01).
  fastify.get('/agents',        { preHandler },                                       kbController.listAgents);
  fastify.post('/agents',       { preHandler: adminHandler, schema: createAgentSchema }, kbController.createAgent);
  fastify.put('/agents/:id',    { preHandler: adminHandler, schema: updateAgentSchema }, kbController.updateAgent);
  fastify.delete('/agents/:id', { preHandler: adminHandler },                          kbController.deleteAgent);

  // Website Sources (COMP-02) — read: any tenant member. Write: owner/admin only (SEC-KB-01).
  fastify.get('/website-sources',        { preHandler },                                                 kbController.listWebsiteSources);
  fastify.post('/website-sources',       { preHandler: adminHandler, schema: createWebsiteSourceSchema }, kbController.createWebsiteSource);
  fastify.delete('/website-sources/:id', { preHandler: adminHandler },                                    kbController.deleteWebsiteSource);
};
