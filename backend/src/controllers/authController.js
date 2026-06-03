const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const { sendSuccess, sendError } = require('../utils/response');
const db = require('../db/sqlServer');

// In-memory store shared with seed.js for development fallback
const inMemoryUsers = [];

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
const MIN_PASSWORD_LENGTH = 6;

// In-memory refresh token store keyed by userId.
// Acceptable for MVP: tokens are lost on server restart (users must re-login).
// Replace with a persistent store (Redis / DB table) before scaling.
const refreshTokenStore = new Map();

// Cap the in-memory store to prevent unbounded memory growth in long-running processes.
// When the limit is reached, the oldest entry (insertion order) is evicted first.
// Temporary mitigation — replace with Redis-backed store before production.
const MAX_REFRESH_STORE_SIZE = 10000;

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
  // rememberMe: persistent cookie (30 days). Otherwise: session cookie (expires when browser closes).
  if (rememberMe) refreshOpts.maxAge = REMEMBER_ME_MAX_AGE_SECONDS;
  reply.setCookie('connex_refresh', refreshToken, refreshOpts);
};

const clearAuthCookies = (reply) => {
  reply.setCookie('connex_access', '', { ...COOKIE_OPTIONS_BASE, maxAge: 0 });
  reply.setCookie('connex_refresh', '', { ...COOKIE_OPTIONS_BASE, maxAge: 0 });
};

// --- Token helpers -----------------------------------------------------------

const signAccessToken = (user) =>
  jwt.sign(
    { sub: user.id, email: user.email, role: user.role },
    JWT_SECRET,
    { expiresIn: ACCESS_TOKEN_EXPIRES }
  );

const signRefreshToken = (user) =>
  jwt.sign(
    { sub: user.id },
    JWT_SECRET,
    { expiresIn: REFRESH_TOKEN_EXPIRES }
  );

const buildPublicUser = (user) => ({
  id: user.id,
  email: user.email,
  name: user.name,
  role: user.role,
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

// Evicts the oldest entry from the store when the size cap is reached.
// Maps preserve insertion order, so keys().next().value is the first inserted key.
const evictOldestRefreshToken = () => {
  if (refreshTokenStore.size >= MAX_REFRESH_STORE_SIZE) {
    const oldestKey = refreshTokenStore.keys().next().value;
    refreshTokenStore.delete(oldestKey);
  }
};

// --- Helper: issue tokens + set cookies for a resolved user object -----------

const issueSessionForUser = (reply, user, rememberMe = false) => {
  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user);
  evictOldestRefreshToken();
  refreshTokenStore.set(user.id, refreshToken);
  setAuthCookies(reply, accessToken, refreshToken, rememberMe);
  return { user: buildPublicUser(user) };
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
        const payload = issueSessionForUser(reply, newUser);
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
    const payload = issueSessionForUser(reply, newUser);
    return sendSuccess(reply, payload, 201);
  } catch (err) {
    console.error('Register error:', err);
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
        const payload = issueSessionForUser(reply, user, rememberMe);
        return sendSuccess(reply, payload, 200);
      } catch (err) {
        console.warn('DB login failed, falling back to memory:', err.message || err);
      }
    }

    const memUser = inMemoryUsers.find(u => u.email === email);
    if (!memUser) return sendError(reply, GENERIC_AUTH_ERROR, 401);

    const passwordMatches = await bcrypt.compare(password, memUser.password);
    if (!passwordMatches) return sendError(reply, GENERIC_AUTH_ERROR, 401);

    const payload = issueSessionForUser(reply, memUser, rememberMe);
    return sendSuccess(reply, payload, 200);
  } catch (err) {
    console.error('Login error:', err);
    return sendError(reply, 'Error al autenticar', 500);
  }
};

exports.refresh = async (request, reply) => {
  try {
    const refreshToken = request.cookies?.connex_refresh;
    if (!refreshToken) {
      return sendError(reply, 'Invalid refresh token', 401);
    }

    let decoded;
    try {
      decoded = jwt.verify(refreshToken, JWT_SECRET);
    } catch (_err) {
      return sendError(reply, 'Invalid refresh token', 401);
    }

    const storedToken = refreshTokenStore.get(decoded.sub);
    if (!storedToken || storedToken !== refreshToken) {
      return sendError(reply, 'Invalid refresh token', 401);
    }

    // Look up the full user to include all claims (email, role) in the new access token.
    // Without this, request.user.email and request.user.role are undefined after the first refresh.
    let resolvedUser = null;

    if (db.isConfigured) {
      try {
        const pool = await db.connect();
        const dbUser = await findUserByIdInDb(pool, decoded.sub);
        if (dbUser) {
          resolvedUser = { id: dbUser.id, email: dbUser.email, name: dbUser.username, role: dbUser.role };
        }
      } catch (_err) {
        // DB unavailable — fall through to memory
      }
    }

    if (!resolvedUser) {
      resolvedUser = inMemoryUsers.find(u => u.id === decoded.sub) || null;
    }

    if (!resolvedUser) {
      return sendError(reply, 'Invalid refresh token', 401);
    }

    // Rotate: issue a new access token with full claims; refresh token stays the same
    const accessToken = signAccessToken(resolvedUser);
    const secure = process.env.NODE_ENV === 'production';
    reply.setCookie('connex_access', accessToken, { ...COOKIE_OPTIONS_BASE, secure });
    return sendSuccess(reply, {}, 200);
  } catch (err) {
    console.error('Refresh error:', err);
    return sendError(reply, 'Error al renovar sesión', 500);
  }
};

exports.logout = async (request, reply) => {
  try {
    const refreshToken = request.cookies?.connex_refresh;
    if (refreshToken) {
      try {
        const decoded = jwt.verify(refreshToken, JWT_SECRET);
        refreshTokenStore.delete(decoded.sub);
      } catch (_err) {
        // Token already invalid — still proceed with cookie cleanup
      }
    }
    clearAuthCookies(reply);
    return sendSuccess(reply, {}, 200);
  } catch (err) {
    console.error('Logout error:', err);
    return sendError(reply, 'Error al cerrar sesión', 500);
  }
};

exports.changePassword = async (request, reply) => {
  try {
    const { currentPassword, newPassword } = request.body || {};
    const userId = request.user?.sub;

    if (!currentPassword || !newPassword) {
      return sendError(reply, 'currentPassword y newPassword son requeridos', 400);
    }
    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      return sendError(reply, `La nueva contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres`, 400);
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
    console.error('changePassword error:', err);
    return sendError(reply, 'Error al cambiar contraseña', 500);
  }
};

// Exported to allow seed.js to pre-populate the in-memory store
exports.inMemoryUsers = inMemoryUsers;

/*
 * curl de prueba — refresh token:
 * curl -X POST http://localhost:4000/api/auth/refresh \
 *   -H "Content-Type: application/json" \
 *   --cookie "connex_refresh=TU_REFRESH_TOKEN"
 *
 * curl de prueba — logout:
 * curl -X POST http://localhost:4000/api/auth/logout \
 *   --cookie "connex_refresh=TU_REFRESH_TOKEN"
 */
