import apiClient from './api';

// apiClient interceptor unwraps response.data → the full body { success, data: { config } }
const getConfig = async () => {
  const response = await apiClient.get('/whatsapp/config');
  return response.data.config;
};

const saveConfig = async (configPayload) => {
  const response = await apiClient.put('/whatsapp/config', configPayload);
  return response.data.config;
};

const sendReply = async (conversationId, toPhone, content) => {
  const response = await apiClient.post('/whatsapp/send', { conversationId, toPhone, content });
  return response.data.message;
};

export const whatsappService = { getConfig, saveConfig, sendReply };
export default whatsappService;
