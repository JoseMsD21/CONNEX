// notificationsItemService.js — Frontend service for individual notification items.
// Handles fetching the notification list and marking items as read.
// For notification preferences (email, new conversation, etc.) see notificationsService.js.

import apiClient from './api';

const DEFAULT_LIMIT = 30;

const notificationsItemService = {
  /**
   * Fetches the list of notifications for the current user.
   * The interceptor in api.js unwraps response.data, so the resolved value
   * is the full body { success, data: { notifications, unreadCount } }.
   * @param {number} limit - Max number of notifications to retrieve (default: 30)
   * @returns {Promise<{ notifications: object[], unreadCount: number }>}
   */
  getNotifications: async (limit = DEFAULT_LIMIT) => {
    const result = await apiClient.get(`/notifications?limit=${limit}`);
    return result;
  },

  /**
   * Marks a single notification as read.
   * @param {string} id - Notification UUID
   * @returns {Promise<object>} updated notification data from backend
   */
  markAsRead: async (id) => {
    const result = await apiClient.patch(`/notifications/${id}/read`);
    return result;
  },

  /**
   * Marks all notifications for the current user as read.
   * @returns {Promise<object>} backend confirmation data
   */
  markAllAsRead: async () => {
    const result = await apiClient.patch('/notifications/read-all');
    return result;
  },

  /**
   * Deletes a single notification. Scoped by userId on the backend — returns
   * 404 if the notification doesn't exist or belongs to another user.
   * @param {string} id - Notification UUID
   * @returns {Promise<object>} backend confirmation data
   */
  deleteNotification: async (id) => {
    const result = await apiClient.delete(`/notifications/${id}`);
    return result;
  },
};

export default notificationsItemService;
