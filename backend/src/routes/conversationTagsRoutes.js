const tagsController = require('../controllers/tagsController');
const auth           = require('../middleware/auth');
const resolveTenant  = require('../middleware/resolveTenant');

// MT-04: conversation-tag association routes use [auth, resolveTenant].
const preHandler = [auth, resolveTenant];

module.exports = async function conversationTagsRoutes(fastify) {
  fastify.get(
    '/conversations/:id/tags',
    { preHandler },
    tagsController.getConversationTags,
  );
  fastify.post(
    '/conversations/:id/tags',
    { preHandler, schema: { body: { type: 'object' } } },
    tagsController.addTagToConversation,
  );
  fastify.delete(
    '/conversations/:id/tags/:tagId',
    { preHandler },
    tagsController.removeTagFromConversation,
  );
};
