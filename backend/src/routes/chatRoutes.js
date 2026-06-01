const chatController = require('../controllers/chatController');
const auth = require('../middleware/auth');

module.exports = async function routes(fastify, options) {
  fastify.get('/conversations', { preHandler: auth }, chatController.getConversations);
  fastify.get('/conversations/:id', { preHandler: auth }, chatController.getConversationById);
  fastify.post('/conversations', { preHandler: auth, schema: { body: { type: 'object' } } }, chatController.createConversation);
  fastify.post('/conversations/:id/messages', { preHandler: auth, schema: { body: { type: 'object' } } }, chatController.postMessage);
  fastify.post('/conversations/:conversationId/assign-agent', { preHandler: auth, schema: { body: { type: 'object' } } }, chatController.assignConversation);
};
