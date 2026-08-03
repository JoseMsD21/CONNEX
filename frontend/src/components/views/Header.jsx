import React, { useState, useEffect } from 'react';
import { Search, Menu, Circle } from 'lucide-react';
import UserMenu from '../ui/UserMenu';
import TenantSwitcher from './TenantSwitcher';
import NotificationsBell from '../ui/NotificationsBell';
import ConnexLogo from '../ui/ConnexLogo';
import ThemeToggle from '../ui/ThemeToggle';
import authService from '../../services/authService';
import agentStatusService from '../../services/agentStatusService';
import { socketService } from '../../services/socketService';

const HEADER_LOGO_SIZE = 24;

const VIEW_TITLES = {
  inbox: 'Bandeja de Entrada',
  contacts: 'Contactos',
  settings: 'Configuración',
  reports: 'Reportes',
  analytics: 'Analytics',
  pqr: 'PQR',
  'knowledge-base': 'Base de Conocimiento',
  automations: 'Automatizaciones',
  'whatsapp-setup': 'Configuración de WhatsApp',
};

// Agent availability status configuration
const AGENT_STATUS_META = {
  online:  { label: 'Disponible',     dotColor: 'bg-green-500',  textColor: 'text-green-400' },
  away:    { label: 'Ausente',         dotColor: 'bg-yellow-500', textColor: 'text-yellow-400' },
  offline: { label: 'No disponible',  dotColor: 'bg-red-500',    textColor: 'text-red-400' },
};

function AgentStatusDropdown() {
  const [currentStatus, setCurrentStatus] = useState(agentStatusService.getStoredStatus);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  // Load the real status from the backend on mount.
  // Falls back to the localStorage value already set by useState initial value.
  useEffect(() => {
    let cancelled = false;
    const loadStatus = async () => {
      try {
        const data = await agentStatusService.getStatus();
        if (!cancelled && data?.status) {
          setCurrentStatus(data.status);
          agentStatusService.cacheStatus(data.status);
        }
      } catch {
        // Graceful fallback: keep localStorage value already set by useState initial value
      }
    };
    loadStatus();
    return () => { cancelled = true; };
  }, []);

  // Sync status when the same user changes it from another device or tab.
  useEffect(() => {
    const currentUser = authService.getUser();
    const currentMemberId = currentUser?.sub || currentUser?.id;
    if (!currentMemberId) return;

    const offStatusChanged = socketService.onAgentStatusChanged(({ memberId, newStatus }) => {
      if (memberId === currentMemberId && newStatus) {
        setCurrentStatus(newStatus);
        agentStatusService.cacheStatus(newStatus);
      }
    });
    return () => offStatusChanged();
  }, []);

  const handleSelect = async (status) => {
    if (status === currentStatus) { setOpen(false); return; }
    setSaving(true);
    try {
      await agentStatusService.updateStatus(status);
      setCurrentStatus(status);
    } catch {
      // Status update is best-effort; UI still reflects the attempted change
    } finally {
      setSaving(false);
      setOpen(false);
    }
  };

  const meta = AGENT_STATUS_META[currentStatus] || AGENT_STATUS_META.online;

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((prev) => !prev)}
        disabled={saving}
        className="flex items-center gap-2 px-3 py-1.5 bg-slate-700 hover:bg-slate-600 rounded-lg transition text-sm disabled:opacity-60"
        aria-label="Estado del agente"
      >
        <Circle size={10} className={`${meta.dotColor} fill-current shrink-0`} />
        <span className={`font-medium ${meta.textColor} hidden sm:inline`}>{meta.label}</span>
      </button>

      {open && (
        <>
          {/* Click-away overlay */}
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} aria-hidden="true" />
          <div
            role="menu"
            aria-label="Cambiar estado del agente"
            className="absolute right-0 top-full mt-1 w-44 bg-slate-800 border border-slate-700 rounded-lg shadow-xl z-40 overflow-hidden"
          >
            {Object.entries(AGENT_STATUS_META).map(([status, { label, dotColor, textColor }]) => (
              <button
                key={status}
                role="menuitem"
                onClick={() => handleSelect(status)}
                className={`w-full flex items-center gap-2.5 px-4 py-2.5 text-sm hover:bg-slate-700 transition ${
                  status === currentStatus ? 'bg-slate-700/60' : ''
                }`}
              >
                <Circle size={10} className={`${dotColor} fill-current shrink-0`} />
                <span className={textColor}>{label}</span>
                {status === currentStatus && <span className="ml-auto text-xs text-slate-500">activo</span>}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

export default function Header({
  currentView,
  searchTerm,
  setSearchTerm,
  filterStatus,
  setFilterStatus,
  onLogout,
  onSettings,
  onMenuToggle,
  onOpenCommandPalette,
}) {
  const title = VIEW_TITLES[currentView] || 'Bandeja de Entrada';
  const user = authService.getUser();

  return (
    <div className="bg-slate-800 border-b border-slate-700 p-4 sticky top-0 z-10">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          {/* Hamburger button — only visible on mobile */}
          <button
            onClick={onMenuToggle}
            className="md:hidden p-2 hover:bg-slate-700 rounded-lg transition"
            aria-label="Abrir menú"
          >
            <Menu size={20} className="text-slate-300" />
          </button>
          {/* Brand mark — mobile only; the desktop Sidebar rail already shows it permanently */}
          <ConnexLogo variant="full" size={HEADER_LOGO_SIZE} className="md:hidden" />
          <h1 className="text-2xl font-bold">{title}</h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={onOpenCommandPalette}
            className="flex items-center gap-2 px-3 py-1.5 bg-slate-700 hover:bg-slate-600 rounded-lg transition text-sm text-slate-400 hover:text-slate-200"
            aria-label="Abrir buscador de comandos"
          >
            <Search size={16} />
            <span className="hidden lg:inline">Buscar</span>
            <kbd className="hidden lg:inline ml-1 text-xs font-mono bg-slate-800 border border-slate-600 rounded px-1.5 py-0.5 text-slate-500">Ctrl K</kbd>
          </button>
          <AgentStatusDropdown />
          <ThemeToggle />
          <NotificationsBell />
          {user?.tenantId && <TenantSwitcher />}
          <UserMenu onLogout={onLogout} onSettings={onSettings} />
        </div>
      </div>

      {(currentView === 'inbox' || currentView === 'contacts') && (
        <div className="flex items-center gap-4">
          <div className="flex-1 relative">
            <Search size={18} className="absolute left-3 top-3 text-slate-400" />
            <input
              type="text"
              placeholder={currentView === 'inbox' ? 'Buscar conversaciones...' : 'Buscar contactos...'}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white placeholder-slate-400 focus:outline-none focus:border-indigo-500"
            />
          </div>

          {currentView === 'inbox' && (
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="px-4 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white focus:outline-none focus:border-indigo-500"
            >
              <option value="all">Todas</option>
              <option value="open">Abiertas</option>
              <option value="closed">Resueltas</option>
              <option value="pending">En espera</option>
            </select>
          )}
        </div>
      )}
    </div>
  );
}
