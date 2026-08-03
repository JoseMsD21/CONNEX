import React from 'react';
import ReactDOM from 'react-dom/client';
import { HelmetProvider } from 'react-helmet-async';
import App from './App';
import { ThemeProvider } from './context/ThemeContext';
import { initAnalytics } from './utils/analytics';
import './index.css';

// Fire-and-forget: initAnalytics() is a no-op (zero network calls) unless
// VITE_POSTHOG_KEY is set, so this never blocks or delays the initial render.
initAnalytics();

// HelmetProvider must wrap the whole tree — every <Helmet> rendered by
// useSEO() (see hooks/useSEO.jsx) reads/writes through its context. Without
// it, react-helmet-async throws because HelmetDispatcher expects
// `helmetInstances` on context, which only exists once a provider is mounted.
// ThemeProvider stays innermost-of-the-two since it only affects rendered
// UI, not document <head> management.
ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <HelmetProvider>
      <ThemeProvider>
        <App />
      </ThemeProvider>
    </HelmetProvider>
  </React.StrictMode>
);
