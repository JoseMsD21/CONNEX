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
// Only needed here for MAX_RECIPIENTS_PER_CALL (shared with the controller's
// manual validation) — the schema below does not otherwise touch the service.
const { MAX_RECIPIENTS_PER_CALL } = require('../services/campaignService');
const auth          = require('../middleware/auth');
const resolveTenant = require('../middleware/resolveTenant');

const PREHANDLER = [auth, resolveTenant];

// Maximum field lengths — prevents oversized input from reaching the controller (SEC-NEW-01).
const MAX_CAMPAIGN_NAME_LENGTH    = 100;
const MAX_CAMPAIGN_MESSAGE_LENGTH = 10000;
const MAX_CHANNEL_LENGTH          = 30;

// SEC-NEW-02: /:id/send fires a bulk WhatsApp dispatch to the campaign's whole recipient
// list — each call has direct monetary cost (WhatsApp Business API pricing per message)
// and can affect the tenant's sender reputation if fired repeatedly. 10/min per IP is
// generous for legitimate retries after a failed send but blocks accidental/scripted spam.
const SEND_CAMPAIGN_RATE_LIMIT = { max: 10, timeWindow: '1 minute' };

// SEC-NEW-01: Schema for POST / — enforces required fields and max lengths.
const createCampaignSchema = {
  body: {
    type: 'object',
    required: ['name', 'message'],
    additionalProperties: false,
    properties: {
      name:        { type: 'string', maxLength: MAX_CAMPAIGN_NAME_LENGTH },
      message:     { type: 'string', maxLength: MAX_CAMPAIGN_MESSAGE_LENGTH },
      channel:     { type: 'string', maxLength: MAX_CHANNEL_LENGTH },
      scheduledAt: { type: 'string', maxLength: 30 },
    },
  },
};

// Schema for POST /:id/recipients — deliberately does NOT constrain contactIds'
// item type/format or minItems here: campaignController.isValidContactIdsArray()
// is the single source of truth for that validation so every invalid shape
// (missing, empty, non-UUID) returns the exact contract error message instead of
// some requests being intercepted earlier by Fastify/AJV with generic wording.
// maxItems is enforced here too as a defensive upper bound before the request
// body even reaches JS iteration.
const addRecipientsSchema = {
  body: {
    type: 'object',
    additionalProperties: false,
    properties: {
      contactIds: {
        type:     'array',
        maxItems: MAX_RECIPIENTS_PER_CALL,
      },
    },
  },
};

module.exports = async (fastify) => {

  /**
   * GET /api/campaigns
   * Lists all campaigns for the authenticated tenant, newest first.
   */
  fastify.get('/', { preHandler: PREHANDLER }, campaignController.listCampaigns);

  /**
   * POST /api/campaigns
   * Creates a draft campaign.
   * Body: { name, message, channel?, scheduledAt? }
   */
  fastify.post('/', { preHandler: PREHANDLER, schema: createCampaignSchema }, campaignController.createCampaign);

  /**
   * GET /api/campaigns/:id
   * Returns a single campaign scoped to the authenticated tenant.
   */
  fastify.get('/:id', { preHandler: PREHANDLER }, campaignController.getCampaignById);

  /**
   * POST /api/campaigns/:id/recipients
   * Adds contacts as recipients to a draft campaign. Resolves each contact's connected
   * WhatsApp phone server-side; contacts without one are skipped and reported, not failed.
   * Body: { contactIds: string[] }
   */
  fastify.post('/:id/recipients', { preHandler: PREHANDLER, schema: addRecipientsSchema }, campaignController.addRecipients);

  /**
   * POST /api/campaigns/:id/send
   * Dispatches the campaign send in the background and returns immediately.
   */
  fastify.post('/:id/send', {
    preHandler: PREHANDLER,
    config: { rateLimit: SEND_CAMPAIGN_RATE_LIMIT },
  }, campaignController.sendCampaign);

  /**
   * GET /api/campaigns/:id/stats
   * Returns aggregated send statistics for a single campaign.
   */
  fastify.get('/:id/stats', { preHandler: PREHANDLER }, campaignController.getCampaignStats);

  /**
   * DELETE /api/campaigns/:id
   * Deletes a draft campaign. Active or completed campaigns cannot be deleted.
   */
  fastify.delete('/:id', { preHandler: PREHANDLER }, campaignController.deleteCampaign);

  /**
   * PATCH /api/campaigns/:id/cancel
   * Requests mid-flight cancellation — sets cancelRequested=1 so the send loop stops between batches.
   */
  fastify.patch('/:id/cancel', { preHandler: PREHANDLER }, campaignController.cancelCampaign);
};
