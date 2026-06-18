import apiClient from './api';

// The axios interceptor in api.js already unwraps response.data, so every
// function here receives the parsed body directly.
// Exported as both a named export and a default export to keep all existing
// import styles working: `import { chatService }` and `import chatService`.
const chatService = {
  async getConversations(filter) {
    // filter: undefined = all, 'mine' = assigned to current user, 'unassigned' = no assignee
    const params = filter ? { filter } : {};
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
};

export { chatService };
export default chatService;
