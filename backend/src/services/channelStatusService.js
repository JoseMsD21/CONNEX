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
 * @param {string} name        - Channel identifier: 'whatsapp' | 'telegram'
 * @param {object} fullConfig  - Full config object from the channel's service
 * @returns {{ name: string, isConnected: boolean, lastMessageAt: string|null, lastError: string|null, queueDepth: number }}
 */
const buildChannelEntry = (name, fullConfig) => ({
  name,
  isConnected:   Boolean(fullConfig.isConnected),
  lastMessageAt: fullConfig.lastMessageAt || null,
  lastError:     fullConfig.lastError     || null,
  queueDepth:    webhookQueue.getQueueDepth(),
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
