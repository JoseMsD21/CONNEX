const conversationStatusesController = require('../controllers/conversationStatusesController');
const chatController                 = require('../controllers/chatController');
const auth                           = require('../middleware/auth');
const resolveTenant                  = require('../middleware/resolveTenant');

const preHandler = [auth, resolveTenant];

module.exports = async function conversationStatusesRoutes(fastify) {
  fastify.get('/conversation-statuses',  { preHandler }, conversationStatusesController.getConversationStatuses);
  fastify.post('/conversation-statuses', { preHandler, schema: { body: { type: 'object' } } }, conversationStatusesController.createConversationStatus);
  // PATCH /conversations/:id/status — updates statusId (custom status FK), not the built-in status enum.
  // Registered here alongside GET/POST for conversation-statuses to keep all statusId-related routes together.
  fastify.patch('/conversations/:id/status', { preHandler, schema: { body: { type: 'object' } } }, chatController.updateConversationCustomStatus);
};
