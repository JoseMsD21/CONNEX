import apiClient from './api';

// apiClient interceptor returns response.data directly (axios response body).
// sendSuccess spreads the payload so the response is { success, channels, timestamp }.
// There is no nested .data wrapper — channels is at the top level.
const getChannelsStatus = async () => {
  const response = await apiClient.get('/channels/status');
  return response.channels;
};

export const channelsService = { getChannelsStatus };
export default channelsService;
