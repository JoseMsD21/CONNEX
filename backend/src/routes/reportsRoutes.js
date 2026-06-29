const reportsController = require('../controllers/reportsController');
const auth              = require('../middleware/auth');
const resolveTenant     = require('../middleware/resolveTenant');

// MT-04: reports routes use [auth, resolveTenant] to inject request.tenantId.
const preHandler = [auth, resolveTenant];

module.exports = async function routes(fastify) {
  fastify.get('/stats', { preHandler }, reportsController.getStats);
  // POST /api/reports/generate — enqueues async report job, responds 202 + jobId.
  fastify.post('/generate', { preHandler }, reportsController.generateReport);
};
