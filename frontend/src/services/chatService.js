import apiClient from './api';

class ChatService {
  async getConversations() {
    try {
      const response = await apiClient.get('/chat/conversations');
      return response;
    } catch (error) {
      console.error('Error fetching conversations:', error);
      throw error;
    }
  }

  async getConversationById(id) {
    try {
      const response = await apiClient.get(`/chat/conversations/${id}`);
      return response;
    } catch (error) {
      console.error('Error fetching conversation:', error);
      throw error;
    }
  }

  async sendMessage(conversationId, message) {
    try {
      const response = await apiClient.post(`/chat/conversations/${conversationId}/messages`, message);
      return response;
    } catch (error) {
      console.error('Error sending message:', error);
      throw error;
    }
  }

  async createConversation(payload) {
    try {
      const response = await apiClient.post('/chat/conversations', payload);
      return response;
    } catch (error) {
      console.error('Error creating conversation:', error);
      throw error;
    }
  }
}

export const chatService = new ChatService();
export default chatService;
