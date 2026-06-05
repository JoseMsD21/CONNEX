/**
 * apiTokensService.js — CRUD for api_tokens table.
 *
 * Security invariants:
 *  - rawToken is ONLY returned once at creation. Only the bcrypt hash is stored.
 *  - tokenHash is NEVER included in listTokens responses.
 *  - All operations are scoped to a tenantId — cross-tenant access is impossible.
 *
 * Fallback: all three methods work without SQL Server (in-memory store).
 */

'use strict';

const crypto  = require('crypto');
const bcrypt  = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const db = require('../db/sqlServer');

const BCRYPT_ROUNDS     = 10;
const TOKEN_BYTE_LENGTH = 32;

// In-memory fallback store — used when SQL Server is unavailable.
// Each entry: { id, tenantId, name, permissions, tokenHash, lastUsedAt, expiresAt, createdBy, isActive, createdAt }
const inMemoryTokens = [];

// ─── Helpers ─────────────────────────────────────────────────────────────────

const generateRawToken = () =>
  crypto.randomBytes(TOKEN_BYTE_LENGTH).toString('hex');

const hashToken = (rawToken) =>
  bcrypt.hash(rawToken, BCRYPT_ROUNDS);

const buildPublicToken = (row) => ({
  id:          row.id,
  tenantId:    row.tenantId,
  name:        row.name,
  permissions: safeParseJson(row.permissions),
  lastUsedAt:  row.lastUsedAt  ? new Date(row.lastUsedAt).toISOString()  : null,
  expiresAt:   row.expiresAt   ? new Date(row.expiresAt).toISOString()   : null,
  createdBy:   row.createdBy,
  isActive:    row.isActive === true || row.isActive === 1,
  createdAt:   row.createdAt   ? new Date(row.createdAt).toISOString()   : null,
});

const safeParseJson = (value) => {
  if (!value) return [];
  if (Array.isArray(value)) return value;
  try { return JSON.parse(value); } catch { return []; }
};

// ─── createToken ─────────────────────────────────────────────────────────────

/**
 * Creates a new API token for a tenant.
 * Returns rawToken ONCE — it is never stored.
 *
 * @param {string} tenantId
 * @param {string} name        - human-readable label
 * @param {string[]} permissions
 * @param {string} createdBy   - userId of the creator
 * @param {string|null} expiresAt - ISO date string or null for no expiry
 * @returns {{ rawToken, tokenId, name, expiresAt, createdAt }}
 */
const createToken = async (tenantId, name, permissions, createdBy, expiresAt) => {
  const rawToken  = generateRawToken();
  const tokenHash = await hashToken(rawToken);
  const tokenId   = uuidv4();
  const createdAt = new Date().toISOString();
  const permJson  = JSON.stringify(permissions || []);

  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      await pool.request()
        .input('id',          db.mssql.NVarChar(50),  tokenId)
        .input('tenantId',    db.mssql.NVarChar(50),  tenantId)
        .input('name',        db.mssql.NVarChar(200), name)
        .input('tokenHash',   db.mssql.NVarChar(200), tokenHash)
        .input('permissions', db.mssql.NVarChar(db.mssql.MAX), permJson)
        .input('createdBy',   db.mssql.NVarChar(50),  createdBy)
        .input('expiresAt',   db.mssql.DateTime2, expiresAt ? new Date(expiresAt) : null)
        .query(`
          INSERT INTO dbo.api_tokens
            (id, tenantId, name, tokenHash, permissions, createdBy, expiresAt, isActive)
          VALUES
            (@id, @tenantId, @name, @tokenHash, @permissions, @createdBy, @expiresAt, 1)
        `);
      return { rawToken, tokenId, name, expiresAt: expiresAt || null, createdAt };
    } catch (err) {
      console.warn('apiTokensService.createToken DB failed, using memory fallback:', err.message);
    }
  }

  inMemoryTokens.push({
    id: tokenId, tenantId, name, tokenHash, permissions: permJson,
    createdBy, expiresAt: expiresAt || null, isActive: true, createdAt,
    lastUsedAt: null,
  });
  return { rawToken, tokenId, name, expiresAt: expiresAt || null, createdAt };
};

// ─── listTokens ──────────────────────────────────────────────────────────────

/**
 * Returns active tokens for a tenant — tokenHash is NEVER included.
 * @param {string} tenantId
 * @returns {Array}
 */
const listTokens = async (tenantId) => {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const result = await pool.request()
        .input('tenantId', db.mssql.NVarChar(50), tenantId)
        .query(`
          SELECT id, tenantId, name, permissions, lastUsedAt, expiresAt,
                 createdBy, isActive, createdAt
          FROM   dbo.api_tokens
          WHERE  tenantId = @tenantId AND isActive = 1
          ORDER  BY createdAt DESC
        `);
      return result.recordset.map(buildPublicToken);
    } catch (err) {
      console.warn('apiTokensService.listTokens DB failed, using memory fallback:', err.message);
    }
  }

  return inMemoryTokens
    .filter(t => t.tenantId === tenantId && t.isActive)
    .map(buildPublicToken);
};

// ─── revokeToken ─────────────────────────────────────────────────────────────

/**
 * Soft-revokes a token by setting isActive=0.
 * Scoped to tenantId to prevent cross-tenant revocation.
 * @param {string} tokenId
 * @param {string} tenantId
 * @returns {boolean} true if token was found and revoked
 */
const revokeToken = async (tokenId, tenantId) => {
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const result = await pool.request()
        .input('id',       db.mssql.NVarChar(50), tokenId)
        .input('tenantId', db.mssql.NVarChar(50), tenantId)
        .query(`
          UPDATE dbo.api_tokens
          SET    isActive = 0
          WHERE  id = @id AND tenantId = @tenantId
        `);
      return result.rowsAffected[0] > 0;
    } catch (err) {
      console.warn('apiTokensService.revokeToken DB failed, using memory fallback:', err.message);
    }
  }

  const token = inMemoryTokens.find(t => t.id === tokenId && t.tenantId === tenantId);
  if (!token) return false;
  token.isActive = false;
  return true;
};

// ─── findActiveTokenByHash ────────────────────────────────────────────────────

/**
 * Finds an active, non-expired token record to compare against a raw token.
 * Returns the FULL record (including tokenHash) for bcrypt.compare — used
 * exclusively by authApiToken middleware. Never called from controllers.
 *
 * To avoid timing attacks we iterate ALL active tokens for the tenant rather
 * than filtering by hash (the hash is secret).  In practice the number of
 * active tokens per tenant is small (< 20).
 *
 * @param {string} tenantId
 * @returns {Array} list of candidate token records with tokenHash
 */
const findCandidateTokens = async (tenantId) => {
  const now = new Date();

  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const result = await pool.request()
        .input('tenantId', db.mssql.NVarChar(50), tenantId)
        .query(`
          SELECT id, tenantId, name, tokenHash, permissions, createdBy,
                 lastUsedAt, expiresAt, isActive, createdAt
          FROM   dbo.api_tokens
          WHERE  tenantId = @tenantId
            AND  isActive = 1
            AND  (expiresAt IS NULL OR expiresAt > SYSUTCDATETIME())
        `);
      return result.recordset;
    } catch (err) {
      console.warn('apiTokensService.findCandidateTokens DB failed, using memory fallback:', err.message);
    }
  }

  return inMemoryTokens.filter(t =>
    t.tenantId === tenantId &&
    t.isActive &&
    (!t.expiresAt || new Date(t.expiresAt) > now)
  );
};

// ─── findAnyActiveToken (no tenantId — for authApiToken header lookup) ────────

/**
 * Returns ALL active, non-expired tokens across all tenants.
 * Used by authApiToken middleware before tenantId is known.
 * tokenHash IS included — only call from auth middleware, never from controllers.
 */
const findAllActiveCandidates = async () => {
  const now = new Date();

  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const result = await pool.request()
        .query(`
          SELECT id, tenantId, name, tokenHash, permissions, createdBy,
                 lastUsedAt, expiresAt, isActive, createdAt
          FROM   dbo.api_tokens
          WHERE  isActive = 1
            AND  (expiresAt IS NULL OR expiresAt > SYSUTCDATETIME())
        `);
      return result.recordset;
    } catch (err) {
      console.warn('apiTokensService.findAllActiveCandidates DB failed, using memory fallback:', err.message);
    }
  }

  return inMemoryTokens.filter(t =>
    t.isActive &&
    (!t.expiresAt || new Date(t.expiresAt) > now)
  );
};

// ─── updateLastUsedAt ─────────────────────────────────────────────────────────

/**
 * Updates lastUsedAt for a successfully authenticated token.
 * Best-effort: failure does not break the request.
 * @param {string} tokenId
 */
const updateLastUsedAt = async (tokenId) => {
  const now = new Date().toISOString();

  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      await pool.request()
        .input('id',  db.mssql.NVarChar(50), tokenId)
        .input('now', db.mssql.DateTime2, new Date(now))
        .query(`UPDATE dbo.api_tokens SET lastUsedAt = @now WHERE id = @id`);
      return;
    } catch (err) {
      console.warn('apiTokensService.updateLastUsedAt DB failed:', err.message);
    }
  }

  const token = inMemoryTokens.find(t => t.id === tokenId);
  if (token) token.lastUsedAt = now;
};

module.exports = {
  createToken,
  listTokens,
  revokeToken,
  findCandidateTokens,
  findAllActiveCandidates,
  updateLastUsedAt,
  inMemoryTokens,
};
