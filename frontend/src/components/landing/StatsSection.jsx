import React from 'react';
import { motion } from 'framer-motion';

const STATS = [
  { emoji: '🏢', value: '50+', label: 'Empresas activas' },
  { emoji: '💬', value: '100K+', label: 'Conversaciones/mes' },
  { emoji: '⚡', value: '<2s', label: 'Tiempo respuesta IA' },
  { emoji: '🟢', value: '99.9%', label: 'Disponibilidad' },
];

const MS_PER_SECOND = 1000;
const STATS_STAGGER_MS = 150;
const STATS_ENTRANCE_DURATION_S = 0.5;
const STATS_EASE = [0.22, 1, 0.36, 1];
const SCROLL_VIEWPORT = { once: true, margin: '-50px' };

const fadeUpVariants = {
  hidden: { opacity: 0, y: 16 },
  visible: { opacity: 1, y: 0 },
};

// One metric tile. The big number reuses ConnexLogo's Wordmark gradient
// (indigo-600 → indigo-400 clipped to text) so stats read as on-brand.
// Enters on scroll, staggered by index (STATS_STAGGER_MS apart).
function StatTile({ emoji, value, label, index }) {
  return (
    <motion.div
      className="text-center"
      variants={fadeUpVariants}
      initial="hidden"
      whileInView="visible"
      viewport={SCROLL_VIEWPORT}
      transition={{
        delay: (index * STATS_STAGGER_MS) / MS_PER_SECOND,
        duration: STATS_ENTRANCE_DURATION_S,
        ease: STATS_EASE,
      }}
    >
      <p className="text-3xl" aria-hidden="true">{emoji}</p>
      <p className="mt-2 text-4xl font-bold bg-gradient-to-r from-indigo-600 to-indigo-400 bg-clip-text text-transparent">
        {value}
      </p>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{label}</p>
    </motion.div>
  );
}

export default function StatsSection() {
  return (
    <section className="py-14 md:py-16 bg-white dark:bg-slate-900">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 grid grid-cols-2 md:grid-cols-4 gap-8">
        {STATS.map((stat, index) => (
          <StatTile key={stat.label} {...stat} index={index} />
        ))}
      </div>
    </section>
  );
}
