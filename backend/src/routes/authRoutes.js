const authController = require('../controllers/authController');
const auth = require('../middleware/auth');

// 20 attempts per 15 min in dev to avoid lockouts during testing.
// Production should enforce 5 via RATE_LIMIT_AUTH_MAX env var.
const MAX_AUTH_ATTEMPTS = process.env.NODE_ENV === 'production' ? 5 : 20;
const AUTH_RATE_WINDOW_MS = 15 * 60 * 1000;

// Maximum field lengths — prevents processing of oversized inputs before they
// reach the controller or the database (SEC-NEW-01).
const MAX_EMAIL_LENGTH    = 254; // RFC 5321 limit
const MAX_PASSWORD_LENGTH = 128;
const MAX_NAME_LENGTH     = 100;
const MAX_TENANT_ID_LENGTH = 50;
// Cloudflare Turnstile response tokens are typically a few hundred to ~2000
// chars; this leaves generous headroom while still bounding the payload.
const MAX_TURNSTILE_TOKEN_LENGTH = 4096;

// SEC-NEW-01: Full input schema for /register — rejects unknown fields and
// enforces type + maxLength before the controller is ever invoked.
// The controller uses `email`, `password`, and `name`; `role`, `companyName`,
// and `plan` are optional extras accepted by the registration flow.
// BILLING-IA-04: `plan` maps to a billing tier that sets the initial AI config.
// Valid values: 'trial'|'free'|'basic'|'pro'|'business'|'enterprise'.
// Defaults to 'free' in the controller when omitted.
// `turnstileToken` is optional and only enforced when TURNSTILE_SECRET_KEY is
// configured server-side — see authController.js's rejectIfTurnstileInvalid.
// IMPORTANT: it must be listed here even though it's optional — Fastify's
// default Ajv config sets removeAdditional: true, so any property missing
// from `properties` is silently stripped from request.body before the
// controller ever sees it (additionalProperties: false alone does not reject
// the request in this codebase's config, it just drops the field).
const registerSchema = {
  body: {
    type: 'object',
    required: ['email', 'password'],
    additionalProperties: false,
    properties: {
      email:          { type: 'string', maxLength: MAX_EMAIL_LENGTH },
      password:       { type: 'string', maxLength: MAX_PASSWORD_LENGTH },
      name:           { type: 'string', maxLength: MAX_NAME_LENGTH },
      companyName:    { type: 'string', maxLength: MAX_NAME_LENGTH },
      role:           { type: 'string', maxLength: 20 },
      plan:           { type: 'string', maxLength: 20 },
      turnstileToken: { type: 'string', maxLength: MAX_TURNSTILE_TOKEN_LENGTH },
    },
  },
};

// SEC-NEW-01: Full input schema for /login — rejects oversized inputs early.
// `turnstileToken` — see the note on registerSchema above; same no-op contract.
const loginSchema = {
  body: {
    type: 'object',
    required: ['email', 'password'],
    additionalProperties: false,
    properties: {
      email:          { type: 'string', maxLength: MAX_EMAIL_LENGTH },
      password:       { type: 'string', maxLength: MAX_PASSWORD_LENGTH },
      rememberMe:     { type: 'boolean' },
      turnstileToken: { type: 'string', maxLength: MAX_TURNSTILE_TOKEN_LENGTH },
    },
  },
};

// SEC-NEW-01: Full input schema for /change-password.
const changePasswordSchema = {
  body: {
    type: 'object',
    required: ['currentPassword', 'newPassword'],
    additionalProperties: false,
    properties: {
      currentPassword: { type: 'string', maxLength: MAX_PASSWORD_LENGTH },
      newPassword:     { type: 'string', maxLength: MAX_PASSWORD_LENGTH },
    },
  },
};

// SEC-NEW-01: Full input schema for /switch-tenant.
const switchTenantSchema = {
  body: {
    type: 'object',
    required: ['tenantId'],
    additionalProperties: false,
    properties: {
      tenantId: { type: 'string', maxLength: MAX_TENANT_ID_LENGTH },
    },
  },
};

module.exports = async function authRoutes(fastify, options) {
  fastify.post('/register', {
    config: { rateLimit: { max: MAX_AUTH_ATTEMPTS, timeWindow: AUTH_RATE_WINDOW_MS } },
    schema: registerSchema,
  }, authController.register);

  fastify.post('/login', {
    config: { rateLimit: { max: MAX_AUTH_ATTEMPTS, timeWindow: AUTH_RATE_WINDOW_MS } },
    schema: loginSchema,
  }, authController.login);

  // Refresh token uses the connex_refresh cookie as credential — no JWT middleware needed.
  // Higher limit than login because the app calls this silently on page load.
  fastify.post('/refresh', {
    config: { rateLimit: { max: MAX_AUTH_ATTEMPTS * 3, timeWindow: AUTH_RATE_WINDOW_MS } },
  }, authController.refresh);

  // Logout clears cookies server-side — no JWT middleware needed.
  fastify.post('/logout', authController.logout);

  fastify.post('/change-password', {
    preHandler: auth,
    schema: changePasswordSchema,
  }, authController.changePassword);

  // MT-02: switch-tenant — issues new cookies with the selected tenantId in the JWT.
  // Requires a valid connex_access cookie (auth middleware). Does NOT use resolveTenant
  // because this endpoint IS the one that resolves the tenant for the session.
  fastify.post('/switch-tenant', {
    preHandler: auth,
    schema: switchTenantSchema,
  }, authController.switchTenant);

  // MT-07: GET /tenants — returns all active tenant memberships for the authenticated user.
  // Used by TenantSwitcher.jsx to build the dropdown list.
  fastify.get('/tenants', { preHandler: auth }, authController.getTenants);
};
