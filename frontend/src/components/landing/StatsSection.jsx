import React from 'react';

const STATS = [
  { emoji: '🏢', value: '50+', label: 'Empresas activas' },
  { emoji: '💬', value: '100K+', label: 'Conversaciones/mes' },
  { emoji: '⚡', value: '<2s', label: 'Tiempo respuesta IA' },
  { emoji: '🟢', value: '99.9%', label: 'Disponibilidad' },
];

// One metric tile. The big number reuses ConnexLogo's Wordmark gradient
// (indigo-600 → indigo-400 clipped to text) so stats read as on-brand.
function StatTile({ emoji, value, label }) {
  return (
    <div className="text-center">
      <p className="text-3xl" aria-hidden="true">{emoji}</p>
      <p className="mt-2 text-4xl font-bold bg-gradient-to-r from-indigo-600 to-indigo-400 bg-clip-text text-transparent">
        {value}
      </p>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{label}</p>
    </div>
  );
}

export default function StatsSection() {
  return (
    <section className="py-14 md:py-16 bg-white dark:bg-slate-900">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 grid grid-cols-2 md:grid-cols-4 gap-8">
        {STATS.map((stat) => (
          <StatTile key={stat.label} {...stat} />
        ))}
      </div>
    </section>
  );
}
