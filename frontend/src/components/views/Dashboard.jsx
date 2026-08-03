import React, { useEffect, useState, Suspense, lazy } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import Header from './Header';
// UX-APP-11: WhatsAppSetup stays a static import — it is a secondary view
// opened only from Settings, not part of the initial-load bundle priority
// this ticket targets, and converting it would expand scope unnecessarily.
import WhatsAppSetup from './WhatsAppSetup';
import ChannelStatusPanel from './ChannelStatusPanel';
import CommandPalette from '../ui/CommandPalette';
import Spinner from '../ui/Spinner';
import { recordRecentView } from '../../utils/recentViews';

// UX-APP-11: code-split the 10 heaviest views so the initial Dashboard
// bundle only ships the shell (Header, Sidebar, CommandPalette) plus
// whichever view the user actually lands on. Each view is fetched on
// first navigation and cached by the browser/Vite runtime afterwards.
const Inbox = lazy(() => import('./Inbox'));
const Contacts = lazy(() => import('./Contacts'));
const Reports = lazy(() => import('./Reports'));
const Analytics = lazy(() => import('./Analytics'));
const KnowledgeBase = lazy(() => import('./KnowledgeBase'));
const Workflows = lazy(() => import('./Workflows'));
const Pipeline = lazy(() => import('./Pipeline'));
const Campaigns = lazy(() => import('./Campaigns'));
const PQR = lazy(() => import('./PQR'));
const Settings = lazy(() => import('./Settings'));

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

// Ctrl/Cmd+K is the platform-standard command-palette shortcut. Checking
// event.key (not event.code) keeps it working across keyboard layouts.
const isCommandPaletteShortcut = (event) =>
  (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k';

export default function Dashboard({ currentView = 'inbox', setCurrentView, onLogout, onMenuToggle }) {
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);

  const handleSettings = () => setCurrentView?.('settings');
  const openCommandPalette = () => setIsCommandPaletteOpen(true);
  const closeCommandPalette = () => setIsCommandPaletteOpen(false);

  // UX-APP-02: the palette only makes sense with an active session — it
  // navigates between dashboard views and can trigger logout — so its state
  // and global shortcut live here (Dashboard.jsx), not in App.jsx where no
  // session is guaranteed yet.
  useEffect(() => {
    const handleKeyDown = (event) => {
      if (!isCommandPaletteShortcut(event)) return;
      event.preventDefault();
      setIsCommandPaletteOpen(true);
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Recorded on every view change regardless of how navigation happened
  // (Sidebar click, palette selection, programmatic redirect) — the palette
  // itself never writes to this list, only reads from it on open.
  useEffect(() => {
    recordRecentView(currentView);
  }, [currentView]);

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
        onOpenCommandPalette={openCommandPalette}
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
            <Suspense fallback={<div className="flex items-center justify-center h-full"><Spinner size="lg" /></div>}>
              {renderView()}
            </Suspense>
          </motion.div>
        </AnimatePresence>
      </div>
      <CommandPalette
        isOpen={isCommandPaletteOpen}
        onClose={closeCommandPalette}
        setCurrentView={setCurrentView}
        onLogout={onLogout}
      />
    </div>
  );
}
