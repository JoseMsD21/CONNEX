'use strict';

const crypto = require('crypto');
const facebookService = require('../services/facebookService');
const chatService = require('../services/chatService');
const assignmentService = require('../services/assignmentService');
const { sendSuccess, sendError } = require('../utils/response');
const { emitToRoom, emitBroadcast } = require('../utils/webhookHelper');
const { runPipeline } = require('../utils/aiPipeline');
const { isWithinBusinessHours } = require('../utils/businessHoursHelper');
const messageQueue = require('../queues/messageQueue');
const { DEFAULT_TENANT_ID } = require('../config/constants');

const FACEBOOK_SIGNATURE_HEADER = 'x-hub-signature-256';

/**
 * Sends an after-hours auto-reply via Facebook Messenger and persists it as a bot message.
 * Returns true if the reply was sent — callers should skip the AI pipeline in that case.
 */
const handleAfterHoursReply = async (result, tenantId, server) => {
  try {
    const config = await assignmentService.getAssignmentConfig(tenantId);
    if (!config?.afterHoursMessage) return false;
    if (isWithinBusinessHours(config.businessHours, config.timezone)) return false;

    await facebookService.sendFacebookMessage(
      tenantId,
      result.conversation.participantId,
      config.afterHoursMessage,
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
    console.warn('businessHours check failed (facebook), continuing normally:', err.message);
    return false;
  }
};

exports.verifyWebhook = async (request, reply) => {
  const {
    'hub.mode': mode,
    'hub.verify_token': token,
    'hub.challenge': challenge,
  } = request.query;
  // Must use getFullConfig — verifyToken is a sensitive field filtered out by fetchChannelConfig.
  // Webhook has no JWT — use DEFAULT_TENANT_ID; multi-tenant routing by pageId is deferred.
  const config = await facebookService.getFullConfig(DEFAULT_TENANT_ID);

  const isValidToken = config.verifyToken && token && (() => {
    try {
      return crypto.timingSafeEqual(Buffer.from(token), Buffer.from(config.verifyToken));
    } catch (_) {
      return false;
    }
  })();
  if (mode === 'subscribe' && isValidToken) {
    reply.status(200).send(challenge);
  } else {
    reply.status(403).send('Webhook verification failed');
  }
};

exports.receiveWebhook = async (request, reply) => {
  const signature = request.headers[FACEBOOK_SIGNATURE_HEADER];
  // Webhook has no JWT — use DEFAULT_TENANT_ID; multi-tenant routing by pageId is deferred.
  const config = await facebookService.getFullConfig(DEFAULT_TENANT_ID);

  // If appSecret is configured, enforce HMAC-SHA256 verification.
  // If appSecret is empty, skip verification and warn — allows testing without Meta App Secret.
  if (config.appSecret) {
    if (!facebookService.verifyFacebookSignature(request.rawBody, signature, config.appSecret)) {
      request.log.warn('Facebook webhook rejected — invalid or missing HMAC signature');
      return reply.status(403).send({ error: 'Invalid signature' });
    }
  } else {
    request.log.warn('Facebook appSecret not configured — skipping HMAC verification (testing mode)');
  }

  // Reply 200 immediately — Meta retries on 5xx, not on 200
  reply.status(200).send({ status: 'ok' });

  const body = request.body || {};
  const server = request.server;
  const logger = request.log;
  const webhookTenantId = config.tenantId || DEFAULT_TENANT_ID;

  const jobFn = async () => {
    try {
      const result = await facebookService.processIncomingWebhook(body, webhookTenantId);
      if (!result) return;
      const tenantId = result.conversation.tenantId || webhookTenantId;
      const room = `tenant:${tenantId}:conversation:${result.conversation.id}`;
      emitToRoom(server, room, 'message', {
        conversationId: result.conversation.id,
        message: result.message,
      });
      emitBroadcast(server, 'newFacebookMessage', { conversation: result.conversation });

      const skippedByAfterHours = await handleAfterHoursReply(result, tenantId, server);
      if (skippedByAfterHours) return;

      await runPipeline({ conversation: result.conversation, message: result.message, server, tenantId });
    } catch (err) {
      logger.error({ err }, 'facebook receiveWebhook job error');
    }
  };

  const jobData = { channel: 'facebook', payload: body };

  messageQueue.enqueue(jobFn, jobData).catch((err) => {
    logger.error({ err }, 'facebook messageQueue.enqueue error');
  });
};

exports.getConfig = async (request, reply) => {
  try {
    // AUDIT-MT-03: request.tenantId is injected by resolveTenant middleware —
    // config is now tenant-scoped instead of a single config shared by all tenants.
    const config = await facebookService.fetchChannelConfig(request.tenantId);
    sendSuccess(reply, { config }, 200);
  } catch (error) {
    request.log.error({ err: error }, 'facebook getConfig error');
    sendError(reply, 'Error al obtener configuración de Facebook Messenger', 500);
  }
};

exports.saveConfig = async (request, reply) => {
  try {
    const { pageId, pageAccessToken, appSecret, verifyToken } = request.body || {};
    if (!pageId || !pageAccessToken || !verifyToken) {
      return sendError(reply, 'pageId, pageAccessToken y verifyToken son requeridos', 400);
    }
    // AUDIT-MT-03: request.tenantId is injected by resolveTenant middleware.
    const saved = await facebookService.persistChannelConfig({
      pageId,
      pageAccessToken,
      appSecret: appSecret !== undefined ? appSecret : '',
      verifyToken,
    }, request.tenantId);
    // Strip all sensitive fields before returning to the frontend
    const {
      pageAccessToken: _omitToken,
      appSecret: _omitSecret,
      verifyToken: _omitVerify,
      ...safeConfig
    } = saved;
    sendSuccess(reply, { config: safeConfig }, 200);
  } catch (error) {
    request.log.error({ err: error }, 'facebook saveConfig error');
    sendError(reply, 'Error al guardar configuración de Facebook Messenger', 500);
  }
};

exports.sendReply = async (request, reply) => {
  try {
    const { conversationId, recipientId, text } = request.body || {};
    if (!conversationId || !recipientId || !text) {
      return sendError(reply, 'conversationId, recipientId y text son requeridos', 400);
    }
    // AUDIT-MT-03: use the caller's own tenant config, not the 'default' fallback —
    // otherwise every tenant's outbound Facebook message would be sent through
    // whichever tenant happens to own the 'default' page credentials.
    const config = await facebookService.getFullConfig(request.tenantId);
    if (!config.isConnected || !config.pageAccessToken) {
      return sendError(reply, 'Canal de Facebook Messenger no configurado', 400);
    }
    // request.tenantId is injected by resolveTenant middleware — never fall back to user.tenantId
    const replyTenantId = request.tenantId;
    await facebookService.sendFacebookMessage(replyTenantId, recipientId, text);
    const savedMessage = await chatService.addMessage(
      conversationId,
      { senderId: 'agent', content: text },
      replyTenantId
    );
    emitToRoom(
      request.server,
      `tenant:${replyTenantId}:conversation:${conversationId}`,
      'message',
      { conversationId, message: savedMessage }
    );
    sendSuccess(reply, { message: savedMessage }, 201);
  } catch (error) {
    request.log.error({ err: error }, 'facebook sendReply error');
    sendError(reply, 'Error al enviar mensaje de Facebook Messenger', 500);
  }
};

/*
 * curl de prueba — verificación de webhook (Meta llama esto al activar el webhook):
 * curl "http://localhost:4000/api/facebook/webhook?hub.mode=subscribe&hub.verify_token=TU_VERIFY_TOKEN&hub.challenge=test123"
 *
 * curl de prueba — guardar config:
 * curl -X PUT http://localhost:4000/api/facebook/config \
 *   -H "Authorization: Bearer TU_JWT" \
 *   -H "Content-Type: application/json" \
 *   -d '{"pageId":"123","pageAccessToken":"EAAx...","verifyToken":"mi_token","appSecret":"TU_APP_SECRET"}'
 *
 * curl de prueba — enviar respuesta:
 * curl -X POST http://localhost:4000/api/facebook/send \
 *   -H "Authorization: Bearer TU_JWT" \
 *   -H "Content-Type: application/json" \
 *   -d '{"conversationId":"uuid","recipientId":"USER_PSID","text":"Hola desde CONNEX"}'
 */
