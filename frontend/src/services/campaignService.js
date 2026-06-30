import apiClient from './api';

// apiClient interceptor returns response.data (the body) directly.
// Campaigns are bulk WhatsApp broadcast sends with batch processing.

// Returns all campaigns for the current tenant.
const getCampaigns = async () => {
  const response = await apiClient.get('/campaigns');
  return response.campaigns ?? response.data ?? [];
};

// Returns a single campaign by ID.
const getCampaignById = async (campaignId) => {
  const response = await apiClient.get(`/campaigns/${campaignId}`);
  return response.campaign;
};

// Creates a draft campaign.
// Payload: { name, message, channel?, scheduledAt? }
const createCampaign = async (campaignData) => {
  const response = await apiClient.post('/campaigns', campaignData);
  return response.campaign;
};

// Updates an existing campaign draft.
// Payload: partial campaign fields
const updateCampaign = async (campaignId, updates) => {
  const response = await apiClient.put(`/campaigns/${campaignId}`, updates);
  return response.campaign;
};

// Deletes a draft campaign. Returns 409 if the campaign is active or completed.
const deleteCampaign = async (campaignId) => {
  const response = await apiClient.delete(`/campaigns/${campaignId}`);
  return response;
};

// Triggers an asynchronous campaign send. Returns { started: true, recipientCount }.
const sendCampaign = async (campaignId) => {
  const response = await apiClient.post(`/campaigns/${campaignId}/send`);
  return response;
};

// Returns send statistics for a campaign: recipientCount, sentCount, failedCount.
const getCampaignStats = async (campaignId) => {
  const response = await apiClient.get(`/campaigns/${campaignId}/stats`);
  return response.stats ?? response;
};

export const campaignService = {
  getCampaigns,
  getCampaignById,
  createCampaign,
  updateCampaign,
  deleteCampaign,
  sendCampaign,
  getCampaignStats,
};
export default campaignService;
