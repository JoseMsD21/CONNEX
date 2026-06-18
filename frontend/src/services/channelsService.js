// Wrapper for GET /api/channels/status.
// Returns { whatsapp: { isConnected, lastMessageAt, lastError, sharedQueueDepth },
//           telegram: { isConnected, lastMessageAt, lastError, sharedQueueDepth } }
//
// api.js interceptor unwraps axios response.data, so the caller receives the HTTP
// body directly. sendSuccess() uses spread (...data), so the body is:
//   { success, channels: [...], timestamp }
// The backend returns an array under `channels`; this service converts it to an
// object keyed by channel name for easier consumption by components.
import apiClient from './api';

const indexChannelsByName = (channels) =>
  channels.reduce((acc, ch) => {
    acc[ch.name] = ch;
    return acc;
  }, {});

const channelsService = {
  getStatus: async () => {
    const body = await apiClient.get('/channels/status');
    return indexChannelsByName(body.channels);
  },
};

export default channelsService;
