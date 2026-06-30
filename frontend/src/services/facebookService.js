import apiClient from './api';

// apiClient interceptor returns response.data (the body) directly.
// sendSuccess spreads data at the top level: { success, config, ... }.

// Returns the Facebook Messenger config for the current tenant.
// Sensitive fields (pageAccessToken, appSecret, verifyToken) are omitted by the backend.
const getConfig = async () => {
  const response = await apiClient.get('/facebook/config');
  return response.config;
};

// Saves the Facebook Messenger channel configuration.
// Payload: { pageId, pageAccessToken, appSecret, verifyToken }
const saveConfig = async (configPayload) => {
  const response = await apiClient.put('/facebook/config', configPayload);
  return response.config;
};

// Returns the live connection status of the Facebook channel.
const getStatus = async () => {
  const response = await apiClient.get('/channels/status');
  const channels = response.channels ?? [];
  return channels.find((ch) => ch.channel === 'facebook') ?? null;
};

// Sends a message via Facebook Messenger.
// Payload: { conversationId, recipientId, content }
const sendReply = async (conversationId, recipientId, content) => {
  const response = await apiClient.post('/facebook/send', {
    conversationId,
    recipientId,
    content,
  });
  return response.message;
};

export const facebookService = { getConfig, saveConfig, getStatus, sendReply };
export default facebookService;
