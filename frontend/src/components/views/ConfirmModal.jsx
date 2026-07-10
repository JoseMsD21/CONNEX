/**
 * ConfirmModal.jsx — Reusable confirmation modal for destructive actions.
 *
 * Props:
 *   isOpen       {boolean}  — controls visibility
 *   title        {string}   — modal heading
 *   message      {node}     — body text (can be JSX for rich content)
 *   onConfirm    {function} — called when the user confirms
 *   onCancel     {function} — called when the user cancels or closes
 *   confirmLabel {string}   — label for the confirm button (default "Eliminar")
 *   cancelLabel  {string}   — label for the cancel button (default "Cancelar")
 */
import React, { useRef } from 'react';
import { AlertTriangle } from 'lucide-react';
import useFocusTrap from '../../hooks/useFocusTrap';

const DEFAULT_CONFIRM_LABEL = 'Eliminar';
const DEFAULT_CANCEL_LABEL  = 'Cancelar';

export default function ConfirmModal({
  isOpen,
  title,
  message,
  onConfirm,
  onCancel,
  confirmLabel = DEFAULT_CONFIRM_LABEL,
  cancelLabel  = DEFAULT_CANCEL_LABEL,
}) {
  const dialogRef = useRef(null);
  const cancelButtonRef = useRef(null);

  useFocusTrap(dialogRef, { isOpen, onClose: onCancel, initialFocusRef: cancelButtonRef });

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-modal-title"
        className="bg-slate-800 border border-slate-700 rounded-xl p-6 w-full max-w-sm shadow-xl space-y-4"
      >
        <div className="flex items-center gap-2 text-red-400">
          <AlertTriangle size={18} className="shrink-0" />
          <h2 id="confirm-modal-title" className="text-white font-semibold text-base">{title}</h2>
        </div>

        <div className="text-slate-300 text-sm leading-relaxed">{message}</div>

        <div className="flex gap-3 justify-end pt-1">
          <button
            ref={cancelButtonRef}
            type="button"
            onClick={onCancel}
            className="px-4 py-2 rounded-lg text-sm text-slate-300 hover:bg-slate-700 transition"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="px-4 py-2 rounded-lg text-sm bg-red-600 hover:bg-red-700 text-white font-semibold transition"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
