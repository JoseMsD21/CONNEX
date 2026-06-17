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
// inMemoryUsers is the authoritative list of users when DB is unavailable.
// Imported lazily below (inside the function) to avoid a circular dependency
// at module load time — authController requires this service indirectly.
const getInMemoryUsers = () => require('../controllers/authController').inMemoryUsers;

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
  // isActive = 1 OR NULL covers rows created before the isActive migration ran,
  // where ALTER TABLE sets existing rows to NULL instead of the DEFAULT value.
  // We treat NULL as implicitly active to avoid locking out pre-migration users.
  const result = await pool.request()
    .input('id', db.mssql.NVarChar(50), userId)
    .query('SELECT id, username, email, role FROM dbo.users WHERE id = @id AND (isActive = 1 OR isActive IS NULL)');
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

  // BE-BAJO-04: Guard ensures unknown userIds return null (→ 404) in fallback mode,
  // matching the DB path that throws when the user is not found (line 89 above).
  // Without this check, updateProfile would silently create an empty profile for
  // any arbitrary userId, returning 200 with empty fields — inconsistent behaviour.
  //
  // Lookup order: inMemoryProfileOverrides first (has latest merged values), then
  // inMemoryUsers as the source of truth for identity fields (id, email, role).
  // The lazy require avoids a circular-dependency error at module load time.
  const override  = inMemoryProfileOverrides.get(userId);
  const authUsers = getInMemoryUsers();
  const seedUser  = authUsers.find(u => u.id === userId);
  if (!override && !seedUser) return null;

  const baseProfile = override || {
    id:       seedUser.id,
    username: seedUser.name || seedUser.username || '',
    email:    seedUser.email,
    role:     seedUser.role,
  };
  const merged = { ...baseProfile, ...fields };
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
