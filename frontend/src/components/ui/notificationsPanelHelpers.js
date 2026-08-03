// notificationsPanelHelpers.js — Pure helpers for the Notification Center panel.
// Kept separate from NotificationsBell.jsx so the category/tab mapping rules
// (the part most likely to grow when a new notification `type` is added on
// the backend) can be reasoned about and tested without the rendering code.
import { AtSign, UserCheck, Info } from 'lucide-react';

// Tab order is part of the approved UX spec — do not reorder without a new spec.
export const NOTIFICATION_TABS = [
  { id: 'all', label: 'Todas' },
  { id: 'mention', label: 'Menciones' },
  { id: 'assignment', label: 'Asignaciones' },
  { id: 'system', label: 'Sistema' },
];

const EMPTY_STATE_MESSAGES = {
  all: 'No tienes notificaciones',
  mention: 'No tienes menciones',
  assignment: 'No tienes asignaciones',
  system: 'No tienes notificaciones del sistema',
};

/**
 * Filters the in-memory notifications array by the active tab. Purely
 * client-side — no network call is made per tab switch (same pattern as the
 * category filter in BlogPage.jsx).
 * @param {object[]} notifications
 * @param {string} tabId - one of NOTIFICATION_TABS ids
 * @returns {object[]}
 */
export function filterNotificationsByTab(notifications, tabId) {
  if (tabId === 'mention') return notifications.filter((n) => n.type === 'mention');
  if (tabId === 'assignment') return notifications.filter((n) => n.type === 'assignment');
  if (tabId === 'system') {
    return notifications.filter((n) => n.type !== 'mention' && n.type !== 'assignment');
  }
  return notifications;
}

/**
 * Returns the empty-state copy for the active tab (tab-aware per the spec —
 * only "Todas" keeps the generic text).
 * @param {string} tabId
 * @returns {string}
 */
export function getEmptyStateMessage(tabId) {
  return EMPTY_STATE_MESSAGES[tabId] || EMPTY_STATE_MESSAGES.all;
}

/**
 * Maps a notification `type` to the icon + color used in NotificationRow.
 * Any type that is neither `mention` nor `assignment` falls back to the
 * generic "system" visual (Info icon), which also covers `status_change`
 * and any future type that hasn't been given its own tab yet.
 * @param {string} type
 * @returns {{ Icon: React.ComponentType, colorClass: string }}
 */
export function getNotificationCategoryVisual(type) {
  if (type === 'mention') return { Icon: AtSign, colorClass: 'text-violet-400' };
  if (type === 'assignment') return { Icon: UserCheck, colorClass: 'text-emerald-400' };
  return { Icon: Info, colorClass: 'text-slate-400' };
}
