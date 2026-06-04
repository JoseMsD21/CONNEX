const tagsController = require('../controllers/tagsController');
const auth = require('../middleware/auth');

// Routes mounted at /api/chat prefix (alongside chatRoutes)
module.exports = async function conversationTagsRoutes(fastify) {
  fastify.get(
    '/conversations/:id/tags',
    { preHandler: auth },
    tagsController.getConversationTags,
  );
  fastify.post(
    '/conversations/:id/tags',
    { preHandler: auth, schema: { body: { type: 'object' } } },
    tagsController.addTagToConversation,
  );
  fastify.delete(
    '/conversations/:id/tags/:tagId',
    { preHandler: auth },
    tagsController.removeTagFromConversation,
  );
};
