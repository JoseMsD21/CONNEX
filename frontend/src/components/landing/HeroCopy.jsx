import React from 'react';
import { motion } from 'framer-motion';
import HeroCtas from './HeroCtas';
import ChannelPills from './ChannelPills';
import TrustBadges from './TrustBadges';

const HERO_BADGE_TEXT = 'Plataforma IA · Disponible ya';
const HERO_TRIAL_NOTE = 'Sin tarjeta de crédito · 14 días gratis · Cancela cuando quieras';

const MS_PER_SECOND = 1000;
const HERO_EASE = [0.22, 1, 0.36, 1];
const HERO_ENTRANCE_DURATION_S = 0.5;
const HERO_BADGE_DELAY_MS = 100;
const HERO_H1_DELAY_MS = 250;
const HERO_SUBTITLE_DELAY_MS = 400;
const HERO_H1_SPRING_STIFFNESS = 120;
const HERO_H1_SPRING_DAMPING = 18;

// Shared fadeUp shape for the hero's mount-time entrance choreography — each
// element below only supplies its own delay via the transition prop.
const fadeUpVariants = {
  hidden: { opacity: 0, y: 12 },
  visible: { opacity: 1, y: 0 },
};

// Badge with a continuously pulsing dot (Tailwind's animate-pulse, CSS)
// layered on top of its own one-time fadeUp entrance (Framer Motion) — two
// independent animations coexisting on the same element tree.
function HeroBadge() {
  return (
    <motion.span
      variants={fadeUpVariants}
      initial="hidden"
      animate="visible"
      transition={{ delay: HERO_BADGE_DELAY_MS / MS_PER_SECOND, duration: HERO_ENTRANCE_DURATION_S, ease: HERO_EASE }}
      className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium text-slate-600 dark:text-slate-300"
    >
      <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
      {HERO_BADGE_TEXT}
    </motion.span>
  );
}

// The H1 uses a subtle spring instead of the shared easing curve, per spec
// §4.4 ("fadeUp + spring") — differentiates it from the rest of the sequence
// without an overshoot big enough to shift the mockup's layout.
function HeroHeadline() {
  return (
    <motion.h1
      variants={fadeUpVariants}
      initial="hidden"
      animate="visible"
      transition={{
        delay: HERO_H1_DELAY_MS / MS_PER_SECOND,
        type: 'spring',
        stiffness: HERO_H1_SPRING_STIFFNESS,
        damping: HERO_H1_SPRING_DAMPING,
      }}
      className="mt-6 text-4xl sm:text-5xl lg:text-[56px] font-bold leading-tight text-slate-900 dark:text-white"
    >
      ¿Tus clientes escriben por WhatsApp, llaman y confirman por email?
      <br />
      Nosotros lo unificamos.
    </motion.h1>
  );
}

function HeroSubtitle() {
  return (
    <motion.p
      variants={fadeUpVariants}
      initial="hidden"
      animate="visible"
      transition={{ delay: HERO_SUBTITLE_DELAY_MS / MS_PER_SECOND, duration: HERO_ENTRANCE_DURATION_S, ease: HERO_EASE }}
      className="mt-6 text-base text-slate-500 dark:text-slate-400"
    >
      CONNEX centraliza todas tus conversaciones en un dashboard con IA, reportes en tiempo
      real y automatizaciones sin código. Tu equipo responde más rápido. Tus clientes, más felices.
    </motion.p>
  );
}

// Left column of the hero: badge, headline, subtitle, CTAs, trial note,
// channel pills and trust badges. Kept separate from HeroSection so each
// function stays small. Entrance choreography follows
// docs/UX_SPEC_VISUAL_IDENTITY.md §4.4; TrustBadges added in VISUAL-06.
export default function HeroCopy({ onEnter, onOpenDemoVideo }) {
  return (
    <div className="max-w-xl">
      <HeroBadge />
      <HeroHeadline />
      <HeroSubtitle />
      <HeroCtas onEnter={onEnter} onOpenDemoVideo={onOpenDemoVideo} />
      <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">{HERO_TRIAL_NOTE}</p>
      <ChannelPills />
      <TrustBadges />
    </div>
  );
}
