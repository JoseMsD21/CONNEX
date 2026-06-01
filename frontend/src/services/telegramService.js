import apiClient from './api';

const getConfig = async () => {
  const response = await apiClient.get('/telegram/config');
  return response.config;
};

const saveConfig = async ({ botToken, webhookUrl, secretToken }) => {
  const response = await apiClient.put('/telegram/config', { botToken, webhookUrl, secretToken });
  return response;
};

const sendReply = async (conversationId, chatId, content) => {
  const response = await apiClient.post('/telegram/send', { conversationId, chatId, content });
  return response.message;
};

export const telegramService = { getConfig, saveConfig, sendReply };
export default telegramService;
