import React, { useState } from 'react';
import { MessageCircle, Users, Settings, BarChart3, TrendingUp, LineChart, LogOut, Plus, AlertTriangle, X, BookOpen, Zap, FileText, Megaphone } from 'lucide-react';
import { useSettings } from '../context/SettingsContext';
import authService from '../services/authService';

// Roles allowed to see items marked adminOnly (per docs/ROLES_AND_PERMISSIONS.md §4:
// "Configurar IA y workflows" — owner/admin únicamente).
const ADMIN_ROLES = new Set(['owner', 'admin']);

// Returns the current user's tenant role, falling back to 'viewer' (most restrictive)
// when it is unavailable — same safe-default pattern used in Settings.jsx.
const getCurrentTenantRole = () => authService.getUser()?.tenantRole || 'viewer';

// Full nav item list. Only 'automations' carries adminOnly:true — it is the sole item
// with an explicit owner/admin-only restriction in the roles matrix. Items like
// reports/analytics/pqr/contacts/knowledge-base/campaigns/pipeline are readable by all
// roles per the matrix (viewer is read-only, not blocked from viewing), so they are not
// restricted here — restricting them without a documented basis would hide navigation
// that viewer/agent roles are actually entitled to use.
const MENU_ITEMS = [
  { id: 'inbox',          icon: MessageCircle, labelKey: 'nav.inbox' },
  { id: 'contacts',       icon: Users,         labelKey: 'nav.contacts' },
  { id: 'pqr',            icon: FileText,      labelKey: 'nav.pqr' },
  { id: 'pipeline',       icon: TrendingUp,    labelKey: 'nav.pipeline' },
  { id: 'campaigns',      icon: Megaphone,     labelKey: 'nav.campaigns' },
  { id: 'reports',        icon: BarChart3,     labelKey: 'nav.reports' },
  { id: 'analytics',      icon: LineChart,     labelKey: 'nav.analytics' },
  { id: 'knowledge-base', icon: BookOpen,      labelKey: 'nav.knowledge' },
  { id: 'automations',    icon: Zap,           labelKey: 'nav.automations', adminOnly: true },
  { id: 'settings',       icon: Settings,      labelKey: 'nav.settings' },
];

// Sidebar renders as a permanent rail on md+ screens.
// On small screens it slides in from the left as an overlay drawer.
export default function Sidebar({ setCurrentView, currentView, onLogout, isOpen, onClose }) {
  const { t, settings } = useSettings();
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

  const isAdminOrOwner = ADMIN_ROLES.has(getCurrentTenantRole());
  const menuItems = MENU_ITEMS.filter((item) => !item.adminOnly || isAdminOrOwner);

  // Navigate and close the mobile drawer in a single action
  const handleNavigate = (viewId) => {
    setCurrentView(viewId);
    onClose?.();
  };

  return (
    <>
      {/* Mobile overlay backdrop — visible only when drawer is open on small screens */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/60 z-20 md:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside className={`fixed inset-y-0 left-0 z-30 w-72 bg-gradient-to-b from-slate-900 to-slate-800 shadow-lg flex flex-col border-r border-slate-700 transform transition-transform duration-300 ease-in-out md:relative md:translate-x-0 md:z-auto md:flex-shrink-0 ${isOpen ? 'translate-x-0' : '-translate-x-full'}`}>

        {/* Logo row — includes close button for mobile */}
        <div className="p-6 font-bold text-2xl border-b border-slate-700 flex items-center gap-3">
          <div className="w-10 h-10 bg-gradient-to-br from-indigo-500 to-indigo-600 rounded-lg flex items-center justify-center shrink-0">
            <MessageCircle size={24} className="text-white" />
          </div>
          <span className="flex-1 bg-gradient-to-r from-indigo-400 to-indigo-600 bg-clip-text text-transparent">
            CONNEX
          </span>
          {/* Close button only visible on mobile */}
          <button
            onClick={onClose}
            className="md:hidden p-1.5 rounded-lg hover:bg-slate-700 text-slate-400 hover:text-white transition"
            aria-label="Cerrar menú"
          >
            <X size={18} />
          </button>
        </div>

        {/* Main Navigation */}
        <nav className="flex-1 p-4 space-y-2 overflow-y-auto">
          {menuItems.map(({ id, icon: Icon, labelKey }) => {
            const isActive = currentView === id;
            return (
              <button
                key={id}
                onClick={() => handleNavigate(id)}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg transition ${
                  isActive
                    ? 'bg-indigo-600 text-white shadow-lg'
                    : 'text-slate-300 hover:bg-slate-700'
                }`}
              >
                <Icon size={20} />
                <span className="font-semibold">{t(labelKey)}</span>
              </button>
            );
          })}

          {/* Channels */}
          <div className="mt-8 pt-4 border-t border-slate-700">
            <h3 className="uppercase text-xs tracking-wider text-slate-500 mb-3 px-4 font-semibold">
              {t('nav.channels')}
            </h3>
            <div className="space-y-2 px-2">
              <button
                onClick={() => handleNavigate('settings')}
                className="w-full text-left px-4 py-2 rounded-lg transition text-sm flex items-center gap-2 text-slate-400 hover:text-white hover:bg-slate-700"
              >
                <span className="w-2 h-2 bg-green-500 rounded-full shrink-0" />
                WhatsApp
              </button>
              <button
                onClick={() => handleNavigate('settings')}
                className="w-full text-left px-4 py-2 rounded-lg transition text-sm flex items-center gap-2 text-slate-400 hover:text-white hover:bg-slate-700"
              >
                <span className="w-2 h-2 bg-indigo-400 rounded-full shrink-0" />
                Telegram
              </button>
              {['Facebook', 'Email'].map((channel) => (
                <button
                  key={channel}
                  className="w-full text-left px-4 py-2 rounded-lg text-sm cursor-not-allowed flex items-center gap-2 text-slate-400"
                  disabled
                >
                  <span className="w-2 h-2 bg-slate-600 rounded-full shrink-0" />
                  <span className="flex-1">{channel}</span>
                  <span className="bg-slate-700 text-slate-400 text-[10px] px-1.5 py-0.5 rounded">Próximamente</span>
                </button>
              ))}
            </div>
            <button
              onClick={() => handleNavigate('settings')}
              className="w-full flex items-center gap-2 px-4 py-2 mt-2 text-indigo-400 hover:text-indigo-300 transition text-sm"
            >
              <Plus size={16} />
              {t('nav.addChannel')}
            </button>
          </div>

          {/* Status filters */}
          <div className="mt-6 pt-4 border-t border-slate-700">
            <h3 className="uppercase text-xs tracking-wider text-slate-500 mb-3 px-4 font-semibold">
              {t('nav.status.label')}
            </h3>
            <div className="space-y-2 px-2 text-sm">
              {[
                { dot: 'bg-orange-500', labelKey: 'nav.status.new' },
                { dot: 'bg-yellow-500', labelKey: 'nav.status.progress' },
                { dot: 'bg-green-500',  labelKey: 'nav.status.resolved' },
              ].map(({ dot, labelKey }) => (
                <div
                  key={labelKey}
                  className="flex items-center gap-2 px-4 py-2 rounded-lg hover:bg-slate-700 transition cursor-pointer"
                >
                  <span className={`w-2 h-2 ${dot} rounded-full`} />
                  <span className="text-slate-300">{t(labelKey)}</span>
                </div>
              ))}
            </div>
          </div>
        </nav>

        {/* Bottom section */}
        <div className="p-4 border-t border-slate-700 space-y-3">
          <div className="p-3 bg-slate-700 rounded-lg">
            <p className="text-sm text-slate-300 font-semibold mb-1">
              {settings.companyName || 'Mi Empresa'}
            </p>
            <p className="text-xs text-slate-400">{settings?.plan || 'Plan Free'}</p>
          </div>

          {showLogoutConfirm ? (
            <div className="p-3 bg-slate-800 border border-red-800/60 rounded-lg space-y-2">
              <div className="flex items-center gap-2 text-red-400 text-xs font-semibold">
                <AlertTriangle size={14} />
                ¿Cerrar sesión?
              </div>
              <div className="flex gap-2">
                <button
                  onClick={onLogout}
                  className="flex-1 py-1.5 bg-red-700 hover:bg-red-600 text-white rounded-md text-xs font-semibold transition"
                >
                  Sí, salir
                </button>
                <button
                  onClick={() => setShowLogoutConfirm(false)}
                  className="flex-1 py-1.5 bg-slate-700 hover:bg-slate-600 text-slate-300 rounded-md text-xs font-semibold transition"
                >
                  Cancelar
                </button>
              </div>
            </div>
          ) : (
            <button
              onClick={() => setShowLogoutConfirm(true)}
              className="w-full flex items-center justify-center gap-2 px-4 py-2 hover:bg-red-900/30 hover:text-red-400 rounded-lg text-slate-300 transition text-sm"
            >
              <LogOut size={16} />
              {t('nav.logout')}
            </button>
          )}
        </div>
      </aside>
    </>
  );
}
