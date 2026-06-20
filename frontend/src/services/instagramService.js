import apiClient from './api';

// apiClient interceptor returns response.data (the body) directly.
// sendSuccess spreads data at the top level: { success, config, timestamp }.

const getConfig = async () => {
  const response = await apiClient.get('/instagram/config');
  return response.config;
};

const saveConfig = async (configPayload) => {
  const response = await apiClient.put('/instagram/config', configPayload);
  return response.config;
};

const sendReply = async (conversationId, recipientId, text) => {
  const response = await apiClient.post('/instagram/send', { conversationId, recipientId, text });
  return response.message;
};

export const instagramService = { getConfig, saveConfig, sendReply };
export default instagramService;
