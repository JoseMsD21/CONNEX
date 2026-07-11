import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { ThemeProvider } from './context/ThemeContext';
import { initAnalytics } from './utils/analytics';
import './index.css';

// Fire-and-forget: initAnalytics() is a no-op (zero network calls) unless
// VITE_POSTHOG_KEY is set, so this never blocks or delays the initial render.
initAnalytics();

// ThemeProvider wraps the whole app, above the Router inside <App />, so the
// active theme (and its dark/light heuristic) is available regardless of
// authentication state or current route.
ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ThemeProvider>
      <App />
    </ThemeProvider>
  </React.StrictMode>
);
