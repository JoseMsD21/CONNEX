import apiClient from './api';

// apiClient interceptor returns response.data (the body) directly.
// Notification preferences are stored per-user (not per-tenant).
// Web Push subscriptions are stored per-device via the /api/push endpoints.

// Returns notification preferences for the authenticated user.
const getNotificationPrefs = async () => {
  const response = await apiClient.get('/notifications/prefs');
  return response.prefs ?? response.data;
};

// Updates notification preferences for the authenticated user.
// Payload: { emailAlerts?, newConversation?, messageReceived?, agentAssigned? }
const saveNotificationPrefs = async (prefsPayload) => {
  const response = await apiClient.put('/notifications/prefs', prefsPayload);
  return response.prefs ?? response.data;
};

// Registers a Web Push subscription object from the browser's PushManager.
// subscription: PushSubscription serialized via toJSON()
const subscribePush = async (subscription) => {
  const response = await apiClient.post('/push/subscribe', { subscription });
  return response;
};

// Removes a Web Push subscription (on logout or permission revocation).
// subscription: PushSubscription serialized via toJSON()
const unsubscribePush = async (subscription) => {
  const response = await apiClient.post('/push/unsubscribe', { subscription });
  return response;
};

export const pushService = {
  getNotificationPrefs,
  saveNotificationPrefs,
  subscribePush,
  unsubscribePush,
};
export default pushService;
