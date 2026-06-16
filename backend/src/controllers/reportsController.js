const reportsService = require('../services/reportsService');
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

/*
 * curl de prueba — primero obtén el token:
 * curl -X POST http://localhost:4000/api/auth/login \
 *   -H "Content-Type: application/json" \
 *   -d '{"email":"admin@connex.app","password":"Admin2025!"}'
 *
 * luego consulta estadísticas:
 * curl -X GET "http://localhost:4000/api/reports/stats?range=week" \
 *   -H "Authorization: Bearer TU_JWT_TOKEN"
 */
