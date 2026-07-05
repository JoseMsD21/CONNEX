const reportsController = require('../controllers/reportsController');
const auth              = require('../middleware/auth');
const resolveTenant     = require('../middleware/resolveTenant');

// MT-04: reports routes use [auth, resolveTenant] to inject request.tenantId.
const preHandler = [auth, resolveTenant];

// SEC-NEW-02: /generate enqueues a background job that scans the tenant's full
// conversation/message history — each call has real DB/CPU cost. 10/min per IP
// is generous for a human clicking "generate report" but blocks scripted abuse.
const GENERATE_REPORT_RATE_LIMIT = { max: 10, timeWindow: '1 minute' };

module.exports = async function routes(fastify) {
  fastify.get('/stats', { preHandler }, reportsController.getStats);
  // POST /api/reports/generate — enqueues async report job, responds 202 + jobId.
  fastify.post('/generate', {
    preHandler,
    config: { rateLimit: GENERATE_REPORT_RATE_LIMIT },
  }, reportsController.generateReport);
};
