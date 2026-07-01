import React, { useState } from 'react';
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
        {renderView()}
      </div>
    </div>
  );
}
