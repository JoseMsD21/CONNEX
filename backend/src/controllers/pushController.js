const pushNotificationService = require('../services/pushNotificationService');
const { sendSuccess, sendError } = require('../utils/response');

// Validates that the push subscription object sent by the browser is well-formed.
const isValidSubscription = (sub) =>
  sub &&
  typeof sub.endpoint === 'string' &&
  sub.endpoint.length > 0 &&
  sub.keys &&
  typeof sub.keys.p256dh === 'string' &&
  typeof sub.keys.auth === 'string';

module.exports = {
  // POST /api/push/subscribe
  // Saves or updates a push subscription for the authenticated user.
  subscribe: async (request, reply) => {
    try {
      const tenantId = request.tenantId;
      const userId = request.user.sub;
      const { subscription } = request.body || {};

      if (!isValidSubscription(subscription)) {
        return sendError(reply, 'subscription must include endpoint and keys.p256dh / keys.auth', 400);
      }

      const userAgent = request.headers['user-agent'] || null;
      await pushNotificationService.saveSubscription(tenantId, userId, subscription, userAgent);
      return sendSuccess(reply, { subscribed: true }, 201);
    } catch (err) {
      request.log.error({ err }, 'Failed to save push subscription');
      return sendError(reply, err.message || 'Error al guardar la suscripción push', 500);
    }
  },

  // DELETE /api/push/unsubscribe
  // Removes a specific push subscription endpoint for the authenticated user.
  unsubscribe: async (request, reply) => {
    try {
      const tenantId = request.tenantId;
      const userId = request.user.sub;
      const { endpoint } = request.body || {};

      if (!endpoint || typeof endpoint !== 'string') {
        return sendError(reply, 'endpoint es requerido', 400);
      }

      await pushNotificationService.removeSubscription(tenantId, userId, endpoint);
      return sendSuccess(reply, { unsubscribed: true });
    } catch (err) {
      request.log.error({ err }, 'Failed to remove push subscription');
      return sendError(reply, err.message || 'Error al eliminar la suscripción push', 500);
    }
  },

  // GET /api/push/vapid-public-key
  // Returns the VAPID public key so the browser can create a PushSubscription.
  // This endpoint is intentionally public — the public key is not a secret.
  getVapidPublicKey: async (request, reply) => {
    const publicKey = process.env.VAPID_PUBLIC_KEY || null;
    if (!publicKey) {
      return sendError(reply, 'Web Push no está configurado en este servidor', 503);
    }
    return sendSuccess(reply, { vapidPublicKey: publicKey });
  },
};
