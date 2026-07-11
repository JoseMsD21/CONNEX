/**
 * authController.js — HTTP handlers for authentication endpoints.
 *
 * Sprint 2A refactor: business logic and in-memory stores have been extracted
 * to authService.js. This file only contains the 7 HTTP handlers that map
 * to routes in authRoutes.js, plus private helpers that split the DB/memory
 * dual paths so no single function exceeds 30 lines.
 */

'use strict';

const jwt     = require('jsonwebtoken');
const bcrypt  = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const { sendSuccess, sendError } = require('../utils/response');
const db      = require('../db/sqlServer');
const tenantMembersService = require('../services/tenantMembersService');
const authService = require('../services/authService');
const aiService     = require('../services/aiService');
const trialService  = require('../services/trialService');
const transactionalEmail = require('../services/transactionalEmailService');
// NOTE: kept as a module reference (not destructured) so tests can monkey-patch
// pwnedPasswordChecker.isPasswordPwned, same convention as telegramService/
// whatsappService in this codebase — see channels.test.js.
const pwnedPasswordChecker = require('../utils/pwnedPasswordChecker');
// Same "module reference, not destructured" convention — tests monkey-patch
// turnstileVerifier.verifyTurnstileToken to simulate Cloudflare responses.
const turnstileVerifier = require('../utils/turnstileVerifier');
const { DEFAULT_TENANT_ID } = require('../config/constants');

// JWT_SECRET is validated in authService at load time — safe to read here.
const JWT_SECRET = process.env.JWT_SECRET;

const {
  inMemoryUsers, inMemoryMemberships, BCRYPT_ROUNDS, GENERIC_AUTH_ERROR,
  findUserByEmailInDb, findUserByIdInDb, insertUserInDb, updatePasswordInDb,
  generateTenantSlug, insertTenantInDb, resolveFirstMembership,
  issueSessionForUser, revokeRefreshToken, persistRefreshToken,
  signAccessToken, signRefreshToken, setAuthCookies, clearAuthCookies,
  resolveStoredRefreshToken, hashRefreshToken, findInMemoryMembership,
  findInMemoryMembershipByTenant, enrichMembershipWithTenantName,
  validatePasswordPolicy, COOKIE_OPTIONS_BASE,
} = authService;

// ---------------------------------------------------------------------------
// Private helpers — DB path
// ---------------------------------------------------------------------------

const registerWithDb = async (pool, body, reply) => {
  const { email, password, name } = body;
  const existing = await findUserByEmailInDb(pool, email);
  if (existing) return sendError(reply, 'Usuario ya existe', 409);

  const hashed  = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const newUser = { id: uuidv4(), email, name: name || email, password: hashed, role: 'user' };
  await insertUserInDb(pool, newUser);

  const tenantId = uuidv4();
  const slug     = generateTenantSlug(name || email);
  let membership;
  try {
    await insertTenantInDb(pool, { id: tenantId, name: name || email, slug });
    membership = await tenantMembersService.addMember(tenantId, newUser.id, 'owner');
  } catch (tenantErr) {
    try {
      await pool.request()
        .input('id', db.mssql.NVarChar(50), newUser.id)
        .query('DELETE FROM dbo.users WHERE id = @id');
    } catch (_e) { /* best-effort — omit log to avoid leaking user id */ }
    throw tenantErr;
  }
  return issueSessionForUser(reply, newUser, membership);
};

const registerInMemory = async (body, reply) => {
  const { email, password, name } = body;
  if (inMemoryUsers.find(u => u.email === email)) {
    return sendError(reply, 'Usuario ya existe', 409);
  }
  const hashed  = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const newUser = { id: uuidv4(), email, name: name || email, password: hashed, role: 'user' };
  inMemoryUsers.push(newUser);
  const rawMembership = {
    id: uuidv4(), tenantId: DEFAULT_TENANT_ID, userId: newUser.id,
    role: 'owner', isActive: true, joinedAt: new Date().toISOString(),
  };
  inMemoryMemberships.push(rawMembership);
  return issueSessionForUser(reply, newUser, enrichMembershipWithTenantName(rawMembership));
};

const loginWithDb = async (pool, body, reply, rememberMe) => {
  const dbUser = await findUserByEmailInDb(pool, body.email);
  if (!dbUser) return sendError(reply, GENERIC_AUTH_ERROR, 401);
  const ok = await bcrypt.compare(body.password, dbUser.passwordHash);
  if (!ok) return sendError(reply, GENERIC_AUTH_ERROR, 401);
  const user = { id: dbUser.id, email: dbUser.email, name: dbUser.username, role: dbUser.role };
  const membership = await resolveFirstMembership(pool, user.id);
  if (!membership) return sendError(reply, 'El usuario no pertenece a ningún tenant activo', 403);
  const payload = await issueSessionForUser(reply, user, membership, rememberMe);
  return sendSuccess(reply, payload, 200);
};

const loginInMemory = async (body, reply, rememberMe) => {
  const memUser = inMemoryUsers.find(u => u.email === body.email);
  if (!memUser) return sendError(reply, GENERIC_AUTH_ERROR, 401);
  const ok = await bcrypt.compare(body.password, memUser.password);
  if (!ok) return sendError(reply, GENERIC_AUTH_ERROR, 401);
  let membership = findInMemoryMembership(memUser.id);
  if (!membership) {
    const raw = { id: uuidv4(), tenantId: DEFAULT_TENANT_ID, userId: memUser.id, role: 'owner', isActive: true };
    inMemoryMemberships.push(raw);
    membership = enrichMembershipWithTenantName(raw);
  }
  const payload = await issueSessionForUser(reply, memUser, membership, rememberMe);
  return sendSuccess(reply, payload, 200);
};

const resolveRefreshUser = async (userId) => {
  if (db.isConfigured) {
    try {
      const pool   = await db.connect();
      const dbUser = await findUserByIdInDb(pool, userId);
      if (dbUser) {
        const user       = { id: dbUser.id, email: dbUser.email, name: dbUser.username, role: dbUser.role };
        const membership = await resolveFirstMembership(pool, user.id);
        return { user, membership };
      }
    } catch (_err) { /* fall through to memory */ }
  }
  const memUser = inMemoryUsers.find(u => u.id === userId) || null;
  if (!memUser) return null;
  let membership = findInMemoryMembership(memUser.id);
  if (!membership) {
    membership = enrichMembershipWithTenantName({
      id: uuidv4(), tenantId: DEFAULT_TENANT_ID, userId: memUser.id, role: 'owner', isActive: true,
    });
  }
  return { user: memUser, membership };
};

const changePasswordWithDb = async (pool, userId, currentPassword, newPassword, reply) => {
  const dbUser = await findUserByIdInDb(pool, userId);
  if (!dbUser) return sendError(reply, 'Usuario no encontrado', 404);
  const ok = await bcrypt.compare(currentPassword, dbUser.passwordHash);
  if (!ok) return sendError(reply, 'La contraseña actual es incorrecta', 401);
  await updatePasswordInDb(pool, userId, await bcrypt.hash(newPassword, BCRYPT_ROUNDS));
  return sendSuccess(reply, { message: 'Contraseña actualizada correctamente' }, 200);
};

const changePasswordInMemory = async (userId, currentPassword, newPassword, reply) => {
  const memUser = inMemoryUsers.find(u => u.id === userId);
  if (!memUser) return sendError(reply, 'Usuario no encontrado', 404);
  const ok = await bcrypt.compare(currentPassword, memUser.password);
  if (!ok) return sendError(reply, 'La contraseña actual es incorrecta', 401);
  memUser.password = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
  return sendSuccess(reply, { message: 'Contraseña actualizada correctamente' }, 200);
};

// Enriches a membership row from DB with the tenant name via a secondary SELECT.
// Fails silently (returns tenantName: null) so it never blocks the tenant switch.
const enrichMembershipWithTenantNameFromDb = async (membership) => {
  if (!membership) return null;
  try {
    const pool = await db.connect();
    const result = await pool.request()
      .input('id', db.mssql.NVarChar(50), membership.tenantId)
      .query('SELECT name FROM dbo.tenants WHERE id = @id');
    const tenantName = result.recordset[0]?.name || null;
    return { ...membership, tenantName };
  } catch (_err) {
    return { ...membership, tenantName: null };
  }
};

const resolveSwitchTenantMembership = async (tenantId, userId) => {
  if (db.isConfigured) {
    try {
      const m = await tenantMembersService.getMemberByUserId(tenantId, userId);
      if (m) return await enrichMembershipWithTenantNameFromDb(m);
    } catch (err) {
      console.warn('DB switchTenant membership lookup failed:', err.message);
    }
  }
  return findInMemoryMembershipByTenant(tenantId, userId);
};

const resolveSwitchTenantUser = async (userId) => {
  if (db.isConfigured) {
    try {
      const pool   = await db.connect();
      const dbUser = await findUserByIdInDb(pool, userId);
      if (dbUser) return { id: dbUser.id, email: dbUser.email, name: dbUser.username, role: dbUser.role };
    } catch (_err) { /* fall through to memory */ }
  }
  return inMemoryUsers.find(u => u.id === userId) || null;
};

// Applies the billing-plan AI config after tenant creation (BILLING-IA-04).
// Reads `plan` from the registration body; falls back to 'free' when omitted.
// Wrapped in its own try/catch so a config-write failure never blocks the
// registration response — the tenant is already created at this point.
const applyPlanAiConfig = async (payload, plan) => {
  const newTenantId = payload?.user?.tenantId;
  if (!newTenantId) return;
  const resolvedPlan = plan || 'free';
  try {
    await aiService.upsertAiConfigForPlan(newTenantId, resolvedPlan);
  } catch (err) {
    console.warn('authController.register: AI config setup failed (non-fatal):', err.message);
  }
};

// Rejects a password found in the HaveIBeenPwned Pwned Passwords database
// (k-Anonymity check). Shared by register and changePassword to avoid
// duplicating the check-and-reject block (DRY rule).
// Returns true when the response was already sent — caller must return immediately.
const rejectIfPasswordPwned = async (password, reply) => {
  const isPwned = await pwnedPasswordChecker.isPasswordPwned(password);
  if (!isPwned) return false;
  sendError(reply, 'Esta contraseña fue expuesta en una brecha de datos conocida, elige otra', 400);
  return true;
};

// Rejects a request whose Cloudflare Turnstile token is a confirmed invalid
// token (real bot/forged/expired token). Shared by register and login to
// avoid duplicating the check-and-reject block (DRY rule).
// No-op when TURNSTILE_SECRET_KEY is not configured — see turnstileVerifier.js.
// Fails open on Cloudflare service errors (same contract as rejectIfPasswordPwned):
// a timeout or outage never blocks a legitimate user.
// Returns true when the response was already sent — caller must return immediately.
const rejectIfTurnstileInvalid = async (turnstileToken, requestIp, reply) => {
  if (!turnstileVerifier.isTurnstileEnabled()) return false;
  const result = await turnstileVerifier.verifyTurnstileToken(turnstileToken, requestIp);
  if (result.ok) return false;
  sendError(reply, 'Verificación de seguridad fallida, intenta de nuevo', 400);
  return true;
};

// Initialises the 7-day trial period for a newly registered tenant.
// Wrapped in its own try/catch so a DB failure here never blocks the registration
// response — the tenant and user are already persisted at this point.
const initTenantTrial = async (payload) => {
  const newTenantId = payload?.user?.tenantId;
  if (!newTenantId) return;
  try {
    await trialService.initTrial(newTenantId);
  } catch (err) {
    console.warn('authController.register: trial init failed (non-fatal):', err.message);
  }
};

// ---------------------------------------------------------------------------
// HTTP handlers
// ---------------------------------------------------------------------------

// Fire-and-forget welcome email after successful registration.
// setImmediate ensures the HTTP response is sent before the SMTP call starts.
// The .catch(() => {}) is defence-in-depth — transactionalEmail never throws,
// but guards against future regressions in the email service.
const fireWelcomeEmail = (email, name) => {
  setImmediate(() => {
    transactionalEmail.sendWelcomeEmail({ email, name }).catch(() => {});
  });
};

exports.register = async (request, reply) => {
  try {
    const { email, password, name, plan, turnstileToken } = request.body || {};
    if (!email || !password) return sendError(reply, 'email y password requeridos', 400);
    // Fail fast against bots before spending the HIBP network round-trip below.
    if (await rejectIfTurnstileInvalid(turnstileToken, request.ip, reply)) return;
    // AUDIT-SEC-06: register() must enforce the same password policy as
    // changePassword — otherwise accounts can be created with trivially weak
    // passwords (e.g. a single character) since bcrypt.hash() accepts any input.
    const policyCheck = validatePasswordPolicy(password);
    if (!policyCheck.valid) return sendError(reply, policyCheck.message, 400);
    if (await rejectIfPasswordPwned(password, reply)) return;
    if (db.isConfigured) {
      try {
        const pool    = await db.connect();
        const payload = await registerWithDb(pool, request.body, reply);
        if (payload) {
          await applyPlanAiConfig(payload, plan);
          await initTenantTrial(payload);
          fireWelcomeEmail(email, name || email);
          return sendSuccess(reply, payload, 201);
        }
        return;
      } catch (err) {
        console.warn('DB register failed, falling back to memory:', err.message || err);
      }
    }
    const payload = await registerInMemory(request.body, reply);
    if (payload) {
      await applyPlanAiConfig(payload, plan);
      await initTenantTrial(payload);
      fireWelcomeEmail(email, name || email);
      return sendSuccess(reply, payload, 201);
    }
  } catch (err) {
    request.log.error({ err }, 'Register error');
    return sendError(reply, 'Error al registrar', 500);
  }
};

exports.login = async (request, reply) => {
  try {
    const { email, password, rememberMe = false, turnstileToken } = request.body || {};
    if (!email || !password) return sendError(reply, 'email y password requeridos', 400);
    if (await rejectIfTurnstileInvalid(turnstileToken, request.ip, reply)) return;
    if (db.isConfigured) {
      try {
        const pool = await db.connect();
        return await loginWithDb(pool, request.body, reply, rememberMe);
      } catch (err) {
        console.warn('DB login failed, falling back to memory:', err.message || err);
      }
    }
    return await loginInMemory(request.body, reply, rememberMe);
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
    const tokenMatches = stored &&
      (stored.source === 'db' || stored.source === 'redis'
        ? stored.value === hashRefreshToken(refreshToken)
        : stored.value === refreshToken);
    if (!tokenMatches) return sendError(reply, 'Invalid refresh token', 401);
    const resolved = await resolveRefreshUser(decoded.sub);
    if (!resolved) return sendError(reply, 'Invalid refresh token', 401);
    // Rotate: issue a new access token; refresh token stays the same.
    const accessToken = signAccessToken(resolved.user, resolved.membership);
    const secure      = process.env.NODE_ENV === 'production';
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

exports.changePassword = async (request, reply) => {
  try {
    const { currentPassword, newPassword } = request.body || {};
    const userId = request.user?.sub;
    if (!currentPassword || !newPassword) {
      return sendError(reply, 'currentPassword y newPassword son requeridos', 400);
    }
    const policyCheck = validatePasswordPolicy(newPassword);
    if (!policyCheck.valid) return sendError(reply, policyCheck.message, 400);
    if (await rejectIfPasswordPwned(newPassword, reply)) return;
    if (db.isConfigured) {
      try {
        const pool = await db.connect();
        return await changePasswordWithDb(pool, userId, currentPassword, newPassword, reply);
      } catch (err) {
        console.warn('DB changePassword failed, falling back to memory:', err.message || err);
      }
    }
    return await changePasswordInMemory(userId, currentPassword, newPassword, reply);
  } catch (err) {
    request.log.error({ err }, 'changePassword error');
    return sendError(reply, 'Error al cambiar contraseña', 500);
  }
};

// MT-02: allows a user to switch their active tenant without logging out.
exports.switchTenant = async (request, reply) => {
  try {
    const { tenantId } = request.body || {};
    if (!tenantId) return sendError(reply, 'tenantId requerido', 400);
    const userId   = request.user?.sub;
    const membership = await resolveSwitchTenantMembership(tenantId, userId);
    if (!membership || !membership.isActive) return sendError(reply, 'No tienes acceso a este tenant', 403);
    const resolvedUser = await resolveSwitchTenantUser(userId);
    if (!resolvedUser) return sendError(reply, 'Usuario no encontrado', 404);
    const newAccessToken  = signAccessToken(resolvedUser, membership);
    const newRefreshToken = signRefreshToken(resolvedUser);
    await persistRefreshToken(resolvedUser.id, newRefreshToken);
    setAuthCookies(reply, newAccessToken, newRefreshToken);
    return sendSuccess(reply, {
      tenantId:   membership.tenantId,
      tenantRole: membership.role,
      tenantName: membership.tenantName || null,
    }, 200);
  } catch (err) {
    request.log.error({ err }, 'switchTenant error');
    return sendError(reply, 'Error al cambiar de tenant', 500);
  }
};

// MT-07: returns all active tenants for the authenticated user.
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
