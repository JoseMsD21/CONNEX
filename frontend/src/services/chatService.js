import apiClient from './api';

class ChatService {
  async getConversations() {
    const response = await apiClient.get('/chat/conversations');
    return response;
  }

  async getConversationById(id) {
    const response = await apiClient.get(`/chat/conversations/${id}`);
    return response;
  }

  async sendMessage(conversationId, message) {
    const response = await apiClient.post(`/chat/conversations/${conversationId}/messages`, message);
    return response;
  }

  async createConversation(payload) {
    const response = await apiClient.post('/chat/conversations', payload);
    return response;
  }
}

export const chatService = new ChatService();
export default chatService;
