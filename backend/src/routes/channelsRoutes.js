/**
 * Channel status routes.
 * Registered with prefix /api/channels in index.js.
 */

const auth               = require('../middleware/auth');
const channelsController = require('../controllers/channelsController');

async function channelsRoutes(fastify) {
  fastify.get('/status', { preHandler: auth }, channelsController.getStatus);
}

module.exports = channelsRoutes;
