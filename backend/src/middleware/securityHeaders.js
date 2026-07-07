/**
 * securityHeaders.js — registers @fastify/helmet plus the Permissions-Policy
 * header on a Fastify instance.
 *
 * SEC-AUDIT-04: extracted out of index.js (instead of being inlined there) so
 * the exact same configuration can also be registered inside the integration
 * test helper (test/helpers/buildApp.js). Without this, test/*.test.js could
 * only assert against a hand-copied duplicate of this config, which would
 * silently drift from what production actually serves the first time either
 * copy was edited alone.
 */
const HSTS_MAX_AGE_SECONDS = 60 * 60 * 24 * 365; // 1 year — standard production value (hstspreload.org minimum)

/**
 * @param {import('fastify').FastifyInstance} app
 */
function registerSecurityHeaders(app) {
  // CSP is disabled in development so Vite HMR and inline scripts work without
  // having to whitelist every nonce. In production the default helmet CSP is used.
  // SEC-RLS-HELMET: explicit frameguard (DENY) and referrerPolicy added to harden
  // against clickjacking and referrer leakage.
  // SEC-AUDIT-04: hsts declared explicitly instead of relying on @fastify/helmet's
  // implicit default, so a future helmet upgrade cannot silently change or disable
  // it without showing up as a diff here. It is registered unconditionally (not
  // gated to NODE_ENV === 'production' like CSP) because browsers only honor
  // Strict-Transport-Security over a connection they already believe is HTTPS —
  // sending it over plain HTTP in local dev is a documented no-op, not a risk.
  // `preload` is intentionally left off: submitting a domain to the
  // hstspreload.org list is effectively irreversible (removal can take months to
  // propagate to browsers) and CONNEX's production domain is not finalized yet
  // (see docs/DEPLOYMENT.md — Railway/Render/DigitalOcean/Fly.io still under
  // evaluation). Revisit once the domain is locked in and every subdomain is
  // confirmed to serve HTTPS permanently.
  app.register(require('@fastify/helmet'), {
    contentSecurityPolicy: process.env.NODE_ENV === 'production',
    frameguard: { action: 'deny' },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    hsts: {
      maxAge: HSTS_MAX_AGE_SECONDS,
      includeSubDomains: true,
      preload: false,
    },
  });

  // SEC-RLS-HELMET: @fastify/helmet v13 does not forward permissionsPolicy to the
  // underlying helmet package. Inject the header via an onSend hook so it is applied
  // to every response without relying on helmet's internal option pass-through.
  app.addHook('onSend', (_req, reply, _payload, done) => {
    reply.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    done();
  });
}

module.exports = { registerSecurityHeaders, HSTS_MAX_AGE_SECONDS };
