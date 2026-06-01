import apiClient from './api';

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
  return response.data.message;
};

export const whatsappService = { getConfig, saveConfig, sendReply };
export default whatsappService;
