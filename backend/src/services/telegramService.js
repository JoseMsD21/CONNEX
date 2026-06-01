const https = require('https');
const db = require('../db/sqlServer');
const chatService = require('./chatService');

const TELEGRAM_API_HOST = 'api.telegram.org';

// In-memory config fallback when SQL Server is not available
let channelConfigMemory = {
  botToken: '',
  botUsername: '',
  webhookUrl: '',
  secretToken: '',
  isConnected: false,
};

// ---------------------------------------------------------------------------
// DB helpers
// ---------------------------------------------------------------------------

const queryDbConfig = async () => {
  const pool = await db.connect();
  const result = await pool.request().query(
    `SELECT botToken, botUsername, webhookUrl, secretToken, isConnected
     FROM dbo.telegram_channels WHERE id = 'default'`
  );
  return result.recordset[0] || null;
};

const fetchChannelConfig = async () => {
  if (db.isConfigured) {
    try {
      const row = await queryDbConfig();
      if (row) {
        const { botToken, ...safeConfig } = row;
        return safeConfig;
      }
    } catch (err) {
      console.warn('DB fetchChannelConfig (telegram) failed, using memory:', err.message);
    }
  }
  const { botToken, ...safeConfig } = channelConfigMemory;
  return safeConfig;
};

const getFullConfig = async () => {
  if (db.isConfigured) {
    try {
      const row = await queryDbConfig();
      if (row) return row;
    } catch (err) {
      console.warn('DB getFullConfig (telegram) failed, using memory:', err.message);
    }
  }
  return channelConfigMemory;
};

const upsertConfigToDb = async (pool, config) => {
  await pool.request()
    .input('botToken', db.mssql.NVarChar(500), config.botToken)
    .input('botUsername', db.mssql.NVarChar(100), config.botUsername)
    .input('webhookUrl', db.mssql.NVarChar(500), config.webhookUrl)
    .input('secretToken', db.mssql.NVarChar(200), config.secretToken)
    .query(`
      MERGE dbo.telegram_channels AS target
      USING (VALUES ('default')) AS source(id) ON target.id = source.id
      WHEN MATCHED THEN UPDATE SET
        botToken = @botToken, botUsername = @botUsername,
        webhookUrl = @webhookUrl, secretToken = @secretToken,
        isConnected = 1, updatedAt = SYSUTCDATETIME()
      WHEN NOT MATCHED THEN INSERT (id, botToken, botUsername, webhookUrl, secretToken, isConnected)
        VALUES ('default', @botToken, @botUsername, @webhookUrl, @secretToken, 1);
    `);
};

const buildUpdatedConfig = (incoming) => ({
  botToken: incoming.botToken || channelConfigMemory.botToken,
  botUsername: incoming.botUsername || channelConfigMemory.botUsername,
  webhookUrl: incoming.webhookUrl || channelConfigMemory.webhookUrl,
  secretToken: incoming.secretToken || channelConfigMemory.secretToken,
  isConnected: true,
});

const persistChannelConfig = async (configPayload) => {
  const updated = buildUpdatedConfig(configPayload);

  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      await upsertConfigToDb(pool, updated);
    } catch (err) {
      console.warn('DB persistChannelConfig (telegram) failed, using memory:', err.message);
    }
  }

  channelConfigMemory = updated;
  return updated;
};

// ---------------------------------------------------------------------------
// Telegram Bot API helpers
// ---------------------------------------------------------------------------

const callTelegramApi = (botToken, method, payload) => {
  const bodyStr = JSON.stringify(payload);
  const options = {
    hostname: TELEGRAM_API_HOST,
    path: `/bot${botToken}/${method}`,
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
          if (!parsed.ok) reject(new Error(`Telegram API error: ${parsed.description || raw}`));
          else resolve(parsed.result);
        } catch (parseErr) {
          reject(new Error(`Telegram API parse error: ${raw}`));
        }
      });
    });
    req.on('error', reject);
    req.write(bodyStr);
    req.end();
  });
};

const sendTelegramMessage = (chatId, text, botToken) =>
  callTelegramApi(botToken, 'sendMessage', { chat_id: chatId, text });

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
  };
};

const findOrCreateConversationByChat = async (chatId, contactName) => {
  const existing = await chatService.fetchConversations({ search: chatId });
  const match = existing.items.find(
    (c) => c.channel === 'telegram' && c.participantId === chatId && c.status !== 'closed'
  );
  if (match) return match;
  return chatService.createConversation({ name: contactName, participantId: chatId, channel: 'telegram' });
};

const processIncomingWebhook = async (updateBody) => {
  const payload = extractWebhookPayload(updateBody);
  if (!payload) return null;
  const { chatId, text, contactName } = payload;
  const conversation = await findOrCreateConversationByChat(chatId, contactName);
  const message = await chatService.addMessage(conversation.id, { senderId: chatId, content: text });
  return { conversation, message };
};

module.exports = {
  fetchChannelConfig,
  getFullConfig,
  persistChannelConfig,
  sendTelegramMessage,
  setWebhook,
  getBotInfo,
  processIncomingWebhook,
};
