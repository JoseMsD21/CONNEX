const chatController  = require('../controllers/chatController');
const auth            = require('../middleware/auth');
const resolveTenant   = require('../middleware/resolveTenant');

// MT-04: all conversation routes now use [auth, resolveTenant] so that
// request.tenantId is available in the controller without fallback logic.
const preHandler = [auth, resolveTenant];

module.exports = async function routes(fastify) {
  fastify.get('/conversations',                    { preHandler }, chatController.getConversations);
  fastify.get('/conversations/:id',                { preHandler }, chatController.getConversationById);
  fastify.post('/conversations',                   { preHandler, schema: { body: { type: 'object' } } }, chatController.createConversation);
  fastify.post('/conversations/:id/messages',      { preHandler, schema: { body: { type: 'object' } } }, chatController.postMessage);
  fastify.post('/conversations/:conversationId/assign-agent', { preHandler, schema: { body: { type: 'object' } } }, chatController.assignConversation);
  // PATCH uses memberId (tenant_members) — replaces the legacy POST assign-agent that used agentId (agents table)
  fastify.patch('/conversations/:id/assign',       { preHandler, schema: { body: { type: 'object' } } }, chatController.assignConversationToMember);
  // PUT status — changes conversation status (open / pending / closed)
  fastify.put('/conversations/:id/status',         { preHandler, schema: { body: { type: 'object' } } }, chatController.updateConversationStatus);
  // DELETE — permanently removes a conversation and its messages (admin/owner only)
  fastify.delete('/conversations/:id',             { preHandler }, chatController.deleteConversation);
};
