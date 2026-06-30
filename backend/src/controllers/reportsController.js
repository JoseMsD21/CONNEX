const reportsService = require('../services/reportsService');
const jobQueue       = require('../queues/jobQueue');
const { sendSuccess, sendError } = require('../utils/response');

const VALID_RANGES = ['day', 'week', 'month', 'year'];
const DEFAULT_RANGE = 'week';

exports.getStats = async (request, reply) => {
  try {
    const rangeParam = request.query?.range;
    const range = VALID_RANGES.includes(rangeParam) ? rangeParam : DEFAULT_RANGE;
    const tenantId = request.tenantId;
    const stats = await reportsService.getStats(tenantId, range);
    sendSuccess(reply, stats, 200);
  } catch (error) {
    request.log.error({ err: error }, 'getStats error');
    sendError(reply, 'Error al obtener estadísticas', 500);
  }
};

// POST /api/reports/generate
// Enqueues an async report generation job and immediately responds with 202 + jobId.
// Poll GET /api/jobs/:jobId/status to check completion.
exports.generateReport = async (request, reply) => {
  try {
    const tenantId   = request.tenantId;
    const rangeParam = (request.body || {}).range || (request.query || {}).range;
    const range      = VALID_RANGES.includes(rangeParam) ? rangeParam : DEFAULT_RANGE;
    const { jobId }  = await jobQueue.enqueueJob('report:generate', { tenantId, range });
    return sendSuccess(reply, { jobId }, 202);
  } catch (error) {
    request.log.error({ err: error }, 'generateReport error');
    return sendError(reply, 'Error al encolar el reporte', 500);
  }
};

/*
 * curl de prueba — primero obtén el token:
 * curl -X POST http://localhost:4000/api/auth/login \
 *   -H "Content-Type: application/json" \
 *   -d '{"email":"admin@connex.app","password":"Admin2025!"}'
 *
 * luego consulta estadísticas:
 * curl -X GET "http://localhost:4000/api/reports/stats?range=week" \
 *   -H "Authorization: Bearer TU_JWT_TOKEN"
 *
 * encolar un reporte async:
 * curl -X POST http://localhost:4000/api/reports/generate \
 *   -H "Authorization: Bearer TU_JWT_TOKEN"
 *
 * consultar estado:
 * curl -X GET http://localhost:4000/api/jobs/<jobId>/status \
 *   -H "Authorization: Bearer TU_JWT_TOKEN"
 */
