const whatsappService = require('../services/whatsappService');
const chatService = require('../services/chatService');
const { sendSuccess, sendError } = require('../utils/response');

const emitSocketEvent = (server, room, event, data) => {
  try {
    if (server?.io) server.io.to(room).emit(event, data);
  } catch (_err) {
    // Socket.IO failure is non-critical — message is already stored
  }
};

exports.verifyWebhook = async (request, reply) => {
  const { 'hub.mode': mode, 'hub.verify_token': token, 'hub.challenge': challenge } = request.query;
  const config = await whatsappService.fetchChannelConfig();

  if (mode === 'subscribe' && token === config.verifyToken) {
    reply.status(200).send(challenge);
  } else {
    reply.status(403).send('Webhook verification failed');
  }
};

exports.receiveWebhook = async (request, reply) => {
  // Always respond 200 immediately — Meta retries if it sees 5xx
  reply.status(200).send({ status: 'ok' });

  try {
    const result = await whatsappService.processIncomingWebhook(request.body || {});
    if (!result) return;

    const room = `conversation:${result.conversation.id}`;
    emitSocketEvent(request.server, room, 'message', {
      conversationId: result.conversation.id,
      message: result.message,
    });
    // Notify sidebar so badge counters can update
    if (request.server?.io) {
      request.server.io.emit('newWhatsAppMessage', { conversation: result.conversation });
    }
  } catch (error) {
    request.log.error({ err: error }, 'receiveWebhook processing error');
  }
};

exports.getConfig = async (request, reply) => {
  try {
    const config = await whatsappService.fetchChannelConfig();
    sendSuccess(reply, { config }, 200);
  } catch (error) {
    request.log.error({ err: error }, 'getConfig error');
    sendError(reply, 'Error al obtener configuración de WhatsApp', 500);
  }
};

exports.saveConfig = async (request, reply) => {
  try {
    const { phoneNumberId, businessAccountId, accessToken, verifyToken } = request.body || {};
    if (!phoneNumberId || !accessToken || !verifyToken) {
      return sendError(reply, 'phoneNumberId, accessToken y verifyToken son requeridos', 400);
    }
    const saved = await whatsappService.persistChannelConfig({
      phoneNumberId,
      businessAccountId,
      accessToken,
      verifyToken,
    });
    const { accessToken: _omit, ...safeConfig } = saved;
    sendSuccess(reply, { config: safeConfig }, 200);
  } catch (error) {
    request.log.error({ err: error }, 'saveConfig error');
    sendError(reply, 'Error al guardar configuración de WhatsApp', 500);
  }
};

exports.sendReply = async (request, reply) => {
  try {
    const { conversationId, toPhone, content } = request.body || {};
    if (!conversationId || !toPhone || !content) {
      return sendError(reply, 'conversationId, toPhone y content son requeridos', 400);
    }
    const config = await whatsappService.getFullConfig();
    if (!config.isConnected || !config.accessToken) {
      return sendError(reply, 'Canal de WhatsApp no configurado', 400);
    }
    await whatsappService.sendWhatsAppMessage(toPhone, content, config);
    const savedMessage = await chatService.addMessage(conversationId, { senderId: 'agent', content });
    emitSocketEvent(request.server, `conversation:${conversationId}`, 'message', {
      conversationId,
      message: savedMessage,
    });
    sendSuccess(reply, { message: savedMessage }, 201);
  } catch (error) {
    request.log.error({ err: error }, 'sendReply error');
    sendError(reply, 'Error al enviar mensaje de WhatsApp', 500);
  }
};

/*
 * curl de prueba — verificación de webhook (Meta llama esto al activar el webhook):
 * curl "http://localhost:4000/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=TU_VERIFY_TOKEN&hub.challenge=test123"
 *
 * curl de prueba — guardar config (reemplaza los valores):
 * curl -X PUT http://localhost:4000/api/whatsapp/config \
 *   -H "Authorization: Bearer TU_JWT" \
 *   -H "Content-Type: application/json" \
 *   -d '{"phoneNumberId":"123","businessAccountId":"456","accessToken":"EAAx...","verifyToken":"mi_token"}'
 */
