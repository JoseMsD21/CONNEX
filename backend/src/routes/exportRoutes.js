const exportController = require('../controllers/exportController');
const auth             = require('../middleware/auth');
const resolveTenant    = require('../middleware/resolveTenant');

// MT-04: export route uses [auth, resolveTenant] to inject request.tenantId.
const preHandler = [auth, resolveTenant];

module.exports = async function exportRoutes(fastify) {
  // GET /api/chat/conversations/export
  // Query params (all optional): from, to, channel, status
  fastify.get('/conversations/export', { preHandler }, exportController.exportConversationsCsv);
};
