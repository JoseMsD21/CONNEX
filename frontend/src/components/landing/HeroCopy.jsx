import React from 'react';
import HeroCtas from './HeroCtas';
import ChannelPills from './ChannelPills';

const HERO_BADGE_TEXT = 'Plataforma IA · Disponible ya';
const HERO_TRIAL_NOTE = 'Sin tarjeta de crédito · 14 días gratis · Cancela cuando quieras';

// Left column of the hero: badge, headline, subtitle, CTAs, trial note and
// channel pills. Kept separate from HeroSection so each function stays
// small — entrance choreography (fadeUp/stagger) lands in VISUAL-03, not here.
export default function HeroCopy({ onEnter, onScrollToFeatures }) {
  return (
    <div className="max-w-xl">
      <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium text-slate-600 dark:text-slate-300">
        <span className="w-2 h-2 rounded-full bg-green-500" />
        {HERO_BADGE_TEXT}
      </span>

      <h1 className="mt-6 text-4xl sm:text-5xl lg:text-[56px] font-bold leading-tight text-slate-900 dark:text-white">
        ¿Tus clientes escriben por WhatsApp, llaman y confirman por email?
        <br />
        Nosotros lo unificamos.
      </h1>

      <p className="mt-6 text-base text-slate-500 dark:text-slate-400">
        CONNEX centraliza todas tus conversaciones en un dashboard con IA, reportes en tiempo
        real y automatizaciones sin código. Tu equipo responde más rápido. Tus clientes, más felices.
      </p>

      <HeroCtas onEnter={onEnter} onScrollToFeatures={onScrollToFeatures} />

      <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">{HERO_TRIAL_NOTE}</p>

      <ChannelPills />
    </div>
  );
}
