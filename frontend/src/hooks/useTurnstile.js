import { useCallback, useEffect, useRef, useState } from 'react';

const TURNSTILE_SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js';
const TURNSTILE_SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY;

// Module-level cache so remounting the widget (e.g. toggling Login between
// login/signup mode, or navigating away and back) never injects the script twice.
let turnstileScriptPromise = null;

function loadTurnstileScript() {
  if (turnstileScriptPromise) return turnstileScriptPromise;

  turnstileScriptPromise = new Promise((resolve, reject) => {
    const existingScript = document.querySelector(`script[src="${TURNSTILE_SCRIPT_SRC}"]`);
    if (existingScript) {
      if (window.turnstile) {
        resolve();
      } else {
        existingScript.addEventListener('load', () => resolve());
        existingScript.addEventListener('error', () => reject(new Error('No se pudo cargar el widget de verificacion')));
      }
      return;
    }

    const script = document.createElement('script');
    script.src = TURNSTILE_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('No se pudo cargar el widget de verificacion'));
    document.head.appendChild(script);
  });

  return turnstileScriptPromise;
}

/**
 * Cloudflare Turnstile integration for the login/register form.
 *
 * Without VITE_TURNSTILE_SITE_KEY defined, this hook is a complete no-op: no
 * script is injected, no widget is rendered, and `isEnabled` is false so the
 * caller skips the container entirely. This is the default state until the
 * Cloudflare site key is provisioned — the form must keep working exactly as
 * it does today.
 *
 * With the site key defined, the caller attaches `containerRef` to a `<div>`
 * rendered before the submit button. The widget renders itself there, and
 * `token` updates whenever Cloudflare's callback fires. Turnstile tokens are
 * single-use, so the caller must call `reset()` after a failed submit.
 */
export function useTurnstile() {
  const containerRef = useRef(null);
  const widgetIdRef = useRef(null);
  // undefined (not '') so that when the widget is disabled the caller's
  // apiClient.post({ ..., turnstileToken }) body drops the key entirely via
  // JSON.stringify, keeping the request byte-identical to the pre-Turnstile behavior.
  const [token, setToken] = useState(undefined);

  const isEnabled = Boolean(TURNSTILE_SITE_KEY);

  useEffect(() => {
    if (!isEnabled) return undefined;

    let cancelled = false;

    loadTurnstileScript()
      .then(() => {
        if (cancelled || !containerRef.current || !window.turnstile) return;
        widgetIdRef.current = window.turnstile.render(containerRef.current, {
          sitekey: TURNSTILE_SITE_KEY,
          theme: 'dark',
          callback: (widgetToken) => {
            if (!cancelled) setToken(widgetToken);
          },
          'expired-callback': () => {
            if (!cancelled) setToken(undefined);
          },
        });
      })
      .catch(() => {
        // A widget that fails to load must never block the form — the user
        // can still submit, the backend just won't receive a turnstileToken.
        if (!cancelled) setToken(undefined);
      });

    return () => {
      cancelled = true;
      if (widgetIdRef.current !== null && window.turnstile) {
        window.turnstile.remove(widgetIdRef.current);
        widgetIdRef.current = null;
      }
    };
  }, [isEnabled]);

  const reset = useCallback(() => {
    if (!isEnabled || widgetIdRef.current === null || !window.turnstile) return;
    window.turnstile.reset(widgetIdRef.current);
    setToken(undefined);
  }, [isEnabled]);

  return { containerRef, token, reset, isEnabled };
}

export default useTurnstile;
