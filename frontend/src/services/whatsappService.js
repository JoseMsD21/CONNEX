import apiClient from './api';

// apiClient interceptor returns response.data (the body) directly.
// sendSuccess spreads data at the top level: { success, config, timestamp }.

const getConfig = async () => {
  const response = await apiClient.get('/whatsapp/config');
  return response.config;
};

const saveConfig = async (configPayload) => {
  const response = await apiClient.put('/whatsapp/config', configPayload);
  return response.config;
};

const sendReply = async (conversationId, toPhone, content) => {
  const response = await apiClient.post('/whatsapp/send', { conversationId, toPhone, content });
  return response.message;
};

export const whatsappService = { getConfig, saveConfig, sendReply };
export default whatsappService;
