/**
 * kbTrainingHelpers.jsx — Shared sub-components for the trainable KB settings
 * page (Phase 6B). Mirrors the shared-helpers pattern used by
 * channels/panelHelpers.jsx (StatusBanner, FeedbackAlert).
 */
import React from 'react';
import { AlertTriangle, AlertCircle } from 'lucide-react';

/**
 * Character counter shown next to length-limited fields.
 * Threshold: >=90% of max turns amber, 100%+ turns red (matches the input's
 * red border at the same threshold, per UX_SPEC_KB_TRAINING).
 */
export function CharCounter({ value, max }) {
  const pct = value.length / max;
  const color = pct >= 1 ? 'text-red-500 font-medium' : pct >= 0.9 ? 'text-amber-500' : 'text-slate-500';
  return <span className={`text-xs ${color}`}>{value.length}/{max}</span>;
}

/**
 * Non-dismissible preview banner for the "Agentes IA" tab — these agents don't
 * execute yet. Never collapsible, never closeable: it must stay visible for as
 * long as the user is on the tab, including loading/error/empty states.
 */
export function AgentsPreviewBanner() {
  return (
    <div className="flex items-start gap-3 p-4 mb-4 bg-amber-500/10 border border-amber-500/30 rounded-xl">
      <AlertTriangle size={18} className="text-amber-500 shrink-0 mt-0.5" />
      <p className="text-amber-300 text-sm leading-relaxed">
        <span className="font-semibold">Vista previa —</span> estos agentes todavía no responden conversaciones reales.
        Quedan guardados para cuando se conecte el motor de ejecución.
      </p>
    </div>
  );
}

/**
 * Compact repeat of the same non-dismissible warning, shown inside the agent
 * create/edit modal. Intentionally redundant with AgentsPreviewBanner above.
 */
export function AgentsPreviewBannerCompact() {
  return (
    <div className="flex items-start gap-2 p-3 bg-amber-500/10 border border-amber-500/30 rounded-lg">
      <AlertTriangle size={15} className="text-amber-500 shrink-0 mt-0.5" />
      <p className="text-amber-300 text-xs leading-relaxed">
        Vista previa: este agente no responderá conversaciones reales todavía.
      </p>
    </div>
  );
}

/**
 * Error banner shown above a table when its initial load fails — mirrors
 * ConversationsLoadErrorBanner from Inbox.jsx (AUDIT-MEDIO-02 pattern).
 */
export function KbLoadErrorBanner({ message, onRetry }) {
  return (
    <div className="flex items-center gap-3 px-4 py-2.5 mb-4 bg-red-950/40 border border-red-700/40 rounded-lg text-red-300 text-xs">
      <AlertCircle size={14} className="shrink-0 text-red-400" />
      <span className="flex-1">{message}</span>
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-red-800/50 hover:bg-red-800/70 text-red-200 text-xs font-medium transition shrink-0"
      >
        Reintentar
      </button>
    </div>
  );
}

/**
 * Error banner shown inside a modal when a submit fails with a network/server
 * error (not a per-field 400 validation message). Resends the same payload
 * the caller already built when the user clicks "Reintentar".
 *
 * type="button" is required here: this banner renders inside a <form> (the
 * add-document / agent-form modals), and a plain <button> defaults to
 * type="submit" — without it, the click would double-fire (its own onClick
 * plus an implicit native form submit), calling onRetry twice per click.
 */
export function ModalErrorBanner({ message, onRetry }) {
  return (
    <div className="flex items-center gap-3 p-3 bg-red-950/40 border border-red-700/40 rounded-lg text-red-300 text-xs">
      <AlertCircle size={14} className="shrink-0 text-red-400" />
      <span className="flex-1">{message}</span>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-red-800/50 hover:bg-red-800/70 text-red-200 text-xs font-medium transition shrink-0"
        >
          Reintentar
        </button>
      )}
    </div>
  );
}

/**
 * Skeleton rows shown while a table's data is loading — never a full-page
 * spinner, per UX_SPEC_KB_TRAINING.
 */
export function TableSkeletonRows({ columns }) {
  const SKELETON_ROW_COUNT = 3;
  return (
    <>
      {Array.from({ length: SKELETON_ROW_COUNT }).map((_, rowIndex) => (
        <tr key={rowIndex} className="border-b border-slate-700/50">
          {Array.from({ length: columns }).map((_, colIndex) => (
            <td key={colIndex} className="py-3 px-4">
              <div className="h-4 bg-slate-700 rounded animate-pulse" />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}
