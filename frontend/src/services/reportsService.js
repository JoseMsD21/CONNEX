import apiClient from './api';

const reportsService = {
  async getStats(range = 'week') {
    const res = await apiClient.get(`/reports/stats?range=${range}`);
    return res.data.data;
  },
};

export default reportsService;
