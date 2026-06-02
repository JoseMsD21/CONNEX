import apiClient from './api';

// apiClient interceptor unwraps axios response → body { success, data: { ... } }

const getConfig = async () => {
  const response = await apiClient.get('/telegram/config');
  return response.data.config;
};

// Returns { config, botInfo } so the caller can read both without extra unwrapping
const saveConfig = async ({ botToken, webhookUrl, secretToken }) => {
  const response = await apiClient.put('/telegram/config', { botToken, webhookUrl, secretToken });
  return response.data;
};

const sendReply = async (conversationId, chatId, content) => {
  const response = await apiClient.post('/telegram/send', { conversationId, chatId, content });
  return response.data.message;
};

export const telegramService = { getConfig, saveConfig, sendReply };
export default telegramService;
