const https = require('https');
const db = require('../db/sqlServer');
const chatService = require('./chatService');
const { findOrCreateConversationByParticipant, retryWithBackoff } = require('../utils/channelBase');
const { loadDevConfig, saveDevConfig } = require('../utils/devConfigStore');

const WHATSAPP_API_VERSION = 'v18.0';
const DEV_STORE_KEY = 'whatsapp';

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

const queryDbConfig = async () => {
  const pool = await db.connect();
  const result = await pool.request().query(
    `SELECT phoneNumberId, businessAccountId, accessToken, verifyToken, appSecret, isConnected
     FROM dbo.whatsapp_channels WHERE id = 'default'`
  );
  return result.recordset[0] || null;
};

// Returns config without sensitive credentials — safe for API responses
const fetchChannelConfig = async () => {
  if (db.isConfigured) {
    try {
      const row = await queryDbConfig();
      if (row) {
        const { accessToken, appSecret, ...safeConfig } = row;
        return safeConfig;
      }
    } catch (err) {
      console.warn('DB fetchChannelConfig failed, using memory:', err.message);
    }
  }
  const { accessToken, appSecret, ...safeConfig } = channelConfigMemory;
  return safeConfig;
};

// Returns full config including secrets — for internal use only (sending messages, HMAC verification)
const getFullConfig = async () => {
  if (db.isConfigured) {
    try {
      const row = await queryDbConfig();
      if (row) return row;
    } catch (err) {
      console.warn('DB getFullConfig failed, using memory:', err.message);
    }
  }
  return channelConfigMemory;
};

const buildUpdatedConfig = (incoming) => ({
  ...channelConfigMemory,
  phoneNumberId: incoming.phoneNumberId || channelConfigMemory.phoneNumberId,
  businessAccountId: incoming.businessAccountId || channelConfigMemory.businessAccountId,
  accessToken: incoming.accessToken || channelConfigMemory.accessToken,
  verifyToken: incoming.verifyToken || channelConfigMemory.verifyToken,
  // Allow explicit empty string to clear appSecret; undefined preserves existing value
  appSecret: incoming.appSecret !== undefined ? incoming.appSecret : channelConfigMemory.appSecret,
  isConnected: true,
});

const upsertConfigToDb = async (pool, config) => {
  await pool.request()
    .input('phoneNumberId', db.mssql.NVarChar(200), config.phoneNumberId)
    .input('businessAccountId', db.mssql.NVarChar(200), config.businessAccountId)
    .input('accessToken', db.mssql.NVarChar(500), config.accessToken)
    .input('verifyToken', db.mssql.NVarChar(200), config.verifyToken)
    .input('appSecret', db.mssql.NVarChar(200), config.appSecret)
    .query(`
      MERGE dbo.whatsapp_channels AS target
      USING (VALUES ('default')) AS source(id) ON target.id = source.id
      WHEN MATCHED THEN UPDATE SET
        phoneNumberId = @phoneNumberId, businessAccountId = @businessAccountId,
        accessToken = @accessToken, verifyToken = @verifyToken,
        appSecret = @appSecret,
        isConnected = 1, updatedAt = SYSUTCDATETIME()
      WHEN NOT MATCHED THEN INSERT (id, phoneNumberId, businessAccountId, accessToken, verifyToken, appSecret, isConnected)
        VALUES ('default', @phoneNumberId, @businessAccountId, @accessToken, @verifyToken, @appSecret, 1);
    `);
};

const persistChannelConfig = async (configPayload) => {
  const updated = buildUpdatedConfig(configPayload);

  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      await upsertConfigToDb(pool, updated);
    } catch (err) {
      console.warn('DB persistChannelConfig failed, using memory:', err.message);
    }
  }

  channelConfigMemory = updated;

  // Persist to dev store so config survives restarts when DB is not available
  if (!db.isConfigured) {
    saveDevConfig(DEV_STORE_KEY, updated);
  }

  return updated;
};

// Loads config from DB (or dev file store) into channelConfigMemory at startup.
// Called once from index.js after initDb() completes.
// Ensures HMAC verification and channel status panel work correctly after a restart.
const initializeFromDb = async () => {
  if (db.isConfigured) {
    try {
      const row = await queryDbConfig();
      if (row) {
        channelConfigMemory = { ...channelConfigMemory, ...row };
        return;
      }
    } catch (err) {
      console.warn('initializeFromDb (whatsapp) DB read failed, trying dev store:', err.message);
    }
  }

  // Fallback: restore from dev file store (dev mode only)
  const stored = loadDevConfig(DEV_STORE_KEY);
  if (stored) {
    channelConfigMemory = { ...channelConfigMemory, ...stored };
  }
};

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

const extractWebhookPayload = (webhookBody) => {
  if (webhookBody.object !== 'whatsapp_business_account') return null;
  const value = webhookBody.entry?.[0]?.changes?.[0]?.value;
  if (!value?.messages?.length) return null;
  const msg = value.messages[0];
  if (msg.type !== 'text') return null;
  return {
    fromPhone: msg.from,
    textContent: msg.text?.body || '',
    contactName: value.contacts?.[0]?.profile?.name || msg.from,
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
      .input('lastMessageAt', db.mssql.DateTime2, new Date(now))
      .query(`UPDATE dbo.whatsapp_channels SET lastMessageAt = @lastMessageAt, lastError = NULL WHERE id = 'default'`);
  } catch (err) {
    console.warn('DB updateLastMessageAt (whatsapp) failed:', err.message);
  }
};

const processIncomingWebhook = async (webhookBody) => {
  const payload = extractWebhookPayload(webhookBody);
  if (!payload) return null;
  const { fromPhone, textContent, contactName } = payload;
  const conversation = await findOrCreateConversationByParticipant(fromPhone, contactName, 'whatsapp');
  const message = await chatService.addMessage(conversation.id, { senderId: fromPhone, content: textContent });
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
