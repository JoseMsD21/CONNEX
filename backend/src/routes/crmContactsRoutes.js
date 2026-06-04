const crmController = require('../controllers/crmContactsController');
const auth = require('../middleware/auth');

// Routes mounted at /api/contacts prefix (extends contactsRoutes)
module.exports = async function crmContactsRoutes(fastify) {
  // Channel identity endpoints
  fastify.get(
    '/:id/channels',
    { preHandler: auth },
    crmController.getContactChannels,
  );
  fastify.post(
    '/:id/channels',
    { preHandler: auth, schema: { body: { type: 'object' } } },
    crmController.addChannelToContact,
  );
  fastify.delete(
    '/:id/channels/:channelId',
    { preHandler: auth },
    crmController.removeChannelFromContact,
  );

  // 360° history and stats
  fastify.get(
    '/:id/conversations',
    { preHandler: auth },
    crmController.getContactConversations,
  );
  fastify.get(
    '/:id/stats',
    { preHandler: auth },
    crmController.getContactStats,
  );

  // Custom field definitions (tenant-scoped, mounted separately at /api)
  // Registered via assignmentRoutes prefix '/api' to share the /api/tenants/:tenantId scope
};
