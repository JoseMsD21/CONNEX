import apiClient from './api';

// apiClient interceptor returns response.data (the body) directly.
// Campaigns are bulk WhatsApp broadcast sends with batch processing.

// Returns all campaigns for the current tenant.
const getCampaigns = async () => {
  const response = await apiClient.get('/campaigns');
  return response.campaigns ?? response.data ?? [];
};

// Returns a single campaign by ID.
// Backend sendSuccess(reply, campaign) spreads the campaign fields directly at
// the response root (AUDIT-ALTO-05) — never nested under a "campaign" key.
const getCampaignById = async (campaignId) => {
  const response = await apiClient.get(`/campaigns/${campaignId}`);
  return response;
};

// Creates a draft campaign.
// Payload: { name, message, channel?, scheduledAt? }
// Backend sendSuccess(reply, campaign) spreads the campaign fields directly at
// the response root (AUDIT-ALTO-05) — never nested under a "campaign" key.
const createCampaign = async (campaignData) => {
  const response = await apiClient.post('/campaigns', campaignData);
  return response;
};

// Updates an existing campaign draft.
// Payload: partial campaign fields
// Backend sendSuccess(reply, campaign) spreads the campaign fields directly at
// the response root (AUDIT-ALTO-05) — never nested under a "campaign" key.
const updateCampaign = async (campaignId, updates) => {
  const response = await apiClient.put(`/campaigns/${campaignId}`, updates);
  return response;
};

// Deletes a draft campaign. Returns 409 if the campaign is active or completed.
const deleteCampaign = async (campaignId) => {
  const response = await apiClient.delete(`/campaigns/${campaignId}`);
  return response;
};

// Adds contacts as recipients of a draft campaign (GAP-CAMPAIGNS-01).
// contactIds: string[] — 1 to 2000 contact UUIDs.
// Returns { recipientCount, added, skippedNoWhatsAppChannel } — recipientCount is
// the campaign's updated total (cumulative across calls), not just this call's added count.
const addRecipients = async (campaignId, contactIds) => {
  const response = await apiClient.post(`/campaigns/${campaignId}/recipients`, { contactIds });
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
  addRecipients,
  sendCampaign,
  getCampaignStats,
};
export default campaignService;
