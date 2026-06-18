const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');
const { sendSuccess, sendError } = require('../utils/response');
const db = require('../db/sqlServer');
const tenantMembersService = require('../services/tenantMembersService');

// In-memory stores shared with seed.js for development fallback.
const inMemoryUsers = [];
const inMemoryTenants = [
  { id: 'default', name: 'Default Tenant', slug: 'default', isActive: true },
];
const inMemoryMemberships = [];

const JWT_SECRET = process.env.JWT_SECRET;

// JWT_SECRET is required in all environments — validated here so the module fails fast on load.
if (!JWT_SECRET) {
  throw new Error(
    'JWT_SECRET environment variable is not defined. ' +
    'Add it to your backend/.env file (see .env.example).'
  );
}

const ACCESS_TOKEN_EXPIRES = '15m';
const REFRESH_TOKEN_EXPIRES = '7d';
const REMEMBER_ME_MAX_AGE_SECONDS = 30 * 24 * 60 * 60; // 30 days
const BCRYPT_ROUNDS = 10;
const GENERIC_AUTH_ERROR = 'Credenciales inválidas';
const MIN_PASSWORD_LENGTH = 8;
const { DEFAULT_TENANT_ID } = require('../config/constants');

// In-memory refresh token store keyed by userId.
// Acceptable for MVP: tokens are lost on server restart (users must re-login).
// Replace with a persistent store (Redis / DB table) before scaling.
const refreshTokenStore = new Map();

// Cap the in-memory store to prevent unbounded memory growth in long-running processes.
const MAX_REFRESH_STORE_SIZE = 10000;

// --- Redis client — optional, initialized lazily when REDIS_URL is set. ------
// Falls back silently to DB/memory if Redis is unavailable.
let redisClient = null;
let redisIsAvailable = false;

// TTL matches the refresh token JWT expiry (7 days in seconds).
const REFRESH_TOKEN_REDIS_TTL_SECONDS = 7 * 24 * 60 * 60;

const buildRefreshTokenKey = (userId) => `rt:${userId}`;

// Exported so index.js can call it once at server startup before any login.
// If REDIS_URL is not set or Redis is unreachable, sets redisIsAvailable = false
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
    console.warn('authController: Redis available — refresh tokens will be persisted in Redis');
  } catch (err) {
    console.warn(`authController: Redis unavailable (${err.message}) — using DB/memory fallback`);
    redisClient = null;
    redisIsAvailable = false;
  }
};

// --- Cookie helpers ----------------------------------------------------------

// Production uses Strict. Dev uses Lax so localhost:5173 → localhost:4000
// cross-port requests can still send cookies without browser SameSite blocks.
const COOKIE_OPTIONS_BASE = {
  httpOnly: true,
  sameSite: process.env.NODE_ENV === 'production' ? 'Strict' : 'Lax',
  path: '/',
};

const setAuthCookies = (reply, accessToken, refreshToken, rememberMe = false) => {
  const secure = process.env.NODE_ENV === 'production';
  reply.setCookie('connex_access', accessToken, { ...COOKIE_OPTIONS_BASE, secure });
  const refreshOpts = { ...COOKIE_OPTIONS_BASE, secure };
  if (rememberMe) refreshOpts.maxAge = REMEMBER_ME_MAX_AGE_SECONDS;
  reply.setCookie('connex_refresh', refreshToken, refreshOpts);
};

const clearAuthCookies = (reply) => {
  reply.setCookie('connex_access', '', { ...COOKIE_OPTIONS_BASE, maxAge: 0 });
  reply.setCookie('connex_refresh', '', { ...COOKIE_OPTIONS_BASE, maxAge: 0 });
};

// --- Token helpers -----------------------------------------------------------

// MT-02: JWT now includes tenantId and tenantRole from the active membership.
const signAccessToken = (user, membership) =>
  jwt.sign(
    {
      sub: user.id,
      email: user.email,
      role: user.role,
      tenantId: membership?.tenantId || null,
      tenantRole: membership?.role || null,
    },
    JWT_SECRET,
    { expiresIn: ACCESS_TOKEN_EXPIRES }
  );

const signRefreshToken = (user) =>
  jwt.sign({ sub: user.id }, JWT_SECRET, { expiresIn: REFRESH_TOKEN_EXPIRES });

// MT-02: buildPublicUser now includes tenant context so the frontend can read
// tenantId from authService.getUser() without decoding the HttpOnly JWT cookie.
// tenantName is included so UI components (e.g. TenantSwitcher) can display
// the human-readable name instead of the raw UUID.
const buildPublicUser = (user, membership) => ({
  id: user.id,
  email: user.email,
  name: user.name,
  role: user.role,
  tenantId: membership?.tenantId || null,
  tenantName: membership?.tenantName || null,
  tenantRole: membership?.role || null,
});

// --- SQL Server helpers -------------------------------------------------------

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
    .input('id', db.mssql.NVarChar(50), user.id)
    .input('username', db.mssql.NVarChar(100), user.name)
    .input('email', db.mssql.NVarChar(100), user.email)
    .input('passwordHash', db.mssql.NVarChar(200), user.password)
    .input('role', db.mssql.NVarChar(20), user.role)
    .query(`
      INSERT INTO dbo.users (id, username, email, passwordHash, role, createdAt)
      VALUES (@id, @username, @email, @passwordHash, @role, SYSUTCDATETIME())
    `);
};

const updatePasswordInDb = async (pool, userId, passwordHash) => {
  await pool.request()
    .input('id', db.mssql.NVarChar(50), userId)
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
    .input('id', db.mssql.NVarChar(50), userId)
    .input('token', db.mssql.NVarChar(500), tokenHash)
    .query('UPDATE dbo.users SET refreshToken = @token WHERE id = @id');
};

const clearRefreshTokenInDb = async (pool, userId) => {
  await pool.request()
    .input('id', db.mssql.NVarChar(50), userId)
    .input('token', db.mssql.NVarChar(500), null)
    .query('UPDATE dbo.users SET refreshToken = @token WHERE id = @id');
};

const loadRefreshTokenFromDb = async (pool, userId) => {
  const result = await pool.request()
    .input('id', db.mssql.NVarChar(50), userId)
    .query('SELECT refreshToken FROM dbo.users WHERE id = @id');
  return result.recordset[0]?.refreshToken || null;
};

// Evicts the oldest entry from the store when the size cap is reached.
const evictOldestRefreshToken = () => {
  if (refreshTokenStore.size >= MAX_REFRESH_STORE_SIZE) {
    const oldestKey = refreshTokenStore.keys().next().value;
    refreshTokenStore.delete(oldestKey);
  }
};

// --- Helper: persist refresh token with Redis-first, DB, memory fallback -----
// Storage hierarchy:
//   1. Redis (if REDIS_URL configured) — key rt:{userId}, TTL 7 days
//   2. SQL Server (if db.isConfigured) — column users.refreshToken (hashed)
//   3. Map in memory — last resort for dev without infrastructure
//
// All three layers store the SHA-256 hash of the token, never the raw value.

const persistRefreshToken = async (userId, token) => {
  if (redisIsAvailable && redisClient) {
    try {
      const tokenHash = hashRefreshToken(token);
      await redisClient.set(buildRefreshTokenKey(userId), tokenHash, 'EX', REFRESH_TOKEN_REDIS_TTL_SECONDS);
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
  // Memory fallback stores the raw token; comparison in resolveStoredRefreshToken
  // uses direct equality (no hashing) for this source.
  refreshTokenStore.set(userId, token);
};

// Returns { value, source } so the caller applies the correct comparison strategy.
// source='redis'  → value is a SHA-256 hash; caller must hash the incoming token.
// source='db'     → value is a SHA-256 hash; caller must hash the incoming token.
// source='memory' → value is the raw token; caller compares directly (no hashing).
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

// --- Tenant helpers ----------------------------------------------------------

// Generates a URL-safe slug from a tenant name.
// Applied in register() to derive the tenant slug automatically.
const generateTenantSlug = (name) =>
  name.toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 100);

// Inserts a new tenant row; retries with a numeric suffix if the slug collides.
const insertTenantInDb = async (pool, tenant) => {
  const MAX_SLUG_ATTEMPTS = 10;
  let slug = tenant.slug;
  for (let attempt = 0; attempt < MAX_SLUG_ATTEMPTS; attempt++) {
    const candidateSlug = attempt === 0 ? slug : `${slug}-${attempt + 1}`;
    try {
      await pool.request()
        .input('id',   db.mssql.NVarChar(50),  tenant.id)
        .input('name', db.mssql.NVarChar(200), tenant.name)
        .input('slug', db.mssql.NVarChar(100), candidateSlug)
        .query(`
          INSERT INTO dbo.tenants (id, name, slug)
          VALUES (@id, @name, @slug)
        `);
      return candidateSlug;
    } catch (err) {
      if (err.message && err.message.includes('UNIQUE') && attempt < MAX_SLUG_ATTEMPTS - 1) {
        continue; // Slug collision — retry with suffix
      }
      throw err;
    }
  }
};

// Looks up the first active membership for a user across all tenants.
// JOINs dbo.tenants to include tenantName so UI components can show the
// human-readable name (e.g. "Empresa ABC") instead of the raw UUID.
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

// --- Helper: issue tokens + set cookies for a resolved user object -----------

const issueSessionForUser = async (reply, user, membership, rememberMe = false) => {
  const accessToken = signAccessToken(user, membership);
  const refreshToken = signRefreshToken(user);
  await persistRefreshToken(user.id, refreshToken);
  setAuthCookies(reply, accessToken, refreshToken, rememberMe);
  return { user: buildPublicUser(user, membership) };
};

// --- In-memory membership fallback helpers -----------------------------------

// Enriches a raw membership object with the tenant name from inMemoryTenants.
// This mirrors the INNER JOIN done in resolveFirstMembership for SQL paths.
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

// --- Controllers -------------------------------------------------------------

exports.register = async (request, reply) => {
  try {
    const { email, password, name } = request.body || {};
    if (!email || !password) return sendError(reply, 'email y password requeridos', 400);

    if (db.isConfigured) {
      try {
        const pool = await db.connect();
        const existing = await findUserByEmailInDb(pool, email);
        if (existing) return sendError(reply, 'Usuario ya existe', 409);

        const hashed = await bcrypt.hash(password, BCRYPT_ROUNDS);
        const newUser = { id: uuidv4(), email, name: name || email, password: hashed, role: 'user' };
        await insertUserInDb(pool, newUser);

        // MT-02: create a dedicated tenant and owner membership for each new user.
        // Wrapped in try/catch with compensating DELETE to prevent an orphaned user row
        // (a user with no tenant can never log in and cannot be recovered without manual DB surgery).
        const tenantName = name || email;
        const tenantId = uuidv4();
        const slug = generateTenantSlug(tenantName);
        let membership;
        try {
          await insertTenantInDb(pool, { id: tenantId, name: tenantName, slug });
          membership = await tenantMembersService.addMember(tenantId, newUser.id, 'owner');
        } catch (tenantErr) {
          try {
            await pool.request()
              .input('id', db.mssql.NVarChar(50), newUser.id)
              .query('DELETE FROM dbo.users WHERE id = @id');
          } catch (_cleanupErr) { /* best-effort — log omitted to avoid leaking user id */ }
          throw tenantErr;
        }

        const payload = await issueSessionForUser(reply, newUser, membership);
        return sendSuccess(reply, payload, 201);
      } catch (err) {
        console.warn('DB register failed, falling back to memory:', err.message || err);
      }
    }

    const exists = inMemoryUsers.find(u => u.email === email);
    if (exists) return sendError(reply, 'Usuario ya existe', 409);

    const hashed = await bcrypt.hash(password, BCRYPT_ROUNDS);
    const newUser = { id: uuidv4(), email, name: name || email, password: hashed, role: 'user' };
    inMemoryUsers.push(newUser);

    // In-memory fallback: all users belong to the 'default' tenant so that
    // MULTI_TENANT_STRICT=false (non-strict mode) accepts their JWT without a DB lookup.
    // When MSSQL is available, each register creates a real tenant with a UUID.
    const rawMembership = {
      id: uuidv4(), tenantId: DEFAULT_TENANT_ID, userId: newUser.id, role: 'owner',
      isActive: true, joinedAt: new Date().toISOString(),
    };
    inMemoryMemberships.push(rawMembership);
    const membership = enrichMembershipWithTenantName(rawMembership);

    const payload = await issueSessionForUser(reply, newUser, membership);
    return sendSuccess(reply, payload, 201);
  } catch (err) {
    request.log.error({ err }, 'Register error');
    return sendError(reply, 'Error al registrar', 500);
  }
};

exports.login = async (request, reply) => {
  try {
    const { email, password, rememberMe = false } = request.body || {};
    if (!email || !password) return sendError(reply, 'email y password requeridos', 400);

    if (db.isConfigured) {
      try {
        const pool = await db.connect();
        const dbUser = await findUserByEmailInDb(pool, email);
        if (!dbUser) return sendError(reply, GENERIC_AUTH_ERROR, 401);

        const passwordMatches = await bcrypt.compare(password, dbUser.passwordHash);
        if (!passwordMatches) return sendError(reply, GENERIC_AUTH_ERROR, 401);

        const user = { id: dbUser.id, email: dbUser.email, name: dbUser.username, role: dbUser.role };

        // MT-02: resolve the first active membership to include tenantId in JWT.
        const membership = await resolveFirstMembership(pool, user.id);
        if (!membership) return sendError(reply, 'El usuario no pertenece a ningún tenant activo', 403);

        const payload = await issueSessionForUser(reply, user, membership, rememberMe);
        return sendSuccess(reply, payload, 200);
      } catch (err) {
        console.warn('DB login failed, falling back to memory:', err.message || err);
      }
    }

    const memUser = inMemoryUsers.find(u => u.email === email);
    if (!memUser) return sendError(reply, GENERIC_AUTH_ERROR, 401);

    const passwordMatches = await bcrypt.compare(password, memUser.password);
    if (!passwordMatches) return sendError(reply, GENERIC_AUTH_ERROR, 401);

    // In-memory fallback: use default membership if user has none registered.
    let membership = findInMemoryMembership(memUser.id);
    if (!membership) {
      const rawMembership = { id: uuidv4(), tenantId: DEFAULT_TENANT_ID, userId: memUser.id, role: 'owner', isActive: true };
      inMemoryMemberships.push(rawMembership);
      membership = enrichMembershipWithTenantName(rawMembership);
    }

    const payload = await issueSessionForUser(reply, memUser, membership, rememberMe);
    return sendSuccess(reply, payload, 200);
  } catch (err) {
    request.log.error({ err }, 'Login error');
    return sendError(reply, 'Error al autenticar', 500);
  }
};

exports.refresh = async (request, reply) => {
  try {
    const refreshToken = request.cookies?.connex_refresh;
    if (!refreshToken) return sendError(reply, 'Invalid refresh token', 401);

    let decoded;
    try {
      decoded = jwt.verify(refreshToken, JWT_SECRET);
    } catch (_err) {
      return sendError(reply, 'Invalid refresh token', 401);
    }

    const stored = await resolveStoredRefreshToken(decoded.sub);
    // redis and db sources store the SHA-256 hash — compare by hashing the incoming token.
    // memory source stores the raw token — compare directly.
    const tokenMatches = stored &&
      (stored.source === 'db' || stored.source === 'redis'
        ? stored.value === hashRefreshToken(refreshToken)
        : stored.value === refreshToken);
    if (!tokenMatches) {
      return sendError(reply, 'Invalid refresh token', 401);
    }

    // Look up the full user to include all claims in the new access token.
    let resolvedUser = null;
    let membership = null;

    if (db.isConfigured) {
      try {
        const pool = await db.connect();
        const dbUser = await findUserByIdInDb(pool, decoded.sub);
        if (dbUser) {
          resolvedUser = { id: dbUser.id, email: dbUser.email, name: dbUser.username, role: dbUser.role };
          // MT-02: Riesgo 2 — refresh must also re-resolve tenantId and tenantRole.
          // Re-use the current tenantId from the decoded refresh payload (sub only),
          // so we look up membership by the tenantId that was active in the prior access token.
          // The prior access token's tenantId is not in the refresh token — look up first active membership.
          membership = await resolveFirstMembership(pool, resolvedUser.id);
        }
      } catch (_err) {
        // DB unavailable — fall through to memory
      }
    }

    if (!resolvedUser) {
      resolvedUser = inMemoryUsers.find(u => u.id === decoded.sub) || null;
      if (resolvedUser) {
        membership = findInMemoryMembership(resolvedUser.id);
        if (!membership) {
          membership = enrichMembershipWithTenantName({
            id: uuidv4(), tenantId: DEFAULT_TENANT_ID, userId: resolvedUser.id, role: 'owner', isActive: true,
          });
        }
      }
    }

    if (!resolvedUser) return sendError(reply, 'Invalid refresh token', 401);

    // Rotate: issue a new access token with full claims; refresh token stays the same
    const accessToken = signAccessToken(resolvedUser, membership);
    const secure = process.env.NODE_ENV === 'production';
    reply.setCookie('connex_access', accessToken, { ...COOKIE_OPTIONS_BASE, secure });
    return sendSuccess(reply, {}, 200);
  } catch (err) {
    request.log.error({ err }, 'Refresh error');
    return sendError(reply, 'Error al renovar sesión', 500);
  }
};

exports.logout = async (request, reply) => {
  try {
    const refreshToken = request.cookies?.connex_refresh;
    if (refreshToken) {
      try {
        const decoded = jwt.verify(refreshToken, JWT_SECRET);
        await revokeRefreshToken(decoded.sub);
      } catch (_err) {
        // Token already invalid — still proceed with cookie cleanup
      }
    }
    clearAuthCookies(reply);
    return sendSuccess(reply, {}, 200);
  } catch (err) {
    request.log.error({ err }, 'Logout error');
    return sendError(reply, 'Error al cerrar sesión', 500);
  }
};

// Password policy rules applied to new passwords on change.
// Returns { valid: true } when all requirements are met, or { valid: false, message }
// with the first failing requirement described in Spanish.
const SPECIAL_CHARS_REGEX = /[-*?!@#$/()\\{}=.,;%_^+]/;
const DIGIT_REGEX          = /[0-9]/;
const UPPERCASE_REGEX      = /[A-Z]/;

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

exports.changePassword = async (request, reply) => {
  try {
    const { currentPassword, newPassword } = request.body || {};
    const userId = request.user?.sub;

    if (!currentPassword || !newPassword) {
      return sendError(reply, 'currentPassword y newPassword son requeridos', 400);
    }

    const policyCheck = validatePasswordPolicy(newPassword);
    if (!policyCheck.valid) {
      return sendError(reply, policyCheck.message, 400);
    }

    if (db.isConfigured) {
      try {
        const pool = await db.connect();
        const dbUser = await findUserByIdInDb(pool, userId);
        if (!dbUser) return sendError(reply, 'Usuario no encontrado', 404);

        const matches = await bcrypt.compare(currentPassword, dbUser.passwordHash);
        if (!matches) return sendError(reply, 'La contraseña actual es incorrecta', 401);

        const newHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
        await updatePasswordInDb(pool, userId, newHash);
        return sendSuccess(reply, { message: 'Contraseña actualizada correctamente' }, 200);
      } catch (err) {
        console.warn('DB changePassword failed, falling back to memory:', err.message || err);
      }
    }

    const memUser = inMemoryUsers.find(u => u.id === userId);
    if (!memUser) return sendError(reply, 'Usuario no encontrado', 404);

    const matches = await bcrypt.compare(currentPassword, memUser.password);
    if (!matches) return sendError(reply, 'La contraseña actual es incorrecta', 401);

    memUser.password = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
    return sendSuccess(reply, { message: 'Contraseña actualizada correctamente' }, 200);
  } catch (err) {
    request.log.error({ err }, 'changePassword error');
    return sendError(reply, 'Error al cambiar contraseña', 500);
  }
};

// MT-02: switch-tenant — allows a user to switch their active tenant without logout.
// The server issues new cookies with the new tenantId in the JWT payload.
exports.switchTenant = async (request, reply) => {
  try {
    const { tenantId } = request.body || {};
    if (!tenantId) return sendError(reply, 'tenantId requerido', 400);

    const userId = request.user?.sub;

    let membership = null;

    if (db.isConfigured) {
      try {
        membership = await tenantMembersService.getMemberByUserId(tenantId, userId);
      } catch (err) {
        console.warn('DB switchTenant membership lookup failed:', err.message);
      }
    }

    if (!membership) {
      membership = findInMemoryMembershipByTenant(tenantId, userId);
    }

    if (!membership || !membership.isActive) {
      return sendError(reply, 'No tienes acceso a este tenant', 403);
    }

    // Look up the full user record for signing the new tokens
    let resolvedUser = null;

    if (db.isConfigured) {
      try {
        const pool = await db.connect();
        const dbUser = await findUserByIdInDb(pool, userId);
        if (dbUser) {
          resolvedUser = { id: dbUser.id, email: dbUser.email, name: dbUser.username, role: dbUser.role };
        }
      } catch (_err) {
        // fall through to memory
      }
    }

    if (!resolvedUser) {
      resolvedUser = inMemoryUsers.find(u => u.id === userId) || null;
    }

    if (!resolvedUser) return sendError(reply, 'Usuario no encontrado', 404);

    const newAccessToken = signAccessToken(resolvedUser, membership);
    const newRefreshToken = signRefreshToken(resolvedUser);
    await persistRefreshToken(resolvedUser.id, newRefreshToken);
    setAuthCookies(reply, newAccessToken, newRefreshToken);

    // Return tenant context so the frontend can update connex_user in localStorage.
    return sendSuccess(reply, { tenantId: membership.tenantId, tenantRole: membership.role }, 200);
  } catch (err) {
    request.log.error({ err }, 'switchTenant error');
    return sendError(reply, 'Error al cambiar de tenant', 500);
  }
};

// MT-07: getTenants — returns all active tenants for the authenticated user.
// Powers the TenantSwitcher dropdown in the frontend Header.
exports.getTenants = async (request, reply) => {
  try {
    const userId = request.user?.sub;
    const memberships = await tenantMembersService.getUserMemberships(userId);
    return sendSuccess(reply, { tenants: memberships }, 200);
  } catch (err) {
    request.log.error({ err }, 'getTenants error');
    return sendError(reply, 'Error al obtener tenants', 500);
  }
};

// Exported to allow seed.js to pre-populate the in-memory store.
exports.inMemoryUsers = inMemoryUsers;
exports.inMemoryTenants = inMemoryTenants;
exports.inMemoryMemberships = inMemoryMemberships;

// Exported so index.js can initialise the Redis client once at server startup.
exports.tryInitRedis = tryInitRedis;

/*
 * curl de prueba — switch-tenant:
 * curl -X POST http://localhost:4000/api/auth/switch-tenant \
 *   -H "Content-Type: application/json" \
 *   --cookie "connex_access=TU_ACCESS_TOKEN" \
 *   -d '{"tenantId":"default"}'
 *
 * curl de prueba — refresh token:
 * curl -X POST http://localhost:4000/api/auth/refresh \
 *   --cookie "connex_refresh=TU_REFRESH_TOKEN"
 */
