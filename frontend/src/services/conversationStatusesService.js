import apiClient from './api';

// Custom conversation statuses per tenant (distinct from the built-in open/pending/closed enum).
const conversationStatusesService = {
  async getAll() {
    const res = await apiClient.get('/chat/conversation-statuses');
    return res?.items ?? [];
  },

  async create(name, color) {
    const res = await apiClient.post('/chat/conversation-statuses', { name, color });
    return res?.item ?? null;
  },

  async updateConversationStatus(conversationId, statusId) {
    return apiClient.patch(`/chat/conversations/${conversationId}/status`, { statusId });
  },
};

export default conversationStatusesService;
