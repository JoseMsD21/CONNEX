import apiClient from './api';

const reportsService = {
  async getStats(range = 'week') {
    return apiClient.get(`/reports/stats?range=${range}`);
  },
};

export default reportsService;
