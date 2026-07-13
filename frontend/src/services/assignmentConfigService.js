/**
 * assignmentConfigService.js — Frontend service for the conversation assignment
 * strategy fields (COMP-05: load_based / round_robin / shift_based /
 * customer_type / language_based).
 *
 * Shares the backend endpoint GET/PUT /tenants/:tenantId/assignment-config with
 * businessHoursService.js, but stays a separate file on purpose: each service
 * owns a distinct slice of that config (business hours vs. routing strategy)
 * so neither one has to know about the other's fields. The backend merges
 * partial updates via `allowedFields`, so each PUT only needs to send the
 * keys it actually owns — sending only assignment fields here never touches
 * businessHours/timezone/afterHoursMessage saved from the other tab.
 *
 * Components must not import apiClient directly — always go through this service.
 * Note: baseURL in api.js already includes /api — paths here must not repeat it.
 */
import apiClient from './api.js';

const DEFAULT_STRATEGY = 'load_based';

/**
 * Fetches the tenant's assignment config and extracts the routing-strategy fields.
 * Returns { assignmentStrategy, newCustomerTeamMemberIds, returningCustomerTeamMemberIds }.
 * roundRobinLastMemberId is intentionally not exposed — it's backend-managed state,
 * never edited from this form.
 */
const getAssignmentStrategyConfig = async (tenantId) => {
  const res = await apiClient.get(`/tenants/${tenantId}/assignment-config`);
  return {
    assignmentStrategy: res.assignmentStrategy ?? DEFAULT_STRATEGY,
    newCustomerTeamMemberIds: res.newCustomerTeamMemberIds ?? [],
    returningCustomerTeamMemberIds: res.returningCustomerTeamMemberIds ?? [],
  };
};

/**
 * Persists routing-strategy fields via the assignment-config PUT endpoint.
 * The backend already serializes/deserializes newCustomerTeamMemberIds and
 * returningCustomerTeamMemberIds internally (assignmentService.js), so unlike
 * businessHours these are sent as plain JS arrays — no manual JSON.stringify.
 */
const saveAssignmentStrategyConfig = async (
  tenantId,
  { assignmentStrategy, newCustomerTeamMemberIds, returningCustomerTeamMemberIds },
) => {
  const res = await apiClient.put(`/tenants/${tenantId}/assignment-config`, {
    assignmentStrategy,
    newCustomerTeamMemberIds,
    returningCustomerTeamMemberIds,
  });
  return res;
};

const assignmentConfigService = {
  getAssignmentStrategyConfig,
  saveAssignmentStrategyConfig,
};

export { DEFAULT_STRATEGY };
export default assignmentConfigService;
