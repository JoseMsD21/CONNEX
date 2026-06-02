import apiClient from './api';

// apiClient interceptor returns response.data (the body) directly.
// sendSuccess spreads data at the top level: { success, config, timestamp }.

const getConfig = async () => {
  const response = await apiClient.get('/telegram/config');
  return response.config;
};

// Returns body directly so caller can access both result.config and result.botInfo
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
