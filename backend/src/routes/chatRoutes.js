const chatController  = require('../controllers/chatController');
const auth            = require('../middleware/auth');
const resolveTenant   = require('../middleware/resolveTenant');
const requireRole     = require('../middleware/requireRole');

// MT-04: all conversation routes now use [auth, resolveTenant] so that
// request.tenantId is available in the controller without fallback logic.
const preHandler = [auth, resolveTenant];

// BUG-CRIT-02 fix: DELETE requires admin or owner role — agents are not allowed
// to permanently delete conversations.
const deletePreHandler = [auth, resolveTenant, requireRole(['admin', 'owner'])];

// Maximum field lengths — prevents oversized input from reaching the controller (SEC-NEW-01).
const MAX_NAME_LENGTH    = 200;
const MAX_CONTENT_LENGTH = 10000;
const MAX_ID_LENGTH      = 50;
const MAX_STATUS_LENGTH  = 50;
const MAX_CHANNEL_LENGTH = 30;

// SEC-NEW-01: Schema for POST /conversations — enforces required fields and lengths.
const createConversationSchema = {
  body: {
    type: 'object',
    required: ['name'],
    additionalProperties: false,
    properties: {
      name:          { type: 'string', maxLength: MAX_NAME_LENGTH },
      channel:       { type: 'string', maxLength: MAX_CHANNEL_LENGTH },
      participantId: { type: 'string', maxLength: MAX_ID_LENGTH },
      status:        { type: 'string', maxLength: MAX_STATUS_LENGTH },
    },
  },
};

// SEC-NEW-01: Schema for POST /conversations/:id/messages.
const postMessageSchema = {
  body: {
    type: 'object',
    required: ['content'],
    additionalProperties: false,
    properties: {
      content:     { type: 'string', maxLength: MAX_CONTENT_LENGTH },
      messageType: { type: 'string', maxLength: 20 },
    },
  },
};

// SEC-NEW-01: Schema for POST /conversations/:id/assign-agent (legacy).
const assignAgentSchema = {
  body: {
    type: 'object',
    required: ['agentId'],
    additionalProperties: false,
    properties: {
      agentId: { type: 'string', maxLength: MAX_ID_LENGTH },
    },
  },
};

// SEC-NEW-01: Schema for PATCH /conversations/:id/assign (member-based assignment).
const assignMemberSchema = {
  body: {
    type: 'object',
    required: ['memberId'],
    additionalProperties: false,
    properties: {
      memberId: { type: 'string', maxLength: MAX_ID_LENGTH },
    },
  },
};

// SEC-NEW-01: Schema for PUT /conversations/:id/status.
const updateStatusSchema = {
  body: {
    type: 'object',
    required: ['status'],
    additionalProperties: false,
    properties: {
      status:   { type: 'string', maxLength: MAX_STATUS_LENGTH },
      statusId: { type: 'string', maxLength: MAX_ID_LENGTH },
    },
  },
};

module.exports = async function routes(fastify) {
  fastify.get('/conversations',                    { preHandler }, chatController.getConversations);
  fastify.get('/conversations/:id',                { preHandler }, chatController.getConversationById);
  fastify.get('/conversations/:id/summary',        { preHandler }, chatController.getConversationSummary);
  fastify.post('/conversations',                   { preHandler, schema: createConversationSchema }, chatController.createConversation);
  fastify.post('/conversations/:id/messages',      { preHandler, schema: postMessageSchema }, chatController.postMessage);
  fastify.post('/conversations/:conversationId/assign-agent', { preHandler, schema: assignAgentSchema }, chatController.assignConversation);
  // PATCH uses memberId (tenant_members) — replaces the legacy POST assign-agent that used agentId (agents table)
  fastify.patch('/conversations/:id/assign',       { preHandler, schema: assignMemberSchema }, chatController.assignConversationToMember);
  // PUT status — changes conversation status (open / pending / closed)
  fastify.put('/conversations/:id/status',         { preHandler, schema: updateStatusSchema }, chatController.updateConversationStatus);
  // DELETE — permanently removes a conversation and its messages (admin/owner only)
  fastify.delete('/conversations/:id',             { preHandler: deletePreHandler }, chatController.deleteConversation);
};
