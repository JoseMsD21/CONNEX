import React from 'react';

// Brand hex values reused from frontend/src/data/channelCatalog.js so the
// dots match the exact colors already used in the channel catalog UI.
const CHANNELS = [
  { name: 'WhatsApp', dotColor: '#25D366' },
  { name: 'Telegram', dotColor: '#26A5E4' },
  { name: 'Instagram', dotColor: '#E1306C' },
  { name: 'Facebook', dotColor: '#1877F2' },
  { name: 'Email', dotColor: '#64748B' },
];

// Small pill row below the hero CTAs, showing which channels CONNEX
// unifies. Each pill carries a subtle brand-colored dot so visitors
// recognize their own channels at a glance.
export default function ChannelPills() {
  return (
    <div className="flex flex-wrap items-center gap-2 mt-6">
      {CHANNELS.map((channel) => (
        <span
          key={channel.name}
          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300"
        >
          <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: channel.dotColor }} />
          {channel.name}
        </span>
      ))}
    </div>
  );
}
