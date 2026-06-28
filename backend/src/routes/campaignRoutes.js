/**
 * campaignRoutes.js — Routes for bulk WhatsApp campaign management.
 *
 * All routes require auth + resolveTenant so request.tenantId is always
 * populated before the controller reads it.
 *
 * Prefix registered in index.js: /api/campaigns
 */

'use strict';

const campaignController = require('../controllers/campaignController');
const auth          = require('../middleware/auth');
const resolveTenant = require('../middleware/resolveTenant');

const PREHANDLER = { preHandler: [auth, resolveTenant] };

module.exports = async (fastify) => {

  /**
   * GET /api/campaigns
   * Lists all campaigns for the authenticated tenant, newest first.
   */
  fastify.get('/', PREHANDLER, campaignController.listCampaigns);

  /**
   * POST /api/campaigns
   * Creates a draft campaign.
   * Body: { name, message, channel?, scheduledAt? }
   */
  fastify.post('/', PREHANDLER, campaignController.createCampaign);

  /**
   * POST /api/campaigns/:id/send
   * Dispatches the campaign send in the background and returns immediately.
   */
  fastify.post('/:id/send', PREHANDLER, campaignController.sendCampaign);

  /**
   * GET /api/campaigns/:id/stats
   * Returns aggregated send statistics for a single campaign.
   */
  fastify.get('/:id/stats', PREHANDLER, campaignController.getCampaignStats);

  /**
   * DELETE /api/campaigns/:id
   * Deletes a draft campaign. Active or completed campaigns cannot be deleted.
   */
  fastify.delete('/:id', PREHANDLER, campaignController.deleteCampaign);
};
