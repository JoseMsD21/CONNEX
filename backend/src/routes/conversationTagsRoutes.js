const tagsController = require('../controllers/tagsController');
const auth           = require('../middleware/auth');
const resolveTenant  = require('../middleware/resolveTenant');

// MT-04: conversation-tag association routes use [auth, resolveTenant].
const preHandler = [auth, resolveTenant];

// Maximum field length — prevents oversized input from reaching the controller (SEC-NEW-01).
const MAX_TAG_ID_LENGTH = 50;

// SEC-NEW-01: Schema for POST /conversations/:id/tags — controller requires tagId.
const addTagToConversationSchema = {
  body: {
    type: 'object',
    required: ['tagId'],
    additionalProperties: false,
    properties: {
      tagId: { type: 'string', maxLength: MAX_TAG_ID_LENGTH },
    },
  },
};

module.exports = async function conversationTagsRoutes(fastify) {
  fastify.get(
    '/conversations/:id/tags',
    { preHandler },
    tagsController.getConversationTags,
  );
  fastify.post(
    '/conversations/:id/tags',
    { preHandler, schema: addTagToConversationSchema },
    tagsController.addTagToConversation,
  );
  fastify.delete(
    '/conversations/:id/tags/:tagId',
    { preHandler },
    tagsController.removeTagFromConversation,
  );
};
