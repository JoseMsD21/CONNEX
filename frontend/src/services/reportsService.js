import apiClient from './api';

// The axios interceptor in api.js already unwraps response.data, so `res` here
// is the parsed body: { success, totals, byChannel, byDay, timestamp }.
// Returning the whole object lets callers access stats.totals, stats.byChannel
// and stats.byDay as expected by Reports.jsx and useReportsStats.js.
const reportsService = {
  async getStats(range = 'week') {
    const res = await apiClient.get(`/reports/stats?range=${range}`);
    return { totals: res.totals, byChannel: res.byChannel, byDay: res.byDay };
  },
};

export default reportsService;
