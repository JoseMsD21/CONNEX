import apiClient from './api';

// The axios interceptor in api.js already unwraps response.data, so every
// function here receives the parsed body directly.
// Exported as both a named export and a default export to keep all existing
// import styles working: `import { chatService }` and `import chatService`.
const chatService = {
  // Accepts either a legacy filter string (backward-compatible with existing callers
  // that only needed the filter tab) or an options object { filter, page, pageSize }
  // for real pagination (GET /api/chat/conversations supports page/pageSize — see
  // docs/API_REFERENCE.md). filter: undefined = all, 'mine' = assigned to current user,
  // 'unassigned' = no assignee.
  async getConversations(filterOrOptions) {
    const options = typeof filterOrOptions === 'object' && filterOrOptions !== null
      ? filterOrOptions
      : { filter: filterOrOptions };
    const { filter, page, pageSize } = options;
    const params = {};
    if (filter) params.filter = filter;
    if (typeof page === 'number') params.page = page;
    if (typeof pageSize === 'number') params.pageSize = pageSize;
    return apiClient.get('/chat/conversations', { params });
  },

  async getConversationById(id) {
    return apiClient.get(`/chat/conversations/${id}`);
  },

  async sendMessage(conversationId, message) {
    return apiClient.post(`/chat/conversations/${conversationId}/messages`, message);
  },

  async createConversation(payload) {
    return apiClient.post('/chat/conversations', payload);
  },

  async deleteConversation(id) {
    return apiClient.delete(`/chat/conversations/${id}`);
  },

  // Updates the built-in status field (open / pending / closed / active / in_progress / resolved / closed)
  // Uses PUT /chat/conversations/:id/status with body { status }
  async updateBuiltinStatus(conversationId, status) {
    return apiClient.put(`/chat/conversations/${conversationId}/status`, { status });
  },
};

export { chatService };
export default chatService;
