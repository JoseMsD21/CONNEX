import React from 'react';
import { motion } from 'framer-motion';

const MS_PER_SECOND = 1000;
const HERO_EASE = [0.22, 1, 0.36, 1];
const HERO_MOCKUP_DELAY_MS = 800;
const HERO_MOCKUP_ENTRANCE_DURATION_S = 0.6;
const HERO_MOCKUP_INITIAL_SCALE = 0.93;
const HERO_MOCKUP_HOVER_Y = -4;
const HERO_MOCKUP_HOVER_STIFFNESS = 300;

// Illustrative-only data for the static dashboard preview below — no
// service calls, no state, nothing here talks to the real Inbox.
const CONVERSATIONS = [
  { initials: 'MG', name: 'María González', lastMessage: 'Hola, quisiera saber el estado de mi pedido...' },
  { initials: 'CR', name: 'Carlos Ramírez', lastMessage: '¿Tienen envío a Medellín?' },
  { initials: 'LP', name: 'Laura Pérez', lastMessage: 'Gracias por la ayuda, todo perfecto' },
  { initials: 'AT', name: 'Andrés Torres', lastMessage: 'Necesito hablar con un agente humano' },
];

const CHAT_MESSAGES = [
  { from: 'contact', text: '¿Cuánto demora el envío a Bogotá?' },
  { from: 'agent', text: 'Normalmente 2-3 días hábiles dentro de la ciudad.' },
  { from: 'contact', text: 'Perfecto, ¡gracias!' },
];

// Narrow simulated sidebar rail — purely decorative, echoes the shape of
// the real Sidebar.jsx without reusing its navigation logic.
function MockupSidebarRail() {
  return (
    <div className="hidden sm:flex flex-col items-center gap-3 w-12 py-4 bg-slate-50 dark:bg-slate-900/60 border-r border-slate-200 dark:border-slate-700">
      {[0, 1, 2, 3].map((rowIndex) => (
        <div key={rowIndex} className="w-7 h-7 rounded-lg bg-slate-200 dark:bg-slate-700" />
      ))}
    </div>
  );
}

// One simulated row in the conversation list, avatar + name + truncated last message.
function MockupConversationRow({ initials, name, lastMessage }) {
  return (
    <div className="flex items-center gap-2 px-3 py-2 rounded-lg">
      <div className="w-8 h-8 shrink-0 rounded-full bg-indigo-100 dark:bg-indigo-900/40 text-indigo-600 dark:text-indigo-300 text-xs font-semibold flex items-center justify-center">
        {initials}
      </div>
      <div className="min-w-0">
        <p className="text-sm font-medium text-slate-800 dark:text-slate-100 truncate">{name}</p>
        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{lastMessage}</p>
      </div>
    </div>
  );
}

// Simulated chat bubble, aligned by sender like the real Inbox.jsx.
function MockupChatBubble({ from, text }) {
  const isAgent = from === 'agent';
  return (
    <div className={`flex ${isAgent ? 'justify-end' : 'justify-start'}`}>
      <div
        className={`max-w-[75%] px-3 py-2 rounded-xl text-xs ${
          isAgent
            ? 'bg-indigo-600 text-white'
            : 'bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
        }`}
      >
        {text}
      </div>
    </div>
  );
}

// Floating badge overlapping the mockup's bottom-right corner, hinting at
// the real AiSuggestionsPanel used in Inbox.jsx.
function MockupAiBadge() {
  return (
    <div className="absolute -bottom-4 right-4 sm:right-8 px-3 py-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-lg text-xs font-medium text-slate-700 dark:text-slate-200 transition-opacity">
      🤖 IA sugiriendo respuesta…
    </div>
  );
}

// Static, non-interactive preview of the CONNEX dashboard for the hero's
// right column. Entrance (scaleUp+fadeUp, delayed last in the hero sequence)
// and hover (subtle lift) both live on this single motion node — see
// docs/UX_SPEC_VISUAL_IDENTITY.md §4.4.
export default function HeroMockup() {
  return (
    <motion.div
      className="relative mt-12 md:mt-0"
      initial={{ opacity: 0, y: 12, scale: HERO_MOCKUP_INITIAL_SCALE }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{
        delay: HERO_MOCKUP_DELAY_MS / MS_PER_SECOND,
        duration: HERO_MOCKUP_ENTRANCE_DURATION_S,
        ease: HERO_EASE,
      }}
      whileHover={{ y: HERO_MOCKUP_HOVER_Y, transition: { type: 'spring', stiffness: HERO_MOCKUP_HOVER_STIFFNESS } }}
    >
      <div className="flex rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 drop-shadow-2xl overflow-hidden">
        <MockupSidebarRail />
        <div className="flex-1 grid grid-cols-1 sm:grid-cols-5">
          <div className="sm:col-span-2 border-r border-slate-200 dark:border-slate-700 p-2 space-y-1">
            {CONVERSATIONS.map((conversation) => (
              <MockupConversationRow key={conversation.initials} {...conversation} />
            ))}
          </div>
          <div className="sm:col-span-3 p-4 space-y-2">
            {CHAT_MESSAGES.map((message, index) => (
              <MockupChatBubble key={index} {...message} />
            ))}
          </div>
        </div>
      </div>
      <MockupAiBadge />
    </motion.div>
  );
}
