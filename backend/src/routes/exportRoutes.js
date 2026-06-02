const exportController = require('../controllers/exportController');
const auth = require('../middleware/auth');

module.exports = async function exportRoutes(fastify) {
  // GET /api/chat/conversations/export
  // Query params (all optional): from, to, channel, status
  fastify.get('/conversations/export', { preHandler: auth }, exportController.exportConversationsCsv);
};
