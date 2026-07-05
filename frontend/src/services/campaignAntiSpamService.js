import apiClient from './api';

// Anti-spam configuration and opt-out management for WhatsApp campaigns.
// The interceptor in api.js unwraps response.data automatically, so callers
// receive the body object directly: sendSuccess spreads payload fields at the
// root — { success, hourlyRateLimit }, { success, optouts }, { success, deleted }.

// Returns the tenant anti-spam configuration.
// Shape: { hourlyRateLimit: number }
const getAntiSpamConfig = async () => {
  const response = await apiClient.get('/campaigns/anti-spam-config');
  return { hourlyRateLimit: response.hourlyRateLimit };
};

// Persists the anti-spam configuration.
// Payload: { hourlyRateLimit: number } — valid range: 1–5000
const saveAntiSpamConfig = async (config) => {
  const response = await apiClient.put('/campaigns/anti-spam-config', config);
  return { hourlyRateLimit: response.hourlyRateLimit };
};

// Returns all opted-out phone numbers for the tenant.
// Shape: [{ id, tenantId, phone, optedOutAt, reason }]
const getOptOuts = async () => {
  const response = await apiClient.get('/campaigns/optouts');
  return response.optouts ?? [];
};

// Removes a phone number from the opt-out list.
// Returns { deleted: true } on success.
const deleteOptOut = async (phone) => {
  const response = await apiClient.delete(`/campaigns/optouts/${encodeURIComponent(phone)}`);
  return { deleted: response.deleted };
};

export const campaignAntiSpamService = {
  getAntiSpamConfig,
  saveAntiSpamConfig,
  getOptOuts,
  deleteOptOut,
};

export default campaignAntiSpamService;
