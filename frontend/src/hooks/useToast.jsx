import React, { createContext, useContext, useState, useCallback } from 'react';

const MAX_TOASTS = 5;
const AUTO_DISMISS_MS = 3000;
// Duration must match the CSS toast-exit animation in index.css
const EXIT_ANIMATION_MS = 150;

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  // Marks a toast as exiting so the CSS animation plays, then removes it
  const removeToast = useCallback((id) => {
    setToasts((prev) =>
      prev.map((t) => (t.id === id ? { ...t, exiting: true } : t))
    );
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, EXIT_ANIMATION_MS);
  }, []);

  const addToast = useCallback(
    (type, message, durationMs = AUTO_DISMISS_MS) => {
      const id = Date.now() + Math.random();
      setToasts((prev) => {
        const next = [...prev, { id, type, message, exiting: false }];
        return next.length > MAX_TOASTS ? next.slice(next.length - MAX_TOASTS) : next;
      });
      setTimeout(() => removeToast(id), durationMs);
    },
    [removeToast]
  );

  const toast = {
    success: (message, duration) => addToast('success', message, duration),
    error:   (message, duration) => addToast('error',   message, duration),
    warning: (message, duration) => addToast('warning', message, duration),
    info:    (message, duration) => addToast('info',    message, duration),
  };

  return (
    <ToastContext.Provider value={{ toasts, toast, removeToast }}>
      {children}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}
