/**
 * aiRoutes.js — AI configuration and usage endpoints.
 * All routes require JWT authentication via the auth preHandler.
 */

const auth = require('../middleware/auth');
const aiController = require('../controllers/aiController');

module.exports = async (fastify) => {
  fastify.get('/config',  { preHandler: auth }, aiController.getConfig);
  fastify.put('/config',  { preHandler: auth }, aiController.updateConfig);
  fastify.get('/usage',   { preHandler: auth }, aiController.getUsage);
};
