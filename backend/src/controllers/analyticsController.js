// Analytics controller — thin HTTP layer.
// Business logic lives in analyticsService.js.
// All endpoints require JWT auth + resolveTenant middleware (injected via route preHandler).

const analyticsService = require('../services/analyticsService');
const { sendSuccess, sendError } = require('../utils/response');

const VALID_RANGES = ['day', 'week', 'month', 'year'];
const DEFAULT_RANGE = 'week';

// request.tenantId is set by resolveTenant middleware — never fall back to JWT claims.
// Falling back to request.user?.tenantId would bypass active-membership re-verification
// and allow evicted users to access analytics data for tenants they no longer belong to.
const resolveParams = (request) => ({
  tenantId: request.tenantId,
  range: VALID_RANGES.includes(request.query?.range) ? request.query.range : DEFAULT_RANGE,
});

exports.getVolume = async (request, reply) => {
  try {
    const { tenantId, range } = resolveParams(request);
    const data = await analyticsService.getVolume(tenantId, range);
    return sendSuccess(reply, data, 200);
  } catch (err) {
    request.log.error({ err }, 'getVolume error');
    return sendError(reply, 'Error al obtener volumen de conversaciones', 500);
  }
};

exports.getResponseTime = async (request, reply) => {
  try {
    const { tenantId, range } = resolveParams(request);
    const data = await analyticsService.getResponseTime(tenantId, range);
    return sendSuccess(reply, data, 200);
  } catch (err) {
    request.log.error({ err }, 'getResponseTime error');
    return sendError(reply, 'Error al obtener tiempos de respuesta', 500);
  }
};

exports.getAgentPerf = async (request, reply) => {
  try {
    const { tenantId, range } = resolveParams(request);
    const data = await analyticsService.getAgentPerf(tenantId, range);
    return sendSuccess(reply, data, 200);
  } catch (err) {
    request.log.error({ err }, 'getAgentPerf error');
    return sendError(reply, 'Error al obtener rendimiento de agentes', 500);
  }
};

exports.getMessageMetrics = async (request, reply) => {
  try {
    const { tenantId, range } = resolveParams(request);
    const data = await analyticsService.getMessageMetrics(tenantId, range);
    return sendSuccess(reply, data, 200);
  } catch (err) {
    request.log.error({ err }, 'getMessageMetrics error');
    return sendError(reply, 'Error al obtener métricas de mensajes', 500);
  }
};

/*
 * curl de prueba (obtén token primero con POST /api/auth/login):
 *
 * curl -X GET "http://localhost:4000/api/analytics/volume?range=week" \
 *   -b cookies.txt
 *
 * curl -X GET "http://localhost:4000/api/analytics/response-time?range=month" \
 *   -b cookies.txt
 *
 * curl -X GET "http://localhost:4000/api/analytics/agent-perf?range=week" \
 *   -b cookies.txt
 *
 * curl -X GET "http://localhost:4000/api/analytics/messages?range=day" \
 *   -b cookies.txt
 */
