const auth               = require('../middleware/auth');
const resolveTenant      = require('../middleware/resolveTenant');
const channelsController = require('../controllers/channelsController');

// MT-04: channels routes use [auth, resolveTenant] to inject request.tenantId.
const preHandler = [auth, resolveTenant];

async function channelsRoutes(fastify) {
  fastify.get('/status', { preHandler }, channelsController.getStatus);
}

module.exports = channelsRoutes;
