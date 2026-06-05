/**
 * apiTokensController.js — HTTP handlers for /api/tokens endpoints.
 *
 * All handlers require prior execution of auth + resolveTenant middlewares,
 * which inject request.tenantId and request.tenantRole.
 *
 * Security: rawToken is returned ONLY in the POST response body.
 *           tokenHash is NEVER returned from any endpoint.
 */

'use strict';

const apiTokensService = require('../services/apiTokensService');
const { sendSuccess, sendError } = require('../utils/response');

// ─── GET /api/tokens ──────────────────────────────────────────────────────────

/**
 * Lists active tokens for the authenticated tenant.
 * tokenHash is excluded from all records.
 */
const listTokens = async (request, reply) => {
  const { tenantId } = request;

  try {
    const tokens = await apiTokensService.listTokens(tenantId);
    return sendSuccess(reply, { tokens });
  } catch (err) {
    request.log?.error({ err: err.message }, 'apiTokensController.listTokens failed');
    return sendError(reply, 'Error al listar tokens', 500);
  }
};

// ─── POST /api/tokens ─────────────────────────────────────────────────────────

/**
 * Creates a new API token.
 * Returns rawToken ONCE — it cannot be retrieved again.
 * Body: { name: string, permissions?: string[], expiresAt?: string (ISO date) }
 */
const createToken = async (request, reply) => {
  const { tenantId } = request;
  const { name, permissions, expiresAt } = request.body || {};

  if (!name || typeof name !== 'string' || name.trim().length === 0) {
    return sendError(reply, 'El campo "name" es obligatorio', 400);
  }

  const createdBy = request.user?.sub || request.user?.id || null;

  try {
    const result = await apiTokensService.createToken(
      tenantId,
      name.trim(),
      permissions || [],
      createdBy,
      expiresAt || null
    );

    return sendSuccess(reply, {
      rawToken:  result.rawToken,
      tokenId:   result.tokenId,
      name:      result.name,
      expiresAt: result.expiresAt,
      createdAt: result.createdAt,
    }, 201);
  } catch (err) {
    request.log?.error({ err: err.message }, 'apiTokensController.createToken failed');
    return sendError(reply, 'Error al crear el token', 500);
  }
};

// ─── DELETE /api/tokens/:id ───────────────────────────────────────────────────

/**
 * Revokes a token by setting isActive=0.
 * Scoped to tenantId — users cannot revoke tokens from other tenants.
 */
const revokeToken = async (request, reply) => {
  const { tenantId } = request;
  const { id } = request.params;

  if (!id) {
    return sendError(reply, 'Token ID requerido', 400);
  }

  try {
    const revoked = await apiTokensService.revokeToken(id, tenantId);
    if (!revoked) {
      return sendError(reply, 'Token no encontrado', 404);
    }
    return sendSuccess(reply, { message: 'Token revocado exitosamente' });
  } catch (err) {
    request.log?.error({ err: err.message }, 'apiTokensController.revokeToken failed');
    return sendError(reply, 'Error al revocar el token', 500);
  }
};

module.exports = { listTokens, createToken, revokeToken };
