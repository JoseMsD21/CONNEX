import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  User, Link2, MessageSquare, Tag, StickyNote, BarChart2,
  X, AlertCircle, UserX, Phone, Mail, Building2, Calendar,
  CheckCircle2, Clock, Activity,
} from 'lucide-react';
import contactsService from '../services/contactsService';

// ---------------------------------------------------------------------------
// CHANNEL_META — same source as Inbox.jsx; duplicated here because Inbox.jsx
// does not export it. If Inbox.jsx ever exports it, import from there instead.
// ---------------------------------------------------------------------------
const CHANNEL_META = {
  telegram:  { label: 'Telegram',  color: 'bg-indigo-500/20 text-indigo-300',    dot: 'bg-indigo-400' },
  whatsapp:  { label: 'WhatsApp',  color: 'bg-green-500/20 text-green-300',   dot: 'bg-green-400' },
  instagram: { label: 'Instagram', color: 'bg-pink-500/20 text-pink-300',     dot: 'bg-pink-400' },
  facebook:  { label: 'Facebook',  color: 'bg-indigo-500/20 text-indigo-300', dot: 'bg-indigo-400' },
  email:     { label: 'Email',     color: 'bg-yellow-500/20 text-yellow-300', dot: 'bg-yellow-400' },
  web:       { label: 'Web',       color: 'bg-slate-500/20 text-slate-300',   dot: 'bg-slate-400' },
};

// Debounce delay before auto-saving notes (ms)
const NOTE_SAVE_DEBOUNCE_MS = 1000;

// Duration to show "Guardado" confirmation before returning to idle (ms)
const NOTE_SAVED_DISPLAY_MS = 2000;

// Status dot color map for conversation history items
const HISTORY_STATUS_COLORS = {
  open:      'bg-indigo-400',
  pending:   'bg-amber-400',
  closed:    'bg-emerald-400',
  resolved:  'bg-emerald-400',
  escalated: 'bg-red-400',
};

// ---------------------------------------------------------------------------
// Utility functions
// ---------------------------------------------------------------------------

const getChannelMeta = (channel) => CHANNEL_META[channel] || CHANNEL_META.web;

const buildInitials = (name) => {
  if (!name) return '?';
  return name.slice(0, 2).toUpperCase();
};

// Returns a human-readable relative time string from an ISO timestamp
const formatRelativeTime = (isoTimestamp) => {
  if (!isoTimestamp) return 'Sin actividad';
  const diffMs = Date.now() - new Date(isoTimestamp).getTime();
  const diffMin = Math.floor(diffMs / 60_000);
  if (diffMin < 1)   return 'hace un momento';
  if (diffMin < 60)  return `hace ${diffMin}m`;
  const diffH = Math.floor(diffMin / 60);
  if (diffH < 24)    return `hace ${diffH}h`;
  const diffD = Math.floor(diffH / 24);
  return `hace ${diffD}d`;
};

// Formats an ISO date to "DD MMM YYYY" in Spanish locale
const formatShortDate = (isoTimestamp) => {
  if (!isoTimestamp) return '';
  return new Date(isoTimestamp).toLocaleDateString('es-CO', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

// ---------------------------------------------------------------------------
// Sub-components (local — not exported)
// ---------------------------------------------------------------------------

function SectionHeader({ icon: Icon, label, count }) {
  return (
    <div className="flex items-center gap-2 px-4 py-2.5 border-b border-slate-700/50">
      <Icon size={13} className="text-slate-500 shrink-0" />
      <span className="text-xs font-medium text-slate-400 uppercase tracking-wide">
        {label}
      </span>
      {count != null && (
        <span className="text-xs text-slate-500 ml-auto">{count}</span>
      )}
    </div>
  );
}

function SkeletonContactSection() {
  return (
    <div aria-busy="true">
      <div className="flex items-center gap-3 px-4 py-3">
        <div className="w-12 h-12 rounded-full bg-slate-700 animate-pulse shrink-0" />
        <div className="flex flex-col gap-1.5">
          <div className="h-4 w-32 rounded bg-slate-700 animate-pulse" />
          <div className="h-3 w-16 rounded bg-slate-700 animate-pulse" />
        </div>
      </div>
      {[{ w: 'w-28' }, { w: 'w-32' }, { w: 'w-20' }].map(({ w }, i) => (
        <div key={i} className="flex items-center gap-2.5 px-4 py-1.5">
          <div className="w-3 h-3 rounded bg-slate-700 animate-pulse shrink-0" />
          <div className={`h-3 rounded bg-slate-700 animate-pulse ${w}`} />
        </div>
      ))}
    </div>
  );
}

function SkeletonChannelSection() {
  return (
    <div aria-busy="true" className="flex gap-2 px-4 py-3">
      <div className="h-6 w-20 rounded-full bg-slate-700 animate-pulse" />
      <div className="h-6 w-20 rounded-full bg-slate-700 animate-pulse" />
    </div>
  );
}

function SkeletonHistorySection() {
  return (
    <div aria-busy="true">
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex items-start gap-2.5 px-4 py-2.5">
          <div className="w-2 h-2 rounded-full bg-slate-700 animate-pulse shrink-0 mt-1" />
          <div className="flex flex-col gap-1.5 flex-1">
            <div className="h-3 w-full rounded bg-slate-700 animate-pulse" />
            <div className="h-2 w-20 rounded bg-slate-700 animate-pulse" />
          </div>
        </div>
      ))}
    </div>
  );
}

function SkeletonMetricsSection() {
  return (
    <div aria-busy="true" className="grid grid-cols-2 gap-2 px-4 py-3">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="bg-slate-900/50 rounded-lg p-2.5">
          <div className="h-6 w-8 rounded bg-slate-700 animate-pulse" />
          <div className="h-2 w-16 rounded bg-slate-700 animate-pulse mt-1.5" />
        </div>
      ))}
    </div>
  );
}

// Section A — contact identity (avatar + name + channel badge + fields)
function SectionContact({ contact, activeChannel }) {
  const meta = getChannelMeta(activeChannel);
  return (
    <>
      <SectionHeader icon={User} label="Contacto" />
      <div className="flex items-center gap-3 px-4 py-3">
        <div className="w-12 h-12 rounded-full bg-indigo-600 flex items-center justify-center
                        text-white font-semibold text-base shrink-0">
          {buildInitials(contact.name)}
        </div>
        <div className="flex flex-col gap-0.5 min-w-0">
          <span className="text-base font-semibold text-slate-100 truncate">{contact.name}</span>
          <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs
                            font-medium self-start ${meta.color}`}>
            {meta.label}
          </span>
        </div>
      </div>
      <ContactField icon={Phone} value={contact.phone} fallback="Sin teléfono" />
      <ContactField icon={Mail} value={contact.email} fallback="Sin email" />
      {contact.company && <ContactField icon={Building2} value={contact.company} />}
      <div className="flex items-center gap-2.5 px-4 py-1.5 pb-3">
        <Calendar size={12} className="text-slate-500 shrink-0" />
        <span className="text-sm text-slate-300 truncate">
          Cliente desde {formatShortDate(contact.createdAt)}
        </span>
      </div>
    </>
  );
}

function ContactField({ icon: Icon, value, fallback }) {
  return (
    <div className="flex items-center gap-2.5 px-4 py-1.5">
      <Icon size={12} className="text-slate-500 shrink-0" />
      {value
        ? <span className="text-sm text-slate-300 truncate">{value}</span>
        : <span className="text-sm text-slate-500 italic">{fallback}</span>}
    </div>
  );
}

// Section B — linked channel chips
function SectionChannels({ channels, activeChannel, loading }) {
  return (
    <>
      <SectionHeader icon={Link2} label="Canales vinculados" />
      {loading
        ? <SkeletonChannelSection />
        : channels.length === 0
          ? <p className="text-xs text-slate-500 px-4 py-3">Sin canales vinculados</p>
          : (
            <div className="flex flex-wrap gap-2 px-4 py-3">
              {channels.map((ch) => {
                const meta = getChannelMeta(ch.channel);
                const isActive = ch.channel === activeChannel;
                return (
                  <span
                    key={ch.id || ch.channel}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full
                                text-xs font-medium ${meta.color}
                                ${isActive ? 'ring-1 ring-current ring-opacity-30' : 'opacity-60'}`}
                  >
                    {isActive && <span className="w-1.5 h-1.5 rounded-full bg-current opacity-70" />}
                    {meta.label}
                  </span>
                );
              })}
            </div>
          )}
    </>
  );
}

// Section C — previous conversations
function SectionHistory({ conversations, activeConversationId, loading, onNavigate }) {
  return (
    <>
      <SectionHeader
        icon={MessageSquare}
        label="Historial"
        count={conversations.length > 0 ? conversations.length : null}
      />
      {loading
        ? <SkeletonHistorySection />
        : conversations.length === 0
          ? <p className="text-xs text-slate-500 px-4 py-3">Sin conversaciones previas</p>
          : conversations.map((conv) => (
            <HistoryItem
              key={conv.id}
              conv={conv}
              isActive={conv.id === activeConversationId}
              onNavigate={onNavigate}
            />
          ))}
    </>
  );
}

function HistoryItem({ conv, isActive, onNavigate }) {
  const dotClass = HISTORY_STATUS_COLORS[conv.status] || 'bg-slate-400';
  const preview = conv.lastMessage || conv.name || '(Sin mensaje)';
  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`Ver conversación del ${formatShortDate(conv.createdAt)}`}
      onClick={() => onNavigate(conv.id)}
      onKeyDown={(e) => { if (e.key === 'Enter') onNavigate(conv.id); }}
      className={`flex items-start gap-2.5 px-4 py-2.5 cursor-pointer transition-colors duration-100
        ${isActive
          ? 'bg-indigo-600/10 border-l-2 border-indigo-500 hover:bg-indigo-600/15'
          : 'hover:bg-slate-700/50'}`}
    >
      <span className={`w-2 h-2 rounded-full shrink-0 mt-1 ${dotClass}`} />
      <div className="flex flex-col min-w-0 flex-1">
        <span className="text-xs text-slate-300 truncate">{preview}</span>
        <span className="text-xs text-slate-500 mt-0.5">{formatShortDate(conv.createdAt)}</span>
      </div>
    </div>
  );
}

// Section D — tags (from Inbox.jsx state, no fetch)
function SectionTags({ tags, activeTagFilter, onFilterByTag }) {
  return (
    <>
      <SectionHeader icon={Tag} label="Etiquetas" />
      {!tags || tags.length === 0
        ? <p className="text-xs text-slate-500 px-4 py-3">Sin etiquetas</p>
        : (
          <div className="flex flex-wrap gap-2 px-4 py-3">
            {tags.map((tag) => {
              const isActive = activeTagFilter === tag.id;
              return (
                <button
                  key={tag.id}
                  title="Filtrar por esta etiqueta"
                  onClick={() => onFilterByTag(isActive ? null : tag.id)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs
                             font-medium cursor-pointer transition-opacity duration-150 hover:opacity-80"
                  style={{
                    backgroundColor: `${tag.color || '#6B7280'}${isActive ? '50' : '30'}`,
                    color: tag.color || '#9CA3AF',
                    border: `1px solid ${tag.color || '#6B7280'}${isActive ? '' : '60'}`,
                  }}
                >
                  {tag.name}
                </button>
              );
            })}
          </div>
        )}
    </>
  );
}

// Section E — internal notes with auto-save debounce
function SectionNotes({ notes, onNotesChange, noteSaveStatus, disabled }) {
  return (
    <>
      <SectionHeader icon={StickyNote} label="Notas internas" />
      <div className="px-4 py-3 space-y-2">
        <textarea
          value={notes}
          onChange={(e) => onNotesChange(e.target.value)}
          disabled={disabled}
          aria-label="Notas internas del agente"
          placeholder={disabled
            ? 'Vincula un contacto para agregar notas'
            : 'Escribe notas internas sobre este contacto...'}
          className="w-full bg-slate-900/60 border border-slate-600 rounded-lg
                     px-3 py-2 text-sm text-slate-200 placeholder-slate-600
                     focus:outline-none focus:ring-1 focus:ring-indigo-500
                     focus:border-indigo-500 resize-none min-h-[80px] max-h-[160px]
                     disabled:opacity-40 disabled:cursor-not-allowed"
        />
        <div className="text-right h-4">
          {noteSaveStatus === 'saving' && (
            <span className="text-xs text-slate-500">Guardando...</span>
          )}
          {noteSaveStatus === 'saved' && (
            <span className="text-xs text-emerald-500">Guardado</span>
          )}
          {noteSaveStatus === 'error' && (
            <span className="text-xs text-red-400">Error al guardar</span>
          )}
        </div>
      </div>
    </>
  );
}

// Section F — quick metrics grid
function SectionMetrics({ stats, loading }) {
  if (!stats && !loading) return null;
  return (
    <>
      <SectionHeader icon={BarChart2} label="Métricas" />
      {loading
        ? <SkeletonMetricsSection />
        : (
          <div className="grid grid-cols-2 gap-2 px-4 py-3">
            <MetricCell
              icon={MessageSquare}
              value={stats.totalConversations ?? '—'}
              label="Conversaciones"
            />
            <MetricCell
              icon={CheckCircle2}
              value={stats.resolvedConversations ?? '—'}
              label="Resueltas"
            />
            <MetricCell
              icon={Clock}
              value={stats.openConversations ?? '—'}
              label="Abiertas"
            />
            <MetricCell
              icon={Activity}
              value={formatRelativeTime(stats.lastInteraction)}
              label="Última actividad"
            />
          </div>
        )}
    </>
  );
}

function MetricCell({ icon: Icon, value, label }) {
  return (
    <div className="bg-slate-900/50 rounded-lg p-2.5 flex flex-col gap-0.5">
      <Icon size={12} className="text-slate-500 mb-0.5" />
      <span className="text-lg font-bold text-slate-100 leading-none">{value}</span>
      <span className="text-xs text-slate-500 leading-tight">{label}</span>
    </div>
  );
}

// Empty state — no conversation selected
function EmptyNoConversation() {
  return (
    <div className="flex flex-col items-center justify-center h-full gap-3 px-6">
      <User size={32} className="text-slate-600" />
      <p className="text-sm text-slate-500 text-center leading-relaxed">
        Selecciona una conversación para ver el contexto del contacto
      </p>
    </div>
  );
}

// Empty state — conversation has no linked contact
function EmptyNoContact() {
  return (
    <div className="flex flex-col items-center justify-center h-full gap-4 px-6">
      <UserX size={32} className="text-slate-600" />
      <p className="text-sm text-slate-500 text-center leading-relaxed">
        Esta conversación no tiene un contacto vinculado en el CRM
      </p>
      <button
        disabled
        className="bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-2
                   rounded-lg font-medium text-sm transition-colors duration-150
                   disabled:opacity-50 disabled:cursor-not-allowed"
      >
        Vincular contacto
      </button>
    </div>
  );
}

// Error state shown when contact data fails to load
function ContactLoadError() {
  return (
    <div className="flex items-center gap-2 px-4 py-3">
      <AlertCircle size={14} className="text-red-400 shrink-0" />
      <p className="text-xs text-red-400">No se pudo cargar el contacto</p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export default function ContactContextPanel({
  conversationId,
  contactId,
  conversationTags,
  activeTagFilter,
  isVisible,
  onClose,
  onNavigateToConversation,
  onFilterByTag,
}) {
  const [contactData, setContactData]                   = useState(null);
  const [linkedChannels, setLinkedChannels]             = useState([]);
  const [previousConversations, setPreviousConversations] = useState([]);
  const [contactStats, setContactStats]                 = useState(null);
  const [notes, setNotes]                               = useState('');
  const [loadingContact, setLoadingContact]             = useState(false);
  const [loadingStats, setLoadingStats]                 = useState(false);
  const [noteSaveStatus, setNoteSaveStatus]             = useState('idle');
  const [errorContact, setErrorContact]                 = useState(null);

  // Ref for the close button — used to move focus when drawer opens on mobile
  const closeBtnRef = useRef(null);

  // Ref for the debounce timer so we can clear it on unmount
  const noteDebounceRef = useRef(null);

  // When the drawer becomes visible on mobile, move focus to the close button
  useEffect(() => {
    if (isVisible && closeBtnRef.current) {
      closeBtnRef.current.focus();
    }
  }, [isVisible]);

  // Load contact data whenever contactId changes
  useEffect(() => {
    if (!contactId) {
      setContactData(null);
      setLinkedChannels([]);
      setPreviousConversations([]);
      setContactStats(null);
      setNotes('');
      setErrorContact(null);
      return;
    }

    let cancelled = false;
    setLoadingContact(true);
    setErrorContact(null);

    const loadContactData = async () => {
      try {
        const [contact, channels, conversations] = await Promise.all([
          contactsService.getContactById(contactId),
          contactsService.getContactChannels(contactId),
          contactsService.getContactConversations(contactId, { limit: 3, exclude: conversationId }),
        ]);
        if (cancelled) return;
        setContactData(contact);
        setNotes(contact?.notes || '');
        setLinkedChannels(Array.isArray(channels) ? channels : []);
        setPreviousConversations(Array.isArray(conversations) ? conversations : []);
      } catch (_err) {
        if (!cancelled) setErrorContact('No se pudo cargar el contacto');
      } finally {
        if (!cancelled) setLoadingContact(false);
      }
    };

    loadContactData();
    return () => { cancelled = true; };
  }, [contactId, conversationId]);

  // Load stats independently — does not block the rest of the panel
  useEffect(() => {
    if (!contactId) { setContactStats(null); return; }

    let cancelled = false;
    setLoadingStats(true);

    const loadStats = async () => {
      try {
        const stats = await contactsService.getContactStats(contactId);
        if (!cancelled) setContactStats(stats);
      } catch (_err) {
        if (!cancelled) setContactStats(null);
      } finally {
        if (!cancelled) setLoadingStats(false);
      }
    };

    loadStats();
    return () => { cancelled = true; };
  }, [contactId]);

  // Cleanup debounce timer on unmount to avoid saves after the panel closes
  useEffect(() => {
    return () => {
      if (noteDebounceRef.current) clearTimeout(noteDebounceRef.current);
    };
  }, []);

  // Auto-save notes with 1000ms debounce — no "Save" button
  const handleNotesChange = useCallback(
    (value) => {
      setNotes(value);
      if (noteDebounceRef.current) clearTimeout(noteDebounceRef.current);
      noteDebounceRef.current = setTimeout(async () => {
        if (!contactId) return;
        setNoteSaveStatus('saving');
        try {
          await contactsService.updateContact(contactId, { notes: value });
          setNoteSaveStatus('saved');
          noteDebounceRef.current = setTimeout(
            () => setNoteSaveStatus('idle'),
            NOTE_SAVED_DISPLAY_MS,
          );
        } catch (_err) {
          setNoteSaveStatus('error');
        }
      }, NOTE_SAVE_DEBOUNCE_MS);
    },
    [contactId],
  );

  const handleNavigateToConversation = useCallback(
    (convId) => {
      if (onNavigateToConversation) onNavigateToConversation(convId);
    },
    [onNavigateToConversation],
  );

  // Render nothing when explicitly hidden (tablet collapsed state)
  if (!isVisible) return null;

  return (
    <div className="w-[320px] shrink-0 bg-slate-800 border-l border-slate-700
                    flex flex-col overflow-hidden h-full">
      {/* Sticky panel header */}
      <div className="flex items-center justify-between px-4 h-[60px]
                      border-b border-slate-700 shrink-0 bg-slate-800">
        <span className="text-sm font-semibold text-slate-100">Contexto del contacto</span>
        <button
          ref={closeBtnRef}
          onClick={onClose}
          aria-label="Cerrar panel de contacto"
          className="p-1.5 rounded-lg hover:bg-slate-700 text-slate-400 hover:text-slate-200
                     transition-colors duration-150"
        >
          <X size={16} />
        </button>
      </div>

      {/* Scrollable content */}
      <div className="flex-1 overflow-y-auto">
        {!conversationId && <EmptyNoConversation />}

        {conversationId && !contactId && <EmptyNoContact />}

        {conversationId && contactId && (
          <>
            {/* Section A — contact identity */}
            {loadingContact
              ? <SkeletonContactSection />
              : errorContact
                ? <ContactLoadError />
                : contactData && (
                  <SectionContact
                    contact={contactData}
                    activeChannel={contactData.channel || ''}
                  />
                )}

            {/* Sections B, C, D, E, F — only when contact loaded without error */}
            {!errorContact && (
              <>
                {/* Section B — linked channels */}
                <SectionChannels
                  channels={linkedChannels}
                  activeChannel={contactData?.channel || ''}
                  loading={loadingContact}
                />

                {/* Section C — conversation history */}
                <SectionHistory
                  conversations={previousConversations}
                  activeConversationId={conversationId}
                  loading={loadingContact}
                  onNavigate={handleNavigateToConversation}
                />

                {/* Section D — tags (from Inbox.jsx state — no fetch) */}
                <SectionTags
                  tags={conversationTags}
                  activeTagFilter={activeTagFilter}
                  onFilterByTag={onFilterByTag}
                />

                {/* Section E — internal notes with auto-save */}
                <SectionNotes
                  notes={notes}
                  onNotesChange={handleNotesChange}
                  noteSaveStatus={noteSaveStatus}
                  disabled={!contactId}
                />

                {/* Section F — metrics (loads independently, hidden when null) */}
                {(contactStats || loadingStats) && (
                  <SectionMetrics stats={contactStats} loading={loadingStats} />
                )}
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
