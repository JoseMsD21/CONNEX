// useNotificationsCenter.js — Encapsulates all data/state logic for the
// Notification Center (UX-APP-06): initial load, tenant-scoped localStorage
// cache, real-time updates via Socket.IO, mark-read/mark-all-read, and
// optimistic delete with rollback on failure.
//
// Kept separate from NotificationsBell.jsx so the presentational component
// only wires props to markup — this hook owns every side effect.
import { useEffect, useState } from 'react';
import notificationsItemService from '../services/notificationsItemService';
import { socketService } from '../services/socketService';
import authService from '../services/authService';

const CACHE_KEY_PREFIX = 'connex_notifications_cache_';
const MAX_CACHED_NOTIFICATIONS = 50;

function buildCacheKey(tenantId) {
  return `${CACHE_KEY_PREFIX}${tenantId}`;
}

// Reads the cached notifications for a tenant. Returns null when there is no
// cache, the shape is unexpected, or localStorage throws (e.g. strict
// incognito mode) — callers treat null exactly like "no cache available".
function readNotificationsCache(tenantId) {
  if (!tenantId) return null;
  try {
    const raw = localStorage.getItem(buildCacheKey(tenantId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed?.notifications)) return null;
    return { notifications: parsed.notifications, unreadCount: parsed.unreadCount || 0 };
  } catch {
    return null;
  }
}

// Persists the latest snapshot for a tenant. Silently no-ops on failure —
// the cache only prevents an empty-state flash, it is never load-bearing.
function writeNotificationsCache(tenantId, notifications, unreadCount) {
  if (!tenantId) return;
  try {
    const trimmed = notifications.slice(0, MAX_CACHED_NOTIFICATIONS);
    localStorage.setItem(buildCacheKey(tenantId), JSON.stringify({ notifications: trimmed, unreadCount }));
  } catch {
    // Non-critical — app keeps working against the backend only
  }
}

// Re-inserts an item at its original index (used to roll back an optimistic
// delete when DELETE /api/notifications/:id fails).
function insertAt(array, index, item) {
  const next = [...array];
  next.splice(index, 0, item);
  return next;
}

// Loads the tenant's cache synchronously (to avoid an empty-state flash),
// then fetches the fresh list from the backend, which always wins and fully
// replaces the cached state (no field-by-field merge).
function useNotificationsLoader(tenantId, setNotifications, setUnreadCount, setLoading) {
  useEffect(() => {
    let cancelled = false;
    setNotifications([]);
    setUnreadCount(0);
    setLoading(true);

    const cached = readNotificationsCache(tenantId);
    if (cached) {
      setNotifications(cached.notifications);
      setUnreadCount(cached.unreadCount);
    }

    const loadFreshNotifications = async () => {
      try {
        const data = await notificationsItemService.getNotifications();
        if (cancelled || !data) return;
        const fresh = data.notifications || [];
        const freshUnreadCount = typeof data.unreadCount === 'number' ? data.unreadCount : 0;
        setNotifications(fresh);
        setUnreadCount(freshUnreadCount);
      } catch {
        // Non-critical — cached/empty state stays visible until the next load
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    loadFreshNotifications();

    return () => { cancelled = true; };
  }, [tenantId, setNotifications, setUnreadCount, setLoading]);
}

// Prepends real-time notifications pushed by the server. Runs regardless of
// whether the panel is open — the open/closed badge-suppression rule lives
// in NotificationsBell.jsx, not here.
function useNotificationsSocket(setNotifications, setUnreadCount) {
  useEffect(() => {
    const offNotification = socketService.onNotificationReceived(({ notification }) => {
      if (!notification) return;
      setNotifications((prev) => [notification, ...prev]);
      setUnreadCount((prev) => prev + 1);
    });
    return () => offNotification();
  }, [setNotifications, setUnreadCount]);
}

// Keeps the tenant-scoped cache in sync with whatever is currently on
// screen. Skipped while loading=true so the transient reset-to-empty state
// (see useNotificationsLoader) never clobbers a valid cache before the fresh
// backend response arrives.
function useNotificationsCachePersistence(tenantId, notifications, unreadCount, loading) {
  useEffect(() => {
    if (loading) return;
    writeNotificationsCache(tenantId, notifications, unreadCount);
  }, [tenantId, notifications, unreadCount, loading]);
}

export default function useNotificationsCenter() {
  // Re-derived on every render (not cached in state) so that if the
  // component re-renders for any reason after the user switches tenants,
  // the loader effect below picks up the new tenantId as a dependency
  // change — no polling, no assumption that TenantSwitcher remounts the tree.
  const tenantId = authService.getUser()?.tenantId || null;

  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);

  useNotificationsLoader(tenantId, setNotifications, setUnreadCount, setLoading);
  useNotificationsSocket(setNotifications, setUnreadCount);
  useNotificationsCachePersistence(tenantId, notifications, unreadCount, loading);

  const markAsRead = async (notification) => {
    if (notification.isRead) return;
    try {
      await notificationsItemService.markAsRead(notification.id);
      setNotifications((prev) =>
        prev.map((n) => (n.id === notification.id ? { ...n, isRead: true } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch {
      // Non-critical — optimistic update not applied on failure
    }
  };

  const markAllAsRead = async () => {
    try {
      await notificationsItemService.markAllAsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch {
      // Non-critical
    }
  };

  // Optimistic delete: the row disappears immediately (and the unread count
  // decrements immediately if it was unread). On failure it is reinserted at
  // its original index so the user never silently loses a notification.
  const deleteNotification = async (id) => {
    const index = notifications.findIndex((n) => n.id === id);
    if (index === -1) return;
    const removed = notifications[index];
    setNotifications((prev) => prev.filter((n) => n.id !== id));
    if (!removed.isRead) setUnreadCount((prev) => Math.max(0, prev - 1));

    try {
      await notificationsItemService.deleteNotification(id);
    } catch {
      setNotifications((prev) => insertAt(prev, index, removed));
      if (!removed.isRead) setUnreadCount((prev) => prev + 1);
    }
  };

  return { notifications, unreadCount, loading, markAsRead, markAllAsRead, deleteNotification };
}
