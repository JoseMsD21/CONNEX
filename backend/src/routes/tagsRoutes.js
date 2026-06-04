const tagsController = require('../controllers/tagsController');
const auth = require('../middleware/auth');

// Routes mounted at /api/tags
module.exports = async function tagsRoutes(fastify) {
  fastify.get('/',    { preHandler: auth }, tagsController.getTags);
  fastify.post('/',   { preHandler: auth, schema: { body: { type: 'object' } } }, tagsController.createTag);
  fastify.put('/:id', { preHandler: auth, schema: { body: { type: 'object' } } }, tagsController.updateTag);
  fastify.delete('/:id', { preHandler: auth }, tagsController.deleteTag);
  fastify.get('/:id/conversations', { preHandler: auth }, tagsController.getConversationsByTag);
};
