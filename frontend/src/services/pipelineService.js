import apiClient from './api';

// Pipeline service — manages sales pipeline stages and conversation assignments.
// The axios interceptor in api.js already unwraps response.data, so every
// function here receives the parsed body directly (no extra .data access needed).
const pipelineService = {
  async getStages() {
    const res = await apiClient.get('/pipeline/stages');
    return res?.stages ?? [];
  },

  async createStage(data) {
    const res = await apiClient.post('/pipeline/stages', data);
    return res?.stage ?? null;
  },

  async updateStage(id, data) {
    const res = await apiClient.put(`/pipeline/stages/${id}`, data);
    return res?.stage ?? null;
  },

  async deleteStage(id) {
    return apiClient.delete(`/pipeline/stages/${id}`);
  },

  async assignConversationToStage(conversationId, stageId) {
    return apiClient.patch(`/pipeline/conversations/${conversationId}/stage`, { stageId });
  },
};

export default pipelineService;
