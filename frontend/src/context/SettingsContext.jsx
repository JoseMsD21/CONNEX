import React, { createContext, useContext, useState, useCallback } from 'react';
import { translations } from '../data/i18n';

const STORAGE_KEY = 'connex_settings';

const DEFAULT_SETTINGS = {
  companyName: '',
  email: '',
  timezone: 'America/Bogota',
  language: 'es',
  notifications: {
    emailAlerts: true,
    autoResponder: true,
  },
};

const loadFromStorage = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
};

const SettingsContext = createContext(null);

export function SettingsProvider({ children }) {
  const [settings, setSettings] = useState(loadFromStorage);

  // Merges partial updates, persists to localStorage, and triggers a re-render
  const saveSettings = useCallback((partial) => {
    setSettings((prev) => {
      const next = { ...prev, ...partial };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // localStorage unavailable — continue in-memory only
      }
      return next;
    });
  }, []);

  // Translation helper — falls back to Spanish when a key is missing
  const t = useCallback(
    (key) => translations[settings.language]?.[key] ?? translations.es[key] ?? key,
    [settings.language]
  );

  // Date formatter that respects the saved timezone and locale
  const formatDate = useCallback(
    (dateInput, opts = {}) => {
      if (!dateInput) return '';
      try {
        const localeMap = { es: 'es-CO', en: 'en-US', pt: 'pt-BR' };
        const locale = localeMap[settings.language] || 'es-CO';
        return new Intl.DateTimeFormat(locale, {
          timeZone: settings.timezone,
          ...opts,
        }).format(new Date(dateInput));
      } catch {
        return String(dateInput);
      }
    },
    [settings.timezone, settings.language]
  );

  // Shorthand for time-only formatting (used in chat bubbles)
  const formatTime = useCallback(
    (dateInput) =>
      formatDate(dateInput, { hour: '2-digit', minute: '2-digit' }),
    [formatDate]
  );

  return (
    <SettingsContext.Provider value={{ settings, saveSettings, t, formatDate, formatTime }}>
      {children}
    </SettingsContext.Provider>
  );
}

export const useSettings = () => {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings must be used inside <SettingsProvider>');
  return ctx;
};
