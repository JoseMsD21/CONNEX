const reportsController = require('../controllers/reportsController');
const auth = require('../middleware/auth');

module.exports = async function routes(fastify, options) {
  fastify.get('/stats', { preHandler: auth }, reportsController.getStats);
};
