import React from 'react';
import { CheckCircle, XCircle, AlertTriangle, Info, X } from 'lucide-react';

const VARIANT_STYLES = {
  success: { icon: CheckCircle,    border: 'border-l-green-500',  text: 'text-green-400'  },
  error:   { icon: XCircle,        border: 'border-l-red-500',    text: 'text-red-400'    },
  warning: { icon: AlertTriangle,  border: 'border-l-yellow-500', text: 'text-yellow-400' },
  info:    { icon: Info,           border: 'border-l-indigo-500', text: 'text-indigo-400' },
};

// toast.exiting=true triggers the CSS exit animation before DOM removal
export default function Toast({ toast, onRemove }) {
  const variant = VARIANT_STYLES[toast.type] || VARIANT_STYLES.info;
  const Icon = variant.icon;
  const animationClass = toast.exiting ? 'toast-exit' : 'toast-enter';

  return (
    <div
      className={`
        ${animationClass}
        w-80 max-w-[calc(100vw-2rem)]
        flex items-start gap-3
        bg-slate-800 border border-slate-700 border-l-4 ${variant.border}
        rounded-lg p-4 shadow-xl
      `}
    >
      <Icon size={20} className={`${variant.text} shrink-0 mt-0.5`} />
      <p className="flex-1 text-sm text-white leading-snug">{toast.message}</p>
      <button
        onClick={() => onRemove(toast.id)}
        className="shrink-0 text-slate-500 hover:text-slate-300 transition"
        aria-label="Cerrar notificación"
      >
        <X size={16} />
      </button>
    </div>
  );
}
