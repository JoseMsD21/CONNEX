import React from 'react';
import { motion } from 'framer-motion';
import { Lock } from 'lucide-react';
import { SiMeta } from 'react-icons/si';

// Self-contained local constants — same convention already used by
// ChannelPills.jsx and HeroCtas.jsx in this folder, not an omission.
const MS_PER_SECOND = 1000;
const HERO_EASE = [0.22, 1, 0.36, 1];
const HERO_ENTRANCE_DURATION_S = 0.5;
const HERO_TRUST_BADGES_DELAY_MS = 750;
const TRUST_BADGE_ICON_SIZE = 14;

const fadeUpVariants = {
  hidden: { opacity: 0, y: 12 },
  visible: { opacity: 1, y: 0 },
};

const TRUST_BADGE_CLASS =
  'inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300';

// Confidence signals below the hero's channel pills — a distinct conceptual
// unit from HeroCtas.jsx's action buttons, so it lives in its own file
// instead of growing HeroCtas past the project's 30-line function limit.
export default function TrustBadges() {
  return (
    <motion.div
      variants={fadeUpVariants}
      initial="hidden"
      animate="visible"
      transition={{ delay: HERO_TRUST_BADGES_DELAY_MS / MS_PER_SECOND, duration: HERO_ENTRANCE_DURATION_S, ease: HERO_EASE }}
      className="flex flex-wrap items-center gap-2 mt-6"
    >
      <span className={TRUST_BADGE_CLASS}>
        <SiMeta size={TRUST_BADGE_ICON_SIZE} className="shrink-0 text-slate-500 dark:text-slate-400" aria-hidden="true" />
        Meta Business Partner
      </span>
      <span className={TRUST_BADGE_CLASS}>
        <Lock size={TRUST_BADGE_ICON_SIZE} className="shrink-0 text-slate-500 dark:text-slate-400" aria-hidden="true" />
        Conexión segura SSL
      </span>
    </motion.div>
  );
}
