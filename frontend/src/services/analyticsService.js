// Frontend analytics service.
// Wraps the four /api/analytics/* endpoints.
// The axios interceptor in api.js already unwraps response.data, so `res`
// here is the parsed body: { success, data, ... }.
// Each method returns res.data — the payload — following the project convention.

import apiClient from './api';

const analyticsService = {
  /**
   * Conversation volume by day and by channel.
   * @param {string} range  day | week | month | year
   */
  async getVolume(range = 'week') {
    const res = await apiClient.get(`/analytics/volume?range=${range}`);
    return res.data;
  },

  /**
   * Average first-response time overall and per agent.
   * @param {string} range  day | week | month | year
   */
  async getResponseTime(range = 'week') {
    const res = await apiClient.get(`/analytics/response-time?range=${range}`);
    return res.data;
  },

  /**
   * Per-agent performance: assigned, resolved, pending, resolutionRate.
   * @param {string} range  day | week | month | year
   */
  async getAgentPerf(range = 'week') {
    const res = await apiClient.get(`/analytics/agent-perf?range=${range}`);
    return res.data;
  },

  /**
   * Total messages sent / received and breakdown by channel.
   * @param {string} range  day | week | month | year
   */
  async getMessageMetrics(range = 'week') {
    const res = await apiClient.get(`/analytics/messages?range=${range}`);
    return res.data;
  },
};

export default analyticsService;
