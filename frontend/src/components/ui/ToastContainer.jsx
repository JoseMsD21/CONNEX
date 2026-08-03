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
    // No aria-live here: each Toast declares its own live region (role="alert" for
    // errors, role="status" + aria-live="polite" otherwise) so its urgency is
    // correct per-type. Nesting a second aria-live="polite" on this wrapper caused
    // duplicate announcements in several screen readers when a toast mounted —
    // the outer region and the inner toast both fired for the same DOM insertion.
    // Kept as a plain, non-live landmark region for grouping only.
    <div
      className="fixed top-4 right-4 z-[9999] flex flex-col gap-2"
      role="region"
      aria-label="Notificaciones"
    >
      {toasts.map((t) => (
        <Toast key={t.id} toast={t} onRemove={removeToast} />
      ))}
    </div>
  );

  return ReactDOM.createPortal(container, portalTarget);
}
