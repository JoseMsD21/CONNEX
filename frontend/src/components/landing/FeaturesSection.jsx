import React from 'react';
import { motion } from 'framer-motion';
import { MessageCircle, Bot, BarChart3, Zap, Users, Lock } from 'lucide-react';

const FEATURE_ICON_SIZE = 22;
const MS_PER_SECOND = 1000;
const FEATURES_STAGGER_MS = 120;
const FEATURES_ENTRANCE_DURATION_S = 0.5;
const FEATURES_EASE = [0.22, 1, 0.36, 1];
const SCROLL_VIEWPORT = { once: true, margin: '-50px' };

const fadeUpVariants = {
  hidden: { opacity: 0, y: 16 },
  visible: { opacity: 1, y: 0 },
};

const FEATURES = [
  {
    icon: MessageCircle,
    title: 'Inbox Unificado',
    description: 'Todas tus conversaciones de WhatsApp, Telegram, Instagram y más en un solo lugar.',
  },
  {
    icon: Bot,
    title: 'IA en Tiempo Real',
    description: 'Sugerencias de respuesta con Claude AI mientras tu equipo conversa.',
    badge: '🤖 IA',
  },
  {
    icon: BarChart3,
    title: 'Reportes y Analytics',
    description: 'Métricas en vivo de volumen, tiempos de respuesta y satisfacción.',
  },
  {
    icon: Zap,
    title: 'Automatizaciones sin código',
    description: 'Workflows visuales que responden y enrutan conversaciones por ti.',
  },
  {
    icon: Users,
    title: 'Multi-agente con roles',
    description: 'Owner, admin, agente y viewer — permisos claros para todo el equipo.',
  },
  {
    icon: Lock,
    title: 'Seguridad Enterprise',
    description: 'Autenticación JWT, cifrado y aislamiento por tenant.',
    badge: '✓ En producción',
  },
];

// Icon tile + optional status badge for one feature card.
function FeatureCardHeader({ Icon, badge }) {
  return (
    <div className="flex items-start justify-between">
      <div className="w-11 h-11 rounded-xl bg-indigo-50 dark:bg-indigo-900/20 flex items-center justify-center">
        <Icon size={FEATURE_ICON_SIZE} className="text-indigo-600 dark:text-indigo-400" />
      </div>
      {badge && (
        <span className="text-xs font-medium px-2 py-1 rounded-full bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
          {badge}
        </span>
      )}
    </div>
  );
}

// Enters on scroll, staggered by index (FEATURES_STAGGER_MS apart) —
// deliberately faster stagger than StatsSection to feel distinct.
function FeatureCard({ icon: Icon, title, description, badge, index }) {
  return (
    <motion.div
      className="p-6 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-indigo-300 dark:hover:border-indigo-500 transition-colors"
      variants={fadeUpVariants}
      initial="hidden"
      whileInView="visible"
      viewport={SCROLL_VIEWPORT}
      transition={{
        delay: (index * FEATURES_STAGGER_MS) / MS_PER_SECOND,
        duration: FEATURES_ENTRANCE_DURATION_S,
        ease: FEATURES_EASE,
      }}
    >
      <FeatureCardHeader Icon={Icon} badge={badge} />
      <h3 className="mt-4 font-bold text-slate-900 dark:text-white">{title}</h3>
      <p className="mt-2 text-sm text-slate-500 dark:text-slate-400 leading-relaxed">{description}</p>
    </motion.div>
  );
}

// Must keep id="features" — the Hero's "Ver demo en vivo" button scrolls here.
export default function FeaturesSection() {
  return (
    <section id="features" className="py-16 md:py-20 px-4 sm:px-6 bg-white dark:bg-slate-900">
      <div className="max-w-6xl mx-auto">
        <h2 className="text-3xl md:text-4xl font-bold text-center text-slate-900 dark:text-white">
          Todo lo que tu equipo necesita
        </h2>
        <p className="mt-3 text-center text-slate-500 dark:text-slate-400">
          Una plataforma completa para atender, automatizar y medir
        </p>
        <div className="mt-12 grid grid-cols-1 md:grid-cols-3 gap-6">
          {FEATURES.map((feature, index) => (
            <FeatureCard key={feature.title} {...feature} index={index} />
          ))}
        </div>
      </div>
    </section>
  );
}
