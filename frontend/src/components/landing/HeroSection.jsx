import React from 'react';
import HeroCopy from './HeroCopy';
import HeroMockup from './HeroMockup';

// Split hero: ~55% copy / ~45% mockup on desktop (grid-cols-12: 7 + 5),
// stacked vertically on mobile. Structure and copy only — entrance
// choreography (fadeUp, stagger, scaleUp) lands in VISUAL-03.
export default function HeroSection({ onEnter, onScrollToFeatures }) {
  return (
    <section className="pt-28 md:pt-36 pb-16 md:pb-24 px-4 sm:px-6 bg-white dark:bg-slate-900">
      <div className="max-w-6xl mx-auto grid md:grid-cols-12 gap-10 items-center">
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
