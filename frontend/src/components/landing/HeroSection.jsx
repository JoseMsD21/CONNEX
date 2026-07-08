import React from 'react';
import HeroCopy from './HeroCopy';
import HeroMockup from './HeroMockup';

// Two large, softly-blurred ambient shapes behind the hero content. Purely
// decorative: aria-hidden, pointer-events-none, sit at -z-10 under the
// content grid, and the .animate-orb-float keyframes (index.css) fully
// respect prefers-reduced-motion. Subtle by design in both themes — low
// opacity indigo in light mode, even lower in dark mode.
function HeroBackgroundOrbs() {
  return (
    <div className="absolute inset-0 -z-10 overflow-hidden pointer-events-none" aria-hidden="true">
      <div className="absolute -top-16 -right-16 w-72 h-72 rounded-full bg-indigo-200/40 dark:bg-indigo-500/10 blur-3xl animate-orb-float" />
      <div className="absolute -bottom-24 -left-16 w-72 h-72 rounded-full bg-indigo-200/40 dark:bg-indigo-500/10 blur-3xl animate-orb-float" />
    </div>
  );
}

// Split hero: ~55% copy / ~45% mockup on desktop (grid-cols-12: 7 + 5),
// stacked vertically on mobile. relative+overflow-hidden contains the
// decorative orbs without introducing horizontal scroll; the content grid
// stays at z-10 above them.
export default function HeroSection({ onEnter, onScrollToFeatures }) {
  return (
    <section className="relative overflow-hidden pt-28 md:pt-36 pb-16 md:pb-24 px-4 sm:px-6 bg-white dark:bg-slate-900">
      <HeroBackgroundOrbs />
      <div className="relative z-10 max-w-6xl mx-auto grid md:grid-cols-12 gap-10 items-center">
        <div className="md:col-span-7">
          <HeroCopy onEnter={onEnter} onScrollToFeatures={onScrollToFeatures} />
        </div>
        <div className="md:col-span-5">
          <HeroMockup />
        </div>
      </div>
    </section>
  );
}
