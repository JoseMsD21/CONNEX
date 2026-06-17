// tagsService.js — Frontend service for tag management (Fase 4 API).
// Calls existing backend endpoints: /tags and /chat/conversations/:id/tags
// (baseURL in api.js already includes /api — paths here must not repeat it).
// Components never call apiClient directly — always use this service.

import apiClient from './api';

const tagsService = {
  /**
   * Returns all tags for the authenticated tenant.
   * Backend responds: { success, tags: [...], timestamp }
   * api.js interceptor returns response.data — so `res` is already the body.
   * @returns {Promise<Array<{id, name, color, tenantId}>>}
   */
  getTags: async () => {
    const res = await apiClient.get('/tags');
    return res.tags ?? [];
  },

  /**
   * Returns the tags associated with a specific conversation.
   * Backend responds: { success, tags: [...], timestamp }
   * @param {string} conversationId
   * @returns {Promise<Array<{id, name, color}>>}
   */
  getConversationTags: async (conversationId) => {
    const res = await apiClient.get(`/chat/conversations/${conversationId}/tags`);
    return res.tags ?? [];
  },

  /**
   * Associates a tag with a conversation.
   * @param {string} conversationId
   * @param {string} tagId
   * @returns {Promise<object>}
   */
  addTag: async (conversationId, tagId) => {
    return apiClient.post(`/chat/conversations/${conversationId}/tags`, { tagId });
  },

  /**
   * Removes a tag association from a conversation.
   * @param {string} conversationId
   * @param {string} tagId
   * @returns {Promise<void>}
   */
  removeTag: async (conversationId, tagId) => {
    await apiClient.delete(`/chat/conversations/${conversationId}/tags/${tagId}`);
  },
};

export default tagsService;
