'use strict';

const crypto = require('crypto');
const whatsappService = require('../services/whatsappService');
const chatService = require('../services/chatService');
const assignmentService = require('../services/assignmentService');
const { sendSuccess, sendError } = require('../utils/response');
const { emitToRoom, emitBroadcast } = require('../utils/webhookHelper');
const messageQueue = require('../queues/messageQueue');
const { runPipeline } = require('../utils/aiPipeline');
const { isWithinBusinessHours } = require('../utils/businessHoursHelper');
const { omitFields } = require('../utils/channelConfigBase');
const { DEFAULT_TENANT_ID } = require('../config/constants');

const WHATSAPP_SIGNATURE_HEADER = 'x-hub-signature-256';

const computeHmacSignature = (rawBody, appSecret) =>
  `sha256=${crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex')}`;

const isValidWhatsAppSignature = (rawBody, signature, appSecret) => {
  if (!appSecret || !signature || !rawBody) return false;
  const expected = computeHmacSignature(rawBody, appSecret);
  if (expected.length !== signature.length) return false;
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
};

/**
 * Sends an after-hours auto-reply via WhatsApp and persists it as a bot message.
 * Returns true if the reply was sent and the pipeline should be skipped.
 *
 * @param {{ conversation: object, message: object }} result - processed webhook result
 * @param {string} tenantId
 * @param {object} channelConfig - full WhatsApp config including accessToken
 * @param {object} server - Fastify server instance (for Socket.IO)
 * @returns {Promise<boolean>}
 */
const handleAfterHoursReply = async (result, tenantId, channelConfig, server) => {
  try {
    const config = await assignmentService.getAssignmentConfig(tenantId);
    if (!config?.afterHoursMessage?.trim()) return false;
    if (isWithinBusinessHours(config.businessHours, config.timezone)) return false;

    await whatsappService.sendWhatsAppMessage(
      result.conversation.participantId,
      config.afterHoursMessage,
      channelConfig,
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

exports.verifyWebhook = async (request, reply) => {
  const { 'hub.mode': mode, 'hub.verify_token': token, 'hub.challenge': challenge } = request.query;
  // BUG-MEDIO-09: Use getFullConfig (not fetchChannelConfig) so verifyToken is available
  // (fetchChannelConfig strips all SENSITIVE_FIELDS including verifyToken).
  // Use timingSafeEqual instead of === to prevent timing-based token oracle attacks.
  // Webhook has no JWT — use DEFAULT_TENANT_ID; multi-tenant strict routing is deferred.
  const config = await whatsappService.getFullConfig(DEFAULT_TENANT_ID);

  const isTokenValid = config.verifyToken &&
    token &&
    (() => {
      try {
        return crypto.timingSafeEqual(Buffer.from(token), Buffer.from(config.verifyToken));
      } catch (_) {
        return false;
      }
    })();

  if (mode === 'subscribe' && isTokenValid) {
    reply.status(200).send(challenge);
  } else {
    reply.status(403).send('Webhook verification failed');
  }
};

exports.receiveWebhook = async (request, reply) => {
  const signature = request.headers[WHATSAPP_SIGNATURE_HEADER];
  // Resolve tenant from phoneNumberId in the webhook body — each tenant has its own phone.
  // Falls back to DEFAULT_TENANT_ID when phoneNumberId is absent (dev/test bodies).
  const phoneNumberId = request.body?.entry?.[0]?.changes?.[0]?.value?.metadata?.phone_number_id;
  const config = (await whatsappService.getChannelByPhoneNumberId(phoneNumberId))
    || (await whatsappService.getFullConfig(DEFAULT_TENANT_ID));

  // AUDIT-ALTO-02: appSecret is mandatory to accept an inbound webhook. Without it
  // there is no way to verify the request actually came from Meta, so anyone who
  // discovers the webhook URL could forge messages into a tenant's inbox.
  // saveConfigSchema intentionally does NOT require appSecret (so tenants can save
  // phoneNumberId/accessToken/verifyToken first, then add appSecret in a later step) —
  // the enforcement belongs here, at the point where an untrusted request is accepted.
  if (!config.appSecret) {
    request.log.warn('WhatsApp webhook rejected — appSecret not configured for this tenant');
    return reply.status(401).send({
      error: 'WhatsApp appSecret no configurado. Configura appSecret antes de recibir webhooks.',
    });
  }

  if (!isValidWhatsAppSignature(request.rawBody, signature, config.appSecret)) {
    request.log.warn('WhatsApp webhook rejected — invalid or missing HMAC signature');
    return reply.status(403).send({ error: 'Invalid signature' });
  }

  // Reply 200 immediately — Meta retries on 5xx, not on 200
  reply.status(200).send({ status: 'ok' });

  // Capture values needed inside the job before the request object is recycled
  const body = request.body || {};
  const server = request.server;
  const logger = request.log;
  // MT-03: use config.tenantId when available; MT-04 will resolve from phoneNumberId lookup.
  const webhookTenantId = config.tenantId || DEFAULT_TENANT_ID;

  // jobFn: used in in-memory mode — processes message, emits Socket.IO, then runs AI pipeline
  const jobFn = async () => {
    try {
      const result = await whatsappService.processIncomingWebhook(body, webhookTenantId);
      if (!result) return;
      const tenantId = result.conversation.tenantId || webhookTenantId;
      const room = `tenant:${tenantId}:conversation:${result.conversation.id}`;
      emitToRoom(server, room, 'message', { conversationId: result.conversation.id, message: result.message });
      emitBroadcast(server, 'newWhatsAppMessage', { conversation: result.conversation });

      const skippedByAfterHours = await handleAfterHoursReply(result, tenantId, config, server);
      if (skippedByAfterHours) return;

      await runPipeline({ conversation: result.conversation, message: result.message, server, tenantId });
    } catch (err) {
      logger.error({ err }, 'whatsapp receiveWebhook job error');
    }
  };

  // jobData: used in BullMQ mode — worker calls processIncomingWebhook directly
  const jobData = { channel: 'whatsapp', payload: body };

  messageQueue.enqueue(jobFn, jobData).catch((err) => {
    logger.error({ err }, 'whatsapp messageQueue.enqueue error');
  });
};

exports.getConfig = async (request, reply) => {
  try {
    const config = await whatsappService.fetchChannelConfig(request.tenantId);
    sendSuccess(reply, { config }, 200);
  } catch (error) {
    request.log.error({ err: error }, 'getConfig error');
    sendError(reply, 'Error al obtener configuración de WhatsApp', 500);
  }
};

exports.saveConfig = async (request, reply) => {
  try {
    const { phoneNumberId, businessAccountId, accessToken, verifyToken, appSecret } = request.body || {};
    if (!phoneNumberId || !accessToken || !verifyToken) {
      return sendError(reply, 'phoneNumberId, accessToken y verifyToken son requeridos', 400);
    }
    const saved = await whatsappService.persistChannelConfig({
      phoneNumberId,
      businessAccountId,
      accessToken,
      verifyToken,
      appSecret: appSecret !== undefined ? appSecret : '',
    }, request.tenantId);
    // SEC-AUDIT-03: verifyToken authenticates Meta's webhook verification GET
    // request — must be omitted along with accessToken/appSecret to prevent
    // webhook spoofing by any authenticated tenant client.
    const safeConfig = omitFields(saved, whatsappService.SENSITIVE_FIELDS);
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
    // AUDIT-MT-03: use the caller's own tenant config, not the 'default' fallback —
    // otherwise every tenant's outbound WhatsApp message would be sent (and billed)
    // through whichever tenant happens to own the 'default' channel credentials.
    const config = await whatsappService.getFullConfig(request.tenantId);
    if (!config.isConnected || !config.accessToken) {
      return sendError(reply, 'Canal de WhatsApp no configurado', 400);
    }
    await whatsappService.sendWhatsAppMessage(toPhone, content, config);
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
    request.log.error({ err: error }, 'sendReply error');
    sendError(reply, 'Error al enviar mensaje de WhatsApp', 500);
  }
};

/*
 * curl de prueba — verificación de webhook (Meta llama esto al activar el webhook):
 * curl "http://localhost:4000/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=TU_VERIFY_TOKEN&hub.challenge=test123"
 *
 * curl de prueba — simular mensaje entrante (requiere appSecret configurado; agrega el
 * header X-Hub-Signature-256 con el HMAC-SHA256 del body usando el appSecret del tenant,
 * o el webhook responde 401 — ver AUDIT-ALTO-02):
 * curl -X POST http://localhost:4000/api/whatsapp/webhook \
 *   -H "Content-Type: application/json" \
 *   -H "X-Hub-Signature-256: sha256=<hmac_sha256_hex_del_body>" \
 *   -d '{"object":"whatsapp_business_account","entry":[{"changes":[{"value":{"messages":[{"from":"5491100000000","type":"text","text":{"body":"Hola"}}],"contacts":[{"profile":{"name":"Test User"}}]}}]}]}'
 *
 * curl de prueba — guardar config con appSecret (reemplaza los valores):
 * curl -X PUT http://localhost:4000/api/whatsapp/config \
 *   -H "Authorization: Bearer TU_JWT" \
 *   -H "Content-Type: application/json" \
 *   -d '{"phoneNumberId":"123","businessAccountId":"456","accessToken":"EAAx...","verifyToken":"mi_token","appSecret":"TU_APP_SECRET"}'
 */
