// CommandPalette.jsx — UX-APP-02: global ⌘K / Ctrl+K command palette.
//
// Uses the headless `Command` primitive from `cmdk` (NOT `Command.Dialog`)
// wrapped in our own modal shell, replicating the ConfirmModal.jsx pattern:
// fixed inset-0 backdrop, role="dialog", aria-modal, and the shared
// useFocusTrap hook. This keeps every modal in the app on one focus-trap
// implementation instead of mixing cmdk's built-in Radix dialog in for just
// this one component.
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Command } from 'cmdk';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Search, UserSearch, Megaphone, Moon, Sun, LogOut,
} from 'lucide-react';
import useFocusTrap from '../../hooks/useFocusTrap';
import { useTheme } from '../../hooks/useTheme';
import { useSettings } from '../../context/SettingsContext';
import authService from '../../services/authService';
import { MENU_ITEMS, ADMIN_ROLES } from '../views/Sidebar';
import { getRecentViews } from '../../utils/recentViews';

const COMMAND_ITEM_ICON_SIZE = 16;

// Same easing curve as Dashboard.jsx's VIEW_TRANSITION_EASING. That constant
// is not exported (Dashboard.jsx is a page-level container; importing a
// page's internals into a components/ui/ primitive would invert the
// project's layering), so the value is duplicated here under its own name
// per the UX spec's explicit fallback instruction.
const PANEL_TRANSITION_EASING = [0.22, 1, 0.36, 1];
const PANEL_TRANSITION_DURATION = 0.15; // seconds
const BACKDROP_FADE_DURATION = 0.1; // seconds

// A single result row. Shared by all three groups so the visual spec
// (icon color, selected state, truncation) only lives in one place.
function PaletteItem({ icon: Icon, label, itemValue, onSelect }) {
  return (
    <Command.Item
      value={itemValue}
      keywords={[label]}
      onSelect={onSelect}
      className="group flex items-center gap-2.5 px-3 h-10 rounded-lg text-sm cursor-pointer data-[selected=true]:bg-indigo-600/15 data-[selected=true]:text-slate-100"
    >
      <Icon
        size={COMMAND_ITEM_ICON_SIZE}
        className="text-slate-400 shrink-0 group-data-[selected=true]:text-indigo-400"
      />
      <span className="text-slate-200 flex-1 truncate">{label}</span>
    </Command.Item>
  );
}

// "Navegar" group — sourced from Sidebar.jsx's MENU_ITEMS so the palette
// never drifts out of sync with the sidebar's own navigation list.
function NavigateGroup({ isAdminOrOwner, t, onSelectView }) {
  const navItems = MENU_ITEMS.filter((item) => !item.adminOnly || isAdminOrOwner);
  return (
    <Command.Group heading="Navegar">
      {navItems.map((item) => (
        <PaletteItem
          key={item.id}
          icon={item.icon}
          label={t(item.labelKey)}
          itemValue={`nav-${item.id}`}
          onSelect={() => onSelectView(item.id)}
        />
      ))}
    </Command.Group>
  );
}

// "Acciones" group — fixed list per the UX spec (no "Nueva conversación",
// "Crear campaña" only navigates, "Cambiar tema" stays open).
function ActionsGroup({ isDarkTheme, onSelectView, onToggleTheme, onLogoutSelect }) {
  const ThemeIcon = isDarkTheme ? Sun : Moon;
  return (
    <Command.Group heading="Acciones">
      <PaletteItem
        icon={UserSearch}
        label="Buscar contacto"
        itemValue="action-search-contact"
        onSelect={() => onSelectView('contacts')}
      />
      <PaletteItem
        icon={Megaphone}
        label="Crear campaña"
        itemValue="action-create-campaign"
        onSelect={() => onSelectView('campaigns')}
      />
      <PaletteItem
        icon={ThemeIcon}
        label="Cambiar tema"
        itemValue="action-toggle-theme"
        onSelect={onToggleTheme}
      />
      <PaletteItem
        icon={LogOut}
        label="Cerrar sesión"
        itemValue="action-logout"
        onSelect={onLogoutSelect}
      />
    </Command.Group>
  );
}

// "Recientes" group — absent entirely (no heading, no container) when there
// is nothing to show, per the UX spec's "ausencia total, no placeholder".
function RecentGroup({ recentEntries, t, onSelectView }) {
  if (recentEntries.length === 0) return null;
  return (
    <Command.Group heading="Recientes">
      {recentEntries.map((item) => (
        <PaletteItem
          key={`recent-${item.id}`}
          icon={item.icon}
          label={t(item.labelKey)}
          itemValue={`recent-${item.id}`}
          onSelect={() => onSelectView(item.id)}
        />
      ))}
    </Command.Group>
  );
}

// Resolves the up-to-5 recent view ids from localStorage into full MENU_ITEMS
// entries (icon + labelKey), dropping ids that no longer exist and re-hiding
// an admin-only view (e.g. "automations") if the viewer's role changed since
// it was recorded.
function useRecentEntries(isOpen, isAdminOrOwner) {
  return useMemo(() => {
    if (!isOpen) return [];
    const menuItemsById = new Map(MENU_ITEMS.map((item) => [item.id, item]));
    return getRecentViews()
      .map((entry) => menuItemsById.get(entry.id))
      .filter((item) => item && (!item.adminOnly || isAdminOrOwner));
  }, [isOpen, isAdminOrOwner]);
}

export default function CommandPalette({ isOpen, onClose, setCurrentView, onLogout }) {
  const [search, setSearch] = useState('');
  const inputRef = useRef(null);
  const dialogRef = useRef(null);
  const { theme, toggleTheme } = useTheme();
  const { t } = useSettings();

  const tenantRole = authService.getUser()?.tenantRole || 'viewer';
  const isAdminOrOwner = ADMIN_ROLES.has(tenantRole);
  const recentEntries = useRecentEntries(isOpen, isAdminOrOwner);

  // Closes the palette and clears the search text so re-opening always
  // starts fresh (per spec: "no recordar última búsqueda").
  const closeAndReset = useCallback(() => {
    setSearch('');
    onClose();
  }, [onClose]);

  useFocusTrap(dialogRef, { isOpen, onClose: closeAndReset, initialFocusRef: inputRef });

  const handleSelectView = (viewId) => {
    setCurrentView(viewId);
    closeAndReset();
  };

  // Order matters: close the palette first, then hand off to the caller's
  // logout flow, matching the UX spec's explicit sequencing.
  const handleLogoutSelect = () => {
    closeAndReset();
    onLogout();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          className="fixed inset-0 z-50 flex justify-center items-start pt-[15vh] bg-black/60 backdrop-blur-sm"
          onClick={closeAndReset}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: BACKDROP_FADE_DURATION }}
        >
          <motion.div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-label="Buscador de comandos"
            onClick={(event) => event.stopPropagation()}
            className="bg-slate-800 border border-slate-700 rounded-xl shadow-2xl w-full max-w-xl mx-4 overflow-hidden"
            initial={{ opacity: 0, scale: 0.95, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97 }}
            transition={{ duration: PANEL_TRANSITION_DURATION, ease: PANEL_TRANSITION_EASING }}
          >
            <Command shouldFilter label="Buscador de comandos" className="flex flex-col">
              <div className="flex items-center gap-2 px-4 border-b border-slate-700">
                <Search size={18} className="text-slate-500 shrink-0" />
                <Command.Input
                  ref={inputRef}
                  value={search}
                  onValueChange={setSearch}
                  placeholder="Buscar comandos, vistas o acciones..."
                  className="w-full bg-transparent py-3.5 text-sm text-slate-100 placeholder-slate-500 focus:outline-none"
                />
              </div>
              <Command.List className="max-h-[60vh] overflow-y-auto p-2">
                <Command.Empty className="text-sm text-slate-500 text-center py-6">
                  Sin resultados
                </Command.Empty>
                <NavigateGroup isAdminOrOwner={isAdminOrOwner} t={t} onSelectView={handleSelectView} />
                <ActionsGroup
                  isDarkTheme={theme === 'dark'}
                  onSelectView={handleSelectView}
                  onToggleTheme={toggleTheme}
                  onLogoutSelect={handleLogoutSelect}
                />
                <RecentGroup recentEntries={recentEntries} t={t} onSelectView={handleSelectView} />
              </Command.List>
            </Command>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
