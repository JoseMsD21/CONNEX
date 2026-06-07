// agentStatusService.js — Frontend service for agent availability status.
// Calls PUT /api/agent/status (Fase 4 API).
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
   * Sends the new status to the backend and persists it locally.
   * @param {'online'|'away'|'offline'} status
   * @returns {Promise<object>} backend response data
   */
  updateStatus: async (status) => {
    if (!VALID_STATUSES.includes(status)) {
      throw new Error(`Estado inválido: ${status}. Valores válidos: ${VALID_STATUSES.join(', ')}`);
    }
    const res = await apiClient.put('/api/agent/status', { status });
    localStorage.setItem(STORAGE_KEY, status);
    return res.data;
  },
};

export default agentStatusService;
