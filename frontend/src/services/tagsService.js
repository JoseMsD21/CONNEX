// tagsService.js — Frontend service for tag management (Fase 4 API).
// Calls existing backend endpoints: /api/tags and /api/chat/conversations/:id/tags
// Components never call apiClient directly — always use this service.

import apiClient from './api';

const tagsService = {
  /**
   * Returns all tags for the authenticated tenant.
   * @returns {Promise<Array<{id, name, color, tenantId}>>}
   */
  getTags: async () => {
    const res = await apiClient.get('/api/tags');
    return res.data.tags ?? res.data.data ?? res.data ?? [];
  },

  /**
   * Returns the tags associated with a specific conversation.
   * @param {string} conversationId
   * @returns {Promise<Array<{id, name, color}>>}
   */
  getConversationTags: async (conversationId) => {
    const res = await apiClient.get(`/api/chat/conversations/${conversationId}/tags`);
    return res.data.tags ?? res.data.data ?? res.data ?? [];
  },

  /**
   * Associates a tag with a conversation.
   * @param {string} conversationId
   * @param {string} tagId
   * @returns {Promise<object>}
   */
  addTag: async (conversationId, tagId) => {
    const res = await apiClient.post(`/api/chat/conversations/${conversationId}/tags`, { tagId });
    return res.data;
  },

  /**
   * Removes a tag association from a conversation.
   * @param {string} conversationId
   * @param {string} tagId
   * @returns {Promise<void>}
   */
  removeTag: async (conversationId, tagId) => {
    await apiClient.delete(`/api/chat/conversations/${conversationId}/tags/${tagId}`);
  },
};

export default tagsService;
