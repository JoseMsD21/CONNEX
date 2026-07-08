import React from 'react';
import { motion } from 'framer-motion';

// Brand hex values reused from frontend/src/data/channelCatalog.js so the
// dots match the exact colors already used in the channel catalog UI.
const CHANNELS = [
  { name: 'WhatsApp', dotColor: '#25D366' },
  { name: 'Telegram', dotColor: '#26A5E4' },
  { name: 'Instagram', dotColor: '#E1306C' },
  { name: 'Facebook', dotColor: '#1877F2' },
  { name: 'Email', dotColor: '#64748B' },
];

const MS_PER_SECOND = 1000;
const HERO_EASE = [0.22, 1, 0.36, 1];
const HERO_ENTRANCE_DURATION_S = 0.5;
const CHANNEL_PILLS_DELAY_MS = 650;

const fadeUpVariants = {
  hidden: { opacity: 0, y: 12 },
  visible: { opacity: 1, y: 0 },
};

// Small pill row below the hero CTAs, showing which channels CONNEX
// unifies. Each pill carries a subtle brand-colored dot so visitors
// recognize their own channels at a glance.
export default function ChannelPills() {
  return (
    <motion.div
      variants={fadeUpVariants}
      initial="hidden"
      animate="visible"
      transition={{ delay: CHANNEL_PILLS_DELAY_MS / MS_PER_SECOND, duration: HERO_ENTRANCE_DURATION_S, ease: HERO_EASE }}
      className="flex flex-wrap items-center gap-2 mt-6"
    >
      {CHANNELS.map((channel) => (
        <span
          key={channel.name}
          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300"
        >
          <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: channel.dotColor }} />
          {channel.name}
        </span>
      ))}
    </motion.div>
  );
}
