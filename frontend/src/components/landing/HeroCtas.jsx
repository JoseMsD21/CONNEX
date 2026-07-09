import React from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Play } from 'lucide-react';

const MS_PER_SECOND = 1000;
const HERO_EASE = [0.22, 1, 0.36, 1];
const HERO_ENTRANCE_DURATION_S = 0.5;
const HERO_CTAS_DELAY_MS = 550;

// Shared fadeUp shape — same shape used across the other hero elements in
// HeroCopy.jsx, kept local here since this is the only motion node in this file.
const fadeUpVariants = {
  hidden: { opacity: 0, y: 12 },
  visible: { opacity: 1, y: 0 },
};

// Primary and secondary calls to action for the hero. Split out from
// HeroCopy so that function's body stays short.
//
// IMPORTANT: onEnter must stay wired exactly like the legacy "Iniciar
// Sesion" button did — only the copy and styling changed here, never the
// handler. PUBLIC_REGISTRATION_ENABLED (Login.jsx) remains false, so
// "Comenzar gratis" still routes to the login screen until public
// registration is enabled (see docs/UX_SPEC_VISUAL_IDENTITY.md §10.7).
//
// VISUAL-06: "Ver demo en vivo" no longer scrolls to Features — it now
// opens DemoVideoModal via onOpenDemoVideo. This is a deliberate change
// (not covered by the onEnter protection note above), see
// docs/UX_SPEC_VISUAL_06_LANDING_ADVANCED.md §0.2.
export default function HeroCtas({ onEnter, onOpenDemoVideo }) {
  return (
    <motion.div
      variants={fadeUpVariants}
      initial="hidden"
      animate="visible"
      transition={{ delay: HERO_CTAS_DELAY_MS / MS_PER_SECOND, duration: HERO_ENTRANCE_DURATION_S, ease: HERO_EASE }}
      className="mt-8 flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
    >
      <button
        onClick={onEnter}
        className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold transition-colors"
      >
        Comenzar gratis
        <ArrowRight size={18} />
      </button>
      <button
        onClick={onOpenDemoVideo}
        className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold transition-colors"
      >
        Ver demo en vivo
        <Play size={16} />
      </button>
    </motion.div>
  );
}
