import React from 'react';

// Fictional company names — no real client logos exist yet (see
// docs/PENDING.md § Cambios Temporales). Never render the literal word
// "TODO" here; a styled wordmark placeholder reads as premium social proof
// instead of an obvious gray box.
const CLIENT_NAMES = ['Nortex', 'Vela Labs', 'Aurora Retail', 'Kompas', 'Riko', 'Zentra'];

// Duplicated so the CSS marquee (see .animate-logo-marquee in index.css) can
// loop seamlessly at a -50% translateX without a visible seam or jump.
const MARQUEE_LOGOS = [...CLIENT_NAMES, ...CLIENT_NAMES];

function ClientWordmark({ name }) {
  return (
    <span className="shrink-0 px-8 text-xl font-bold tracking-wide text-slate-400 dark:text-slate-500 opacity-50 grayscale hover:opacity-100 hover:grayscale-0 transition">
      {name}
    </span>
  );
}

// Auto-scrolling social proof bar. Pure CSS keyframes (no JS, no Framer
// Motion) — this marquee never gets a JS animation library, not even in
// VISUAL-03, per docs/UX_SPEC_VISUAL_IDENTITY.md §4.5.
export default function ClientLogosBar() {
  return (
    <section className="py-10 bg-slate-50 dark:bg-slate-800/50 border-y border-slate-200 dark:border-slate-700 overflow-hidden">
      <p className="text-center text-sm font-medium text-slate-500 dark:text-slate-400 mb-6">
        Empresas que confían en CONNEX
      </p>
      <div className="flex w-max animate-logo-marquee">
        {MARQUEE_LOGOS.map((name, index) => (
          <ClientWordmark key={`${name}-${index}`} name={name} />
        ))}
      </div>
    </section>
  );
}
