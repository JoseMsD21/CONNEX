import apiClient from './api';

// apiClient interceptor returns response.data (the body) directly.
// sendSuccess spreads data at the top level: { success, config, ... }.

// Returns the email channel config (SMTP/IMAP) for the current tenant.
// Sensitive fields (passwords) are omitted by the backend.
const getConfig = async () => {
  const response = await apiClient.get('/channels/email/config');
  return response.config;
};

// Saves the email channel configuration.
// Payload: { smtpHost, smtpPort, smtpUser, smtpPass, imapHost, imapPort, imapUser, imapPass }
const saveConfig = async (configPayload) => {
  const response = await apiClient.post('/channels/email/config', configPayload);
  return response.config;
};

// Sends an outbound email.
// Payload: { to, subject, text, html? }
const sendEmail = async ({ to, subject, text, html }) => {
  const response = await apiClient.post('/channels/email/send', { to, subject, text, html });
  return response.message;
};

export const emailService = { getConfig, saveConfig, sendEmail };
export default emailService;
