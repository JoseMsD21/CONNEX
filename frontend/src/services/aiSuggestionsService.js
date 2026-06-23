import apiClient from './api';

// Calls the AI suggest-reply endpoint.
// The api.js interceptor unwraps response.data, so res is already the `data` object.
const aiSuggestionsService = {
  getSuggestions: async (conversationId, currentDraft = '') => {
    const res = await apiClient.post('/api/ai/suggest-reply', { conversationId, currentDraft });
    return res.suggestions ?? [];
  },
};

export default aiSuggestionsService;
