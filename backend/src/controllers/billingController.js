/**
 * billingController.js — HTTP handlers for billing-related endpoints.
 *
 * Currently exposes GET /api/billing/trial-status so the frontend can show
 * the remaining trial days in the header or a banner without hard-coding
 * business logic in the UI layer.
 */

'use strict';

const { sendSuccess, sendError } = require('../utils/response');
const trialService = require('../services/trialService');

/**
 * GET /api/billing/trial-status
 * Returns the trial period status for the authenticated user's active tenant.
 *
 * Response shape:
 *   { active: boolean, daysRemaining: number, expired: boolean, trialEndsAt: string|null }
 */
exports.getTrialStatus = async (request, reply) => {
  try {
    const tenantId = request.tenantId;
    const status   = await trialService.getTrialStatus(tenantId);
    return sendSuccess(reply, status, 200);
  } catch (error) {
    return sendError(reply, error.message, 500);
  }
};

/*
 * curl de prueba:
 * curl -X GET http://localhost:4000/api/billing/trial-status \
 *   --cookie "connex_access=TU_ACCESS_TOKEN"
 */
