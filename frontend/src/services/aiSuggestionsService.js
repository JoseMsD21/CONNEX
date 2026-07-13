import apiClient from './api';

// Calls the AI suggest-reply endpoint.
// The api.js interceptor unwraps response.data, so res is already the `data` object.
const aiSuggestionsService = {
  getSuggestions: async (conversationId, currentDraft = '') => {
    const res = await apiClient.post('/api/ai/suggest-reply', { conversationId, currentDraft });
    return res.suggestions ?? [];
  },

  // Calls the AI transform-draft endpoint (COMP-04). `throttled: true` means the
  // backend's own 1500ms throttle discarded this call — the caller should treat
  // it as a silent no-op rather than an error.
  transformDraft: async (text, transformType) => {
    const res = await apiClient.post('/api/ai/transform-draft', { text, transformType });
    return {
      transformedText: res.transformedText ?? null,
      throttled: Boolean(res.throttled),
    };
  },
};

export default aiSuggestionsService;
