import apiClient from './api';

// apiClient interceptor returns response.data, so response = { success, data }
// The channels endpoint wraps its payload under data.channels
const getChannelsStatus = async () => {
  const response = await apiClient.get('/channels/status');
  return response.data.channels;
};

export const channelsService = { getChannelsStatus };
export default channelsService;
