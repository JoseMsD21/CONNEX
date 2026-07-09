import React from 'react';
import { motion } from 'framer-motion';
import { Building2, Quote, ArrowRight } from 'lucide-react';

const MS_PER_SECOND = 1000;
const CASE_STUDIES_STAGGER_MS = 150;
const CASE_STUDIES_ENTRANCE_DURATION_S = 0.5;
const CASE_STUDIES_EASE = [0.22, 1, 0.36, 1];
const SCROLL_VIEWPORT = { once: true, margin: '-50px' };
const CASE_STUDY_LOGO_ICON_SIZE = 26;
const CASE_STUDY_QUOTE_ICON_SIZE = 20;
const CASE_STUDY_LINK_ICON_SIZE = 16;

const fadeUpVariants = {
  hidden: { opacity: 0, y: 16 },
  visible: { opacity: 1, y: 0 },
};

// Casos de éxito ficticios — reutilizan 2 de las 6 empresas placeholder de
// ClientLogosBar.jsx (mismas cuentas que los testimonios #1 y #3 de
// TestimonialsSection.jsx, con un vocero distinto, como pasaría en una
// cuenta real con más de una persona citable). Ver docs/PENDING.md §
// Cambios Temporales. Reemplazar por casos reales cuando existan clientes
// dispuestos a compartir métricas y nombre.
const CASE_STUDIES = [
  {
    company: 'Nortex',
    industry: 'Tecnología',
    metric: '3.2x',
    metricLabel: 'más conversaciones resueltas por agente/día',
    quote:
      'CONNEX nos permitió triplicar la capacidad de nuestro equipo sin contratar una sola persona más. La IA hace el trabajo pesado y nuestros agentes se enfocan en lo que importa.',
    attributionName: 'Ricardo Peña',
    attributionRole: 'Director de Tecnología',
  },
  {
    company: 'Aurora Retail',
    industry: 'Retail / E-commerce',
    metric: '-68%',
    metricLabel: 'en tiempo de primera respuesta',
    quote:
      'Pasamos de responder en 15 minutos a menos de 5. Para un retail como el nuestro, esa velocidad se traduce directamente en ventas.',
    attributionName: 'Valentina Ochoa',
    attributionRole: 'CTO',
  },
];

function CaseStudyLogoColumn({ company, industry }) {
  return (
    <div className="shrink-0 sm:w-32">
      <div className="w-14 h-14 rounded-xl bg-indigo-50 dark:bg-indigo-900/20 flex items-center justify-center">
        <Building2 size={CASE_STUDY_LOGO_ICON_SIZE} className="text-indigo-600 dark:text-indigo-400" />
      </div>
      <p className="text-sm font-bold text-slate-900 dark:text-white mt-2">{company}</p>
      <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">{industry}</p>
    </div>
  );
}

// No hay páginas de detalle de caso de éxito reales (serían URLs inventadas
// describiendo empresas ficticias con lujo de detalle). Se mantiene visible
// pero deshabilitado — mismo patrón exacto que DisabledLink en
// LandingFooter.jsx — para señalar "esto viene después" sin fingir que ya
// existe.
function CaseStudyDisabledLink() {
  return (
    <a
      href="#"
      aria-disabled="true"
      onClick={(event) => event.preventDefault()}
      className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-600 dark:text-indigo-400 opacity-50 cursor-not-allowed pointer-events-none"
    >
      Ver caso completo
      <ArrowRight size={CASE_STUDY_LINK_ICON_SIZE} />
    </a>
  );
}

function CaseStudyContentColumn({ metric, metricLabel, quote, attributionName, attributionRole }) {
  return (
    <div className="flex-1">
      <p className="text-4xl sm:text-5xl font-bold bg-gradient-to-r from-indigo-600 to-indigo-400 bg-clip-text text-transparent">
        {metric}
      </p>
      <p className="text-sm font-medium text-slate-500 dark:text-slate-400 mt-1">{metricLabel}</p>
      <Quote size={CASE_STUDY_QUOTE_ICON_SIZE} className="text-indigo-200 dark:text-indigo-900/50 mt-4 mb-1" aria-hidden="true" />
      <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{quote}</p>
      <p className="mt-3 text-xs font-medium text-slate-500 dark:text-slate-400">
        — {attributionName}, {attributionRole}
      </p>
      <CaseStudyDisabledLink />
    </div>
  );
}

// Enters on scroll, staggered by index (CASE_STUDIES_STAGGER_MS apart) —
// same fadeUpVariants + SCROLL_VIEWPORT pattern as FeaturesSection.jsx.
function CaseStudyCard({ caseStudy, index }) {
  return (
    <motion.div
      className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-6 sm:p-8 flex flex-col sm:flex-row gap-6 items-start"
      variants={fadeUpVariants}
      initial="hidden"
      whileInView="visible"
      viewport={SCROLL_VIEWPORT}
      transition={{
        delay: (index * CASE_STUDIES_STAGGER_MS) / MS_PER_SECOND,
        duration: CASE_STUDIES_ENTRANCE_DURATION_S,
        ease: CASE_STUDIES_EASE,
      }}
    >
      <CaseStudyLogoColumn company={caseStudy.company} industry={caseStudy.industry} />
      <CaseStudyContentColumn {...caseStudy} />
    </motion.div>
  );
}

// Tinted background (bg-slate-50 / bg-slate-800/50) — same alternating-rhythm
// device ClientLogosBar.jsx already uses between white sections.
export default function CaseStudiesSection() {
  return (
    <section className="py-16 md:py-20 px-4 sm:px-6 bg-slate-50 dark:bg-slate-800/50">
      <div className="max-w-5xl mx-auto">
        <h2 className="text-3xl md:text-4xl font-bold text-center text-slate-900 dark:text-white">Casos de éxito</h2>
        <p className="mt-3 text-center text-slate-500 dark:text-slate-400">
          Resultados reales de equipos que ya confían en CONNEX
        </p>
        <div className="mt-12 grid grid-cols-1 lg:grid-cols-2 gap-6">
          {CASE_STUDIES.map((caseStudy, index) => (
            <CaseStudyCard key={caseStudy.company} caseStudy={caseStudy} index={index} />
          ))}
        </div>
      </div>
    </section>
  );
}
