/**
 * apiTokensService.js — CRUD for API tokens (machine-to-machine access).
 *
 * Backend schema: api_tokens { id, tenantId, name, tokenHash, lastUsedAt,
 *   expiresAt, createdBy, isActive, createdAt, permissions }
 * tokenHash is NEVER returned by the backend.
 * The raw token is returned once at creation (createToken response only).
 *
 * Note on response unwrapping:
 *   api.js interceptor returns response.data directly (not the axios response object).
 *   sendSuccess in the backend spreads the payload into the root: { success, ...payload }.
 *   So for GET /tokens → res = { success, tokens: [...], timestamp }.
 *   For POST /tokens → res = { success, rawToken, tokenId, name, expiresAt, createdAt }.
 *
 * Note: baseURL in api.js already includes /api — paths here must not repeat it.
 */

import apiClient from './api';

/**
 * Lists all active tokens for the current tenant.
 * Returns array of { id, name, lastUsedAt, expiresAt, createdAt, createdBy }.
 */
const listTokens = async () => {
  const res = await apiClient.get('/tokens');
  return res.tokens || [];
};

/**
 * Creates a new API token with the given display name.
 * Returns the full creation result including rawToken (shown once) and tokenId.
 * @param {string} name - Human-readable label for this token
 * @returns {{ rawToken: string, tokenId: string, name: string, expiresAt: string|null, createdAt: string }}
 */
const createToken = async (name) => {
  const res = await apiClient.post('/tokens', { name });
  return res;
};

/**
 * Revokes (soft-deletes) a token by its UUID.
 * @param {string} id - Token UUID
 */
const revokeToken = async (id) => {
  await apiClient.delete(`/tokens/${id}`);
};

const apiTokensService = { listTokens, createToken, revokeToken };
export default apiTokensService;
