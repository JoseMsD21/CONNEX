import apiClient from './api';

const DATE_RANGE_DAYS = { day: 1, week: 7, month: 30, year: 365 };

// The axios interceptor in api.js already unwraps response.data, so `res` here
// is the parsed body: { success, totals, byChannel, byDay, timestamp }.
// Returning the whole object lets callers access stats.totals, stats.byChannel
// and stats.byDay as expected by Reports.jsx and useReportsStats.js.
const reportsService = {
  async getStats(range = 'week') {
    const res = await apiClient.get(`/reports/stats?range=${range}`);
    return { totals: res.totals, byChannel: res.byChannel, byDay: res.byDay };
  },

  /**
   * Downloads conversations as a CSV blob for the given date range key.
   * Returns the raw blob data — responseType 'blob' bypasses the JSON interceptor.
   * transformResponse identity prevents axios from parsing binary data as JSON.
   * The caller is responsible for creating the object URL and triggering the download.
   */
  async exportCsv(range = 'week') {
    const to   = new Date().toISOString();
    const days = DATE_RANGE_DAYS[range] ?? 7;
    const from = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
    const url  = `/chat/conversations/export?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;
    // responseType blob + identity transformResponse: interceptor receives the
    // raw Blob (not parsed JSON), so it returns the blob directly via response.data.
    return apiClient.get(url, {
      responseType: 'blob',
      transformResponse: [(data) => data],
    });
  },
};

export default reportsService;
