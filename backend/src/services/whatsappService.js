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
} = require('../utils/channelConfigBase');
const { DEFAULT_TENANT_ID } = require('../config/constants');

const WHATSAPP_API_VERSION = 'v18.0';
const DEV_STORE_KEY = 'whatsapp';
const CHANNEL_NAME = 'whatsapp';
// verifyToken validates incoming GET requests from Meta during webhook setup —
// must never be exposed in API responses to prevent webhook spoofing.
const SENSITIVE_FIELDS = ['accessToken', 'appSecret', 'verifyToken'];

// In-memory config fallback when SQL Server is not available
let channelConfigMemory = {
  phoneNumberId: '',
  businessAccountId: '',
  accessToken: '',
  verifyToken: '',
  appSecret: '',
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
      'SELECT phoneNumberId, businessAccountId, accessToken, verifyToken, appSecret, isConnected, lastMessageAt, lastError FROM dbo.whatsapp_channels WHERE id = @id'
    );
  return result.recordset[0] || null;
};

const upsertConfigToDb = async (pool, config) => {
  await pool.request()
    .input('phoneNumberId', db.mssql.NVarChar(200), config.phoneNumberId)
    .input('businessAccountId', db.mssql.NVarChar(200), config.businessAccountId)
    .input('accessToken', db.mssql.NVarChar(500), config.accessToken)
    .input('verifyToken', db.mssql.NVarChar(200), config.verifyToken)
    .input('appSecret', db.mssql.NVarChar(200), config.appSecret)
    .input('isConnected', db.mssql.Bit, config.isConnected ? 1 : 0)
    .query(`
      MERGE dbo.whatsapp_channels AS target
      USING (VALUES ('default')) AS source(id) ON target.id = source.id
      WHEN MATCHED THEN UPDATE SET
        phoneNumberId = @phoneNumberId, businessAccountId = @businessAccountId,
        accessToken = @accessToken, verifyToken = @verifyToken,
        appSecret = @appSecret,
        isConnected = @isConnected, updatedAt = SYSUTCDATETIME()
      WHEN NOT MATCHED THEN INSERT (id, phoneNumberId, businessAccountId, accessToken, verifyToken, appSecret, isConnected)
        VALUES ('default', @phoneNumberId, @businessAccountId, @accessToken, @verifyToken, @appSecret, @isConnected);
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

const WA_REQUIRED_FIELDS = ['phoneNumberId', 'businessAccountId', 'accessToken', 'verifyToken'];

// undefined → preserve existing value; any other value (including '') → overwrite
const buildUpdatedConfig = (incoming) => {
  const merged = {
    ...channelConfigMemory,
    phoneNumberId:     incoming.phoneNumberId     !== undefined ? incoming.phoneNumberId     : channelConfigMemory.phoneNumberId,
    businessAccountId: incoming.businessAccountId !== undefined ? incoming.businessAccountId : channelConfigMemory.businessAccountId,
    accessToken:       incoming.accessToken       !== undefined ? incoming.accessToken       : channelConfigMemory.accessToken,
    verifyToken:       incoming.verifyToken       !== undefined ? incoming.verifyToken       : channelConfigMemory.verifyToken,
    appSecret:         incoming.appSecret         !== undefined ? incoming.appSecret         : channelConfigMemory.appSecret,
  };
  merged.isConnected = hasRealCredentials(merged, WA_REQUIRED_FIELDS);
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

const recordSendError = (errorMessage) => {
  channelConfigMemory.lastError = errorMessage;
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
    recordSendError(err.message);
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

const updateLastMessageAt = async () => {
  const now = new Date().toISOString();
  channelConfigMemory.lastMessageAt = now;
  channelConfigMemory.lastError = null;

  if (!db.isConfigured) return;
  try {
    const pool = await db.connect();
    await pool.request()
      .input('id', db.mssql.NVarChar(50), DEFAULT_CHANNEL_ID)
      .input('lastMessageAt', db.mssql.DateTime2, new Date(now))
      .query('UPDATE dbo.whatsapp_channels SET lastMessageAt = @lastMessageAt, lastError = NULL WHERE id = @id');
  } catch (err) {
    console.warn('DB updateLastMessageAt (whatsapp) failed:', err.message);
  }
};

// MT-03: tenantId added so conversations and messages are created in the correct tenant.
// In single-tenant mode (MULTI_TENANT_STRICT=false) the caller passes DEFAULT_TENANT_ID.
// MT-04 will resolve tenantId from phoneNumberId for true multi-tenant webhook routing.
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
  await updateLastMessageAt();
  return { conversation, message };
};

module.exports = {
  fetchChannelConfig,
  getFullConfig,
  persistChannelConfig,
  initializeFromDb,
  sendWhatsAppMessage,
  processIncomingWebhook,
};
