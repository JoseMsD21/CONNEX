const crmController = require('../controllers/crmContactsController');
const auth          = require('../middleware/auth');
const resolveTenant = require('../middleware/resolveTenant');

// MT-04: CRM contact routes use [auth, resolveTenant] to inject request.tenantId.
const preHandler = [auth, resolveTenant];

module.exports = async function crmContactsRoutes(fastify) {
  // Channel identity endpoints
  fastify.get(
    '/:id/channels',
    { preHandler },
    crmController.getContactChannels,
  );
  fastify.post(
    '/:id/channels',
    { preHandler, schema: { body: { type: 'object' } } },
    crmController.addChannelToContact,
  );
  fastify.delete(
    '/:id/channels/:channelId',
    { preHandler },
    crmController.removeChannelFromContact,
  );

  // 360 degree history and stats
  fastify.get(
    '/:id/conversations',
    { preHandler },
    crmController.getContactConversations,
  );
  fastify.get(
    '/:id/stats',
    { preHandler },
    crmController.getContactStats,
  );
};
