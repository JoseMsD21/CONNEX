/**
 * Shared helpers for all channel services (WhatsApp, Telegram, future channels).
 * Eliminates duplicated findOrCreateConversation and normalizeMessage logic.
 * Exports pure functions — no state, no DB access beyond what chatService provides.
 */

const chatService = require('../services/chatService');

const MAX_SEND_RETRIES   = 3;
const RETRY_BASE_DELAY_MS = 1000;

/**
 * Produces a uniform incoming-message object regardless of the source channel.
 *
 * @param {object} params
 * @param {string} params.senderId   - Channel-specific participant identifier (phone, chatId, etc.)
 * @param {string} params.text       - Message text content
 * @param {string} params.senderName - Display name for the sender
 * @param {string} params.channel    - Channel name: 'whatsapp' | 'telegram' | 'web'
 * @returns {{ senderId: string, text: string, senderName: string, channel: string }}
 */
const normalizeIncomingMessage = ({ senderId, text, senderName, channel }) => ({
  senderId,
  text,
  senderName,
  channel,
});

/**
 * Finds an existing open conversation for a participant on a given channel,
 * or creates a new one if none exists.
 * Replaces findOrCreateConversationByPhone (WA) and findOrCreateConversationByChat (TG).
 *
 * MT-03: tenantId added as a required parameter so conversations are always scoped
 * to the correct tenant. Both the SQL lookup and in-memory fallback filter by it.
 * See ARCHITECTURE_MULTITENANT.md section 7.3.
 *
 * @param {string} participantId  - Channel-specific ID (phone number, chatId, etc.)
 * @param {string} displayName    - Human-readable name for the conversation
 * @param {string} channel        - 'whatsapp' | 'telegram' | 'web'
 * @param {string} tenantId       - Active tenant identifier
 * @returns {Promise<object>} Conversation record
 */
const findOrCreateConversationByParticipant = async (participantId, displayName, channel, tenantId = 'default') => {
  const match = await chatService.findOpenConversationByParticipant(participantId, channel, tenantId);
  if (match) return match;
  return chatService.createConversation({ name: displayName, participantId, channel }, tenantId);
};

/**
 * Retries an async function with exponential backoff.
 * Delay sequence: baseDelayMs * 2^(attempt-1) → 1s, 2s, 4s (with MAX_SEND_RETRIES=3).
 * Throws the last error after exhausting all retries.
 *
 * @param {() => Promise<any>} asyncFn     - Function to retry
 * @param {number}             maxRetries  - Maximum number of attempts (default: MAX_SEND_RETRIES)
 * @param {number}             baseDelayMs - Base delay in ms before first retry (default: RETRY_BASE_DELAY_MS)
 * @returns {Promise<any>} Result of the first successful call
 */
const retryWithBackoff = async (asyncFn, maxRetries = MAX_SEND_RETRIES, baseDelayMs = RETRY_BASE_DELAY_MS) => {
  let lastError;
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await asyncFn();
    } catch (err) {
      lastError = err;
      if (attempt < maxRetries) {
        const delayMs = baseDelayMs * (2 ** (attempt - 1));
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
  }
  throw lastError;
};

module.exports = {
  normalizeIncomingMessage,
  findOrCreateConversationByParticipant,
  retryWithBackoff,
  MAX_SEND_RETRIES,
  RETRY_BASE_DELAY_MS,
};
