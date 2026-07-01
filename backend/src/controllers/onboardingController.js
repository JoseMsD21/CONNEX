/**
 * onboardingController.js
 *
 * HTTP handlers for the onboarding checklist endpoints.
 * Business logic lives in onboardingService — this layer only handles
 * HTTP concerns: input validation, response formatting, and error mapping.
 */

const onboardingService = require('../services/onboardingService');
const { sendSuccess, sendError } = require('../utils/response');

// tenantId is injected by the resolveTenant middleware — never read from request.body.
exports.getStatus = async (request, reply) => {
  try {
    const tenantId = request.tenantId;
    const status = await onboardingService.getOnboardingStatus(tenantId);
    return sendSuccess(reply, status, 200);
  } catch (error) {
    request.log.error({ err: error }, 'getOnboardingStatus error');
    return sendError(reply, 'Error al obtener estado de onboarding', 500);
  }
};
