/**
 * Unified channel status service.
 * Aggregates status from WhatsApp, Telegram, Instagram, and Facebook Messenger services
 * into a single response. Uses each service's own in-memory config as the source of truth
 * when DB is unavailable.
 */

const whatsappService   = require('./whatsappService');
const telegramService   = require('./telegramService');
const instagramService  = require('./instagramService');
const facebookService   = require('./facebookService');
const messageQueue      = require('../queues/messageQueue');

/**
 * Builds a single channel status entry.
 *
 * `sharedQueueDepth` is retrieved from messageQueue.getQueueDepth(), which
 * returns the correct count for whichever queue backend is currently active:
 *   - In-memory mode (no Redis): reads webhookQueue array length directly.
 *   - BullMQ mode (Redis available): calls bullQueue.getWaitingCount() so the
 *     panel reflects actual pending jobs instead of always showing 0.
 *
 * Both channels report the same depth because the queue is global (not
 * partitioned by channel). DT-05 resolved.
 *
 * @param {string} name        - Channel identifier: 'whatsapp' | 'telegram'
 * @param {object} fullConfig  - Full config object from the channel's service
 * @param {number} queueDepth  - Current pending job count from messageQueue
 * @returns {{ name: string, isConnected: boolean, lastMessageAt: string|null, lastError: string|null, sharedQueueDepth: number }}
 */
const buildChannelEntry = (name, fullConfig, queueDepth) => ({
  name,
  isConnected:      Boolean(fullConfig.isConnected),
  lastMessageAt:    fullConfig.lastMessageAt || null,
  lastError:        fullConfig.lastError     || null,
  sharedQueueDepth: queueDepth,
});

/**
 * Returns the current status of all configured channels for the given tenant.
 * Falls back to in-memory config when SQL Server is not available.
 *
 * AUDIT-MT-03: tenantId must be forwarded to each service — without it every
 * caller falls back to the 'default' tenant's channel status regardless of
 * which tenant they actually belong to.
 *
 * @param {string} [tenantId] - Tenant to scope the status lookup to. Defaults
 *   to each service's own DEFAULT_TENANT_ID fallback when omitted (legacy callers).
 * @returns {Promise<{ channels: Array<object> }>}
 */
const getChannelsStatus = async (tenantId) => {
  const [waConfig, tgConfig, igConfig, fbConfig, queueDepth] = await Promise.all([
    whatsappService.getFullConfig(tenantId),
    telegramService.getFullConfig(tenantId),
    instagramService.getFullConfig(tenantId),
    facebookService.getFullConfig(tenantId),
    messageQueue.getQueueDepth(),
  ]);

  return {
    channels: [
      buildChannelEntry('whatsapp',  waConfig, queueDepth),
      buildChannelEntry('telegram',  tgConfig, queueDepth),
      buildChannelEntry('instagram', igConfig, queueDepth),
      buildChannelEntry('facebook',  fbConfig, queueDepth),
    ],
  };
};

module.exports = { getChannelsStatus };
