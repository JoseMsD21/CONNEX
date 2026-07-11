// Product analytics via PostHog.
// This module is a no-op when VITE_POSTHOG_KEY is not defined — safe to call
// in all environments without breaking anything or triggering network calls.
// Mirrors the gate pattern used by backend/src/utils/errorTracker.js (GlitchTip).
//
// Scope for this sprint is deliberately minimal: initialize the client only.
// No custom events (posthog.capture) are defined here — that is future work.

const POSTHOG_KEY = import.meta.env.VITE_POSTHOG_KEY;
const POSTHOG_HOST = import.meta.env.VITE_POSTHOG_HOST || 'https://us.i.posthog.com';

// Initialize the PostHog SDK.
// Call once at app startup, as early as possible.
// posthog-js is imported dynamically so its code is never loaded into the
// bundle (and never executed) when the key is not configured.
export const initAnalytics = async () => {
  if (!POSTHOG_KEY) {
    console.warn('[analytics] VITE_POSTHOG_KEY not configured — analytics disabled');
    return;
  }

  const { default: posthog } = await import('posthog-js');

  posthog.init(POSTHOG_KEY, {
    api_host: POSTHOG_HOST,
  });

  console.log('[analytics] PostHog initialized');
};
