// Analytics routes — all endpoints require JWT + tenant resolution.
// Registered in index.js under prefix /api/analytics.

const analyticsController = require('../controllers/analyticsController');
const auth                 = require('../middleware/auth');
const resolveTenant        = require('../middleware/resolveTenant');

const preHandler = [auth, resolveTenant];

module.exports = async function routes(fastify) {
  // GET /api/analytics/volume?range=day|week|month|year
  fastify.get('/volume', { preHandler }, analyticsController.getVolume);

  // GET /api/analytics/response-time?range=day|week|month|year
  fastify.get('/response-time', { preHandler }, analyticsController.getResponseTime);

  // GET /api/analytics/agent-perf?range=day|week|month|year
  fastify.get('/agent-perf', { preHandler }, analyticsController.getAgentPerf);

  // GET /api/analytics/messages?range=day|week|month|year
  fastify.get('/messages', { preHandler }, analyticsController.getMessageMetrics);
};
