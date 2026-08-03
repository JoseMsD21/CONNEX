import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { MessageCircle, Users, Settings, BarChart3, TrendingUp, LineChart, LogOut, Plus, AlertTriangle, X, BookOpen, Zap, FileText, Megaphone, HelpCircle } from 'lucide-react';
import { useSettings } from '../../context/SettingsContext';
import authService from '../../services/authService';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import ConnexLogo from '../ui/ConnexLogo';

const SIDEBAR_LOGO_SIZE = 28;

// VISUAL-04 — mobile drawer motion tuning.
// SIDEBAR_DRAWER_WIDTH_PX mirrors Tailwind's `w-72` (72 * 4px base unit),
// so the drawer starts fully off-screen to the left before sliding in.
const SIDEBAR_DRAWER_WIDTH_PX = 288;
// The backdrop's className carries no alpha (plain `bg-black`) — framer-motion
// owns 100% of the opacity via this constant. CSS composes `opacity` on top of
// a color's own alpha channel multiplicatively, so pairing this animated
// opacity with a `bg-black/60` class would have rendered at 0.6 * 0.6 = 0.36,
// a silent regression from the original 60% backdrop (code review finding).
const SIDEBAR_BACKDROP_OPACITY = 0.6;
const SIDEBAR_NAV_HOVER_SHIFT_PX = 3;
const SIDEBAR_NAV_HOVER_SPRING = { type: 'spring', stiffness: 400 };
const SIDEBAR_DRAWER_SPRING = { type: 'spring', stiffness: 400, damping: 40 };

// Tailwind's `md` breakpoint (768px) — the point at which the sidebar switches
// from a slide-in mobile drawer to a permanent desktop rail.
const DESKTOP_BREAKPOINT_QUERY = '(min-width: 768px)';

// framer-motion writes the drawer's x-offset as an inline `transform` style,
// which always wins over Tailwind's `md:translate-x-0` class (inline styles
// beat class-based CSS regardless of breakpoint). Tracking the viewport with
// the shared useMediaQuery hook lets the component force x:0 at md+ so the
// permanent desktop rail is unaffected by the mobile `isOpen` state,
// preserving prior behavior.

// Roles allowed to see items marked adminOnly (per docs/ROLES_AND_PERMISSIONS.md §4:
// "Configurar IA y workflows" — owner/admin únicamente).
// Exported so CommandPalette.jsx (UX-APP-02) applies the exact same admin
// gate to the "Navegar"/"Recientes" groups instead of re-deriving it.
export const ADMIN_ROLES = new Set(['owner', 'admin']);

// Returns the current user's tenant role, falling back to 'viewer' (most restrictive)
// when it is unavailable — same safe-default pattern used in Settings.jsx.
export const getCurrentTenantRole = () => authService.getUser()?.tenantRole || 'viewer';

// Full nav item list. Only 'automations' carries adminOnly:true — it is the sole item
// with an explicit owner/admin-only restriction in the roles matrix. Items like
// reports/analytics/pqr/contacts/knowledge-base/campaigns/pipeline are readable by all
// roles per the matrix (viewer is read-only, not blocked from viewing), so they are not
// restricted here — restricting them without a documented basis would hide navigation
// that viewer/agent roles are actually entitled to use.
// Exported so CommandPalette.jsx (UX-APP-02) reuses this exact list for its
// "Navegar" group instead of hand-duplicating ids/icons/labels (DRY).
export const MENU_ITEMS = [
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
export default function Sidebar({ setCurrentView, currentView, onLogout, isOpen, onClose, onOpenShortcutsHelp }) {
  const { t, settings } = useSettings();
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const isDesktopViewport = useMediaQuery(DESKTOP_BREAKPOINT_QUERY);

  const isAdminOrOwner = ADMIN_ROLES.has(getCurrentTenantRole());
  const menuItems = MENU_ITEMS.filter((item) => !item.adminOnly || isAdminOrOwner);

  // Below md: slides with isOpen. At md+: always 0 — permanent rail, same as
  // the previous `md:translate-x-0` class-based override.
  const drawerOffsetX = isDesktopViewport ? 0 : (isOpen ? 0 : -SIDEBAR_DRAWER_WIDTH_PX);

  // Navigate and close the mobile drawer in a single action
  const handleNavigate = (viewId) => {
    setCurrentView(viewId);
    onClose?.();
  };

  return (
    <>
      {/* Mobile overlay backdrop — visible only when drawer is open on small screens.
          AnimatePresence lets the fade-out play before unmount instead of disappearing instantly. */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            className="fixed inset-0 bg-black z-20 md:hidden"
            onClick={onClose}
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: SIDEBAR_BACKDROP_OPACITY }}
            exit={{ opacity: 0 }}
          />
        )}
      </AnimatePresence>

      <motion.aside
        // Framer-motion moves the drawer off-screen with a `transform`, which does NOT
        // remove it from the tab order — a keyboard user tabbing through the page would
        // land on invisible nav buttons. `inert` (native attribute, no JS behavior change)
        // removes the whole subtree from focus/AT while the mobile drawer is closed.
        {...(!isDesktopViewport && !isOpen ? { inert: '' } : {})}
        className="fixed inset-y-0 left-0 z-30 w-72 bg-gradient-to-b from-slate-900 to-slate-800 shadow-lg flex flex-col border-r border-slate-700 md:relative md:z-auto md:flex-shrink-0"
        initial={false}
        animate={{ x: drawerOffsetX }}
        transition={SIDEBAR_DRAWER_SPRING}
      >

        {/* Logo row — includes close button for mobile */}
        <div className="p-6 border-b border-slate-700 flex items-center gap-3">
          <ConnexLogo variant="full" size={SIDEBAR_LOGO_SIZE} className="flex-1" />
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
              <motion.button
                key={id}
                onClick={() => handleNavigate(id)}
                whileHover={{ x: SIDEBAR_NAV_HOVER_SHIFT_PX }}
                transition={SIDEBAR_NAV_HOVER_SPRING}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg transition ${
                  isActive
                    ? 'bg-indigo-600 text-white shadow-lg'
                    : 'text-slate-300 hover:bg-slate-700'
                }`}
              >
                <Icon size={20} />
                <span className="font-semibold">{t(labelKey)}</span>
              </motion.button>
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

          {/* UX-APP-07: opens the same shortcuts reference as the global "?" shortcut */}
          <button
            onClick={onOpenShortcutsHelp}
            className="w-full flex items-center justify-center gap-2 px-4 py-2 text-slate-400 hover:text-white hover:bg-slate-700 rounded-lg transition text-sm"
          >
            <HelpCircle size={16} />
            Atajos de teclado
          </button>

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
      </motion.aside>
    </>
  );
}
