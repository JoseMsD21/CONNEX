import React from 'react';

const STEPS = [
  { number: 1, title: 'Conecta tus canales', description: 'Sin código, wizard guiado paso a paso.' },
  { number: 2, title: 'Invita a tu equipo', description: 'Roles y permisos en minutos.' },
  { number: 3, title: 'Atiende y mide', description: 'IA + reportes live en tiempo real.' },
];

const STEP_CIRCLE_SIZE_PX = 44;

// One numbered step tile. The horizontal connector line is drawn once by
// the parent (StepsRow), not per-tile, so it never doubles up between columns.
function StepTile({ number, title, description }) {
  return (
    <div className="relative z-10 text-center">
      <div
        className="mx-auto rounded-full bg-indigo-600 text-white font-bold flex items-center justify-center"
        style={{ width: STEP_CIRCLE_SIZE_PX, height: STEP_CIRCLE_SIZE_PX }}
      >
        {number}
      </div>
      <h3 className="mt-4 font-bold text-slate-900 dark:text-white">{title}</h3>
      <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{description}</p>
    </div>
  );
}

// Row of step tiles with a connecting line behind the circles, visible on
// desktop only — mobile stacks the steps vertically, where a line reads as clutter.
function StepsRow() {
  return (
    <div className="relative grid grid-cols-1 md:grid-cols-3 gap-10 md:gap-6">
      <div
        className="hidden md:block absolute left-0 right-0 border-t-2 border-slate-200 dark:border-slate-700"
        style={{ top: STEP_CIRCLE_SIZE_PX / 2 }}
      />
      {STEPS.map((step) => (
        <StepTile key={step.number} {...step} />
      ))}
    </div>
  );
}

export default function HowItWorksSection() {
  return (
    <section className="py-16 md:py-20 px-4 sm:px-6 bg-slate-50 dark:bg-slate-800/50 border-y border-slate-200 dark:border-slate-700">
      <div className="max-w-4xl mx-auto">
        <h2 className="text-3xl md:text-4xl font-bold text-center text-slate-900 dark:text-white">
          Cómo funciona
        </h2>
        <div className="mt-14">
          <StepsRow />
        </div>
      </div>
    </section>
  );
}
