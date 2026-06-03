/**
 * Unified channel status service.
 * Aggregates status from WhatsApp and Telegram services into a single response.
 * Uses each service's own in-memory config as the source of truth when DB is unavailable.
 */

const whatsappService = require('./whatsappService');
const telegramService = require('./telegramService');
const webhookQueue    = require('../utils/webhookQueue');

/**
 * Builds a single channel status entry.
 *
 * `sharedQueueDepth` reflects the single in-process queue shared by all channels.
 * Both WhatsApp and Telegram report the same number because the in-process queue
 * (webhookQueue.js) is a global array — it does not partition jobs by channel.
 * In BullMQ mode (Redis available) this value is always 0 because BullMQ manages
 * its own persistence independently of webhookQueue. See DT-05 in PENDING.md.
 *
 * @param {string} name        - Channel identifier: 'whatsapp' | 'telegram'
 * @param {object} fullConfig  - Full config object from the channel's service
 * @returns {{ name: string, isConnected: boolean, lastMessageAt: string|null, lastError: string|null, sharedQueueDepth: number }}
 */
const buildChannelEntry = (name, fullConfig) => ({
  name,
  isConnected:      Boolean(fullConfig.isConnected),
  lastMessageAt:    fullConfig.lastMessageAt || null,
  lastError:        fullConfig.lastError     || null,
  sharedQueueDepth: webhookQueue.getQueueDepth(),
});

/**
 * Returns the current status of all configured channels.
 * Falls back to in-memory config when SQL Server is not available.
 *
 * @returns {Promise<{ channels: Array<object> }>}
 */
const getChannelsStatus = async () => {
  const [waConfig, tgConfig] = await Promise.all([
    whatsappService.getFullConfig(),
    telegramService.getFullConfig(),
  ]);

  return {
    channels: [
      buildChannelEntry('whatsapp', waConfig),
      buildChannelEntry('telegram', tgConfig),
    ],
  };
};

module.exports = { getChannelsStatus };
