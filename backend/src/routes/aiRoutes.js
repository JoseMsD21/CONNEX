const auth          = require('../middleware/auth');
const resolveTenant = require('../middleware/resolveTenant');
const aiController  = require('../controllers/aiController');

// MT-04: AI routes use [auth, resolveTenant] to inject request.tenantId.
const preHandler = [auth, resolveTenant];

module.exports = async (fastify) => {
  fastify.get('/config',        { preHandler }, aiController.getConfig);
  fastify.put('/config',        { preHandler }, aiController.updateConfig);
  fastify.get('/usage',         { preHandler }, aiController.getUsage);
  fastify.post('/suggest-reply', { preHandler }, aiController.suggestReply);
};
