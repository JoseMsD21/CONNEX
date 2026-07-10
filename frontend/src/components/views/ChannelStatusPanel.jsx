import React, { useState, useEffect } from 'react';
import { MessageCircle, Send, AlertCircle, Instagram } from 'lucide-react';
import channelsService from '../../services/channelsService';

const POLL_INTERVAL_MS = 30000;
const MAX_ERROR_LENGTH = 80;

const CHANNEL_ICONS = {
  whatsapp: MessageCircle,
  telegram: Send,
  instagram: Instagram,
};

const CHANNEL_LABELS = {
  whatsapp: 'WhatsApp',
  telegram: 'Telegram',
  instagram: 'Instagram',
};

/**
 * Converts an ISO timestamp to a human-readable relative time string.
 * Returns "Sin mensajes" when the value is null or undefined.
 */
const formatRelativeTime = (isoString) => {
  if (!isoString) return 'Sin mensajes';
  const seconds = Math.floor((Date.now() - new Date(isoString).getTime()) / 1000);
  if (seconds < 60)    return 'hace un momento';
  if (seconds < 3600)  return `hace ${Math.floor(seconds / 60)} min`;
  if (seconds < 86400) return `hace ${Math.floor(seconds / 3600)} h`;
  return `hace ${Math.floor(seconds / 86400)} días`;
};

/**
 * Resolves the CSS classes for the connection badge based on the isConnected value.
 * Uses undefined-safe check so an unconfigured channel renders as "unknown".
 */
const resolveConnectionBadgeClasses = (isConnected) => {
  if (isConnected === true)  return 'bg-green-500/20 text-green-400';
  if (isConnected === false) return 'bg-red-500/20 text-red-400';
  return 'bg-slate-500/20 text-slate-400';
};

const resolveConnectionLabel = (isConnected) => {
  if (isConnected === true)  return 'Conectado';
  if (isConnected === false) return 'Desconectado';
  return 'No configurado';
};

function ChannelPill({ channel }) {
  const Icon = CHANNEL_ICONS[channel.name] || MessageCircle;
  const label = CHANNEL_LABELS[channel.name] || channel.name;
  const badgeClasses = resolveConnectionBadgeClasses(channel.isConnected);
  const connectionLabel = resolveConnectionLabel(channel.isConnected);
  const truncatedError = channel.lastError
    ? channel.lastError.slice(0, MAX_ERROR_LENGTH)
    : null;

  return (
    <div className="flex items-center gap-2 text-sm">
      <Icon size={14} className="text-slate-400 shrink-0" />
      <span className="text-slate-300 font-medium">{label}</span>
      <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${badgeClasses}`}>
        {connectionLabel}
      </span>
      <span className="text-slate-500 text-xs">{formatRelativeTime(channel.lastMessageAt)}</span>
      {channel.sharedQueueDepth > 0 && (
        <span className="px-1.5 py-0.5 rounded text-xs bg-yellow-500/20 text-yellow-400">
          {channel.sharedQueueDepth} en cola
        </span>
      )}
      {truncatedError && (
        <span className="text-red-400 text-xs truncate max-w-[200px]" title={channel.lastError}>
          {truncatedError}
        </span>
      )}
    </div>
  );
}

function LoadingSkeleton() {
  return (
    <div className="flex items-center gap-6">
      <div className="h-5 w-40 rounded animate-pulse bg-slate-700" />
      <div className="h-5 w-40 rounded animate-pulse bg-slate-700" />
    </div>
  );
}

function ErrorIndicator() {
  return (
    <div className="flex items-center gap-2 text-slate-500 text-xs">
      <AlertCircle size={13} />
      <span>Estado de canales no disponible</span>
    </div>
  );
}

/**
 * ChannelStatusPanel — compact horizontal bar that shows the real-time
 * connection status for WhatsApp and Telegram. Polls every 30 seconds.
 * Renders a graceful fallback when the API is unreachable.
 */
export default function ChannelStatusPanel() {
  const [channels, setChannels] = useState([]);
  const [loading, setLoading]   = useState(true);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const fetchStatus = async () => {
      try {
        const statusMap = await channelsService.getStatus();
        // getStatus returns an object keyed by channel name; convert to array for rendering
        const data = statusMap ? Object.values(statusMap) : [];
        if (!cancelled) {
          setChannels(Array.isArray(data) ? data : []);
          setHasError(false);
        }
      } catch (_err) {
        // Surface a non-blocking warning — the Dashboard must keep working
        if (!cancelled) setHasError(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchStatus();
    const pollTimer = setInterval(fetchStatus, POLL_INTERVAL_MS);

    return () => {
      cancelled = true;
      clearInterval(pollTimer);
    };
  }, []);

  return (
    <div className="bg-slate-800/50 border-b border-slate-700 px-4 py-2 flex items-center gap-6">
      {loading  && <LoadingSkeleton />}
      {!loading && hasError && <ErrorIndicator />}
      {!loading && !hasError && channels.map((ch) => (
        <ChannelPill key={ch.name} channel={ch} />
      ))}
    </div>
  );
}
