const notificationsService = require('../services/notificationsService');
const { sendSuccess, sendError } = require('../utils/response');

const ALLOWED_PREF_KEYS = ['emailAlerts', 'newConversation', 'messageReceived', 'agentAssigned'];

const pickAllowedPrefs = (body) =>
  ALLOWED_PREF_KEYS.reduce((acc, key) => {
    if (key in body) acc[key] = Boolean(body[key]);
    return acc;
  }, {});

module.exports = {
  getPrefs: async (request, reply) => {
    try {
      const userId = request.user.sub;
      const prefs = await notificationsService.getPrefs(userId);
      return sendSuccess(reply, prefs);
    } catch (err) {
      request.log.error({ err }, 'Failed to fetch notification preferences');
      return sendError(reply, 'Error al obtener preferencias de notificación', 500);
    }
  },

  savePrefs: async (request, reply) => {
    try {
      const userId = request.user.sub;
      const body = request.body || {};
      const prefs = pickAllowedPrefs(body);

      if (Object.keys(prefs).length === 0) {
        return sendError(reply, 'Debe enviar al menos una preferencia para actualizar', 400);
      }

      const saved = await notificationsService.savePrefs(userId, prefs);
      return sendSuccess(reply, saved);
    } catch (err) {
      request.log.error({ err }, 'Failed to save notification preferences');
      return sendError(reply, 'Error al guardar preferencias de notificación', 500);
    }
  },
};
