/**
 * userService.js — Profile management for authenticated users.
 *
 * Exposes updateProfile() which patches mutable fields on the users table.
 * Immutable fields (id, passwordHash, role, createdAt) are never touched here.
 *
 * Dual DB pattern: SQL Server when configured, in-memory array as fallback.
 * The in-memory store is module-level so it survives within a single server
 * process but resets on restart (acceptable — same behaviour as all other services).
 */

const db = require('../db/sqlServer');

// Fields the caller is allowed to update. Any other key in the payload is ignored.
const ALLOWED_FIELDS = ['username', 'email'];

// In-memory store for user profile overrides when SQL Server is unavailable.
// Keyed by userId so lookups are O(1).
const inMemoryProfileOverrides = new Map();

// ---------------------------------------------------------------------------
// SQL helpers
// ---------------------------------------------------------------------------

/**
 * Reads current username and email for a user from DB.
 * Returns null if the user does not exist.
 *
 * @param {import('mssql').ConnectionPool} pool
 * @param {string} userId
 * @returns {Promise<{id:string, username:string, email:string, role:string}|null>}
 */
const findUserByIdInDb = async (pool, userId) => {
  const result = await pool.request()
    .input('id', db.mssql.NVarChar(50), userId)
    .query('SELECT id, username, email, role FROM dbo.users WHERE id = @id AND isActive = 1');
  return result.recordset[0] || null;
};

/**
 * Updates username and/or email for a user in DB.
 * Returns the updated record.
 *
 * @param {import('mssql').ConnectionPool} pool
 * @param {string} userId
 * @param {{username?: string, email?: string}} fields
 * @returns {Promise<{id:string, username:string, email:string, role:string}>}
 */
const updateUserInDb = async (pool, userId, fields) => {
  if (fields.username !== undefined) {
    await pool.request()
      .input('id', db.mssql.NVarChar(50), userId)
      .input('username', db.mssql.NVarChar(100), fields.username)
      .query('UPDATE dbo.users SET username = @username WHERE id = @id');
  }
  if (fields.email !== undefined) {
    await pool.request()
      .input('id', db.mssql.NVarChar(50), userId)
      .input('email', db.mssql.NVarChar(100), fields.email)
      .query('UPDATE dbo.users SET email = @email WHERE id = @id');
  }
  return findUserByIdInDb(pool, userId);
};

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Updates mutable profile fields for the authenticated user.
 * Silently ignores unknown fields (whitelist enforced via ALLOWED_FIELDS).
 *
 * @param {string} userId  - User ID from request.user.sub (JWT)
 * @param {object} payload - Raw body; only ALLOWED_FIELDS keys are applied
 * @returns {Promise<{id:string, username:string, email:string, role:string}>}
 */
const updateProfile = async (userId, payload) => {
  const fields = {};
  for (const key of ALLOWED_FIELDS) {
    if (payload[key] !== undefined && typeof payload[key] === 'string') {
      fields[key] = payload[key].trim();
    }
  }

  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const updated = await updateUserInDb(pool, userId, fields);
      if (!updated) throw new Error(`User ${userId} not found in DB`);
      return buildPublicProfile(updated);
    } catch (err) {
      console.warn('DB updateProfile failed, falling back to memory:', err.message);
    }
  }

  // In-memory fallback: merge fields into the override map
  const existing = inMemoryProfileOverrides.get(userId) || { id: userId, username: '', email: '', role: 'user' };
  const merged = { ...existing, ...fields };
  inMemoryProfileOverrides.set(userId, merged);
  return buildPublicProfile(merged);
};

/**
 * Strips sensitive fields before returning the profile to the caller.
 * passwordHash is never included.
 *
 * @param {{id:string, username:string, email:string, role:string}} user
 * @returns {{id:string, username:string, email:string, role:string}}
 */
const buildPublicProfile = (user) => ({
  id: user.id,
  username: user.username,
  email: user.email,
  role: user.role,
});

module.exports = { updateProfile };
