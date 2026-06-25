const https = require('https');
const db = require('../db/sqlServer');
const chatService = require('./chatService');
const { findOrCreateConversationByParticipant, retryWithBackoff, isExternalIdDuplicate, markExternalIdSeen } = require('../utils/channelBase');
const {
  fetchSafeConfig,
  getFullConfig: getFullConfigBase,
  persistConfig,
  initializeConfigFromDb,
  hasRealCredentials,
  updateLastMessageAtInDb,
  mergeChannelConfig,
} = require('../utils/channelConfigBase');
const { DEFAULT_TENANT_ID } = require('../config/constants');

const TELEGRAM_API_HOST = 'api.telegram.org';
const DEV_STORE_KEY = 'telegram';
const CHANNEL_NAME = 'telegram';
// secretToken validates incoming webhook calls from Telegram — must never be
// exposed in API responses to prevent webhook spoofing by a third party.
const SENSITIVE_FIELDS = ['botToken', 'secretToken'];

// In-memory config fallback when SQL Server is not available
let channelConfigMemory = {
  botToken: '',
  botUsername: '',
  webhookUrl: '',
  secretToken: '',
  isConnected: false,
  lastMessageAt: null,
  lastError: null,
};

// ---------------------------------------------------------------------------
// DB helpers
// ---------------------------------------------------------------------------

const DEFAULT_CHANNEL_ID = 'default';

const runDbQuery = async (pool) => {
  const result = await pool.request()
    .input('id', db.mssql.NVarChar(50), DEFAULT_CHANNEL_ID)
    .query(
      'SELECT botToken, botUsername, webhookUrl, secretToken, isConnected, lastMessageAt, lastError FROM dbo.telegram_channels WHERE id = @id'
    );
  return result.recordset[0] || null;
};

const upsertConfigToDb = async (pool, config) => {
  await pool.request()
    .input('botToken', db.mssql.NVarChar(500), config.botToken)
    .input('botUsername', db.mssql.NVarChar(100), config.botUsername)
    .input('webhookUrl', db.mssql.NVarChar(500), config.webhookUrl)
    .input('secretToken', db.mssql.NVarChar(200), config.secretToken)
    .input('isConnected', db.mssql.Bit, config.isConnected ? 1 : 0)
    .query(`
      MERGE dbo.telegram_channels AS target
      USING (VALUES ('default')) AS source(id) ON target.id = source.id
      WHEN MATCHED THEN UPDATE SET
        botToken = @botToken, botUsername = @botUsername,
        webhookUrl = @webhookUrl, secretToken = @secretToken,
        isConnected = @isConnected, updatedAt = SYSUTCDATETIME()
      WHEN NOT MATCHED THEN INSERT (id, botToken, botUsername, webhookUrl, secretToken, isConnected)
        VALUES ('default', @botToken, @botUsername, @webhookUrl, @secretToken, @isConnected);
    `);
};

const setMemory = (config) => {
  channelConfigMemory = { ...channelConfigMemory, ...config };
};

// ---------------------------------------------------------------------------
// Config API — delegates to channelConfigBase
// ---------------------------------------------------------------------------

// Returns config without sensitive credentials — safe for API responses
const fetchChannelConfig = () =>
  fetchSafeConfig(runDbQuery, SENSITIVE_FIELDS, channelConfigMemory, CHANNEL_NAME);

// Returns full config including secrets — for internal use only
const getFullConfig = () =>
  getFullConfigBase(runDbQuery, channelConfigMemory, CHANNEL_NAME);

const TG_REQUIRED_FIELDS = ['botToken', 'botUsername'];
// AUDIT-MEDIO-13: Fields to merge from PUT payload. mergeChannelConfig handles
// the "undefined → keep existing" logic; this list is the only thing to update
// when a new Telegram config field is added.
const TG_MERGE_FIELDS = ['botToken', 'botUsername', 'webhookUrl', 'secretToken'];

// undefined → preserve existing value; any other value (including '') → overwrite.
// Delegates to the shared mergeChannelConfig helper to eliminate the duplicated
// per-field ternary logic that existed in the previous implementation.
const buildUpdatedConfig = (incoming) => {
  const merged = mergeChannelConfig(incoming, channelConfigMemory, TG_MERGE_FIELDS);
  merged.isConnected = hasRealCredentials(merged, TG_REQUIRED_FIELDS);
  return merged;
};

const persistChannelConfig = async (configPayload) => {
  const updated = buildUpdatedConfig(configPayload);
  return persistConfig(updated, upsertConfigToDb, setMemory, DEV_STORE_KEY, CHANNEL_NAME);
};

// Loads config from DB (or dev file store) into channelConfigMemory at startup.
// Called once from index.js after initDb() completes.
const initializeFromDb = () =>
  initializeConfigFromDb(runDbQuery, setMemory, DEV_STORE_KEY, CHANNEL_NAME);

// ---------------------------------------------------------------------------
// Telegram Bot API helpers
// ---------------------------------------------------------------------------

// Allow enough time for Telegram API round-trip (getMe + setWebhook) under poor
// network conditions. The frontend axios timeout is 30s for config saves.
const TELEGRAM_API_TIMEOUT_MS = 25000;

const callTelegramApi = (botToken, method, payload) => {
  const bodyStr = JSON.stringify(payload);
  const options = {
    hostname: TELEGRAM_API_HOST,
    path: `/bot${botToken}/${method}`,
    method: 'POST',
    timeout: TELEGRAM_API_TIMEOUT_MS,
    headers: {
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(bodyStr),
    },
  };

  return new Promise((resolve, reject) => {
    const req = https.request(options, (res) => {
      let raw = '';
      res.on('data', (chunk) => { raw += chunk; });
      res.on('end', () => {
        try {
          const parsed = JSON.parse(raw);
          if (!parsed.ok) reject(new Error(`Telegram API error: ${parsed.description || raw}`));
          else resolve(parsed.result);
        } catch (parseErr) {
          reject(new Error(`Telegram API parse error: ${raw}`));
        }
      });
    });
    req.on('timeout', () => {
      req.destroy(new Error(`Telegram API timeout after ${TELEGRAM_API_TIMEOUT_MS}ms`));
    });
    req.on('error', reject);
    req.write(bodyStr);
    req.end();
  });
};

const recordSendError = (errorMessage) => {
  channelConfigMemory.lastError = errorMessage;
};

const sendTelegramMessage = async (chatId, text, botToken) => {
  try {
    return await retryWithBackoff(() =>
      callTelegramApi(botToken, 'sendMessage', { chat_id: chatId, text })
    );
  } catch (err) {
    recordSendError(err.message);
    throw err;
  }
};

const setWebhook = (botToken, webhookUrl, secretToken) =>
  callTelegramApi(botToken, 'setWebhook', {
    url: webhookUrl,
    secret_token: secretToken,
    allowed_updates: ['message'],
  });

const getBotInfo = (botToken) =>
  callTelegramApi(botToken, 'getMe', {});

// ---------------------------------------------------------------------------
// Webhook processing
// ---------------------------------------------------------------------------

const extractWebhookPayload = (updateBody) => {
  const message = updateBody?.message;
  if (!message?.text) return null;
  return {
    chatId: String(message.chat.id),
    text: message.text,
    contactName:
      [message.from.first_name, message.from.last_name].filter(Boolean).join(' ') ||
      message.from.username ||
      String(message.from.id),
    username: message.from.username || null,
    // BACK-07: update_id is the Telegram-assigned update identifier used for idempotency.
    // Prefix with 'tg:' to avoid collisions with IDs from other channels sharing the same DB.
    externalId: updateBody.update_id != null ? `tg:${updateBody.update_id}` : null,
  };
};

// AUDIT-MEDIO-11: Delegates DB update to the shared updateLastMessageAtInDb helper
// to eliminate the duplicated UPDATE pattern across channel services.
const updateLastMessageAt = async () => {
  channelConfigMemory.lastMessageAt = new Date().toISOString();
  channelConfigMemory.lastError = null;

  if (!db.isConfigured) return;
  try {
    const pool = await db.connect();
    await updateLastMessageAtInDb(pool, 'dbo.telegram_channels', 'id', DEFAULT_CHANNEL_ID);
  } catch (err) {
    console.warn('DB updateLastMessageAt (telegram) failed:', err.message);
  }
};

// MT-03: tenantId added so conversations and messages are created in the correct tenant.
// In single-tenant mode (MULTI_TENANT_STRICT=false) the caller passes DEFAULT_TENANT_ID.
// MT-04 will resolve tenantId from secretToken for true multi-tenant webhook routing.
// BACK-07: check externalId before inserting — prevents duplicate messages when
// Telegram re-delivers the same update (their delivery guarantee is at-least-once).
const processIncomingWebhook = async (updateBody, tenantId = DEFAULT_TENANT_ID) => {
  const payload = extractWebhookPayload(updateBody);
  if (!payload) return null;
  const { chatId, text, contactName, externalId } = payload;

  if (await isExternalIdDuplicate(externalId)) {
    console.warn(`telegramService: duplicate webhook ignored (externalId=${externalId})`);
    return null;
  }

  const conversation = await findOrCreateConversationByParticipant(chatId, contactName, 'telegram', tenantId);
  const message = await chatService.addMessage(conversation.id, { senderId: chatId, content: text, externalId }, tenantId);
  markExternalIdSeen(externalId);
  await updateLastMessageAt();
  return { conversation, message };
};

module.exports = {
  fetchChannelConfig,
  getFullConfig,
  persistChannelConfig,
  initializeFromDb,
  sendTelegramMessage,
  setWebhook,
  getBotInfo,
  processIncomingWebhook,
};
