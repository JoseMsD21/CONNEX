import apiClient from './api';

// GET /api/contacts — list with pagination
const getContacts = async (params = {}) => {
  // sendSuccess spreads payload: { success, total, items, page, pageSize, timestamp }
  const response = await apiClient.get('/contacts', { params });
  return { items: response.items || [], total: response.total || 0, page: response.page || 0 };
};

// GET /api/contacts/:id — single contact including notes field
const getContactById = async (id) => {
  // sendSuccess spreads payload: { success, contact, timestamp }
  const response = await apiClient.get(`/contacts/${id}`);
  return response.contact;
};

// POST /api/contacts — create
const createContact = async (payload) => {
  // sendSuccess spreads payload: { success, contact, timestamp }
  const response = await apiClient.post('/contacts', payload);
  return response.contact;
};

// PUT /api/contacts/:id — full update (used for saving notes field too)
const updateContact = async (id, payload) => {
  // sendSuccess spreads payload: { success, contact, timestamp }
  const response = await apiClient.put(`/contacts/${id}`, payload);
  return response.contact;
};

// DELETE /api/contacts/:id — remove
const deleteContact = async (id) => {
  await apiClient.delete(`/contacts/${id}`);
};

// GET /api/contacts/:id/channels — linked channel identities
// sendSuccess spreads payload: { success, channels, timestamp }
const getContactChannels = async (id) => {
  const response = await apiClient.get(`/contacts/${id}/channels`);
  return Array.isArray(response?.channels) ? response.channels : [];
};

// GET /api/contacts/:id/conversations — conversation history
// sendSuccess spreads payload: { success, conversations, timestamp }
// pass limit and exclude to narrow results
const getContactConversations = async (id, { limit = 3, exclude } = {}) => {
  const params = { limit };
  if (exclude) params.exclude = exclude;
  const response = await apiClient.get(`/contacts/${id}/conversations`, { params });
  return Array.isArray(response?.conversations) ? response.conversations : [];
};

// GET /api/contacts/:id/stats — aggregated 360° metrics
// Backend uses sendSuccess(...spread stats), so fields land at root:
// { success, totalConversations, openConversations, resolvedConversations,
//   firstInteraction, lastInteraction, channelBreakdown, dominantChannel, timestamp }
const getContactStats = async (id) => {
  const response = await apiClient.get(`/contacts/${id}/stats`);
  if (!response || !response.success) return null;
  const { success: _s, timestamp: _t, ...stats } = response;
  return stats;
};

export const contactsService = {
  getContacts,
  getContactById,
  createContact,
  updateContact,
  deleteContact,
  getContactChannels,
  getContactConversations,
  getContactStats,
};

export default contactsService;
