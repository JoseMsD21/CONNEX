const tagsController = require('../controllers/tagsController');
const auth           = require('../middleware/auth');
const resolveTenant  = require('../middleware/resolveTenant');

// MT-04: tags routes use [auth, resolveTenant] to inject request.tenantId.
const preHandler = [auth, resolveTenant];

module.exports = async function tagsRoutes(fastify) {
  fastify.get('/',    { preHandler }, tagsController.getTags);
  fastify.post('/',   { preHandler, schema: { body: { type: 'object' } } }, tagsController.createTag);
  fastify.put('/:id', { preHandler, schema: { body: { type: 'object' } } }, tagsController.updateTag);
  fastify.delete('/:id', { preHandler }, tagsController.deleteTag);
  fastify.get('/:id/conversations', { preHandler }, tagsController.getConversationsByTag);
};
