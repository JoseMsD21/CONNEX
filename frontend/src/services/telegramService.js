import apiClient from './api';

// apiClient interceptor returns response.data (the body) directly.
// sendSuccess spreads data at the top level: { success, config, timestamp }.

const getConfig = async () => {
  const response = await apiClient.get('/telegram/config');
  return response.config;
};

// Uses a longer timeout because saveConfig calls the Telegram API twice
// (getMe + setWebhook) over the public internet before responding.
// The default 10s timeout in api.js is not enough for that round-trip.
const TELEGRAM_SAVE_TIMEOUT_MS = 30000;

// Returns body directly so caller can access both result.config and result.botInfo
const saveConfig = async ({ botToken }) => {
  const response = await apiClient.put('/telegram/config', { botToken }, {
    timeout: TELEGRAM_SAVE_TIMEOUT_MS,
  });
  return response;
};

const sendReply = async (conversationId, chatId, content) => {
  const response = await apiClient.post('/telegram/send', { conversationId, chatId, content });
  return response.message;
};

export const telegramService = { getConfig, saveConfig, sendReply };
export default telegramService;
