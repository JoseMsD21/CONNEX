'use strict';

const https = require('https');
const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');
const db = require('../db/sqlServer');
const chatService = require('./chatService');
const {
  findOrCreateConversationByParticipant,
  retryWithBackoff,
  isExternalIdDuplicate,
  markExternalIdSeen,
} = require('../utils/channelBase');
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

const GRAPH_API_VERSION = 'v20.0';
const DEV_STORE_KEY = 'facebook';
const CHANNEL_NAME = 'facebook';
// pageAccessToken, appSecret and verifyToken must never appear in API responses.
const SENSITIVE_FIELDS = ['pageAccessToken', 'appSecret', 'verifyToken'];
const FB_REQUIRED_FIELDS = ['pageId', 'pageAccessToken', 'verifyToken'];
const FB_MERGE_FIELDS = ['pageId', 'pageAccessToken', 'appSecret', 'verifyToken'];

// In-memory config fallback when SQL Server is not available
let channelConfigMemory = {
  pageId: '',
  pageAccessToken: '',
  appSecret: '',
  verifyToken: '',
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
    .input('tenantId', db.mssql.NVarChar(50), DEFAULT_CHANNEL_ID)
    .query(
      'SELECT TOP 1 pageId, pageAccessToken, appSecret, verifyToken, isConnected, lastMessageAt, lastError FROM dbo.facebook_channels WHERE tenantId = @tenantId'
    );
  return result.recordset[0] || null;
};

const upsertConfigToDb = async (pool, config) => {
  // newId is only consumed by WHEN NOT MATCHED — updates preserve the existing PK
  const newId = uuidv4();
  await pool.request()
    .input('id',              db.mssql.NVarChar(50),  newId)
    .input('tenantId',        db.mssql.NVarChar(50),  DEFAULT_CHANNEL_ID)
    .input('pageId',          db.mssql.NVarChar(100), config.pageId)
    .input('pageAccessToken', db.mssql.NVarChar(500), config.pageAccessToken)
    .input('appSecret',       db.mssql.NVarChar(255), config.appSecret)
    .input('verifyToken',     db.mssql.NVarChar(255), config.verifyToken)
    .input('isConnected',     db.mssql.Bit,           config.isConnected ? 1 : 0)
    .query(`
      MERGE dbo.facebook_channels AS target
      USING (VALUES (@tenantId)) AS source(tenantId) ON target.tenantId = source.tenantId
      WHEN MATCHED THEN UPDATE SET
        pageId = @pageId, pageAccessToken = @pageAccessToken,
        appSecret = @appSecret, verifyToken = @verifyToken,
        isConnected = @isConnected
      WHEN NOT MATCHED THEN INSERT (id, tenantId, pageId, pageAccessToken, appSecret, verifyToken, isConnected)
        VALUES (@id, @tenantId, @pageId, @pageAccessToken, @appSecret, @verifyToken, @isConnected);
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

// undefined → preserve existing value; any other value (including '') → overwrite.
const buildUpdatedConfig = (incoming) => {
  const merged = mergeChannelConfig(incoming, channelConfigMemory, FB_MERGE_FIELDS);
  merged.isConnected = hasRealCredentials(merged, FB_REQUIRED_FIELDS);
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
// HMAC-SHA256 signature verification
// ---------------------------------------------------------------------------

// Verifies x-hub-signature-256 header sent by Meta on each webhook POST.
// Returns false if any required argument is missing or if signatures do not match.
const verifyFacebookSignature = (rawBody, signature, appSecret) => {
  if (!appSecret || !signature || !rawBody) return false;
  const expected = `sha256=${crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex')}`;
  if (expected.length !== signature.length) return false;
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
};

// ---------------------------------------------------------------------------
// Webhook payload extraction
// ---------------------------------------------------------------------------

// Returns the first messaging event from a valid Facebook Messenger webhook body,
// or null if the body does not conform to the expected structure.
const extractMessagingEvent = (webhookBody) => {
  if (webhookBody.object !== 'page') return null;
  const messaging = webhookBody.entry?.[0]?.messaging;
  if (!Array.isArray(messaging) || messaging.length === 0) return null;
  return messaging[0];
};

// ---------------------------------------------------------------------------
// Graph API send
// ---------------------------------------------------------------------------

// Builds the outgoing message payload for POST /me/messages.
const buildOutgoingPayload = (recipientId, text) => ({
  recipient: { id: recipientId },
  message: { text },
  messaging_type: 'RESPONSE',
});

// Sends a message to a recipient via the Facebook Messenger Graph API using https natively.
const postToGraphApi = (pageAccessToken, recipientId, text) => {
  const bodyStr = JSON.stringify(buildOutgoingPayload(recipientId, text));
  const options = {
    hostname: 'graph.facebook.com',
    path: `/${GRAPH_API_VERSION}/me/messages?access_token=${pageAccessToken}`,
    method: 'POST',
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
          if (res.statusCode >= 400) reject(new Error(`Facebook Graph API ${res.statusCode}: ${raw}`));
          else resolve(parsed);
        } catch (parseErr) {
          reject(new Error(`Facebook Graph API parse error: ${raw}`));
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

// Sends a Facebook Messenger message with exponential backoff retry.
// Throws on all-retries-exhausted failure so the controller can return an error.
const sendFacebookMessage = async (tenantId, recipientId, text) => {
  const config = await getFullConfig();
  try {
    return await retryWithBackoff(() => postToGraphApi(config.pageAccessToken, recipientId, text));
  } catch (err) {
    recordSendError(err.message);
    throw err;
  }
};

// ---------------------------------------------------------------------------
// Webhook processing
// ---------------------------------------------------------------------------

// Delegates DB update to the shared updateLastMessageAtInDb helper.
// facebook_channels uses tenantId as the lookup field to match the MERGE key in upsertConfigToDb.
const updateLastMessageAt = async () => {
  channelConfigMemory.lastMessageAt = new Date().toISOString();
  channelConfigMemory.lastError = null;

  if (!db.isConfigured) return;
  try {
    const pool = await db.connect();
    await updateLastMessageAtInDb(pool, 'dbo.facebook_channels', 'tenantId', DEFAULT_CHANNEL_ID);
  } catch (err) {
    console.warn('DB updateLastMessageAt (facebook) failed:', err.message);
  }
};

// Processes a validated Facebook Messenger webhook body.
// Returns { conversation, message } or null if the payload has no usable message.
// Prefix with 'fb:' to avoid collisions with IDs from other channels.
const processIncomingWebhook = async (webhookBody, tenantId = DEFAULT_TENANT_ID) => {
  const event = extractMessagingEvent(webhookBody);
  if (!event?.message?.text) return null;
  const senderId = event.sender?.id;
  if (!senderId) return null;

  const externalId = event.message.mid ? `fb:${event.message.mid}` : null;

  if (await isExternalIdDuplicate(externalId)) {
    console.warn(`facebookService: duplicate webhook ignored (externalId=${externalId})`);
    return null;
  }

  const conversation = await findOrCreateConversationByParticipant(
    senderId, senderId, 'facebook', tenantId
  );
  const message = await chatService.addMessage(
    conversation.id,
    { senderId, content: event.message.text, externalId },
    tenantId
  );
  markExternalIdSeen(externalId);
  await updateLastMessageAt();
  return { conversation, message };
};

module.exports = {
  fetchChannelConfig,
  getFullConfig,
  persistChannelConfig,
  initializeFromDb,
  verifyFacebookSignature,
  extractMessagingEvent,
  sendFacebookMessage,
  processIncomingWebhook,
};
