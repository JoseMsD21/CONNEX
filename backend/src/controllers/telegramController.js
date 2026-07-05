'use strict';

const crypto = require('crypto');
const telegramService = require('../services/telegramService');
const chatService = require('../services/chatService');
const assignmentService = require('../services/assignmentService');
const { sendSuccess, sendError } = require('../utils/response');
const { emitToRoom, emitBroadcast } = require('../utils/webhookHelper');
const messageQueue = require('../queues/messageQueue');
const { runPipeline } = require('../utils/aiPipeline');
const { isWithinBusinessHours } = require('../utils/businessHoursHelper');
const { omitFields } = require('../utils/channelConfigBase');
const { DEFAULT_TENANT_ID } = require('../config/constants');

const TELEGRAM_SECRET_HEADER = 'x-telegram-bot-api-secret-token';

/**
 * Sends an after-hours auto-reply via Telegram and persists it as a bot message.
 * Returns true if the reply was sent and the pipeline should be skipped.
 *
 * @param {{ conversation: object, message: object }} result - processed webhook result
 * @param {string} tenantId
 * @param {string} botToken - Telegram bot token for sending messages
 * @param {object} server - Fastify server instance (for Socket.IO)
 * @returns {Promise<boolean>}
 */
const handleAfterHoursReply = async (result, tenantId, botToken, server) => {
  try {
    const config = await assignmentService.getAssignmentConfig(tenantId);
    if (!config?.afterHoursMessage?.trim()) return false;
    if (isWithinBusinessHours(config.businessHours, config.timezone)) return false;

    await telegramService.sendTelegramMessage(
      result.conversation.participantId,
      config.afterHoursMessage,
      botToken,
    );

    const autoReply = await chatService.addMessage(
      result.conversation.id,
      { senderId: 'bot', content: config.afterHoursMessage },
      tenantId,
    );

    if (autoReply) {
      const room = `tenant:${tenantId}:conversation:${result.conversation.id}`;
      emitToRoom(server, room, 'message', {
        conversationId: result.conversation.id,
        message: autoReply,
      });
    }

    return true;
  } catch (err) {
    console.warn('businessHours check failed, continuing normally:', err.message);
    return false;
  }
};

// Telegram sends updates to this endpoint. Secured by mandatory secret token header.
exports.receiveWebhook = async (request, reply) => {
  const incomingSecret = request.headers[TELEGRAM_SECRET_HEADER];
  // Resolving by secretToken both authenticates the request and identifies the tenant.
  // Null result means the token is missing or does not match any configured bot.
  const config = await telegramService.getChannelBySecretToken(incomingSecret);

  if (!config) {
    request.log.warn('Telegram webhook rejected — invalid or missing secret token');
    return reply.status(403).send({ error: 'Forbidden' });
  }

  // Reply 200 immediately — Telegram retries on 5xx, not on 403
  reply.status(200).send({ status: 'ok' });

  // Capture values needed inside the job before the request object is recycled
  const body = request.body || {};
  const server = request.server;
  const logger = request.log;
  const webhookTenantId = config.tenantId || DEFAULT_TENANT_ID;
  // Capture botToken before request object is recycled
  const botToken = config.botToken;

  // jobFn: used in in-memory mode — processes message, emits Socket.IO, then runs AI pipeline
  const jobFn = async () => {
    try {
      const result = await telegramService.processIncomingWebhook(body, webhookTenantId);
      if (!result) return;
      const tenantId = result.conversation.tenantId || webhookTenantId;
      const room = `tenant:${tenantId}:conversation:${result.conversation.id}`;
      emitToRoom(server, room, 'message', { conversationId: result.conversation.id, message: result.message });
      emitBroadcast(server, 'newTelegramMessage', { conversation: result.conversation });

      const skippedByAfterHours = await handleAfterHoursReply(result, tenantId, botToken, server);
      if (skippedByAfterHours) return;

      await runPipeline({ conversation: result.conversation, message: result.message, server, tenantId });
    } catch (err) {
      logger.error({ err }, 'telegram receiveWebhook job error');
    }
  };

  // jobData: used in BullMQ mode — worker calls processIncomingWebhook directly
  const jobData = { channel: 'telegram', payload: body };

  messageQueue.enqueue(jobFn, jobData).catch((err) => {
    logger.error({ err }, 'telegram messageQueue.enqueue error');
  });
};

exports.getConfig = async (request, reply) => {
  try {
    const config = await telegramService.fetchChannelConfig(request.tenantId);
    sendSuccess(reply, { config }, 200);
  } catch (error) {
    request.log.error({ err: error }, 'telegram getConfig error');
    sendError(reply, 'Error al obtener configuración de Telegram', 500);
  }
};

// Clears the Telegram bot connection and resets the channel to disconnected state
const disconnectBot = async (tenantId, reply, log) => {
  const cleared = await telegramService.persistChannelConfig({
    botToken: '',
    botUsername: '',
    webhookUrl: '',
    secretToken: '',
    isConnected: false,
  }, tenantId);
  log.info('Telegram bot disconnected — config cleared');
  const safeConfig = omitFields(cleared, telegramService.SENSITIVE_FIELDS);
  return sendSuccess(reply, { config: safeConfig, botInfo: null }, 200);
};

// Saves bot token + optionally registers the webhook with Telegram
exports.saveConfig = async (request, reply) => {
  try {
    const { botToken } = request.body || {};
    if (!botToken) {
      return sendError(reply, 'botToken es requerido', 400);
    }

    // Whitespace-only token signals a disconnect request from the UI
    if (!botToken.trim()) {
      return disconnectBot(request.tenantId, reply, request.log);
    }

    // Verify bot token is valid by calling getMe
    let botInfo;
    try {
      botInfo = await telegramService.getBotInfo(botToken.trim());
    } catch (err) {
      return sendError(reply, `Token inválido: ${err.message}`, 400);
    }

    const existing = await telegramService.getFullConfig(request.tenantId);
    const autoSecret = existing?.secretToken || crypto.randomUUID();
    const appBaseUrl = process.env.APP_URL || '';
    const autoWebhookUrl = appBaseUrl ? `${appBaseUrl}/api/telegram/webhook` : '';

    const saved = await telegramService.persistChannelConfig({
      botToken: botToken.trim(),
      botUsername: botInfo.username || '',
      webhookUrl: autoWebhookUrl,
      secretToken: autoSecret,
    }, request.tenantId);

    // Register webhook with Telegram if APP_URL is configured
    if (autoWebhookUrl) {
      try {
        await telegramService.setWebhook(botToken.trim(), autoWebhookUrl, autoSecret);
      } catch (err) {
        request.log.warn({ err: err.message }, 'setWebhook failed — config saved, webhook pending APP_URL');
      }
    } else {
      request.log.warn('APP_URL not set — bot token saved but webhook not registered with Telegram');
    }

    // AUDIT-SEC-01: secretToken authenticates inbound Telegram webhooks — if it
    // leaked here, any authenticated tenant client could read it and forge
    // webhook calls impersonating Telegram. Must be omitted along with botToken.
    const safeConfig = omitFields(saved, telegramService.SENSITIVE_FIELDS);
    sendSuccess(reply, { config: safeConfig, botInfo }, 200);
  } catch (error) {
    request.log.error({ err: error }, 'telegram saveConfig error');
    sendError(reply, 'Error al guardar configuración de Telegram', 500);
  }
};

exports.sendReply = async (request, reply) => {
  try {
    const { conversationId, chatId, content } = request.body || {};
    if (!conversationId || !chatId || !content) {
      return sendError(reply, 'conversationId, chatId y content son requeridos', 400);
    }

    // AUDIT-MT-03: use the caller's own tenant config, not the 'default' fallback —
    // otherwise every tenant's outbound Telegram message would be sent through
    // whichever tenant happens to own the 'default' bot credentials.
    const config = await telegramService.getFullConfig(request.tenantId);
    if (!config.isConnected || !config.botToken) {
      return sendError(reply, 'Canal de Telegram no configurado', 400);
    }

    await telegramService.sendTelegramMessage(chatId, content, config.botToken);
    // MT-04: request.tenantId is injected by resolveTenant middleware (added to /send route).
    // Never fall back to request.user?.tenantId — that value may be stale if the user
    // switched tenants after the JWT was issued.
    const replyTenantId = request.tenantId;
    const savedMessage = await chatService.addMessage(conversationId, { senderId: 'agent', content }, replyTenantId);
    emitToRoom(request.server, `tenant:${replyTenantId}:conversation:${conversationId}`, 'message', {
      conversationId,
      message: savedMessage,
    });

    sendSuccess(reply, { message: savedMessage }, 201);
  } catch (error) {
    request.log.error({ err: error }, 'telegram sendReply error');
    sendError(reply, 'Error al enviar mensaje de Telegram', 500);
  }
};

/*
 * curl de prueba — guardar config y registrar webhook:
 * curl -X PUT http://localhost:4000/api/telegram/config \
 *   -H "Authorization: Bearer TU_JWT" \
 *   -H "Content-Type: application/json" \
 *   -d '{"botToken":"123456:ABC..."}'
 *
 * curl de prueba — simular mensaje entrante fuera de horario:
 * curl -X POST http://localhost:4000/api/telegram/webhook \
 *   -H "Content-Type: application/json" \
 *   -H "x-telegram-bot-api-secret-token: TU_SECRET_TOKEN" \
 *   -d '{"message":{"chat":{"id":123456789},"from":{"id":123456789,"first_name":"Test"},"text":"Hola"}}'
 *
 * curl de prueba — enviar reply:
 * curl -X POST http://localhost:4000/api/telegram/send \
 *   -H "Authorization: Bearer TU_JWT" \
 *   -H "Content-Type: application/json" \
 *   -d '{"conversationId":"conv-xxx","chatId":"123456789","content":"Hola desde CONNEX"}'
 */
