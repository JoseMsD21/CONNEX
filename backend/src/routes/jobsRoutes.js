const jobsController = require('../controllers/jobsController');
const auth           = require('../middleware/auth');
const resolveTenant  = require('../middleware/resolveTenant');

const preHandler = [auth, resolveTenant];

module.exports = async function jobsRoutes(fastify) {
  // GET /api/jobs/:jobId/status — returns current status for any enqueued job.
  // Requires authentication so only members of the tenant can poll job results.
  fastify.get('/jobs/:jobId/status', { preHandler }, jobsController.getJobStatus);
};
