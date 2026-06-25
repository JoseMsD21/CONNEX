// agentStatusService.js — Frontend service for agent availability status.
// Calls PUT /agent/status (baseURL in api.js already includes /api).
// Persists last-known status in localStorage for UI restore on reload.

import apiClient from './api';

const STORAGE_KEY = 'connex_agent_status';

const VALID_STATUSES = ['online', 'away', 'offline'];

const agentStatusService = {
  /**
   * Returns the last status saved in localStorage (default: 'online').
   * @returns {'online'|'away'|'offline'}
   */
  getStoredStatus: () => {
    const stored = localStorage.getItem(STORAGE_KEY);
    return VALID_STATUSES.includes(stored) ? stored : 'online';
  },

  /**
   * Fetches the current agent status from the backend.
   * The interceptor in api.js unwraps response.data, so the resolved value
   * is already the body object { success, data: { memberId, status, ... } }.
   * @returns {Promise<{ memberId: string, status: string }>}
   */
  getStatus: async () => {
    // api.js interceptor returns response.data — baseURL already includes /api
    const result = await apiClient.get('/agent/status');
    return result.data;
  },

  /**
   * Sends the new status to the backend and persists it locally.
   * @param {'online'|'away'|'offline'} status
   * @returns {Promise<object>} backend response data
   */
  updateStatus: async (status) => {
    if (!VALID_STATUSES.includes(status)) {
      throw new Error(`Estado inválido: ${status}. Valores válidos: ${VALID_STATUSES.join(', ')}`);
    }
    // api.js interceptor returns response.data — baseURL already includes /api
    const result = await apiClient.put('/agent/status', { status });
    localStorage.setItem(STORAGE_KEY, status);
    return result.data;
  },

  /**
   * Caches an externally-received status (from server load or Socket.IO) in localStorage.
   * Use this instead of writing localStorage directly to keep all storage access
   * through the service and avoid key naming divergence across components.
   * @param {'online'|'away'|'offline'} status
   */
  cacheStatus: (status) => {
    if (VALID_STATUSES.includes(status)) {
      localStorage.setItem(STORAGE_KEY, status);
    }
  },
};

export default agentStatusService;
