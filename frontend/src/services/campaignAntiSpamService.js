import apiClient from './api';

// Anti-spam configuration and opt-out management for WhatsApp campaigns.
// The interceptor in api.js unwraps response.data automatically, so callers
// receive the body object (e.g. { success, data }) directly.

// Returns the tenant anti-spam configuration.
// Shape: { hourlyRateLimit: number }
const getAntiSpamConfig = async () => {
  const response = await apiClient.get('/campaigns/anti-spam-config');
  return response.data;
};

// Persists the anti-spam configuration.
// Payload: { hourlyRateLimit: number } — valid range: 1–5000
const saveAntiSpamConfig = async (config) => {
  const response = await apiClient.put('/campaigns/anti-spam-config', config);
  return response.data;
};

// Returns all opted-out phone numbers for the tenant.
// Shape: [{ id, tenantId, phone, optedOutAt, reason }]
const getOptOuts = async () => {
  const response = await apiClient.get('/campaigns/optouts');
  return response.data ?? [];
};

// Removes a phone number from the opt-out list.
// Returns { deleted: true } on success.
const deleteOptOut = async (phone) => {
  const response = await apiClient.delete(`/campaigns/optouts/${encodeURIComponent(phone)}`);
  return response.data;
};

export const campaignAntiSpamService = {
  getAntiSpamConfig,
  saveAntiSpamConfig,
  getOptOuts,
  deleteOptOut,
};

export default campaignAntiSpamService;
