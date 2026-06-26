// Error tracking via GlitchTip (Sentry-compatible SDK).
// This module is a no-op when GLITCHTIP_DSN is not defined — safe to import
// in all environments without breaking anything.
//
// Install dependency (once, before using in production):
//   cd backend && npm install @sentry/node
//
// GlitchTip is 100% compatible with the official Sentry Node.js SDK because
// it implements the same Sentry API surface. Only the DSN host changes.

const GLITCHTIP_DSN = process.env.GLITCHTIP_DSN;

// Lazily-required so the module loads without error when @sentry/node is not
// installed (e.g. in CI environments that skip optional deps).
let Sentry = null;

const loadSentry = () => {
  if (Sentry !== null) return Sentry;
  try {
    // eslint-disable-next-line global-require
    Sentry = require('@sentry/node');
  } catch (_err) {
    // @sentry/node not installed — tracking remains disabled
    Sentry = undefined;
  }
  return Sentry;
};

// Initialize the Sentry/GlitchTip SDK.
// Call once at process startup, before registering routes.
const init = () => {
  if (!GLITCHTIP_DSN) {
    console.warn('[errorTracker] GLITCHTIP_DSN not configured — error tracking disabled');
    return;
  }

  const sdk = loadSentry();
  if (!sdk) {
    console.warn('[errorTracker] @sentry/node not installed — run: cd backend && npm install @sentry/node');
    return;
  }

  sdk.init({
    dsn: GLITCHTIP_DSN,
    environment: process.env.NODE_ENV || 'development',
    // Keep traces lightweight — only errors, no performance tracing by default.
    tracesSampleRate: 0,
  });

  console.log('[errorTracker] GlitchTip initialized');
};

// Attach context key-value pairs to the current scope and capture the error.
// Safe to call even when DSN is missing or SDK is not installed.
const captureError = (err, context = {}) => {
  if (!GLITCHTIP_DSN) return;

  const sdk = loadSentry();
  if (!sdk) return;

  sdk.withScope((scope) => {
    Object.entries(context).forEach(([key, value]) => scope.setExtra(key, value));
    sdk.captureException(err);
  });
};

module.exports = { init, captureError };
