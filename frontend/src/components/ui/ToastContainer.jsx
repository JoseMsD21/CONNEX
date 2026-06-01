import React from 'react';
import ReactDOM from 'react-dom';
import { useToast } from '../../hooks/useToast';
import Toast from './Toast';

// Renders into #toast-root (sibling of #root in index.html) so toasts
// always appear above modals, sidebars and any stacking context.
export default function ToastContainer() {
  const { toasts, removeToast } = useToast();

  const portalTarget = document.getElementById('toast-root');
  if (!portalTarget) return null;
  if (toasts.length === 0) return null;

  const container = (
    <div
      className="fixed top-4 right-4 z-[9999] flex flex-col gap-2"
      role="region"
      aria-label="Notificaciones"
      aria-live="polite"
    >
      {toasts.map((t) => (
        <Toast key={t.id} toast={t} onRemove={removeToast} />
      ))}
    </div>
  );

  return ReactDOM.createPortal(container, portalTarget);
}
