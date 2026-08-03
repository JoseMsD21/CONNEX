// NotificationsBell.jsx — UX-APP-06 Notification Center.
// The trigger button lives here, but all data/state (load, cache, socket,
// mark-read, mark-all-read, optimistic delete) is owned by
// useNotificationsCenter.js, and the tab/icon/empty-state mapping rules
// live in notificationsPanelHelpers.js — this file only wires them to markup.
// See docs/ux-specs/UX_SPEC_NOTIFICATION_CENTER.md for the full spec.
import React, { useRef, useState } from 'react';
import { Bell, X, Trash2, Clock } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAutoAnimate } from '@formkit/auto-animate/react';
import useFocusTrap from '../../hooks/useFocusTrap';
import useNotificationsCenter from '../../hooks/useNotificationsCenter';
import {
  NOTIFICATION_TABS,
  filterNotificationsByTab,
  getEmptyStateMessage,
  getNotificationCategoryVisual,
} from './notificationsPanelHelpers';
import Spinner from './Spinner';

// Same easing curve already used by PageLayout.jsx for the public pages'
// fadeUp transition — kept for a consistent "feel" of motion across the app.
const PANEL_TRANSITION = { duration: 0.25, ease: [0.22, 1, 0.36, 1] };

// Returns a human-readable relative time string (e.g. "hace 5 minutos").
// Kept as-is from the previous dropdown version — already correct.
function formatRelativeTime(isoTimestamp) {
  if (!isoTimestamp) return '';
  const diffMs = Date.now() - new Date(isoTimestamp).getTime();
  const diffMin = Math.floor(diffMs / 60_000);
  if (diffMin < 1) return 'hace un momento';
  if (diffMin < 60) return `hace ${diffMin} minuto${diffMin === 1 ? '' : 's'}`;
  const diffHrs = Math.floor(diffMin / 60);
  if (diffHrs < 24) return `hace ${diffHrs} hora${diffHrs === 1 ? '' : 's'}`;
  const diffDays = Math.floor(diffHrs / 24);
  return `hace ${diffDays} día${diffDays === 1 ? '' : 's'}`;
}

// Renders the bell trigger button. The visual badge is suppressed while the
// panel is open (flow point 1 of the spec) but the aria-live region below it
// always announces the real unread count, independent of that suppression,
// so screen reader users never lose that information.
function NotificationsBellTrigger({ open, unreadCount, onClick }) {
  return (
    <button
      onClick={onClick}
      className="p-2 hover:bg-slate-700 rounded-lg transition relative"
      aria-label="Notificaciones"
      aria-haspopup="dialog"
      aria-expanded={open}
    >
      <Bell size={20} className="text-slate-400" />
      {!open && unreadCount > 0 && (
        <span
          aria-hidden="true"
          className="absolute top-1 right-1 min-w-[16px] h-4 px-1 bg-red-500 text-white text-xs font-bold rounded-full flex items-center justify-center leading-none"
        >
          {unreadCount > 99 ? '99+' : unreadCount}
        </span>
      )}
      <span className="sr-only" aria-live="polite">
        {unreadCount} {unreadCount === 1 ? 'notificación' : 'notificaciones'} sin leer
      </span>
    </button>
  );
}

// Sticky panel header: title + close button (receives initial focus trap).
function NotificationsPanelHeader({ onClose, closeButtonRef }) {
  return (
    <div className="flex items-center justify-between px-4 h-14 border-b border-slate-700 shrink-0">
      <h2 className="text-sm font-semibold text-white">Notificaciones</h2>
      <button
        ref={closeButtonRef}
        onClick={onClose}
        className="p-1.5 rounded-lg hover:bg-slate-700 text-slate-400 hover:text-slate-200 transition"
        aria-label="Cerrar centro de notificaciones"
      >
        <X size={16} />
      </button>
    </div>
  );
}

// Sticky tab row (category filter, same visual language as Inbox.jsx's
// FilterTabs) plus the relocated "mark all as read" action.
function NotificationsTabs({ activeTab, onTabChange, unreadCount, onMarkAllRead }) {
  return (
    <div className="flex items-center border-b border-slate-700 px-2" role="tablist">
      {NOTIFICATION_TABS.map((tab) => {
        const isActive = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            role="tab"
            aria-selected={isActive}
            onClick={() => onTabChange(tab.id)}
            className={`px-3 py-2.5 text-xs font-medium transition border-b-2 ${
              isActive
                ? 'text-indigo-400 border-indigo-500'
                : 'text-slate-500 border-transparent hover:text-slate-300'
            }`}
          >
            {tab.label}
          </button>
        );
      })}
      {unreadCount > 0 && (
        <button
          onClick={onMarkAllRead}
          className="ml-auto text-xs text-indigo-400 hover:text-indigo-300 font-medium whitespace-nowrap px-2 transition"
        >
          Marcar todas como leídas
        </button>
      )}
    </div>
  );
}

// Inline "Sí/No" confirmation shown inside a row after the trash icon is
// clicked — same low-risk-delete pattern already used by Inbox.jsx
// (confirmDeleteId), not a ConfirmModal interruption.
function NotificationDeleteConfirm({ onConfirm, onCancel }) {
  return (
    <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
      <span className="text-xs text-red-400">¿Eliminar esta notificación?</span>
      <button
        onClick={onConfirm}
        className="text-xs px-2 py-0.5 rounded bg-red-700 hover:bg-red-600 text-white transition"
      >
        Sí
      </button>
      <button
        onClick={onCancel}
        className="text-xs px-2 py-0.5 rounded bg-slate-600 hover:bg-slate-500 text-white transition"
      >
        No
      </button>
    </div>
  );
}

// A single notification row: category icon, text block (click marks it as
// read), unread dot, and a hover-revealed delete icon. The delete icon is a
// sibling of the text button, not nested inside it — a <button> inside
// another <button> is invalid HTML.
function NotificationRow({
  notification,
  isConfirmingDelete,
  onMarkRead,
  onRequestDelete,
  onConfirmDelete,
  onCancelDelete,
}) {
  const isUnread = !notification.isRead;
  const { Icon, colorClass } = getNotificationCategoryVisual(notification.type);
  const rowBackground = isUnread ? 'bg-slate-700/30' : '';

  return (
    <div
      className={`group relative flex items-start gap-2.5 px-4 py-3 border-b border-slate-700/60 transition hover:bg-slate-700/50 ${rowBackground}`}
    >
      <Icon size={16} className={`shrink-0 mt-0.5 ${colorClass}`} />

      {isConfirmingDelete ? (
        <div className="flex-1 min-w-0">
          <NotificationDeleteConfirm onConfirm={onConfirmDelete} onCancel={onCancelDelete} />
        </div>
      ) : (
        <button onClick={() => onMarkRead(notification)} className="flex-1 min-w-0 text-left">
          <p className={`text-sm font-medium ${isUnread ? 'text-white' : 'text-slate-300'}`}>
            {notification.title}
          </p>
          {notification.body && (
            <p className="text-xs text-slate-400 mt-0.5 line-clamp-2">{notification.body}</p>
          )}
          <p className="text-xs text-slate-500 mt-1">{formatRelativeTime(notification.createdAt)}</p>
        </button>
      )}

      {isUnread && !isConfirmingDelete && (
        <span className="w-2 h-2 rounded-full bg-indigo-500 shrink-0 mt-1.5" aria-hidden="true" />
      )}

      {!isConfirmingDelete && (
        <button
          onClick={() => onRequestDelete(notification.id)}
          className="p-1.5 rounded-lg opacity-0 group-hover:opacity-100 hover:bg-red-900/40 text-slate-500 hover:text-red-400 shrink-0 transition"
          aria-label="Eliminar notificación"
        >
          <Trash2 size={14} />
        </button>
      )}
    </div>
  );
}

// Scrollable list. Filtering by tab is 100% client-side (no network call per
// tab switch, same pattern as BlogPage.jsx's category filter). The
// useAutoAnimate ref sits on the single stable container — same pattern as
// Inbox.jsx's conversationListRef — so incoming/removed rows animate
// automatically without any manual animation code.
function NotificationsList({
  notifications,
  loading,
  activeTab,
  confirmDeleteId,
  onMarkRead,
  onRequestDelete,
  onConfirmDelete,
  onCancelDelete,
}) {
  const [listRef] = useAutoAnimate();
  const filtered = filterNotificationsByTab(notifications, activeTab);

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center py-8 text-slate-500 text-sm">
        <Spinner size="sm" variant="dots" />
      </div>
    );
  }

  return (
    <div ref={listRef} className="flex-1 overflow-y-auto">
      {filtered.length === 0 ? (
        <div className="flex items-center justify-center py-8 text-slate-500 text-sm">
          {getEmptyStateMessage(activeTab)}
        </div>
      ) : (
        filtered.map((notification) => (
          <NotificationRow
            key={notification.id}
            notification={notification}
            isConfirmingDelete={confirmDeleteId === notification.id}
            onMarkRead={onMarkRead}
            onRequestDelete={onRequestDelete}
            onConfirmDelete={() => onConfirmDelete(notification.id)}
            onCancelDelete={onCancelDelete}
          />
        ))
      )}
    </div>
  );
}

// Sticky footer. There is no full notification history view yet and building
// one is out of scope for this sprint, so "Ver todo" stays disabled with a
// "Próximamente" tooltip — same visual language PreciosPage.jsx uses for
// unavailable features — instead of being omitted from the design.
function NotificationsFooter() {
  return (
    <div className="flex items-center justify-center px-4 py-3 border-t border-slate-700 shrink-0">
      <button
        type="button"
        disabled
        aria-disabled="true"
        title="Esta función estará disponible próximamente"
        className="flex items-center gap-1.5 text-xs text-slate-500 cursor-not-allowed"
      >
        <Clock size={12} />
        Ver todo — Próximamente
      </button>
    </div>
  );
}

// The sliding panel itself: overlay (click-away, fade) + panel (slide from
// the right by percentage, not a hardcoded pixel value, so the same
// animation is correct at both w-full on mobile and sm:w-80 on desktop).
// useFocusTrap mirrors ConfirmModal.jsx exactly: initial focus on the close
// button, Tab trapped inside, Escape closes, focus returns to the bell.
function NotificationsPanel({
  notifications,
  unreadCount,
  loading,
  activeTab,
  confirmDeleteId,
  onTabChange,
  onClose,
  onMarkRead,
  onMarkAllRead,
  onRequestDelete,
  onConfirmDelete,
  onCancelDelete,
}) {
  const dialogRef = useRef(null);
  const closeButtonRef = useRef(null);
  useFocusTrap(dialogRef, { isOpen: true, onClose, initialFocusRef: closeButtonRef });

  return (
    <>
      <motion.div
        className="fixed inset-0 bg-black/50 z-40"
        onClick={onClose}
        aria-hidden="true"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={PANEL_TRANSITION}
      />
      <motion.div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Centro de notificaciones"
        className="fixed top-0 right-0 h-full w-full sm:w-80 bg-slate-800 border-l border-slate-700 shadow-2xl z-50 flex flex-col"
        initial={{ x: '100%' }}
        animate={{ x: '0%' }}
        exit={{ x: '100%' }}
        transition={PANEL_TRANSITION}
      >
        <NotificationsPanelHeader onClose={onClose} closeButtonRef={closeButtonRef} />
        <NotificationsTabs
          activeTab={activeTab}
          onTabChange={onTabChange}
          unreadCount={unreadCount}
          onMarkAllRead={onMarkAllRead}
        />
        <NotificationsList
          notifications={notifications}
          loading={loading}
          activeTab={activeTab}
          confirmDeleteId={confirmDeleteId}
          onMarkRead={onMarkRead}
          onRequestDelete={onRequestDelete}
          onConfirmDelete={onConfirmDelete}
          onCancelDelete={onCancelDelete}
        />
        <NotificationsFooter />
      </motion.div>
    </>
  );
}

export default function NotificationsBell() {
  const { notifications, unreadCount, loading, markAsRead, markAllAsRead, deleteNotification } =
    useNotificationsCenter();
  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  // Closing the panel also dismisses any pending inline delete confirmation
  // so it never reappears stale the next time the panel opens.
  const handleClose = () => {
    setOpen(false);
    setConfirmDeleteId(null);
  };

  const handleConfirmDelete = (id) => {
    setConfirmDeleteId(null);
    deleteNotification(id);
  };

  return (
    <div className="relative">
      <NotificationsBellTrigger
        open={open}
        unreadCount={unreadCount}
        onClick={() => setOpen((prev) => !prev)}
      />
      <AnimatePresence>
        {open && (
          <NotificationsPanel
            notifications={notifications}
            unreadCount={unreadCount}
            loading={loading}
            activeTab={activeTab}
            confirmDeleteId={confirmDeleteId}
            onTabChange={setActiveTab}
            onClose={handleClose}
            onMarkRead={markAsRead}
            onMarkAllRead={markAllAsRead}
            onRequestDelete={setConfirmDeleteId}
            onConfirmDelete={handleConfirmDelete}
            onCancelDelete={() => setConfirmDeleteId(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
