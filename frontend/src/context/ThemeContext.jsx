import React, { createContext, useState, useEffect, useMemo, useCallback } from 'react';

// localStorage keys — theme preference is independent from the auth user cache.
const THEME_STORAGE_KEY = 'connex_theme';
const AUTH_USER_STORAGE_KEY = 'connex_user';

const LIGHT_THEME = 'light';
const DARK_THEME = 'dark';

export const ThemeContext = createContext(null);

// Reads a manually saved preference. Returns null when the user has never
// toggled the theme, signaling that the caller should fall back to a heuristic.
function readStoredTheme() {
  const stored = localStorage.getItem(THEME_STORAGE_KEY);
  return stored === LIGHT_THEME || stored === DARK_THEME ? stored : null;
}

// Design decision (documented for VISUAL-01): ThemeProvider wraps the app
// OUTSIDE the Router, so it has no access to the current route or to the
// AppRoutes-internal `isAuthenticated` state. As a lightweight proxy for
// "is this probably the dashboard (dark) or the public landing/login
// (light)?", we reuse the same signal App.jsx already uses for its own
// initial-render guess: the presence of the non-sensitive `connex_user`
// cache in localStorage. This heuristic only runs once, on mount, and only
// when no explicit preference was ever saved — any manual toggle afterward
// is persisted and always wins.
function resolveInitialTheme() {
  const savedPreference = readStoredTheme();
  if (savedPreference) return savedPreference;

  const looksLikeDashboardSession = !!localStorage.getItem(AUTH_USER_STORAGE_KEY);
  return looksLikeDashboardSession ? DARK_THEME : LIGHT_THEME;
}

// Provides the active theme and a toggle function to the whole app.
// Must wrap <App /> in index.jsx, above the Router, so it is available
// regardless of authentication state or current route.
export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(resolveInitialTheme);

  // Keep the `dark` class on <html> in sync with the active theme.
  // Tailwind's `darkMode: 'class'` strategy reads this class to apply dark: variants.
  useEffect(() => {
    const root = document.documentElement;
    if (theme === DARK_THEME) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((current) => (current === DARK_THEME ? LIGHT_THEME : DARK_THEME));
  }, []);

  const value = useMemo(() => ({ theme, toggleTheme }), [theme, toggleTheme]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
