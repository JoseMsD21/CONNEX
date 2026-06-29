const https = require('https');
const { v4: uuidv4 } = require('uuid');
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
// Allow enough time for Telegram API round-trip (getMe + setWebhook) under poor network.
const TELEGRAM_API_TIMEOUT_MS = 25000;

const EMPTY_TG_CONFIG = {
  botToken: '',
  botUsername: '',
  webhookUrl: '',
  secretToken: '',
  isConnected: false,
  lastMessageAt: null,
  lastError: null,
};

// Per-tenant config map — key is tenantId.
// Replaces the previous singleton to give each tenant an independent Telegram bot.
const channelConfigsMemory = new Map();

const getMemoryConfig = (tenantId) =>
  channelConfigsMemory.get(tenantId) || { ...EMPTY_TG_CONFIG, tenantId };

const setMemoryConfig = (tenantId, config) =>
  channelConfigsMemory.set(tenantId, { ...config, tenantId });

// ---------------------------------------------------------------------------
// DB helpers
// ---------------------------------------------------------------------------

const queryByTenantId = async (pool, tenantId) => {
  const result = await pool.request()
    .input('tenantId', db.mssql.NVarChar(50), tenantId)
    .query(
      'SELECT botToken, botUsername, webhookUrl, secretToken, isConnected, lastMessageAt, lastError, tenantId FROM dbo.telegram_channels WHERE tenantId = @tenantId'
    );
  return result.recordset[0] || null;
};

const queryBySecretToken = async (pool, secretToken) => {
  const result = await pool.request()
    .input('secretToken', db.mssql.NVarChar(200), secretToken)
    .query(
      'SELECT botToken, botUsername, webhookUrl, secretToken, isConnected, lastMessageAt, lastError, tenantId FROM dbo.telegram_channels WHERE secretToken = @secretToken'
    );
  return result.recordset[0] || null;
};

const upsertConfigToDb = async (pool, tenantId, config) => {
  await pool.request()
    .input('id',          db.mssql.NVarChar(50),  uuidv4())
    .input('tenantId',    db.mssql.NVarChar(50),  tenantId)
    .input('botToken',    db.mssql.NVarChar(500), config.botToken)
    .input('botUsername', db.mssql.NVarChar(100), config.botUsername)
    .input('webhookUrl',  db.mssql.NVarChar(500), config.webhookUrl)
    .input('secretToken', db.mssql.NVarChar(200), config.secretToken)
    .input('isConnected', db.mssql.Bit,           config.isConnected ? 1 : 0)
    .query(`
      MERGE dbo.telegram_channels AS target
      USING (VALUES (@tenantId)) AS source(tenantId) ON target.tenantId = source.tenantId
      WHEN MATCHED THEN UPDATE SET
        botToken = @botToken, botUsername = @botUsername,
        webhookUrl = @webhookUrl, secretToken = @secretToken,
        isConnected = @isConnected, updatedAt = SYSUTCDATETIME()
      WHEN NOT MATCHED THEN INSERT (id, tenantId, botToken, botUsername, webhookUrl, secretToken, isConnected)
        VALUES (@id, @tenantId, @botToken, @botUsername, @webhookUrl, @secretToken, @isConnected);
    `);
};

// ---------------------------------------------------------------------------
// Config API — delegates to channelConfigBase
// ---------------------------------------------------------------------------

// Returns config without sensitive credentials — safe for API responses.
const fetchChannelConfig = (tenantId = DEFAULT_TENANT_ID) =>
  fetchSafeConfig(
    (pool) => queryByTenantId(pool, tenantId),
    SENSITIVE_FIELDS,
    getMemoryConfig(tenantId),
    CHANNEL_NAME
  );

// Returns full config including secrets — for internal use only.
const getFullConfig = (tenantId = DEFAULT_TENANT_ID) =>
  getFullConfigBase(
    (pool) => queryByTenantId(pool, tenantId),
    getMemoryConfig(tenantId),
    CHANNEL_NAME
  );

// Resolves a full config from an incoming webhook's secretToken.
// Finding a config by secretToken IS the authentication step — if returned, request is valid.
// Checks in-memory Map first, falls back to DB.
const getChannelBySecretToken = async (secretToken) => {
  if (!secretToken) return null;
  for (const [, config] of channelConfigsMemory.entries()) {
    if (config.secretToken === secretToken) return config;
  }
  if (!db.isConfigured) return null;
  try {
    const pool = await db.connect();
    const row = await queryBySecretToken(pool, secretToken);
    if (row) { setMemoryConfig(row.tenantId, row); return row; }
  } catch (err) {
    console.warn('DB getChannelBySecretToken (telegram) failed:', err.message);
  }
  return null;
};

const TG_REQUIRED_FIELDS = ['botToken', 'botUsername'];
// AUDIT-MEDIO-13: Fields to merge from PUT payload. mergeChannelConfig handles
// the "undefined → keep existing" logic; this list is the only thing to update
// when a new Telegram config field is added.
const TG_MERGE_FIELDS = ['botToken', 'botUsername', 'webhookUrl', 'secretToken'];

const buildUpdatedConfig = (incoming, memConfig) => {
  const merged = mergeChannelConfig(incoming, memConfig, TG_MERGE_FIELDS);
  merged.isConnected = hasRealCredentials(merged, TG_REQUIRED_FIELDS);
  return merged;
};

// configPayload first keeps backward compatibility with existing call sites that omit tenantId.
const persistChannelConfig = async (configPayload, tenantId = DEFAULT_TENANT_ID) => {
  const memConfig = getMemoryConfig(tenantId);
  const updated = buildUpdatedConfig(configPayload, memConfig);
  return persistConfig(
    updated,
    (pool, config) => upsertConfigToDb(pool, tenantId, config),
    (config) => setMemoryConfig(tenantId, config),
    DEV_STORE_KEY,
    CHANNEL_NAME
  );
};

// Called once from index.js after initDb(). Loads config into memory at startup.
const initializeFromDb = (tenantId = DEFAULT_TENANT_ID) =>
  initializeConfigFromDb(
    (pool) => queryByTenantId(pool, tenantId),
    (config) => setMemoryConfig(tenantId, config),
    DEV_STORE_KEY,
    CHANNEL_NAME
  );

// ---------------------------------------------------------------------------
// Telegram Bot API helpers
// ---------------------------------------------------------------------------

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

const sendTelegramMessage = async (chatId, text, botToken) => {
  try {
    return await retryWithBackoff(() =>
      callTelegramApi(botToken, 'sendMessage', { chat_id: chatId, text })
    );
  } catch (err) {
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

// AUDIT-MEDIO-11: Delegates DB update to the shared updateLastMessageAtInDb helper.
const updateLastMessageAt = async (tenantId) => {
  const memConfig = getMemoryConfig(tenantId);
  setMemoryConfig(tenantId, { ...memConfig, lastMessageAt: new Date().toISOString(), lastError: null });

  if (!db.isConfigured) return;
  try {
    const pool = await db.connect();
    await updateLastMessageAtInDb(pool, 'dbo.telegram_channels', 'tenantId', tenantId);
  } catch (err) {
    console.warn('DB updateLastMessageAt (telegram) failed:', err.message);
  }
};

// MT-03: tenantId added so conversations and messages are created in the correct tenant.
// In single-tenant mode (MULTI_TENANT_STRICT=false) the caller passes DEFAULT_TENANT_ID.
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
  await updateLastMessageAt(tenantId);
  return { conversation, message };
};

module.exports = {
  fetchChannelConfig,
  getFullConfig,
  getChannelBySecretToken,
  persistChannelConfig,
  initializeFromDb,
  sendTelegramMessage,
  setWebhook,
  getBotInfo,
  processIncomingWebhook,
};
