/**
 * Channels status controller.
 * Exposes the unified channel health panel for the dashboard.
 */

const channelStatusService = require('../services/channelStatusService');
const { sendSuccess, sendError } = require('../utils/response');

/**
 * GET /api/channels/status
 * Returns connection status, last message timestamp, last error, and queue depth
 * for each configured channel. Requires JWT auth.
 */
exports.getStatus = async (request, reply) => {
  try {
    const status = await channelStatusService.getChannelsStatus();
    sendSuccess(reply, status, 200);
  } catch (error) {
    request.log.error({ err: error }, 'channelsController.getStatus error');
    sendError(reply, 'Error al obtener estado de canales', 500);
  }
};

/*
 * curl de prueba:
 * curl -H "Authorization: Bearer TU_JWT" http://localhost:4000/api/channels/status
 */
