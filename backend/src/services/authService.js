/**
 * authService.js — Business logic for authentication and session management.
 *
 * Extracted from authController.js (Sprint 2A refactor).
 * HTTP handlers remain in authController.js — this module holds pure business logic:
 * token signing, user DB helpers, refresh token lifecycle, tenant helpers, and
 * the in-memory fallback stores shared across the process.
 *
 * Storage hierarchy for refresh tokens:
 *   1. Redis (if REDIS_URL configured) — key rt:{userId}, TTL 7 days
 *   2. SQL Server (if db.isConfigured)  — column users.refreshToken (SHA-256 hash)
 *   3. Map in memory                    — last resort for dev without infrastructure
 */

'use strict';

const jwt    = require('jsonwebtoken');
const crypto = require('crypto');
const db     = require('../db/sqlServer');
const { DEFAULT_TENANT_ID } = require('../config/constants');

// ---------------------------------------------------------------------------
// Constants — exported ones are used by authController.js
// ---------------------------------------------------------------------------

const JWT_SECRET = process.env.JWT_SECRET;

// JWT_SECRET is required in all environments — validated here so the module
// fails fast on load (before the server binds to any port).
if (!JWT_SECRET) {
  throw new Error(
    'JWT_SECRET environment variable is not defined. ' +
    'Add it to your backend/.env file (see .env.example).'
  );
}

const ACCESS_TOKEN_EXPIRES          = '15m';
const REFRESH_TOKEN_EXPIRES         = '7d';
const REMEMBER_ME_MAX_AGE_SECONDS   = 30 * 24 * 60 * 60; // 30 days in seconds
const BCRYPT_ROUNDS                 = 10;
const GENERIC_AUTH_ERROR            = 'Credenciales inválidas';
const MIN_PASSWORD_LENGTH           = 8;
const MAX_REFRESH_STORE_SIZE        = 10000;
const REFRESH_TOKEN_REDIS_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days in seconds

// ---------------------------------------------------------------------------
// Cookie options — exported so the controller can use them for one-off cookies
// ---------------------------------------------------------------------------

const COOKIE_OPTIONS_BASE = {
  httpOnly: true,
  sameSite: process.env.NODE_ENV === 'production' ? 'Strict' : 'Lax',
  path: '/',
};

// ---------------------------------------------------------------------------
// In-memory stores — exported so seed.js and userService.js can share them
// ---------------------------------------------------------------------------

const inMemoryUsers       = [];
const inMemoryTenants     = [
  { id: 'default', name: 'Default Tenant', slug: 'default', isActive: true },
];
const inMemoryMemberships = [];

// ---------------------------------------------------------------------------
// Refresh token — in-memory store (fallback)
// ---------------------------------------------------------------------------

// Keyed by userId. Lost on server restart — users must re-login (acceptable for dev).
const refreshTokenStore = new Map();

// ---------------------------------------------------------------------------
// Redis — optional, initialised lazily when REDIS_URL is set
// ---------------------------------------------------------------------------

let redisClient      = null;
let redisIsAvailable = false;

const buildRefreshTokenKey = (userId) => `rt:${userId}`;

// ---------------------------------------------------------------------------
// Password policy helpers
// ---------------------------------------------------------------------------

const SPECIAL_CHARS_REGEX = /[-*?!@#$/()\\{}=.,;%_^+]/;
const DIGIT_REGEX         = /[0-9]/;
const UPPERCASE_REGEX     = /[A-Z]/;

// ---------------------------------------------------------------------------
// Exported functions
// ---------------------------------------------------------------------------

// Initialised once at server startup by index.js.
// If REDIS_URL is absent or Redis is unreachable, sets redisIsAvailable = false
// and the system continues with DB/memory fallback transparently.
const tryInitRedis = async () => {
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) return;
  try {
    const IORedis = require('ioredis');
    redisClient = new IORedis(redisUrl, {
      maxRetriesPerRequest: null,
      lazyConnect: true,
      retryStrategy: () => null,
    });
    await redisClient.connect();
    redisIsAvailable = true;
    if (process.env.NODE_ENV !== 'production') {
      console.info('authService: Redis available — refresh tokens will be persisted in Redis');
    }
  } catch (err) {
    console.warn(`authService: Redis unavailable (${err.message}) — using DB/memory fallback`);
    redisClient = null;
    redisIsAvailable = false;
  }
};

// MT-02: JWT includes tenantId and tenantRole from the active membership.
const signAccessToken = (user, membership) =>
  jwt.sign(
    {
      sub:        user.id,
      email:      user.email,
      role:       user.role,
      tenantId:   membership?.tenantId   || null,
      tenantRole: membership?.role       || null,
    },
    JWT_SECRET,
    { expiresIn: ACCESS_TOKEN_EXPIRES }
  );

const signRefreshToken = (user) =>
  jwt.sign({ sub: user.id }, JWT_SECRET, { expiresIn: REFRESH_TOKEN_EXPIRES });

// MT-02: includes tenant context so the frontend can update its local state
// without decoding the HttpOnly JWT cookie.
const buildPublicUser = (user, membership) => ({
  id:         user.id,
  email:      user.email,
  name:       user.name,
  role:       user.role,
  tenantId:   membership?.tenantId   || null,
  tenantName: membership?.tenantName || null,
  tenantRole: membership?.role       || null,
});

// ---------------------------------------------------------------------------
// SQL helpers
// ---------------------------------------------------------------------------

const findUserByEmailInDb = async (pool, email) => {
  const result = await pool.request()
    .input('email', db.mssql.NVarChar(100), email)
    .query('SELECT id, username, email, passwordHash, role FROM dbo.users WHERE email = @email');
  return result.recordset[0] || null;
};

const findUserByIdInDb = async (pool, userId) => {
  const result = await pool.request()
    .input('id', db.mssql.NVarChar(50), userId)
    .query('SELECT id, username, email, passwordHash, role FROM dbo.users WHERE id = @id');
  return result.recordset[0] || null;
};

const insertUserInDb = async (pool, user) => {
  await pool.request()
    .input('id',           db.mssql.NVarChar(50),  user.id)
    .input('username',     db.mssql.NVarChar(100), user.name)
    .input('email',        db.mssql.NVarChar(100), user.email)
    .input('passwordHash', db.mssql.NVarChar(200), user.password)
    .input('role',         db.mssql.NVarChar(20),  user.role)
    .query(`
      INSERT INTO dbo.users (id, username, email, passwordHash, role, createdAt)
      VALUES (@id, @username, @email, @passwordHash, @role, SYSUTCDATETIME())
    `);
};

const updatePasswordInDb = async (pool, userId, passwordHash) => {
  await pool.request()
    .input('id',           db.mssql.NVarChar(50),  userId)
    .input('passwordHash', db.mssql.NVarChar(200), passwordHash)
    .query('UPDATE dbo.users SET passwordHash = @passwordHash WHERE id = @id');
};

// Hashes a refresh token with SHA-256 before storing it.
// Mirrors the pattern used for api_tokens.tokenHash — never persist raw tokens.
const hashRefreshToken = (token) =>
  crypto.createHash('sha256').update(token).digest('hex');

const saveRefreshTokenInDb = async (pool, userId, token) => {
  const tokenHash = hashRefreshToken(token);
  await pool.request()
    .input('id',    db.mssql.NVarChar(50),  userId)
    .input('token', db.mssql.NVarChar(500), tokenHash)
    .query('UPDATE dbo.users SET refreshToken = @token WHERE id = @id');
};

const clearRefreshTokenInDb = async (pool, userId) => {
  await pool.request()
    .input('id',    db.mssql.NVarChar(50),  userId)
    .input('token', db.mssql.NVarChar(500), null)
    .query('UPDATE dbo.users SET refreshToken = @token WHERE id = @id');
};

const loadRefreshTokenFromDb = async (pool, userId) => {
  const result = await pool.request()
    .input('id', db.mssql.NVarChar(50), userId)
    .query('SELECT refreshToken FROM dbo.users WHERE id = @id');
  return result.recordset[0]?.refreshToken || null;
};

// Evicts the oldest entry when the store reaches its size cap.
const evictOldestRefreshToken = () => {
  if (refreshTokenStore.size >= MAX_REFRESH_STORE_SIZE) {
    const oldestKey = refreshTokenStore.keys().next().value;
    refreshTokenStore.delete(oldestKey);
  }
};

const persistRefreshTokenInRedis = async (userId, tokenHash) => {
  await redisClient.set(
    buildRefreshTokenKey(userId),
    tokenHash,
    'EX',
    REFRESH_TOKEN_REDIS_TTL_SECONDS
  );
};

// Storage hierarchy: Redis → DB → memory (all store SHA-256 hash except memory).
const persistRefreshToken = async (userId, token) => {
  if (redisIsAvailable && redisClient) {
    try {
      await persistRefreshTokenInRedis(userId, hashRefreshToken(token));
      return;
    } catch (err) {
      console.warn('Failed to persist refresh token in Redis, trying DB:', err.message);
    }
  }
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      await saveRefreshTokenInDb(pool, userId, token);
      return;
    } catch (err) {
      console.warn('Failed to persist refresh token in DB, using memory store:', err.message);
    }
  }
  evictOldestRefreshToken();
  // Memory fallback stores the raw token — resolveStoredRefreshToken compares directly.
  refreshTokenStore.set(userId, token);
};

// Returns { value, source } so the caller applies the correct comparison strategy:
//   source='redis'  → value is SHA-256 hash; caller must hash the incoming token.
//   source='db'     → value is SHA-256 hash; caller must hash the incoming token.
//   source='memory' → value is raw token;    caller compares directly.
const resolveStoredRefreshToken = async (userId) => {
  if (redisIsAvailable && redisClient) {
    try {
      const hash = await redisClient.get(buildRefreshTokenKey(userId));
      if (hash) return { value: hash, source: 'redis' };
    } catch (err) {
      console.warn('Failed to load refresh token from Redis, checking DB:', err.message);
    }
  }
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      const dbToken = await loadRefreshTokenFromDb(pool, userId);
      if (dbToken) return { value: dbToken, source: 'db' };
    } catch (err) {
      console.warn('Failed to load refresh token from DB, checking memory store:', err.message);
    }
  }
  const memToken = refreshTokenStore.get(userId) || null;
  return memToken ? { value: memToken, source: 'memory' } : null;
};

// Cleans up the refresh token from all three storage layers.
// Errors in individual layers are logged as warnings and do not abort the others.
const revokeRefreshToken = async (userId) => {
  if (redisIsAvailable && redisClient) {
    try {
      await redisClient.del(buildRefreshTokenKey(userId));
    } catch (err) {
      console.warn('Failed to clear refresh token from Redis:', err.message);
    }
  }
  if (db.isConfigured) {
    try {
      const pool = await db.connect();
      await clearRefreshTokenInDb(pool, userId);
    } catch (err) {
      console.warn('Failed to clear refresh token from DB:', err.message);
    }
  }
  refreshTokenStore.delete(userId);
};

// ---------------------------------------------------------------------------
// Tenant helpers
// ---------------------------------------------------------------------------

// Generates a URL-safe slug from a tenant name.
const generateTenantSlug = (name) =>
  name.toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 100);

const attemptTenantInsert = async (pool, tenant, candidateSlug) => {
  await pool.request()
    .input('id',   db.mssql.NVarChar(50),  tenant.id)
    .input('name', db.mssql.NVarChar(200), tenant.name)
    .input('slug', db.mssql.NVarChar(100), candidateSlug)
    .query(`
      INSERT INTO dbo.tenants (id, name, slug)
      VALUES (@id, @name, @slug)
    `);
};

// Inserts a new tenant row; retries with a numeric suffix if the slug collides.
const insertTenantInDb = async (pool, tenant) => {
  const MAX_SLUG_ATTEMPTS = 10;
  const baseSlug = tenant.slug;
  for (let attempt = 0; attempt < MAX_SLUG_ATTEMPTS; attempt++) {
    const candidateSlug = attempt === 0 ? baseSlug : `${baseSlug}-${attempt + 1}`;
    try {
      await attemptTenantInsert(pool, tenant, candidateSlug);
      return candidateSlug;
    } catch (err) {
      const isSlugCollision = err.message && err.message.includes('UNIQUE');
      if (isSlugCollision && attempt < MAX_SLUG_ATTEMPTS - 1) continue;
      throw err;
    }
  }
};

// Looks up the first active membership for a user, JOINing tenants for the name.
const resolveFirstMembership = async (pool, userId) => {
  const result = await pool.request()
    .input('userId', db.mssql.NVarChar(50), userId)
    .query(`
      SELECT TOP 1
        tm.id, tm.tenantId, tm.userId, tm.role, tm.isActive,
        t.name AS tenantName
      FROM dbo.tenant_members tm
      INNER JOIN dbo.tenants t ON t.id = tm.tenantId
      WHERE tm.userId = @userId AND tm.isActive = 1
      ORDER BY tm.joinedAt ASC
    `);
  return result.recordset[0] || null;
};

// ---------------------------------------------------------------------------
// Session helper
// ---------------------------------------------------------------------------

// Issues access + refresh tokens, persists the refresh token, and sets cookies.
const issueSessionForUser = async (reply, user, membership, rememberMe = false) => {
  const accessToken  = signAccessToken(user, membership);
  const refreshToken = signRefreshToken(user);
  await persistRefreshToken(user.id, refreshToken);
  setAuthCookies(reply, accessToken, refreshToken, rememberMe);
  return { user: buildPublicUser(user, membership) };
};

// ---------------------------------------------------------------------------
// Password policy
// ---------------------------------------------------------------------------

// Returns { valid: true } when all requirements are met,
// or { valid: false, message } with the first failing requirement in Spanish.
const validatePasswordPolicy = (password) => {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return { valid: false, message: `La contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres` };
  }
  if (!DIGIT_REGEX.test(password)) {
    return { valid: false, message: 'La contraseña debe incluir al menos un número' };
  }
  if (!UPPERCASE_REGEX.test(password)) {
    return { valid: false, message: 'La contraseña debe incluir al menos una letra mayúscula' };
  }
  if (!SPECIAL_CHARS_REGEX.test(password)) {
    return { valid: false, message: 'La contraseña debe incluir al menos un carácter especial (-*?!@#$/(){}=.,;%_^+)' };
  }
  return { valid: true };
};

// ---------------------------------------------------------------------------
// Cookie helpers
// ---------------------------------------------------------------------------

// Production uses Strict. Dev uses Lax so localhost:5173 → localhost:4000
// cross-port requests can still send cookies without browser SameSite blocks.
const setAuthCookies = (reply, accessToken, refreshToken, rememberMe = false) => {
  const secure = process.env.NODE_ENV === 'production';
  reply.setCookie('connex_access', accessToken, { ...COOKIE_OPTIONS_BASE, secure });
  const refreshOpts = { ...COOKIE_OPTIONS_BASE, secure };
  if (rememberMe) refreshOpts.maxAge = REMEMBER_ME_MAX_AGE_SECONDS;
  reply.setCookie('connex_refresh', refreshToken, refreshOpts);
};

const clearAuthCookies = (reply) => {
  reply.setCookie('connex_access',  '', { ...COOKIE_OPTIONS_BASE, maxAge: 0 });
  reply.setCookie('connex_refresh', '', { ...COOKIE_OPTIONS_BASE, maxAge: 0 });
};

// ---------------------------------------------------------------------------
// In-memory membership helpers
// ---------------------------------------------------------------------------

// Enriches a raw membership with the tenant name from inMemoryTenants.
// Mirrors the INNER JOIN done in resolveFirstMembership for SQL paths.
const enrichMembershipWithTenantName = (membership) => {
  if (!membership) return null;
  const tenant = inMemoryTenants.find(t => t.id === membership.tenantId);
  return { ...membership, tenantName: tenant?.name || null };
};

const findInMemoryMembership = (userId) => {
  const membership = inMemoryMemberships.find(m => m.userId === userId && m.isActive) || null;
  return enrichMembershipWithTenantName(membership);
};

const findInMemoryMembershipByTenant = (tenantId, userId) => {
  const membership = inMemoryMemberships.find(m =>
    m.tenantId === tenantId && m.userId === userId && m.isActive
  ) || null;
  return enrichMembershipWithTenantName(membership);
};

// ---------------------------------------------------------------------------
// Exports
// ---------------------------------------------------------------------------

// Functions
exports.tryInitRedis                = tryInitRedis;
exports.signAccessToken             = signAccessToken;
exports.signRefreshToken            = signRefreshToken;
exports.buildPublicUser             = buildPublicUser;
exports.findUserByEmailInDb         = findUserByEmailInDb;
exports.findUserByIdInDb            = findUserByIdInDb;
exports.insertUserInDb              = insertUserInDb;
exports.updatePasswordInDb          = updatePasswordInDb;
exports.hashRefreshToken            = hashRefreshToken;
exports.saveRefreshTokenInDb        = saveRefreshTokenInDb;
exports.clearRefreshTokenInDb       = clearRefreshTokenInDb;
exports.loadRefreshTokenFromDb      = loadRefreshTokenFromDb;
exports.evictOldestRefreshToken     = evictOldestRefreshToken;
exports.persistRefreshToken         = persistRefreshToken;
exports.resolveStoredRefreshToken   = resolveStoredRefreshToken;
exports.revokeRefreshToken          = revokeRefreshToken;
exports.generateTenantSlug          = generateTenantSlug;
exports.insertTenantInDb            = insertTenantInDb;
exports.resolveFirstMembership      = resolveFirstMembership;
exports.issueSessionForUser         = issueSessionForUser;
exports.validatePasswordPolicy      = validatePasswordPolicy;
exports.setAuthCookies              = setAuthCookies;
exports.clearAuthCookies            = clearAuthCookies;
exports.enrichMembershipWithTenantName = enrichMembershipWithTenantName;
exports.findInMemoryMembership      = findInMemoryMembership;
exports.findInMemoryMembershipByTenant = findInMemoryMembershipByTenant;

// In-memory stores — exported so seed.js, userService.js, and authController.js
// all operate on the same array references.
exports.inMemoryUsers       = inMemoryUsers;
exports.inMemoryMemberships = inMemoryMemberships;

// Constants — exported for use in authController.js handlers
exports.BCRYPT_ROUNDS      = BCRYPT_ROUNDS;
exports.GENERIC_AUTH_ERROR = GENERIC_AUTH_ERROR;
exports.COOKIE_OPTIONS_BASE = COOKIE_OPTIONS_BASE;
