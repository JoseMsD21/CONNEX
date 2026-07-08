import React from 'react';
import { motion } from 'framer-motion';
import {
  SiWhatsapp,
  SiTelegram,
  SiInstagram,
  SiFacebook,
  SiShopify,
  SiHubspot,
  SiSalesforce,
  SiGmail,
  SiZapier,
  SiStripe,
} from 'react-icons/si';

const INTEGRATION_ICON_SIZE = 32;
const MS_PER_SECOND = 1000;
const INTEGRATIONS_STAGGER_MS = 60;
const INTEGRATIONS_ENTRANCE_DURATION_S = 0.4;
const INTEGRATIONS_EASE = [0.22, 1, 0.36, 1];
const SCROLL_VIEWPORT = { once: true, margin: '-50px' };

const fadeUpVariants = {
  hidden: { opacity: 0, y: 16 },
  visible: { opacity: 1, y: 0 },
};

// Official brand hex values (Simple Icons). WhatsApp/Telegram/Instagram
// match the same hex already used in frontend/src/data/channelCatalog.js.
const INTEGRATIONS = [
  { Icon: SiWhatsapp, name: 'WhatsApp', color: '#25D366' },
  { Icon: SiTelegram, name: 'Telegram', color: '#26A5E4' },
  { Icon: SiInstagram, name: 'Instagram', color: '#E1306C' },
  { Icon: SiFacebook, name: 'Facebook', color: '#1877F2' },
  { Icon: SiShopify, name: 'Shopify', color: '#7AB55C' },
  { Icon: SiHubspot, name: 'HubSpot', color: '#FF7A59' },
  { Icon: SiSalesforce, name: 'Salesforce', color: '#00A1E0' },
  { Icon: SiGmail, name: 'Gmail', color: '#EA4335' },
  { Icon: SiZapier, name: 'Zapier', color: '#FF4A00' },
  { Icon: SiStripe, name: 'Stripe', color: '#635BFF' },
];

// Logo tile — grayscale by default, reveals its brand color on hover of the
// whole tile (group-hover), matching the "logo wall" pattern from the spec.
// Enters on scroll, staggered by index (INTEGRATIONS_STAGGER_MS apart) — the
// tightest stagger of the three grids since there are 10 tiles to move through.
function IntegrationTile({ Icon, name, color, index }) {
  return (
    <motion.div
      className="group flex flex-col items-center gap-2 p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-indigo-300 dark:hover:border-indigo-500 transition-colors"
      variants={fadeUpVariants}
      initial="hidden"
      whileInView="visible"
      viewport={SCROLL_VIEWPORT}
      transition={{
        delay: (index * INTEGRATIONS_STAGGER_MS) / MS_PER_SECOND,
        duration: INTEGRATIONS_ENTRANCE_DURATION_S,
        ease: INTEGRATIONS_EASE,
      }}
    >
      <Icon size={INTEGRATION_ICON_SIZE} style={{ color }} className="grayscale group-hover:grayscale-0 transition" />
      <span className="text-xs text-slate-500 dark:text-slate-400">{name}</span>
    </motion.div>
  );
}

export default function IntegrationsSection() {
  return (
    <section className="py-16 md:py-20 px-4 sm:px-6 bg-white dark:bg-slate-900">
      <div className="max-w-5xl mx-auto text-center">
        <h2 className="text-3xl md:text-4xl font-bold text-slate-900 dark:text-white">
          Conecta con tus herramientas favoritas
        </h2>
        <div className="mt-12 grid grid-cols-2 sm:grid-cols-5 gap-4">
          {INTEGRATIONS.map((integration, index) => (
            <IntegrationTile key={integration.name} {...integration} index={index} />
          ))}
        </div>
      </div>
    </section>
  );
}
