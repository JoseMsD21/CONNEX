// ShortcutsHelpModal.jsx — UX-APP-07: reference table of all keyboard shortcuts.
//
// Same modal shell pattern as ConfirmModal.jsx / CommandPalette.jsx: fixed
// inset-0 backdrop, role="dialog", aria-modal, and the shared useFocusTrap
// hook (which also handles closing on Escape).
import React, { useRef } from 'react';
import { Keyboard, X } from 'lucide-react';
import useFocusTrap from '../../hooks/useFocusTrap';

// "Global" shortcuts work from anywhere in the authenticated app.
// "isSequence: true" renders the keys joined by "luego" instead of "+".
const GLOBAL_SHORTCUTS = [
  { label: 'Abrir buscador de comandos', keys: ['Ctrl', 'K'] },
  { label: 'Ir a Inbox', keys: ['G', 'I'], isSequence: true },
  { label: 'Ir a Contactos', keys: ['G', 'C'], isSequence: true },
  { label: 'Ir a Reportes', keys: ['G', 'R'], isSequence: true },
  { label: 'Ir a Configuración', keys: ['G', 'S'], isSequence: true },
  { label: 'Ir a Pipeline', keys: ['G', 'P'], isSequence: true },
  { label: 'Mostrar esta ayuda', keys: ['?'] },
];

// "Inbox" shortcuts only apply while viewing a conversation list/chat.
const INBOX_SHORTCUTS = [
  { label: 'Enviar mensaje', keys: ['Ctrl', 'Enter'] },
  { label: 'Deseleccionar conversación', keys: ['Esc'] },
  { label: 'Conversación siguiente', keys: ['J'] },
  { label: 'Conversación anterior', keys: ['K'] },
];

// Renders one shortcut's keys as <kbd> chips, joined by "+" for a combo or
// "luego" for a two-key sequence.
function ShortcutKeys({ keys, isSequence }) {
  return (
    <span className="flex items-center gap-1.5">
      {keys.map((key, index) => (
        <React.Fragment key={key}>
          {index > 0 && (
            <span className="text-slate-500 text-xs">{isSequence ? 'luego' : '+'}</span>
          )}
          <kbd className="px-1.5 py-0.5 rounded bg-slate-700 border border-slate-600 text-slate-200 text-xs font-mono">
            {key}
          </kbd>
        </React.Fragment>
      ))}
    </span>
  );
}

// One section (heading + table) of the shortcuts reference.
function ShortcutSection({ title, shortcuts }) {
  return (
    <div>
      <h3 className="uppercase text-xs tracking-wider text-slate-500 font-semibold mb-2">{title}</h3>
      <table className="w-full text-sm">
        <tbody className="divide-y divide-slate-700/60">
          {shortcuts.map((shortcut) => (
            <tr key={shortcut.label}>
              <td className="py-2 text-slate-300">{shortcut.label}</td>
              <td className="py-2 text-right">
                <ShortcutKeys keys={shortcut.keys} isSequence={shortcut.isSequence} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function ShortcutsHelpModal({ isOpen, onClose }) {
  const dialogRef = useRef(null);
  const closeButtonRef = useRef(null);

  useFocusTrap(dialogRef, { isOpen, onClose, initialFocusRef: closeButtonRef });

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="shortcuts-help-title"
        className="bg-slate-800 border border-slate-700 rounded-xl p-6 w-full max-w-md shadow-2xl space-y-5"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-slate-100">
            <Keyboard size={18} className="text-indigo-400 shrink-0" />
            <h2 id="shortcuts-help-title" className="font-semibold text-base">Atajos de teclado</h2>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700 transition"
          >
            <X size={16} />
          </button>
        </div>

        <ShortcutSection title="General" shortcuts={GLOBAL_SHORTCUTS} />
        <ShortcutSection title="Bandeja de entrada" shortcuts={INBOX_SHORTCUTS} />
      </div>
    </div>
  );
}
