import apiClient from './api';

// Canned responses stored per tenant.
// Shortcuts are stored without the "/" prefix — the frontend adds it when displaying.
const quickRepliesService = {
  async getAll() {
    const res = await apiClient.get('/chat/quick-replies');
    return res?.items ?? [];
  },

  async create(shortcut, content) {
    const res = await apiClient.post('/chat/quick-replies', { shortcut, content });
    return res?.item ?? null;
  },

  async remove(id) {
    return apiClient.delete(`/chat/quick-replies/${id}`);
  },
};

export default quickRepliesService;
