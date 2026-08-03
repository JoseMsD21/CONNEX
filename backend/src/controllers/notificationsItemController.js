const notificationsItemService = require('../services/notificationsItemService');
const { sendSuccess, sendError } = require('../utils/response');

const MAX_NOTIFICATIONS_LIMIT = 100;
const DEFAULT_NOTIFICATIONS_LIMIT = 30;

// GET /api/notifications — list recent notifications + unread count
exports.listNotifications = async (request, reply) => {
  try {
    const userId = request.user?.sub ?? request.user?.id;
    const rawLimit = parseInt(request.query?.limit, 10);
    const limit = Number.isFinite(rawLimit) && rawLimit > 0
      ? Math.min(rawLimit, MAX_NOTIFICATIONS_LIMIT)
      : DEFAULT_NOTIFICATIONS_LIMIT;

    const [notifications, unreadCount] = await Promise.all([
      notificationsItemService.getUserNotifications(userId, limit),
      notificationsItemService.getUnreadCount(userId),
    ]);

    sendSuccess(reply, { notifications, unreadCount }, 200);
  } catch (err) {
    request.log.error({ err }, 'listNotifications error');
    sendError(reply, 'Error al obtener notificaciones', 500);
  }
};

// PATCH /api/notifications/:id/read — mark one notification as read
exports.markRead = async (request, reply) => {
  try {
    const userId = request.user?.sub ?? request.user?.id;
    const { id } = request.params;
    const updated = await notificationsItemService.markAsRead(id, userId);
    if (!updated) return sendError(reply, 'Notificación no encontrada', 404);
    sendSuccess(reply, updated, 200);
  } catch (err) {
    request.log.error({ err }, 'markRead error');
    sendError(reply, 'Error al marcar notificación como leída', 500);
  }
};

// PATCH /api/notifications/read-all — mark all notifications as read
exports.markAllRead = async (request, reply) => {
  try {
    const userId = request.user?.sub ?? request.user?.id;
    const result = await notificationsItemService.markAllAsRead(userId);
    sendSuccess(reply, result, 200);
  } catch (err) {
    request.log.error({ err }, 'markAllRead error');
    sendError(reply, 'Error al marcar todas las notificaciones como leídas', 500);
  }
};

// DELETE /api/notifications/:id — permanently removes a notification.
// Returns 404 both when the id does not exist and when it belongs to another
// user — the service never distinguishes the two cases, preventing enumeration.
exports.deleteNotification = async (request, reply) => {
  try {
    const userId = request.user?.sub ?? request.user?.id;
    const { id } = request.params;
    const deleted = await notificationsItemService.deleteNotification(id, userId);
    if (!deleted) return sendError(reply, 'Notificación no encontrada', 404);
    sendSuccess(reply, { id }, 200);
  } catch (err) {
    request.log.error({ err }, 'deleteNotification error');
    sendError(reply, 'Error al eliminar notificación', 500);
  }
};
