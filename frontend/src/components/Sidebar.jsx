import React, { useState } from 'react';
import { MessageCircle, Users, Settings, BarChart3, TrendingUp, LineChart, LogOut, Plus, AlertTriangle, X, BookOpen, Zap, FileText } from 'lucide-react';
import { useSettings } from '../context/SettingsContext';

// Sidebar renders as a permanent rail on md+ screens.
// On small screens it slides in from the left as an overlay drawer.
export default function Sidebar({ setCurrentView, currentView, onLogout, isOpen, onClose }) {
  const { t, settings } = useSettings();
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

  const menuItems = [
    { id: 'inbox',          icon: MessageCircle, labelKey: 'nav.inbox' },
    { id: 'contacts',       icon: Users,         labelKey: 'nav.contacts' },
    { id: 'pqr',            icon: FileText,      labelKey: 'nav.pqr' },
    { id: 'pipeline',       icon: TrendingUp,    labelKey: 'nav.pipeline' },
    { id: 'reports',        icon: BarChart3,     labelKey: 'nav.reports' },
    { id: 'analytics',      icon: LineChart,     labelKey: 'nav.analytics' },
    { id: 'knowledge-base', icon: BookOpen,      labelKey: 'nav.knowledge' },
    { id: 'automations',    icon: Zap,           labelKey: 'nav.automations' },
    { id: 'settings',       icon: Settings,      labelKey: 'nav.settings' },
  ];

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

      <aside className={`fixed inset-y-0 left-0 z-30 w-72 bg-gradient-to-b from-gray-900 to-gray-800 shadow-lg flex flex-col border-r border-gray-700 transform transition-transform duration-300 ease-in-out md:relative md:translate-x-0 md:z-auto md:flex-shrink-0 ${isOpen ? 'translate-x-0' : '-translate-x-full'}`}>

        {/* Logo row — includes close button for mobile */}
        <div className="p-6 font-bold text-2xl border-b border-gray-700 flex items-center gap-3">
          <div className="w-10 h-10 bg-gradient-to-br from-blue-500 to-blue-600 rounded-lg flex items-center justify-center shrink-0">
            <MessageCircle size={24} className="text-white" />
          </div>
          <span className="flex-1 bg-gradient-to-r from-blue-400 to-blue-600 bg-clip-text text-transparent">
            CONNEX
          </span>
          {/* Close button only visible on mobile */}
          <button
            onClick={onClose}
            className="md:hidden p-1.5 rounded-lg hover:bg-gray-700 text-gray-400 hover:text-white transition"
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
                    ? 'bg-blue-600 text-white shadow-lg'
                    : 'text-gray-300 hover:bg-gray-700'
                }`}
              >
                <Icon size={20} />
                <span className="font-semibold">{t(labelKey)}</span>
              </button>
            );
          })}

          {/* Channels */}
          <div className="mt-8 pt-4 border-t border-gray-700">
            <h3 className="uppercase text-xs tracking-wider text-gray-500 mb-3 px-4 font-semibold">
              {t('nav.channels')}
            </h3>
            <div className="space-y-2 px-2">
              <button
                onClick={() => handleNavigate('settings')}
                className="w-full text-left px-4 py-2 rounded-lg transition text-sm flex items-center gap-2 text-gray-400 hover:text-white hover:bg-gray-700"
              >
                <span className="w-2 h-2 bg-green-500 rounded-full shrink-0" />
                WhatsApp
              </button>
              <button
                onClick={() => handleNavigate('settings')}
                className="w-full text-left px-4 py-2 rounded-lg transition text-sm flex items-center gap-2 text-gray-400 hover:text-white hover:bg-gray-700"
              >
                <span className="w-2 h-2 bg-blue-400 rounded-full shrink-0" />
                Telegram
              </button>
              {['Facebook', 'Email'].map((channel) => (
                <button
                  key={channel}
                  className="w-full text-left px-4 py-2 text-gray-600 rounded-lg text-sm cursor-not-allowed"
                  disabled
                >
                  {channel}
                </button>
              ))}
            </div>
            <button
              onClick={() => handleNavigate('settings')}
              className="w-full flex items-center gap-2 px-4 py-2 mt-2 text-blue-400 hover:text-blue-300 transition text-sm"
            >
              <Plus size={16} />
              {t('nav.addChannel')}
            </button>
          </div>

          {/* Status filters */}
          <div className="mt-6 pt-4 border-t border-gray-700">
            <h3 className="uppercase text-xs tracking-wider text-gray-500 mb-3 px-4 font-semibold">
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
                  className="flex items-center gap-2 px-4 py-2 rounded-lg hover:bg-gray-700 transition cursor-pointer"
                >
                  <span className={`w-2 h-2 ${dot} rounded-full`} />
                  <span className="text-gray-300">{t(labelKey)}</span>
                </div>
              ))}
            </div>
          </div>
        </nav>

        {/* Bottom section */}
        <div className="p-4 border-t border-gray-700 space-y-3">
          <div className="p-3 bg-gray-700 rounded-lg">
            <p className="text-sm text-gray-300 font-semibold mb-1">
              {settings.companyName || 'Mi Empresa'}
            </p>
            <p className="text-xs text-gray-400">Plan Profesional</p>
          </div>

          {showLogoutConfirm ? (
            <div className="p-3 bg-gray-800 border border-red-800/60 rounded-lg space-y-2">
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
                  className="flex-1 py-1.5 bg-gray-700 hover:bg-gray-600 text-gray-300 rounded-md text-xs font-semibold transition"
                >
                  Cancelar
                </button>
              </div>
            </div>
          ) : (
            <button
              onClick={() => setShowLogoutConfirm(true)}
              className="w-full flex items-center justify-center gap-2 px-4 py-2 hover:bg-red-900/30 hover:text-red-400 rounded-lg text-gray-300 transition text-sm"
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
