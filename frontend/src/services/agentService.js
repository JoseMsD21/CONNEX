import apiClient from './api';

const agentService = {
  getAgents: async () => {
    // Interceptor unwraps to response.data → { success: true, data: [...] }
    const envelope = await apiClient.get('/agents');
    return Array.isArray(envelope) ? envelope : (envelope?.data ?? []);
  },

  assignConversation: async (conversationId, memberId) => {
    // Returns { success: true, data: { conversation: {...} } }
    const envelope = await apiClient.patch(`/chat/conversations/${conversationId}/assign`, { memberId });
    return envelope?.data?.conversation ?? envelope?.conversation ?? envelope;
  },
};

export default agentService;
