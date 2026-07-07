import React from 'react';
import { ArrowRight, Play } from 'lucide-react';

// Primary and secondary calls to action for the hero. Split out from
// HeroCopy so that function's body stays short.
//
// IMPORTANT: onEnter must stay wired exactly like the legacy "Iniciar
// Sesion" button did — only the copy and styling changed here, never the
// handler. PUBLIC_REGISTRATION_ENABLED (Login.jsx) remains false, so
// "Comenzar gratis" still routes to the login screen until public
// registration is enabled (see docs/UX_SPEC_VISUAL_IDENTITY.md §10.7).
export default function HeroCtas({ onEnter, onScrollToFeatures }) {
  return (
    <div className="mt-8 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
      <button
        onClick={onEnter}
        className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold transition-colors"
      >
        Comenzar gratis
        <ArrowRight size={18} />
      </button>
      <button
        onClick={onScrollToFeatures}
        className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold transition-colors"
      >
        Ver demo en vivo
        <Play size={16} />
      </button>
    </div>
  );
}
