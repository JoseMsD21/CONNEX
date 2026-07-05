/**
 * Shared helpers for all channel services (WhatsApp, Telegram, future channels).
 * Eliminates duplicated findOrCreateConversation and normalizeMessage logic.
 * Exports pure functions — no state beyond the idempotency Set for fallback mode.
 */

const https = require('https');
const chatService = require('../services/chatService');
const db = require('../db/sqlServer');

const MAX_SEND_RETRIES    = 3;
const RETRY_BASE_DELAY_MS = 1000;

// In-memory set used as idempotency store when SQL Server is not available.
// Bounded to avoid unbounded growth: oldest entries are evicted once the cap is reached.
const MAX_SEEN_EXTERNAL_IDS = 10000;
const seenExternalIds = new Set();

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

/**
 * Reads a full https response body as UTF-8 text.
 * Extracted so postJsonOverHttps stays under the 30-line function limit.
 *
 * @param {import('http').IncomingMessage} res
 * @returns {Promise<string>} Accumulated raw response body.
 */
const readResponseBody = (res) =>
  new Promise((resolve) => {
    let raw = '';
    res.on('data', (chunk) => { raw += chunk; });
    res.on('end', () => resolve(raw));
  });

/**
 * Registers a 'timeout' listener on the request that destroys it with a
 * descriptive error. No-op when `timeoutMs` is falsy, matching the behavior
 * of channels that never set a timeout on their https.request options today
 * (only Telegram does, via TELEGRAM_API_TIMEOUT_MS).
 *
 * @param {import('http').ClientRequest} req
 * @param {number|undefined} timeoutMs
 * @param {string} errorPrefix - Prefix used in the timeout error message.
 */
const attachTimeoutHandler = (req, timeoutMs, errorPrefix) => {
  if (!timeoutMs) return;
  req.on('timeout', () => {
    req.destroy(new Error(`${errorPrefix} timeout after ${timeoutMs}ms`));
  });
};

/**
 * Shared HTTPS JSON POST helper used by every channel service (WhatsApp, Telegram,
 * Facebook, Instagram) to talk to their respective provider APIs. Centralizes the
 * request/response plumbing (body serialization, Content-Length, response body
 * accumulation, JSON parsing, error wiring) that was previously duplicated 4 times.
 *
 * Each provider still decides its own hostname/path/headers/auth placement via
 * `options`, and its own success/failure semantics via `resolveResult` — WhatsApp,
 * Facebook and Instagram validate `res.statusCode >= 400`, while Telegram validates
 * `parsed.ok` and resolves `parsed.result` instead of the full body. Preserving
 * those differences here (instead of unifying them) keeps this refactor behavior-neutral.
 *
 * @param {object}   options            - Node https.request options (hostname, path, method, headers, timeout).
 * @param {object}   payload            - Object to be JSON-stringified as the request body.
 * @param {(parsed: any, res: import('http').IncomingMessage, raw: string, resolve: (v:any)=>void, reject: (e:Error)=>void) => void} resolveResult
 *        Called once the response body has been parsed as JSON. Must call `resolve`
 *        or `reject` itself — this mirrors each provider's original inline validation
 *        so a failed validation is never mistaken for a JSON parse error.
 * @param {string}   [errorPrefix]      - Prefix used in parse-error and timeout-error messages.
 * @returns {Promise<any>} Whatever `resolveResult` resolves with.
 */
const postJsonOverHttps = (options, payload, resolveResult, errorPrefix = 'HTTP API') => {
  const bodyStr = JSON.stringify(payload);
  const requestOptions = {
    ...options,
    headers: { ...options.headers, 'Content-Length': Buffer.byteLength(bodyStr) },
  };

  return new Promise((resolve, reject) => {
    const req = https.request(requestOptions, async (res) => {
      const raw = await readResponseBody(res);
      let parsed;
      try {
        parsed = JSON.parse(raw);
      } catch (parseErr) {
        reject(new Error(`${errorPrefix} parse error: ${raw}`));
        return;
      }
      resolveResult(parsed, res, raw, resolve, reject);
    });
    attachTimeoutHandler(req, options.timeout, errorPrefix);
    req.on('error', reject);
    req.write(bodyStr);
    req.end();
  });
};

/**
 * Evicts the oldest entry from seenExternalIds when the cap is reached.
 * Set iteration order is insertion order in V8, so the first value is the oldest.
 */
const evictOldestSeenId = () => {
  const oldest = seenExternalIds.values().next().value;
  if (oldest !== undefined) seenExternalIds.delete(oldest);
};

/**
 * Returns true when the given externalId has already been processed, preventing
 * duplicate message insertion when the same webhook is delivered more than once.
 *
 * Strategy (dual DB / memory):
 *  - DB path: SELECT COUNT from dbo.messages WHERE externalId = @externalId.
 *    If a row exists, the webhook is a duplicate — return true without inserting.
 *  - Memory path: check the bounded in-process Set `seenExternalIds`.
 *
 * @param {string} externalId - Provider-assigned message identifier.
 * @returns {Promise<boolean>} true if the message already exists.
 */
const isExternalIdDuplicate = async (externalId) => {
  if (!externalId) return false;

  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const res = await pool.request()
        .input('externalId', db.mssql.NVarChar(200), externalId)
        .query('SELECT COUNT(1) AS cnt FROM dbo.messages WHERE externalId = @externalId');
      return (res.recordset[0]?.cnt ?? 0) > 0;
    } catch (err) {
      console.warn('channelBase: externalId check DB failed, using memory fallback:', err.message);
    }
  }

  return seenExternalIds.has(externalId);
};

/**
 * Registers an externalId as processed so that subsequent duplicate webhooks
 * are rejected by isExternalIdDuplicate.
 *
 * Called after a message has been successfully persisted by chatService.addMessage.
 * In DB mode, the unique index on dbo.messages(externalId) is the authoritative guard;
 * this function only updates the in-memory Set for the fallback path.
 *
 * @param {string} externalId - Provider-assigned message identifier.
 */
const markExternalIdSeen = (externalId) => {
  if (!externalId) return;
  if (seenExternalIds.size >= MAX_SEEN_EXTERNAL_IDS) evictOldestSeenId();
  seenExternalIds.add(externalId);
};

module.exports = {
  normalizeIncomingMessage,
  findOrCreateConversationByParticipant,
  retryWithBackoff,
  isExternalIdDuplicate,
  markExternalIdSeen,
  postJsonOverHttps,
  MAX_SEND_RETRIES,
  RETRY_BASE_DELAY_MS,
};
