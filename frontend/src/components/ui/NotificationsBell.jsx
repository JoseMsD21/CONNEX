import React, { useState, useEffect } from 'react';
import { Bell } from 'lucide-react';
import notificationsItemService from '../../services/notificationsItemService';
import { socketService } from '../../services/socketService';
import Spinner from './Spinner';

// Returns a human-readable relative time string (e.g. "hace 5 minutos")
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

// Renders a single notification row inside the dropdown panel.
// Backend sends isRead (camelCase boolean). SQL Server BIT 0/1 is normalized to boolean by service.
function NotificationItem({ notification, onMarkRead }) {
  const isUnread = !notification.isRead;
  return (
    <button
      onClick={() => onMarkRead(notification)}
      className={`w-full text-left px-4 py-3 border-b border-slate-700/60 hover:bg-slate-700/50 transition ${
        isUnread ? 'bg-slate-700/30' : ''
      }`}
    >
      <p className={`text-sm font-medium ${isUnread ? 'text-white' : 'text-slate-300'}`}>
        {notification.title}
      </p>
      {notification.body && (
        <p className="text-xs text-slate-400 mt-0.5 line-clamp-2">{notification.body}</p>
      )}
      <p className="text-xs text-slate-500 mt-1">{formatRelativeTime(notification.createdAt)}</p>
    </button>
  );
}

// Renders the header row of the dropdown (title + mark-all button).
function NotificationsHeader({ unreadCount, onMarkAllRead }) {
  return (
    <div className="flex items-center justify-between px-4 py-3 border-b border-slate-700">
      <h3 className="text-sm font-semibold text-white">Notificaciones</h3>
      {unreadCount > 0 && (
        <button
          onClick={onMarkAllRead}
          className="text-xs text-indigo-400 hover:text-indigo-300 transition font-medium"
        >
          Marcar todas como leídas
        </button>
      )}
    </div>
  );
}

// Renders the scrollable notification list or an empty state.
function NotificationsList({ notifications, loading, onMarkRead }) {
  if (loading) {
    return (
      <div className="flex items-center justify-center py-8 text-slate-500 text-sm">
        <Spinner size="sm" variant="dots" />
      </div>
    );
  }
  if (notifications.length === 0) {
    return (
      <div className="flex items-center justify-center py-8 text-slate-500 text-sm">
        No tienes notificaciones
      </div>
    );
  }
  return (
    <>
      {notifications.map((notif) => (
        <NotificationItem key={notif.id} notification={notif} onMarkRead={onMarkRead} />
      ))}
    </>
  );
}

export default function NotificationsBell() {
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  // Load notifications from the backend on mount.
  useEffect(() => {
    let cancelled = false;
    const loadNotifications = async () => {
      try {
        const data = await notificationsItemService.getNotifications();
        if (!cancelled && data) {
          setNotifications(data.notifications || []);
          setUnreadCount(typeof data.unreadCount === 'number' ? data.unreadCount : 0);
        }
      } catch {
        // Non-critical — bell stays visible with empty state, no error shown to user
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    loadNotifications();
    return () => { cancelled = true; };
  }, []);

  // Prepend incoming real-time notifications pushed by the server.
  useEffect(() => {
    const offNotification = socketService.onNotificationReceived(({ notification }) => {
      if (!notification) return;
      setNotifications((prev) => [notification, ...prev]);
      setUnreadCount((prev) => prev + 1);
    });
    return () => offNotification();
  }, []);

  const handleMarkRead = async (notification) => {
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

  const handleMarkAllRead = async () => {
    try {
      await notificationsItemService.markAllAsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch {
      // Non-critical
    }
  };

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((prev) => !prev)}
        className="p-2 hover:bg-slate-700 rounded-lg transition relative"
        aria-label="Notificaciones"
      >
        <Bell size={20} className="text-slate-400" />
        {unreadCount > 0 && (
          <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 bg-red-500 text-white text-xs font-bold rounded-full flex items-center justify-center leading-none">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <>
          {/* Click-away overlay */}
          <div
            className="fixed inset-0 z-30"
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />
          <div className="absolute right-0 top-full mt-1 w-80 max-h-96 overflow-y-auto bg-slate-800 border border-slate-700 rounded-lg shadow-xl z-40">
            <NotificationsHeader unreadCount={unreadCount} onMarkAllRead={handleMarkAllRead} />
            <NotificationsList
              notifications={notifications}
              loading={loading}
              onMarkRead={handleMarkRead}
            />
          </div>
        </>
      )}
    </div>
  );
}
