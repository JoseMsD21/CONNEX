import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import Inbox from './Inbox';
import Contacts from './Contacts';
import Settings from './Settings';
import Reports from './Reports';
import Analytics from './Analytics';
import PQR from './PQR';
import Header from './Header';
import WhatsAppSetup from './WhatsAppSetup';
import ChannelStatusPanel from './ChannelStatusPanel';
import KnowledgeBase from './KnowledgeBase';
import Workflows from './Workflows';
import Pipeline from './Pipeline';
import Campaigns from './Campaigns';

// VISUAL-04 — view-switch transition timing. Named constants avoid magic
// numbers scattered across the motion props below.
const VIEW_TRANSITION_DURATION = 0.2; // seconds
const VIEW_TRANSITION_EASING = [0.22, 1, 0.36, 1];
const VIEW_TRANSITION_Y_OFFSET = 12; // px the incoming view rises from

// Framer Motion variants for the per-view fade/rise transition.
// Defined once outside the component so the object identity is stable
// across renders (avoids re-creating it on every Dashboard re-render).
const VIEW_TRANSITION_VARIANTS = {
  initial: { opacity: 0, y: VIEW_TRANSITION_Y_OFFSET },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -VIEW_TRANSITION_Y_OFFSET },
};

export default function Dashboard({ currentView = 'inbox', setCurrentView, onLogout, onMenuToggle }) {
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');

  const handleSettings = () => setCurrentView?.('settings');

  const renderView = () => {
    switch (currentView) {
      case 'inbox':
        return <Inbox searchTerm={searchTerm} filterStatus={filterStatus} onNavigateToSettings={() => setCurrentView?.('settings')} />;
      case 'contacts':
        return <Contacts searchTerm={searchTerm} />;
      case 'settings':
        return <Settings setCurrentView={setCurrentView} />;
      case 'reports':
        return <Reports />;
      case 'analytics':
        return <Analytics />;
      case 'pqr':
        return <PQR />;
      case 'whatsapp-setup':
        return <WhatsAppSetup onBack={() => setCurrentView?.('settings')} />;
      case 'knowledge-base':
        return <KnowledgeBase />;
      case 'automations':
        return <Workflows />;
      case 'pipeline':
        return <Pipeline />;
      case 'campaigns':
        return <Campaigns />;
      default:
        return <Inbox searchTerm={searchTerm} filterStatus={filterStatus} onNavigateToSettings={() => setCurrentView?.('settings')} />;
    }
  };

  return (
    <div className="flex flex-col h-full">
      <Header
        currentView={currentView}
        searchTerm={searchTerm}
        setSearchTerm={setSearchTerm}
        filterStatus={filterStatus}
        setFilterStatus={setFilterStatus}
        onLogout={onLogout}
        onSettings={handleSettings}
        onMenuToggle={onMenuToggle}
      />
      {currentView === 'inbox' && <ChannelStatusPanel />}
      <div className="flex-1 overflow-auto">
        <AnimatePresence mode="wait">
          <motion.div
            key={currentView}
            variants={VIEW_TRANSITION_VARIANTS}
            initial="initial"
            animate="animate"
            exit="exit"
            transition={{ duration: VIEW_TRANSITION_DURATION, ease: VIEW_TRANSITION_EASING }}
            className="h-full"
          >
            {renderView()}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
