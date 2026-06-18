const quickRepliesController = require('../controllers/quickRepliesController');
const auth                   = require('../middleware/auth');
const resolveTenant          = require('../middleware/resolveTenant');

const preHandler = [auth, resolveTenant];

module.exports = async function quickRepliesRoutes(fastify) {
  fastify.get('/quick-replies',      { preHandler }, quickRepliesController.getQuickReplies);
  fastify.post('/quick-replies',     { preHandler, schema: { body: { type: 'object' } } }, quickRepliesController.createQuickReply);
  fastify.delete('/quick-replies/:id', { preHandler }, quickRepliesController.deleteQuickReply);
};
