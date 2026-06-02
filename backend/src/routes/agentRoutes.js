const agentController = require('../controllers/agentController');
const auth = require('../middleware/auth');

module.exports = async function agentRoutes(fastify) {
  fastify.get('/', { preHandler: auth }, agentController.getAgents);
};
