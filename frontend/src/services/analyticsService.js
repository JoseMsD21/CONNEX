// Frontend analytics service.
// Wraps the four /api/analytics/* endpoints.
//
// sendSuccess() in the backend spreads the payload directly into the response body:
//   { success: true, byDay: [...], byChannel: [...], timestamp: "..." }
// There is NO nested `data` field. The axios interceptor in api.js returns
// response.data (the parsed body), so `res` here IS the full body object.
// Each method returns `res` directly so callers access fields at the root level.

import apiClient from './api';

const analyticsService = {
  /**
   * Conversation volume by day and by channel.
   * Returns { byDay, byChannel, success, timestamp }.
   * @param {string} range  day | week | month | year
   */
  async getVolume(range = 'week') {
    return apiClient.get(`/analytics/volume?range=${range}`);
  },

  /**
   * Average first-response time overall and per agent.
   * Returns { overallAvgMinutes, byAgent, success, timestamp }.
   * @param {string} range  day | week | month | year
   */
  async getResponseTime(range = 'week') {
    return apiClient.get(`/analytics/response-time?range=${range}`);
  },

  /**
   * Per-agent performance: assigned, resolved, pending, resolutionRate.
   * Returns { agents, success, timestamp }.
   * @param {string} range  day | week | month | year
   */
  async getAgentPerf(range = 'week') {
    return apiClient.get(`/analytics/agent-perf?range=${range}`);
  },

  /**
   * Total messages sent / received and breakdown by channel.
   * Returns { totalSent, totalReceived, byChannel, success, timestamp }.
   * @param {string} range  day | week | month | year
   */
  async getMessageMetrics(range = 'week') {
    return apiClient.get(`/analytics/messages?range=${range}`);
  },
};

export default analyticsService;
