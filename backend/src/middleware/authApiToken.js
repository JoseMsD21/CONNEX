/**
 * authApiToken.js — API token authentication middleware for CONNEX.
 *
 * Alternative to auth.js for clients that authenticate with a static API token
 * instead of a JWT cookie.  Used by external integrations and the public API.
 *
 * Flow:
 *  1. Extract raw token from "Authorization: Bearer <token>" header.
 *  2. Load all active, non-expired tokens (across tenants) from apiTokensService.
 *  3. Run bcrypt.compare against each candidate until a match is found.
 *  4. On match: update lastUsedAt, inject request.tenantId / request.tenantRole,
 *               inject request.apiRateLimit based on tenant subscriptionPlan.
 *  5. On no match: return 401.
 *
 * Security notes:
 *  - tokenHash is NEVER exposed outside this file and apiTokensService.
 *  - We iterate candidates instead of querying by hash to avoid timing oracles.
 *  - updateLastUsedAt is fire-and-forget; failure does not break the request.
 */

'use strict';

const bcrypt = require('bcryptjs');
const db = require('../db/sqlServer');
const apiTokensService = require('../services/apiTokensService');
const { sendError } = require('../utils/response');

// Rate limit values per subscription plan (requests / hour).
// 'enterprise' uses Infinity so the rate-limiter plugin applies no cap.
const RATE_LIMITS_BY_PLAN = {
  free:       100,
  starter:    1000,
  pro:        10000,
  enterprise: Infinity,
};

const DEFAULT_RATE_LIMIT = RATE_LIMITS_BY_PLAN.free;

// Maximum number of active API token candidates allowed per bcrypt iteration cycle.
// If this limit is exceeded, the middleware returns 503 to prevent bcrypt DoS:
// each candidate triggers a full bcrypt.compare, so an unbounded list could
// saturate the CPU event loop under a valid high-token-count tenant.
const MAX_TOKEN_CANDIDATES = 10;

// ─── Plan lookup ──────────────────────────────────────────────────────────────

/**
 * Fetches the subscriptionPlan for a tenant.
 * Falls back to 'free' if DB is unavailable or tenant not found.
 * @param {string} tenantId
 * @returns {Promise<string>}
 */
const fetchSubscriptionPlan = async (tenantId) => {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      // AUDIT-CRIT-04: read plan with a COALESCE fallback to the legacy
      // subscriptionPlan column. `plan` is the active column written by
      // stripeService/wompiService on payment approval, but it is NULLABLE
      // with no retroactive backfill — tenants created before that column
      // existed still only have subscriptionPlan populated.
      const result = await pool.request()
        .input('id', db.mssql.NVarChar(50), tenantId)
        .query(`
          SELECT COALESCE([plan], subscriptionPlan, 'free') AS [plan]
          FROM   dbo.tenants
          WHERE  id = @id AND isActive = 1
        `);
      if (result.recordset.length > 0) {
        return result.recordset[0].plan || 'free';
      }
    } catch (err) {
      console.warn('authApiToken: could not fetch subscriptionPlan:', err.message);
    }
  }
  return 'free';
};

// ─── Middleware ───────────────────────────────────────────────────────────────

const authApiToken = async (request, reply) => {
  const rawToken = extractBearerToken(request);

  if (!rawToken) {
    return sendError(reply, 'Token inválido o expirado', 401);
  }

  const candidates = await apiTokensService.findAllActiveCandidates();

  // Guard against DoS: each candidate requires a full bcrypt.compare round.
  // Reject early if the candidate list exceeds the safe threshold.
  if (candidates.length > MAX_TOKEN_CANDIDATES) {
    console.warn(
      `authApiToken: too many active token candidates (${candidates.length}), rejecting to prevent DoS`
    );
    return sendError(reply, 'Servicio temporalmente no disponible', 503);
  }

  const matchedToken = await findMatchingToken(rawToken, candidates);

  if (!matchedToken) {
    return sendError(reply, 'Token inválido o expirado', 401);
  }

  // Fire-and-forget — do not await to avoid adding latency to every API call.
  apiTokensService.updateLastUsedAt(matchedToken.id).catch((err) => {
    console.warn('authApiToken: updateLastUsedAt failed:', err.message);
  });

  // Inject tenant context — same shape as resolveTenant middleware.
  request.tenantId   = matchedToken.tenantId;
  request.tenantRole = resolveTokenRole(matchedToken.permissions);

  // API-04: inject rate limit tier based on tenant subscription plan.
  const plan = await fetchSubscriptionPlan(matchedToken.tenantId);
  request.apiRateLimit = RATE_LIMITS_BY_PLAN[plan] ?? DEFAULT_RATE_LIMIT;
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function extractBearerToken(request) {
  const authHeader = request.headers['authorization'] || request.headers['Authorization'];
  if (!authHeader) return null;
  const parts = authHeader.split(' ');
  if (parts.length !== 2 || parts[0] !== 'Bearer') return null;
  return parts[1];
}

/**
 * Iterates candidates and returns the first whose tokenHash matches rawToken.
 * bcrypt.compare is intentionally run serially to avoid hammering bcrypt in parallel
 * (which could cause CPU spikes with many tokens).
 * @param {string} rawToken
 * @param {Array}  candidates
 * @returns {Promise<object|null>}
 */
async function findMatchingToken(rawToken, candidates) {
  for (const candidate of candidates) {
    if (!candidate.tokenHash) continue;
    // eslint-disable-next-line no-await-in-loop
    const isMatch = await bcrypt.compare(rawToken, candidate.tokenHash);
    if (isMatch) return candidate;
  }
  return null;
}

/**
 * Derives a tenantRole from the token's permissions array.
 * Tokens with 'admin' permission get 'admin' role; others get 'agent'.
 * This allows tokens to be scoped appropriately without a full tenant membership.
 * @param {string|string[]} permissions
 * @returns {string}
 */
function resolveTokenRole(permissions) {
  const perms = Array.isArray(permissions)
    ? permissions
    : (permissions ? JSON.parse(permissions) : []);
  if (perms.includes('admin')) return 'admin';
  return 'agent';
}

module.exports = authApiToken;
module.exports.RATE_LIMITS_BY_PLAN = RATE_LIMITS_BY_PLAN;
