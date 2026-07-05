/**
 * campaignController.js — HTTP handlers for WhatsApp bulk campaign endpoints.
 *
 * Phase 6D — Campañas masivas:
 *   GET    /api/campaigns            — list all campaigns for the tenant
 *   POST   /api/campaigns            — create a draft campaign
 *   POST   /api/campaigns/:id/send   — fire campaign send (fire-and-forget)
 *   GET    /api/campaigns/:id/stats  — campaign statistics
 *   DELETE /api/campaigns/:id        — delete a draft campaign
 */

'use strict';

const { sendSuccess, sendError } = require('../utils/response');
const campaignService = require('../services/campaignService');

/**
 * GET /api/campaigns
 * Returns all campaigns for the authenticated tenant ordered by createdAt desc.
 *
 * curl -X GET http://localhost:4000/api/campaigns \
 *   --cookie "connex_access=TOKEN"
 */
exports.listCampaigns = async (request, reply) => {
  try {
    const tenantId  = request.tenantId;
    const campaigns = await campaignService.listCampaigns(tenantId);
    return sendSuccess(reply, { campaigns }, 200);
  } catch (error) {
    return sendError(reply, error.message, 500);
  }
};

/**
 * POST /api/campaigns
 * Creates a draft campaign for the authenticated tenant.
 *
 * Body: { name, message, channel?, scheduledAt? }
 *
 * curl -X POST http://localhost:4000/api/campaigns \
 *   --cookie "connex_access=TOKEN" \
 *   -H "Content-Type: application/json" \
 *   -d '{"name":"Promo Julio","message":"Hola, tenemos una oferta para ti!"}'
 */
exports.createCampaign = async (request, reply) => {
  try {
    const { name, message, channel, scheduledAt } = request.body || {};
    if (!name)    return sendError(reply, 'name es requerido', 400);
    if (!message) return sendError(reply, 'message es requerido', 400);

    const tenantId = request.tenantId;
    const campaign = await campaignService.createCampaign(tenantId, {
      name, message, channel, scheduledAt,
    });
    return sendSuccess(reply, campaign, 201);
  } catch (error) {
    // SEC-NEW-03: message-length violations are a client input error (400), not a
    // server fault — the service throws before persisting anything, so no
    // campaign/recipient row is ever created for a non-compliant message.
    const statusCode = error.message.includes('excede el límite') ? 400 : 500;
    return sendError(reply, error.message, statusCode);
  }
};

/**
 * POST /api/campaigns/:id/send
 * Fires the campaign send. Returns { started: true } immediately; sending happens
 * in the background via setImmediate.
 *
 * curl -X POST http://localhost:4000/api/campaigns/CAMPAIGN_ID/send \
 *   --cookie "connex_access=TOKEN"
 */
exports.sendCampaign = async (request, reply) => {
  try {
    const { id }   = request.params;
    const tenantId = request.tenantId;
    const result   = await campaignService.sendCampaign(tenantId, id, request.server);
    return sendSuccess(reply, result, 200);
  } catch (error) {
    const statusCode = error.message.includes('not found') ? 404 : 400;
    return sendError(reply, error.message, statusCode);
  }
};

/**
 * GET /api/campaigns/:id/stats
 * Returns aggregated statistics for a single campaign.
 *
 * curl -X GET http://localhost:4000/api/campaigns/CAMPAIGN_ID/stats \
 *   --cookie "connex_access=TOKEN"
 */
exports.getCampaignStats = async (request, reply) => {
  try {
    const { id }   = request.params;
    const tenantId = request.tenantId;
    const stats    = await campaignService.getCampaignStats(tenantId, id);
    if (!stats) return sendError(reply, 'Campaign not found', 404);
    return sendSuccess(reply, stats, 200);
  } catch (error) {
    return sendError(reply, error.message, 500);
  }
};

/**
 * DELETE /api/campaigns/:id
 * Deletes a campaign. Only campaigns with status='draft' can be deleted.
 *
 * curl -X DELETE http://localhost:4000/api/campaigns/CAMPAIGN_ID \
 *   --cookie "connex_access=TOKEN"
 */
exports.deleteCampaign = async (request, reply) => {
  try {
    const { id }   = request.params;
    const tenantId = request.tenantId;
    const result   = await campaignService.deleteCampaign(tenantId, id);
    return sendSuccess(reply, result, 200);
  } catch (error) {
    const statusCode = error.message.includes('not found') ? 404 : 400;
    return sendError(reply, error.message, statusCode);
  }
};

/**
 * PATCH /api/campaigns/:id/cancel
 * Requests mid-flight cancellation of an active campaign.
 * Sets cancelRequested=1 in DB; the send loop checks this flag between batches.
 *
 * curl -X PATCH http://localhost:4000/api/campaigns/CAMPAIGN_ID/cancel \
 *   --cookie "connex_access=TOKEN"
 */
exports.cancelCampaign = async (request, reply) => {
  try {
    const { id: campaignId } = request.params;
    const tenantId           = request.tenantId;
    const result             = await campaignService.cancelCampaign(tenantId, campaignId);
    return sendSuccess(reply, result, 200);
  } catch (err) {
    request.log.error({ err }, 'cancelCampaign error');
    return sendError(reply, 'Error al cancelar campaña', 500);
  }
};
