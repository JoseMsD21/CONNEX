const telegramService = require('../services/telegramService');
const chatService = require('../services/chatService');
const { sendSuccess, sendError } = require('../utils/response');

const TELEGRAM_SECRET_HEADER = 'x-telegram-bot-api-secret-token';

const emitSocketEvent = (server, room, event, data) => {
  try {
    if (server?.io) server.io.to(room).emit(event, data);
  } catch (_err) {
    // Socket.IO failure is non-critical — message is already stored
  }
};

// Telegram sends updates to this endpoint. No auth required — secured by secret token header.
exports.receiveWebhook = async (request, reply) => {
  // Always respond 200 immediately — Telegram retries if it sees 4xx/5xx
  reply.status(200).send({ status: 'ok' });

  try {
    const config = await telegramService.getFullConfig();

    // Validate secret token to reject spoofed requests
    if (config.secretToken) {
      const incomingSecret = request.headers[TELEGRAM_SECRET_HEADER];
      if (incomingSecret !== config.secretToken) {
        request.log.warn('Telegram webhook secret token mismatch — request ignored');
        return;
      }
    }

    const result = await telegramService.processIncomingWebhook(request.body || {});
    if (!result) return;

    const room = `conversation:${result.conversation.id}`;
    emitSocketEvent(request.server, room, 'message', {
      conversationId: result.conversation.id,
      message: result.message,
    });

    if (request.server?.io) {
      request.server.io.emit('newTelegramMessage', { conversation: result.conversation });
    }
  } catch (error) {
    request.log.error({ err: error }, 'telegram receiveWebhook processing error');
  }
};

exports.getConfig = async (request, reply) => {
  try {
    const config = await telegramService.fetchChannelConfig();
    sendSuccess(reply, { config }, 200);
  } catch (error) {
    request.log.error({ err: error }, 'telegram getConfig error');
    sendError(reply, 'Error al obtener configuración de Telegram', 500);
  }
};

// Saves bot token + optionally registers the webhook with Telegram
exports.saveConfig = async (request, reply) => {
  try {
    const { botToken, webhookUrl, secretToken } = request.body || {};
    if (!botToken) {
      return sendError(reply, 'botToken es requerido', 400);
    }

    // Verify bot token is valid by calling getMe
    let botInfo;
    try {
      botInfo = await telegramService.getBotInfo(botToken);
    } catch (err) {
      return sendError(reply, `Token inválido: ${err.message}`, 400);
    }

    const saved = await telegramService.persistChannelConfig({
      botToken,
      botUsername: botInfo.username || '',
      webhookUrl: webhookUrl || '',
      secretToken: secretToken || '',
    });

    // Register webhook with Telegram if a URL was provided
    if (webhookUrl) {
      try {
        await telegramService.setWebhook(botToken, webhookUrl, secretToken || '');
      } catch (err) {
        request.log.warn({ err: err.message }, 'setWebhook failed — config saved but webhook not registered');
      }
    }

    const { botToken: _omit, ...safeConfig } = saved;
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

    const config = await telegramService.getFullConfig();
    if (!config.isConnected || !config.botToken) {
      return sendError(reply, 'Canal de Telegram no configurado', 400);
    }

    await telegramService.sendTelegramMessage(chatId, content, config.botToken);
    const savedMessage = await chatService.addMessage(conversationId, { senderId: 'agent', content });
    emitSocketEvent(request.server, `conversation:${conversationId}`, 'message', {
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
 *   -d '{"botToken":"123456:ABC...","webhookUrl":"https://TU_NGROK/api/telegram/webhook","secretToken":"mi_secreto"}'
 *
 * curl de prueba — enviar reply:
 * curl -X POST http://localhost:4000/api/telegram/send \
 *   -H "Authorization: Bearer TU_JWT" \
 *   -H "Content-Type: application/json" \
 *   -d '{"conversationId":"conv-xxx","chatId":"123456789","content":"Hola desde CONNEX"}'
 */
