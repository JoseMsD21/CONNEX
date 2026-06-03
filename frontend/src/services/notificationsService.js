import apiClient from './api';

// Maps backend pref keys to the shape returned/sent by the API
const notificationsService = {
  /**
   * Fetches the current user's notification preferences from the backend.
   * Returns an object with keys: emailAlerts, newConversation, messageReceived, agentAssigned.
   */
  async getPrefs() {
    const data = await apiClient.get('/notifications/prefs');
    return data.data;
  },

  /**
   * Persists notification preferences for the current user.
   * @param {object} prefs - Partial or full prefs object. Backend merges with existing.
   */
  async savePrefs(prefs) {
    const data = await apiClient.put('/notifications/prefs', prefs);
    return data.data;
  },
};

export default notificationsService;
