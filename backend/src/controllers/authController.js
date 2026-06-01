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

const TOKEN_EXPIRES = '7d';
const BCRYPT_ROUNDS = 10;
const GENERIC_AUTH_ERROR = 'Credenciales inválidas';
const MIN_PASSWORD_LENGTH = 6;

// --- Helpers ----------------------------------------------------------

const signToken = (user) =>
  jwt.sign(
    { sub: user.id, email: user.email, role: user.role },
    JWT_SECRET,
    { expiresIn: TOKEN_EXPIRES }
  );

const buildPublicUser = (user) => ({
  id: user.id,
  email: user.email,
  name: user.name,
  role: user.role,
});

// --- SQL Server helpers -----------------------------------------------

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

// --- Controllers ------------------------------------------------------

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
        const token = signToken(newUser);
        return sendSuccess(reply, { token, user: buildPublicUser(newUser) }, 201);
      } catch (err) {
        console.warn('DB register failed, falling back to memory:', err.message || err);
      }
    }

    const exists = inMemoryUsers.find(u => u.email === email);
    if (exists) return sendError(reply, 'Usuario ya existe', 409);

    const hashed = await bcrypt.hash(password, BCRYPT_ROUNDS);
    const newUser = { id: uuidv4(), email, name: name || email, password: hashed, role: 'user' };
    inMemoryUsers.push(newUser);
    const token = signToken(newUser);
    return sendSuccess(reply, { token, user: buildPublicUser(newUser) }, 201);
  } catch (err) {
    console.error('Register error:', err);
    return sendError(reply, 'Error al registrar', 500);
  }
};

exports.login = async (request, reply) => {
  try {
    const { email, password } = request.body || {};
    if (!email || !password) return sendError(reply, 'email y password requeridos', 400);

    if (db.isConfigured) {
      try {
        const pool = await db.connect();
        const dbUser = await findUserByEmailInDb(pool, email);
        if (!dbUser) return sendError(reply, GENERIC_AUTH_ERROR, 401);

        const passwordMatches = await bcrypt.compare(password, dbUser.passwordHash);
        if (!passwordMatches) return sendError(reply, GENERIC_AUTH_ERROR, 401);

        const user = { id: dbUser.id, email: dbUser.email, name: dbUser.username, role: dbUser.role };
        const token = signToken(user);
        return sendSuccess(reply, { token, user: buildPublicUser(user) }, 200);
      } catch (err) {
        console.warn('DB login failed, falling back to memory:', err.message || err);
      }
    }

    const memUser = inMemoryUsers.find(u => u.email === email);
    if (!memUser) return sendError(reply, GENERIC_AUTH_ERROR, 401);

    const passwordMatches = await bcrypt.compare(password, memUser.password);
    if (!passwordMatches) return sendError(reply, GENERIC_AUTH_ERROR, 401);

    const token = signToken(memUser);
    return sendSuccess(reply, { token, user: buildPublicUser(memUser) }, 200);
  } catch (err) {
    console.error('Login error:', err);
    return sendError(reply, 'Error al autenticar', 500);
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
 * curl de prueba — cambiar contraseña:
 * curl -X POST http://localhost:4000/api/auth/change-password \
 *   -H "Authorization: Bearer TU_JWT" \
 *   -H "Content-Type: application/json" \
 *   -d '{"currentPassword":"actual","newPassword":"nueva123"}'
 */
