const chatController = require('../controllers/chatController');
const auth = require('../middleware/auth');

module.exports = async function routes(fastify, options) {
  fastify.get('/conversations', { preHandler: auth }, chatController.getConversations);
  fastify.get('/conversations/:id', { preHandler: auth }, chatController.getConversationById);
  fastify.post('/conversations', { preHandler: auth, schema: { body: { type: 'object' } } }, chatController.createConversation);
  fastify.post('/conversations/:id/messages', { preHandler: auth, schema: { body: { type: 'object' } } }, chatController.postMessage);
  fastify.post('/conversations/:conversationId/assign-agent', { preHandler: auth, schema: { body: { type: 'object' } } }, chatController.assignConversation);
  // PATCH uses memberId (tenant_members) — replaces the legacy POST assign-agent that used agentId (agents table)
  fastify.patch('/conversations/:id/assign', { preHandler: auth, schema: { body: { type: 'object' } } }, chatController.assignConversationToMember);
  // PUT status — changes conversation status (open / pending / closed)
  fastify.put('/conversations/:id/status', { preHandler: auth, schema: { body: { type: 'object' } } }, chatController.updateConversationStatus);
};
