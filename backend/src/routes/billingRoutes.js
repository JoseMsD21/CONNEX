/**
 * billingRoutes.js — Routes for billing and subscription endpoints.
 *
 * All routes require auth + resolveTenant so request.tenantId is always
 * populated before the controller reads it.
 */

'use strict';

const billingController = require('../controllers/billingController');
const auth          = require('../middleware/auth');
const resolveTenant = require('../middleware/resolveTenant');

module.exports = async (fastify) => {
  fastify.get(
    '/trial-status',
    { preHandler: [auth, resolveTenant] },
    billingController.getTrialStatus,
  );
};
