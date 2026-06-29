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

const WHATSAPP_API_VERSION = 'v18.0';
const DEV_STORE_KEY = 'whatsapp';
const CHANNEL_NAME = 'whatsapp';
// verifyToken validates incoming GET requests from Meta during webhook setup —
// must never be exposed in API responses to prevent webhook spoofing.
const SENSITIVE_FIELDS = ['accessToken', 'appSecret', 'verifyToken'];

const EMPTY_WA_CONFIG = {
  phoneNumberId: '',
  businessAccountId: '',
  accessToken: '',
  verifyToken: '',
  appSecret: '',
  isConnected: false,
  lastMessageAt: null,
  lastError: null,
};

// Per-tenant config map — key is tenantId.
// Replaces the previous singleton to give each tenant independent credentials.
const channelConfigsMemory = new Map();

const getMemoryConfig = (tenantId) =>
  channelConfigsMemory.get(tenantId) || { ...EMPTY_WA_CONFIG, tenantId };

const setMemoryConfig = (tenantId, config) =>
  channelConfigsMemory.set(tenantId, { ...config, tenantId });

// ---------------------------------------------------------------------------
// DB helpers
// ---------------------------------------------------------------------------

const queryByTenantId = async (pool, tenantId) => {
  const result = await pool.request()
    .input('tenantId', db.mssql.NVarChar(50), tenantId)
    .query(
      'SELECT phoneNumberId, businessAccountId, accessToken, verifyToken, appSecret, isConnected, lastMessageAt, lastError, tenantId FROM dbo.whatsapp_channels WHERE tenantId = @tenantId'
    );
  return result.recordset[0] || null;
};

const queryByPhoneNumberId = async (pool, phoneNumberId) => {
  const result = await pool.request()
    .input('phoneNumberId', db.mssql.NVarChar(200), phoneNumberId)
    .query(
      'SELECT phoneNumberId, businessAccountId, accessToken, verifyToken, appSecret, isConnected, lastMessageAt, lastError, tenantId FROM dbo.whatsapp_channels WHERE phoneNumberId = @phoneNumberId'
    );
  return result.recordset[0] || null;
};

const upsertConfigToDb = async (pool, tenantId, config) => {
  await pool.request()
    .input('id',               db.mssql.NVarChar(50),  uuidv4())
    .input('tenantId',         db.mssql.NVarChar(50),  tenantId)
    .input('phoneNumberId',    db.mssql.NVarChar(200), config.phoneNumberId)
    .input('businessAccountId',db.mssql.NVarChar(200), config.businessAccountId)
    .input('accessToken',      db.mssql.NVarChar(500), config.accessToken)
    .input('verifyToken',      db.mssql.NVarChar(200), config.verifyToken)
    .input('appSecret',        db.mssql.NVarChar(200), config.appSecret)
    .input('isConnected',      db.mssql.Bit,           config.isConnected ? 1 : 0)
    .query(`
      MERGE dbo.whatsapp_channels AS target
      USING (VALUES (@tenantId)) AS source(tenantId) ON target.tenantId = source.tenantId
      WHEN MATCHED THEN UPDATE SET
        phoneNumberId = @phoneNumberId, businessAccountId = @businessAccountId,
        accessToken = @accessToken, verifyToken = @verifyToken,
        appSecret = @appSecret,
        isConnected = @isConnected, updatedAt = SYSUTCDATETIME()
      WHEN NOT MATCHED THEN INSERT (id, tenantId, phoneNumberId, businessAccountId, accessToken, verifyToken, appSecret, isConnected)
        VALUES (@id, @tenantId, @phoneNumberId, @businessAccountId, @accessToken, @verifyToken, @appSecret, @isConnected);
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

// Resolves a full config from an incoming webhook's phoneNumberId.
// Checks in-memory Map first, falls back to DB. Used by receiveWebhook
// to route messages to the correct tenant without a JWT.
const getChannelByPhoneNumberId = async (phoneNumberId) => {
  if (!phoneNumberId) return null;
  for (const [, config] of channelConfigsMemory.entries()) {
    if (config.phoneNumberId === phoneNumberId) return config;
  }
  if (!db.isConfigured) return null;
  try {
    const pool = await db.connect();
    const row = await queryByPhoneNumberId(pool, phoneNumberId);
    if (row) { setMemoryConfig(row.tenantId, row); return row; }
  } catch (err) {
    console.warn('DB getChannelByPhoneNumberId (whatsapp) failed:', err.message);
  }
  return null;
};

const WA_REQUIRED_FIELDS = ['phoneNumberId', 'businessAccountId', 'accessToken', 'verifyToken'];
// BUG-MEDIO-13: fields to merge from PUT payload; mergeChannelConfig handles the
// "undefined → keep existing" logic so this list is the only thing to update
// when a new WhatsApp config field is added.
const WA_MERGE_FIELDS = ['phoneNumberId', 'businessAccountId', 'accessToken', 'verifyToken', 'appSecret'];

const buildUpdatedConfig = (incoming, memConfig) => {
  const merged = mergeChannelConfig(incoming, memConfig, WA_MERGE_FIELDS);
  merged.isConnected = hasRealCredentials(merged, WA_REQUIRED_FIELDS);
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
// WhatsApp API helpers
// ---------------------------------------------------------------------------

const postToWhatsAppApi = (phoneNumberId, accessToken, payload) => {
  const bodyStr = JSON.stringify(payload);
  const options = {
    hostname: 'graph.facebook.com',
    path: `/${WHATSAPP_API_VERSION}/${phoneNumberId}/messages`,
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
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
          if (res.statusCode >= 400) reject(new Error(`WhatsApp API ${res.statusCode}: ${raw}`));
          else resolve(parsed);
        } catch (parseErr) {
          reject(new Error(`WhatsApp API parse error: ${raw}`));
        }
      });
    });
    req.on('error', reject);
    req.write(bodyStr);
    req.end();
  });
};

const recordSendError = (tenantId, errorMessage) => {
  const memConfig = getMemoryConfig(tenantId);
  setMemoryConfig(tenantId, { ...memConfig, lastError: errorMessage });
};

const sendWhatsAppMessage = async (toPhone, messageText, config) => {
  try {
    return await retryWithBackoff(() =>
      postToWhatsAppApi(config.phoneNumberId, config.accessToken, {
        messaging_product: 'whatsapp',
        to: toPhone,
        type: 'text',
        text: { body: messageText },
      })
    );
  } catch (err) {
    recordSendError(config.tenantId || DEFAULT_TENANT_ID, err.message);
    throw err;
  }
};

// ---------------------------------------------------------------------------
// Webhook processing
// ---------------------------------------------------------------------------

const extractWebhookPayload = (webhookBody) => {
  if (webhookBody.object !== 'whatsapp_business_account') return null;
  const value = webhookBody.entry?.[0]?.changes?.[0]?.value;
  if (!value?.messages?.length) return null;
  const msg = value.messages[0];
  if (msg.type !== 'text') return null;
  return {
    fromPhone:   msg.from,
    textContent: msg.text?.body || '',
    contactName: value.contacts?.[0]?.profile?.name || msg.from,
    // BACK-07: msg.id is the WhatsApp-assigned message ID used for idempotency.
    externalId:  msg.id || null,
  };
};

const updateLastMessageAt = async (tenantId) => {
  const memConfig = getMemoryConfig(tenantId);
  setMemoryConfig(tenantId, { ...memConfig, lastMessageAt: new Date().toISOString(), lastError: null });

  if (!db.isConfigured) return;
  try {
    const pool = await db.connect();
    await updateLastMessageAtInDb(pool, 'dbo.whatsapp_channels', 'tenantId', tenantId);
  } catch (err) {
    console.warn('DB updateLastMessageAt (whatsapp) failed:', err.message);
  }
};

// MT-03: tenantId added so conversations and messages are created in the correct tenant.
// In single-tenant mode (MULTI_TENANT_STRICT=false) the caller passes DEFAULT_TENANT_ID.
// BACK-07: check externalId before inserting — prevents duplicate messages when
// Meta delivers the same webhook twice (their delivery guarantee is at-least-once).
const processIncomingWebhook = async (webhookBody, tenantId = DEFAULT_TENANT_ID) => {
  const payload = extractWebhookPayload(webhookBody);
  if (!payload) return null;
  const { fromPhone, textContent, contactName, externalId } = payload;

  if (await isExternalIdDuplicate(externalId)) {
    console.warn(`whatsappService: duplicate webhook ignored (externalId=${externalId})`);
    return null;
  }

  const conversation = await findOrCreateConversationByParticipant(fromPhone, contactName, 'whatsapp', tenantId);
  const message = await chatService.addMessage(conversation.id, { senderId: fromPhone, content: textContent, externalId }, tenantId);
  markExternalIdSeen(externalId);
  await updateLastMessageAt(tenantId);
  return { conversation, message };
};

module.exports = {
  fetchChannelConfig,
  getFullConfig,
  getChannelByPhoneNumberId,
  persistChannelConfig,
  initializeFromDb,
  sendWhatsAppMessage,
  processIncomingWebhook,
};
