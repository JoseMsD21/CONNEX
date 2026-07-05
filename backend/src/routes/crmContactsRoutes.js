const crmController = require('../controllers/crmContactsController');
const auth          = require('../middleware/auth');
const resolveTenant = require('../middleware/resolveTenant');

// MT-04: CRM contact routes use [auth, resolveTenant] to inject request.tenantId.
const preHandler = [auth, resolveTenant];

// Maximum field lengths — prevents oversized input from reaching the controller (SEC-NEW-01).
const MAX_CHANNEL_LENGTH          = 30;
const MAX_CHANNEL_USER_ID_LENGTH  = 100;
const MAX_CHANNEL_USER_NAME_LENGTH = 200;

// SEC-NEW-01: Schema for POST /:id/channels — controller requires channel and channelUserId.
const addChannelSchema = {
  body: {
    type: 'object',
    required: ['channel', 'channelUserId'],
    additionalProperties: false,
    properties: {
      channel:         { type: 'string', maxLength: MAX_CHANNEL_LENGTH },
      channelUserId:   { type: 'string', maxLength: MAX_CHANNEL_USER_ID_LENGTH },
      channelUserName: { type: 'string', maxLength: MAX_CHANNEL_USER_NAME_LENGTH },
    },
  },
};

module.exports = async function crmContactsRoutes(fastify) {
  // Channel identity endpoints
  fastify.get(
    '/:id/channels',
    { preHandler },
    crmController.getContactChannels,
  );
  fastify.post(
    '/:id/channels',
    { preHandler, schema: addChannelSchema },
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
