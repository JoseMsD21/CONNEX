/**
 * campaignAntiSpamRoutes.js — Anti-spam configuration and opt-out management routes.
 *
 * Prefix registered in index.js: /api/campaigns
 * All routes require auth + resolveTenant so request.tenantId is always populated.
 */

'use strict';

const campaignAntiSpamController = require('../controllers/campaignAntiSpamController');
const auth          = require('../middleware/auth');
const resolveTenant = require('../middleware/resolveTenant');

const PREHANDLER = [auth, resolveTenant];

// SEC-NEW-01: Schema for PUT /anti-spam-config — enforces type and allowed range.
const updateAntiSpamConfigSchema = {
  body: {
    type: 'object',
    required: ['hourlyRateLimit'],
    additionalProperties: false,
    properties: {
      hourlyRateLimit: { type: 'integer', minimum: 1, maximum: 5000 },
    },
  },
};

module.exports = async (fastify) => {

  /**
   * GET /api/campaigns/anti-spam-config
   * Returns the hourlyRateLimit for the authenticated tenant.
   */
  fastify.get('/anti-spam-config', { preHandler: PREHANDLER }, campaignAntiSpamController.getAntiSpamConfig);

  /**
   * PUT /api/campaigns/anti-spam-config
   * Updates hourlyRateLimit for all active campaigns of the authenticated tenant.
   * Body: { hourlyRateLimit: number }
   */
  fastify.put(
    '/anti-spam-config',
    { preHandler: PREHANDLER, schema: updateAntiSpamConfigSchema },
    campaignAntiSpamController.updateAntiSpamConfig
  );

  /**
   * GET /api/campaigns/optouts
   * Lists all opt-out entries for the authenticated tenant.
   */
  fastify.get('/optouts', { preHandler: PREHANDLER }, campaignAntiSpamController.getOptOuts);

  /**
   * DELETE /api/campaigns/optouts/:phone
   * Removes an opt-out entry so the phone can receive campaigns again.
   * :phone must be URL-encoded when it contains special characters (e.g. + sign).
   */
  fastify.delete('/optouts/:phone', { preHandler: PREHANDLER }, campaignAntiSpamController.deleteOptOut);
};
