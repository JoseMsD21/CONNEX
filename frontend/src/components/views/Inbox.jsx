import React, { useState, useEffect, useRef } from 'react';
import { useAutoAnimate } from '@formkit/auto-animate/react';
import { AnimatePresence, motion } from 'framer-motion';
import { MessageCircle, Send, Zap, AlertCircle, User, Clock, UserCheck, ArrowLeft, Brain, AlertTriangle, X, Tag, Plus, Trash2, ChevronDown, Sparkles, ChevronLeft, ChevronRight, Info, Wand2, Languages, SpellCheck, Minimize2, CircleDot, Archive, Download } from 'lucide-react';
import ContactContextPanel from './ContactContextPanel';
import ConfirmModal from './ConfirmModal';
import { socketService } from '../../services/socketService';
import chatService from '../../services/chatService';
import telegramService from '../../services/telegramService';
import whatsappService from '../../services/whatsappService';
import agentService from '../../services/agentService';
import tagsService from '../../services/tagsService';
import quickRepliesService from '../../services/quickRepliesService';
import conversationStatusesService from '../../services/conversationStatusesService';
import aiSuggestionsService from '../../services/aiSuggestionsService';
import useTransformDraft from '../../hooks/useTransformDraft';
import useKeyboardShortcut from '../../hooks/useKeyboardShortcut';
import { useToast } from '../../hooks/useToast';
import { isFocusInsideDialog } from '../../utils/domFocus';
import { buildCsvContent, downloadCsv } from '../../utils/csvExport';
import { useSettings } from '../../context/SettingsContext';
import authService from '../../services/authService';
import EmptyStateWithCTA from './EmptyStateWithCTA';
import SkeletonRow, { SKELETON_AVATAR_SIZE_MD } from '../ui/SkeletonRow';
import Spinner from '../ui/Spinner';
import { MOCK_CONVERSATIONS } from '../../data/mockConversations';
import { getStatusConfig, CONVERSATION_STATUS_CONFIG } from '../../data/conversationStatuses';

// Channel display metadata — exported so ContactContextPanel.jsx can import it
// instead of maintaining a duplicate definition (FE-04).
export const CHANNEL_META = {
  telegram:  { label: 'Telegram',  color: 'bg-indigo-500/20 text-indigo-300',    dot: 'bg-indigo-400' },
  whatsapp:  { label: 'WhatsApp',  color: 'bg-green-500/20 text-green-300',  dot: 'bg-green-400' },
  instagram: { label: 'Instagram', color: 'bg-pink-500/20 text-pink-300',    dot: 'bg-pink-400' },
  facebook:  { label: 'Facebook',  color: 'bg-indigo-500/20 text-indigo-300', dot: 'bg-indigo-400' },
  email:     { label: 'Email',     color: 'bg-yellow-500/20 text-yellow-300', dot: 'bg-yellow-400' },
  web:       { label: 'Web',       color: 'bg-slate-500/20 text-slate-300',    dot: 'bg-slate-400' },
};

// Built-in status → dot color (used when a conversation has no custom statusId).
// Uses indigo-500 (#6366F1) for active/open — consistent with ContactContextPanel.jsx
// which uses bg-indigo-400 for the open state dot (FE-01).
const BUILTIN_STATUS_COLORS = {
  active:  '#6366F1',
  open:    '#6366F1',
  closed:  '#10B981',
  pending: '#F59E0B',
};

// Status badge styles for the built-in status enum
const STATUS_META = {
  open:    { label: 'Abierta',   color: 'bg-green-900/40 text-green-400 border border-green-700/50' },
  pending: { label: 'Pendiente', color: 'bg-yellow-900/40 text-yellow-400 border border-yellow-700/50' },
  closed:  { label: 'Cerrada',   color: 'bg-slate-700/60 text-slate-400 border border-slate-600/50' },
};

// Thresholds for unanswered-time urgency badges (in minutes)
const URGENCY_HIGH_MIN = 180;
const URGENCY_MED_MIN  = 60;

// Minimum draft length before requesting AI suggestions
const AI_SUGGESTION_MIN_LENGTH = 3;

// Debounce delay (ms) before calling the AI suggestions endpoint
const AI_SUGGESTION_DEBOUNCE_MS = 1500;

// Number of conversations fetched per page — mirrors GET /api/chat/conversations pageSize
const CONVERSATIONS_PAGE_SIZE = 20;

// Number of placeholder rows shown while the conversation list is loading —
// picked to fill a typical viewport without overshooting on short screens.
const INBOX_SKELETON_ROW_COUNT = 5;

// Filter tab definitions
const FILTER_TABS = [
  { id: 'all',        label: 'Todas' },
  { id: 'mine',       label: 'Mis casos' },
  { id: 'unassigned', label: 'Sin asignar' },
];

// Max quick-reply items visible before scrolling
const MAX_QUICK_REPLY_VISIBLE = 5;

// Max characters shown in a quick-reply content preview
const QUICK_REPLY_PREVIEW_LENGTH = 60;

const getChannelMeta = (channel) => CHANNEL_META[channel] || CHANNEL_META.web;

// Returns the ISO timestamp of the last message sent by a non-agent, or null
const getLastClientMessageAt = (conversation) => {
  const messages = conversation.messages || [];
  const clientMessages = messages.filter((m) => m.senderId !== 'agent');
  if (clientMessages.length === 0) return null;
  return clientMessages[clientMessages.length - 1].createdAt || null;
};

// Returns minutes elapsed since a given ISO timestamp
const minutesSince = (isoTimestamp) => {
  if (!isoTimestamp) return 0;
  return (Date.now() - new Date(isoTimestamp).getTime()) / 60_000;
};

// Returns null | 'medium' | 'high' depending on client wait time on open conversations
const getResponseUrgency = (conversation) => {
  if (conversation.status === 'closed') return null;
  const lastClientAt = getLastClientMessageAt(conversation);
  const referenceAt  = lastClientAt || conversation.createdAt;
  const elapsed      = minutesSince(referenceAt);
  if (elapsed >= URGENCY_HIGH_MIN) return 'high';
  if (elapsed >= URGENCY_MED_MIN)  return 'medium';
  return null;
};

// Routes the send to the correct channel service
const dispatchSendMessage = (conversation, content) => {
  const { id: conversationId, channel, participantId } = conversation;
  if (channel === 'telegram') return telegramService.sendReply(conversationId, participantId, content);
  if (channel === 'whatsapp') return whatsappService.sendReply(conversationId, participantId, content);
  return chatService.sendMessage(conversationId, { senderId: 'agent', content });
};

// Resolves the dot color for a conversation: custom status takes precedence over built-in
const resolveStatusColor = (conversation, conversationStatuses) => {
  if (conversation.statusId) {
    const custom = conversationStatuses.find((s) => s.id === conversation.statusId);
    if (custom) return { color: custom.color, name: custom.name };
  }
  const builtinColor = BUILTIN_STATUS_COLORS[conversation.status] || BUILTIN_STATUS_COLORS.open;
  const builtinName  = STATUS_META[conversation.status]?.label || conversation.status || 'Abierta';
  return { color: builtinColor, name: builtinName };
};

// Returns true when at least one message in the conversation was sent by a client
// (not the logged-in agent and not the AI system).
const conversationHasClientMessage = (conversation, currentUserId) => {
  const messages = conversation?.messages || [];
  return messages.some(
    (m) => m.senderId !== currentUserId && m.senderId !== 'ai' && m.senderId !== 'system' && m.senderId !== 'agent'
  );
};

// UX-APP-08 — pluralizes the Spanish word "conversación", used by
// SelectionHeader's plain "N conversaciones" counter.
const pluralizeConversations = (count) => (count === 1 ? 'conversación' : 'conversaciones');

// UX-APP-08 — full "N conversaciones seleccionadas" phrase for
// BulkActionBar's counter, where "conversación"/"conversaciones" AND
// "seleccionada"/"seleccionadas" must both agree in number (a plain suffix
// like `pluralizeConversations` alone would leave "1 conversación
// seleccionadas" — grammatically wrong).
const formatSelectedConversationsCount = (count) =>
  count === 1 ? '1 conversación seleccionada' : `${count} conversaciones seleccionadas`;

// UX-APP-08 — CSV column order, exactly as specified in
// UX_SPEC_INBOX_BULK_ACTIONS.md. `messageCount` is left as '' (not 0) when
// the conversation's full message list was never loaded in this session —
// the list endpoint doesn't return it, and inventing a 0 would be incorrect.
const BULK_EXPORT_CSV_COLUMNS = [
  'id', 'channel', 'status', 'participantName', 'participantId',
  'assignedAgentName', 'messageCount', 'createdAt', 'updatedAt', 'lastMessage',
];

// UX-APP-08 — maps a conversation object (as already held in Inbox state) to
// one CSV row for the "Exportar selección" bulk action.
const conversationToCsvRow = (conv) => ({
  id: conv.id,
  channel: conv.channel,
  status: conv.status,
  participantName: conv.contactName || conv.name || 'Sin nombre',
  participantId: conv.contactId || '',
  assignedAgentName: conv.agentName || '',
  messageCount: conv.messages?.length ?? '',
  createdAt: conv.createdAt || '',
  updatedAt: conv.updatedAt || '',
  lastMessage: conv.lastMessage || '',
});

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function DemoBanner({ onDismiss }) {
  return (
    <div className="flex items-center gap-3 px-4 py-2.5 bg-indigo-900/30 border-b border-indigo-700/40 text-indigo-300 text-xs">
      <Zap size={14} className="shrink-0 text-indigo-400" />
      <span className="flex-1">Vista de demostración — conecta un canal real en <strong>Configuración → Integraciones</strong> para ver conversaciones reales.</span>
      <button onClick={onDismiss} className="text-indigo-400 hover:text-white transition text-xs shrink-0" aria-label="Cerrar aviso de vista de demostración">
        <X size={14} />
      </button>
    </div>
  );
}

// AUDIT-MEDIO-02 — Banner shown when the conversation list fails to load.
// Unlike DemoBanner it never auto-dismisses on its own: it stays until the
// retry succeeds, so the user always has a visible way out of the error.
function ConversationsLoadErrorBanner({ message, onRetry }) {
  return (
    <div className="flex items-center gap-3 px-4 py-2.5 bg-red-950/40 border-b border-red-700/40 text-red-300 text-xs">
      <AlertCircle size={14} className="shrink-0 text-red-400" />
      <span className="flex-1">{message}</span>
      <button
        onClick={onRetry}
        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-red-800/50 hover:bg-red-800/70 text-red-200 text-xs font-medium transition shrink-0"
      >
        Reintentar
      </button>
    </div>
  );
}

function ResponseUrgencyBadge({ urgency }) {
  if (!urgency) return null;
  const isHigh = urgency === 'high';
  const styles = isHigh
    ? 'bg-red-900/40 text-red-400 border border-red-700/50'
    : 'bg-orange-900/40 text-orange-400 border border-orange-700/50';
  const label = isHigh ? '>3h sin respuesta' : '>1h sin respuesta';
  return (
    <span className={`flex items-center gap-0.5 text-xs px-1.5 py-0.5 rounded font-medium ${styles}`}>
      <Clock size={10} />
      {label}
    </span>
  );
}

// Tabs for filtering conversations: Todas / Mis casos / Sin asignar
function FilterTabs({ activeFilter, onFilterChange, count }) {
  return (
    <div className="flex border-b border-slate-700">
      {FILTER_TABS.map((tab) => {
        const isActive = activeFilter === tab.id;
        return (
          <button
            key={tab.id}
            onClick={() => onFilterChange(tab.id)}
            className={`flex-1 px-3 py-2.5 text-xs font-medium transition border-b-2 ${
              isActive
                ? 'text-indigo-400 border-indigo-500'
                : 'text-slate-500 border-transparent hover:text-slate-300'
            }`}
          >
            {tab.label}
            {isActive && count > 0 && (
              <span className="ml-1.5 text-indigo-400">({count})</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

// Floating menu that appears when the user types "/" at the start of the message input
function QuickReplyMenu({ items, query, onSelect, onClose }) {
  const filtered = items.filter((item) =>
    item.shortcut.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div className="absolute bottom-full left-0 right-0 mb-1 bg-white border border-slate-200 shadow-lg rounded-lg overflow-hidden z-10">
      <p className="text-xs text-slate-400 px-3 py-2 border-b border-slate-100">
        Respuestas rápidas
      </p>
      {filtered.length === 0 ? (
        <p className="px-3 py-3 text-sm text-slate-500">
          No hay respuestas rápidas. Configúralas en Ajustes.
        </p>
      ) : (
        <div className="overflow-y-auto" style={{ maxHeight: `${MAX_QUICK_REPLY_VISIBLE * 52}px` }}>
          {filtered.map((item) => {
            const preview = item.content.length > QUICK_REPLY_PREVIEW_LENGTH
              ? `${item.content.slice(0, QUICK_REPLY_PREVIEW_LENGTH)}…`
              : item.content;
            return (
              <button
                key={item.id}
                onMouseDown={(e) => { e.preventDefault(); onSelect(item.content); }}
                className="w-full flex items-center gap-3 px-3 py-2.5 text-left hover:bg-indigo-50 transition"
              >
                <span className="font-mono text-indigo-600 text-sm shrink-0">/{item.shortcut}</span>
                <span className="text-slate-600 text-sm truncate">{preview}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

// Dot indicator reflecting the conversation's custom or built-in status.
// When a custom statusId is set the DB color takes precedence;
// otherwise the local CONVERSATION_STATUS_CONFIG drives the dot class.
function StatusDot({ conversation, conversationStatuses }) {
  if (conversation.statusId) {
    const { color, name } = resolveStatusColor(conversation, conversationStatuses);
    return (
      <span
        className="shrink-0 w-2 h-2 rounded-full"
        style={{ backgroundColor: color }}
        title={name}
      />
    );
  }
  const config = getStatusConfig(conversation.status);
  return (
    <span
      className={`shrink-0 w-2 h-2 rounded-full ${config.dotClass}`}
      title={config.label}
    />
  );
}

// Dropdown in the conversation header that lets the agent change the custom status
function StatusSelector({ conversation, conversationStatuses, onStatusChange }) {
  const [open, setOpen] = useState(false);
  const { color, name } = resolveStatusColor(conversation, conversationStatuses);

  const handleSelect = (statusId) => {
    setOpen(false);
    onStatusChange(statusId);
  };

  return (
    <div className="relative shrink-0">
      <button
        onClick={() => setOpen((prev) => !prev)}
        className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-700 hover:bg-slate-600 border border-slate-600 rounded-lg text-sm transition"
      >
        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: color }} />
        <span className="text-slate-200 max-w-[100px] truncate">{name}</span>
        <ChevronDown size={13} className="text-slate-400" />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} aria-hidden="true" />
          <div className="absolute right-0 top-full mt-1 w-48 bg-slate-800 border border-slate-700 rounded-lg shadow-xl z-40 overflow-hidden">
            {conversationStatuses.map((status) => (
              <button
                key={status.id}
                onClick={() => handleSelect(status.id)}
                className="w-full flex items-center gap-2 px-3 py-2.5 text-sm hover:bg-slate-700 transition text-left"
              >
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: status.color }} />
                <span className="text-slate-200 truncate">{status.name}</span>
              </button>
            ))}
            {conversationStatuses.length === 0 && (
              <p className="px-3 py-2.5 text-xs text-slate-500">
                Sin estados configurados. Agrégalos en Ajustes.
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}

// Dropdown that changes the built-in text status field using local constants.
// Calls PUT /chat/conversations/:id/status with body { status }.
// Updates optimistically and reverts on failure.
function BuiltinStatusSelector({ conversation, onStatusChange }) {
  const [open, setOpen] = useState(false);
  const config = getStatusConfig(conversation.status);

  const handleSelect = (statusKey) => {
    setOpen(false);
    if (statusKey !== conversation.status) onStatusChange(statusKey);
  };

  const closeOnOutsideClick = () => setOpen(false);

  return (
    <div className="relative shrink-0">
      <button
        onClick={() => setOpen((prev) => !prev)}
        className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-700 hover:bg-slate-600 border border-slate-600 rounded-lg text-sm transition"
      >
        <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${config.dotClass}`} />
        <span className="text-slate-200 max-w-[100px] truncate">{config.label}</span>
        <ChevronDown size={13} className="text-slate-400" />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={closeOnOutsideClick} aria-hidden="true" />
          <div className="absolute right-0 top-full mt-1 w-48 bg-slate-800 border border-slate-700 rounded-lg shadow-xl z-40 overflow-hidden">
            {Object.entries(CONVERSATION_STATUS_CONFIG).map(([key, meta]) => (
              <button
                key={key}
                onClick={() => handleSelect(key)}
                className="w-full flex items-center gap-2 px-3 py-2.5 text-sm hover:bg-slate-700 transition text-left"
              >
                <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${meta.dotClass}`} />
                <span className="text-slate-200 truncate">{meta.label}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

// Panel that shows AI-generated reply suggestions above the message input.
// Displays a skeleton loader while fetching and allows the agent to apply a suggestion.
function AiSuggestionsPanel({ suggestions, loading, onApply, onDismiss }) {
  if (!loading && suggestions.length === 0) return null;

  return (
    <div className="bg-slate-800 border border-indigo-500/30 rounded-lg p-3 mb-2">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-1">
          <Sparkles size={12} className="text-indigo-400" />
          <span className="text-xs text-slate-400">Sugerencias de IA</span>
        </div>
        <button
          onClick={onDismiss}
          className="text-slate-500 hover:text-slate-300"
          aria-label="Cerrar sugerencias"
        >
          <X size={12} />
        </button>
      </div>

      {loading ? (
        <div className="space-y-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="bg-slate-700 animate-pulse rounded h-4 w-full" />
          ))}
        </div>
      ) : (
        <div className="space-y-2">
          {suggestions.map((suggestion, index) => (
            <div key={index} className="flex items-start justify-between gap-2">
              <span className="text-sm text-slate-200 line-clamp-2 flex-1">
                {suggestion}
              </span>
              <button
                onClick={() => onApply(suggestion)}
                className="text-xs text-indigo-400 hover:text-indigo-300 whitespace-nowrap shrink-0"
              >
                Usar
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// COMP-04 — draft transform toolbar button definitions. Each entry maps a
// transformType accepted by POST /api/ai/transform-draft to its icon/label.
const DRAFT_TRANSFORM_ACTIONS = [
  { transformType: 'change_tone',  label: 'Cambiar tono',        Icon: Wand2 },
  { transformType: 'translate',    label: 'Traducir',            Icon: Languages },
  { transformType: 'fix_grammar',  label: 'Corregir gramática',  Icon: SpellCheck },
  { transformType: 'simplify',     label: 'Simplificar',         Icon: Minimize2 },
];

// Icon-only toolbar shown above the message composer (COMP-04), only while
// the draft has text and the composer itself is enabled. Each button sends
// the current draft to the AI transform-draft endpoint; the caller (Inbox)
// owns the request and decides whether to replace the draft.
function DraftTransformToolbar({ transforming, pendingTransformType, onTransform }) {
  return (
    <div className="flex items-center gap-1.5 mb-2">
      {DRAFT_TRANSFORM_ACTIONS.map(({ transformType, label, Icon }) => {
        const isPending = transforming && pendingTransformType === transformType;
        return (
          <button
            key={transformType}
            type="button"
            onClick={() => onTransform(transformType)}
            disabled={transforming}
            aria-label={label}
            title={label}
            className="p-1.5 rounded-lg bg-slate-700/60 hover:bg-slate-700 text-slate-300 hover:text-white
                       transition disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-slate-700/60"
          >
            {isPending ? <Spinner size="sm" variant="ring" /> : <Icon size={14} />}
          </button>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// UX-APP-08 — Inbox bulk actions (checkbox column, SelectionHeader, BulkActionBar)
// ---------------------------------------------------------------------------

// Per-row checkbox, rendered as a fixed-width column to the left of the
// avatar (never replaces it — avoids a horizontal layout shift on hover).
// stopPropagation on the input's own click keeps the row's onClick (which
// opens the conversation) from firing when the checkbox is toggled.
function RowSelectionCheckbox({ conversation, isSelected, forceVisible, onToggle }) {
  const visibilityClass = forceVisible ? 'opacity-100' : 'opacity-0 group-hover:opacity-100';
  const contactLabel = conversation.contactName || conversation.name || 'Sin nombre';
  return (
    <div className="flex items-center justify-center w-5 shrink-0 self-start mt-1">
      <input
        type="checkbox"
        checked={isSelected}
        onChange={() => onToggle(conversation.id)}
        onClick={(e) => e.stopPropagation()}
        aria-label={`Seleccionar conversación con ${contactLabel}`}
        className={`w-4 h-4 rounded border-slate-600 bg-slate-700 text-indigo-600 focus:ring-2
                    focus:ring-indigo-500 focus:ring-offset-0 cursor-pointer accent-indigo-600
                    transition-opacity ${visibilityClass}`}
      />
    </div>
  );
}

// Always-visible header row above the conversation list. Owns the "select
// all visible" checkbox, whose `indeterminate` state has no JSX/prop
// equivalent — it must be set imperatively on the DOM node via a ref inside
// a useEffect, per the spec. The plain "N conversaciones" counter hides
// itself once a selection is active — at that point BulkActionBar shows its
// own "N seleccionadas" counter directly below, so both would be redundant.
function SelectionHeader({ filteredConversations, selectedIds, onToggleSelectAll }) {
  const selectAllCheckboxRef = useRef(null);
  const visibleCount = filteredConversations.length;
  const selectedVisibleCount = filteredConversations.filter((c) => selectedIds.has(c.id)).length;
  const isAllSelected = visibleCount > 0 && selectedVisibleCount === visibleCount;
  const isPartiallySelected = selectedVisibleCount > 0 && !isAllSelected;
  const hasActiveSelection = selectedIds.size > 0;

  useEffect(() => {
    if (selectAllCheckboxRef.current) {
      selectAllCheckboxRef.current.indeterminate = isPartiallySelected;
    }
  }, [isPartiallySelected]);

  return (
    <div className="flex items-center gap-2 px-4 py-2 border-b border-slate-700/50 shrink-0">
      <input
        ref={selectAllCheckboxRef}
        type="checkbox"
        checked={isAllSelected}
        onChange={onToggleSelectAll}
        aria-checked={isPartiallySelected ? 'mixed' : (isAllSelected ? 'true' : 'false')}
        aria-label="Seleccionar todas las conversaciones visibles"
        className="w-4 h-4 rounded border-slate-600 bg-slate-700 text-indigo-600 focus:ring-2
                   focus:ring-indigo-500 focus:ring-offset-0 cursor-pointer accent-indigo-600"
      />
      {!hasActiveSelection && (
        <span className="text-xs text-slate-400">
          {visibleCount} {pluralizeConversations(visibleCount)}
        </span>
      )}
    </div>
  );
}

// Shared visual shell for all bulk-action popovers (Asignar/Estado/Etiquetar):
// click-away overlay + absolutely-positioned panel, per the spec's shared shell.
function BulkActionPopoverShell({ onClose, children }) {
  return (
    <>
      <div className="fixed inset-0 z-10" onClick={onClose} aria-hidden="true" />
      <div className="absolute mt-1 bg-slate-800 border border-slate-700 rounded-lg shadow-xl z-20 py-1 min-w-[180px]">
        {children}
      </div>
    </>
  );
}

// Popover for the "Asignar" bulk action: lists agents + a trailing
// "Sin asignar" option (memberId null), same set already loaded for the
// single-conversation assignment dropdown in the detail header.
function AssignPopover({ agents, onSelect, onClose }) {
  return (
    <BulkActionPopoverShell onClose={onClose}>
      {agents.map((agent) => (
        <button
          key={agent.id}
          onClick={() => onSelect(agent.id)}
          className="w-full flex items-center gap-2 px-3 py-2 text-sm text-slate-200 hover:bg-slate-700 transition text-left"
        >
          {agent.name}
        </button>
      ))}
      <button
        onClick={() => onSelect(null)}
        className="w-full flex items-center gap-2 px-3 py-2 text-sm text-slate-400 hover:bg-slate-700
                   transition text-left border-t border-slate-700 mt-1 pt-2"
      >
        Sin asignar
      </button>
    </BulkActionPopoverShell>
  );
}

// Popover for the "Cambiar estado" bulk action: the 3 built-in statuses,
// using the same STATUS_META badge colors as the row/detail status badges.
function StatusPopover({ onSelect, onClose }) {
  return (
    <BulkActionPopoverShell onClose={onClose}>
      {Object.entries(STATUS_META).map(([statusKey, meta]) => (
        <button
          key={statusKey}
          onClick={() => onSelect(statusKey)}
          className="w-full flex items-center px-3 py-2 hover:bg-slate-700 transition text-left"
        >
          <span className={`text-xs px-1.5 py-0.5 rounded font-medium ${meta.color}`}>{meta.label}</span>
        </button>
      ))}
    </BulkActionPopoverShell>
  );
}

// Popover for the "Etiquetar" bulk action: a multiselect of checkboxes over
// `availableTags`, applied only once via the trailing "Aplicar" button — not
// tag-by-tag as each checkbox is marked (per spec, to avoid N×M partial calls
// firing while the user is still deciding which tags to mark).
function TagsPopover({ availableTags, onApply, onClose }) {
  const [selectedTagIds, setSelectedTagIds] = useState(new Set());

  const toggleTag = (tagId) => {
    setSelectedTagIds((prev) => {
      const next = new Set(prev);
      if (next.has(tagId)) next.delete(tagId);
      else next.add(tagId);
      return next;
    });
  };

  return (
    <BulkActionPopoverShell onClose={onClose}>
      {availableTags.length === 0 ? (
        <p className="px-3 py-2 text-xs text-slate-500">Sin tags configurados.</p>
      ) : (
        availableTags.map((tag) => (
          <label key={tag.id} className="flex items-center gap-2 px-3 py-2 text-sm hover:bg-slate-700 transition cursor-pointer">
            <input
              type="checkbox"
              checked={selectedTagIds.has(tag.id)}
              onChange={() => toggleTag(tag.id)}
              className="w-3.5 h-3.5 rounded border-slate-600 bg-slate-700 text-indigo-600 accent-indigo-600"
            />
            <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: tag.color }} />
            <span className="text-slate-200 truncate">{tag.name}</span>
          </label>
        ))
      )}
      {availableTags.length > 0 && (
        <div className="px-3 pt-2 mt-1 border-t border-slate-700">
          <button
            onClick={() => onApply(Array.from(selectedTagIds))}
            disabled={selectedTagIds.size === 0}
            className="w-full px-2 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50
                       disabled:cursor-not-allowed text-white text-xs font-medium transition"
          >
            Aplicar
          </button>
        </div>
      )}
    </BulkActionPopoverShell>
  );
}

// Shared shell for the 5 bulk-action buttons: label + icon, swaps to a
// Spinner while its own action is the one currently in flight (so it's
// always clear which of the 5 is running), and hosts the button's own
// popover (if any) as a `relative`-positioned child.
function BulkActionButton({ label, ariaLabel, Icon, isPending, disabled, onClick, children }) {
  return (
    <div className="relative">
      <button
        onClick={onClick}
        disabled={disabled}
        aria-disabled={disabled ? 'true' : 'false'}
        aria-label={ariaLabel}
        className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-700 hover:bg-slate-600 text-slate-200
                   transition flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {isPending ? <Spinner size="sm" variant="ring" /> : <Icon size={13} />}
        {label}
      </button>
      {children}
    </div>
  );
}

// Action bar shown while `selectedCount > 0`. Rendered by Inbox wrapped in an
// AnimatePresence/motion.div (height 0 -> auto, same pattern as Accordion.jsx)
// so it's always in normal document flow — never floating over the list.
// Owns its own 3 popover open/close states locally (pure UI concern); the
// actual bulk-action execution (network calls, optimistic state, toasts)
// lives in Inbox and is passed down as callbacks.
function BulkActionBar({
  selectedCount,
  agents,
  availableTags,
  pendingBulkAction,
  onAssign,
  onStatusChange,
  onApplyTags,
  onArchiveClick,
  onExport,
  onDeselectAll,
}) {
  const [assignPopoverOpen, setAssignPopoverOpen] = useState(false);
  const [statusPopoverOpen, setStatusPopoverOpen] = useState(false);
  const [tagsPopoverOpen, setTagsPopoverOpen] = useState(false);
  const isDisabled = pendingBulkAction !== null;

  useEffect(() => {
    const anyPopoverOpen = assignPopoverOpen || statusPopoverOpen || tagsPopoverOpen;
    if (!anyPopoverOpen) return;
    const closeAllOnEscape = (e) => {
      if (e.key !== 'Escape') return;
      setAssignPopoverOpen(false);
      setStatusPopoverOpen(false);
      setTagsPopoverOpen(false);
    };
    document.addEventListener('keydown', closeAllOnEscape);
    return () => document.removeEventListener('keydown', closeAllOnEscape);
  }, [assignPopoverOpen, statusPopoverOpen, tagsPopoverOpen]);

  const handleAssignSelect = (memberId) => { setAssignPopoverOpen(false); onAssign(memberId); };
  const handleStatusSelect = (status) => { setStatusPopoverOpen(false); onStatusChange(status); };
  const handleTagsApply = (tagIds) => { setTagsPopoverOpen(false); onApplyTags(tagIds); };

  return (
    <div className="flex flex-col gap-2 px-4 py-2.5 bg-indigo-600/10 border-b border-indigo-500/30">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-indigo-300" aria-live="polite">
          {formatSelectedConversationsCount(selectedCount)}
        </span>
        <button
          onClick={onDeselectAll}
          disabled={isDisabled}
          aria-disabled={isDisabled ? 'true' : 'false'}
          className="text-xs text-slate-400 hover:text-slate-200 transition disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Deseleccionar todo
        </button>
      </div>

      <div className="flex items-center gap-1.5 flex-wrap">
        <BulkActionButton
          label="Asignar" ariaLabel="Asignar conversaciones seleccionadas" Icon={UserCheck}
          isPending={pendingBulkAction === 'assign'} disabled={isDisabled}
          onClick={() => setAssignPopoverOpen((prev) => !prev)}
        >
          {assignPopoverOpen && (
            <AssignPopover agents={agents} onSelect={handleAssignSelect} onClose={() => setAssignPopoverOpen(false)} />
          )}
        </BulkActionButton>

        <BulkActionButton
          label="Estado" ariaLabel="Cambiar estado de conversaciones seleccionadas" Icon={CircleDot}
          isPending={pendingBulkAction === 'status'} disabled={isDisabled}
          onClick={() => setStatusPopoverOpen((prev) => !prev)}
        >
          {statusPopoverOpen && (
            <StatusPopover onSelect={handleStatusSelect} onClose={() => setStatusPopoverOpen(false)} />
          )}
        </BulkActionButton>

        <BulkActionButton
          label="Etiquetar" ariaLabel="Etiquetar conversaciones seleccionadas" Icon={Tag}
          isPending={pendingBulkAction === 'tags'} disabled={isDisabled}
          onClick={() => setTagsPopoverOpen((prev) => !prev)}
        >
          {tagsPopoverOpen && (
            <TagsPopover availableTags={availableTags} onApply={handleTagsApply} onClose={() => setTagsPopoverOpen(false)} />
          )}
        </BulkActionButton>

        <BulkActionButton
          label="Archivar" ariaLabel="Archivar conversaciones seleccionadas" Icon={Archive}
          isPending={pendingBulkAction === 'archive'} disabled={isDisabled}
          onClick={onArchiveClick}
        />

        <BulkActionButton
          label="Exportar" ariaLabel="Exportar selección a CSV" Icon={Download}
          isPending={false} disabled={false}
          onClick={onExport}
        />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export default function Inbox({ searchTerm = '', filterStatus = 'all', onNavigateToSettings }) {
  const { t, formatTime } = useSettings();
  const [selectedConversation, setSelectedConversation] = useState(null);
  const [messageText, setMessageText] = useState('');
  const [conversations, setConversations] = useState([]);
  const [isMockData, setIsMockData] = useState(false);
  const [showDemoBanner, setShowDemoBanner] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  // AUDIT-MEDIO-02 — dedicated error state for the conversation list load,
  // kept separate from `error` (which reports send/status-change failures
  // inside the detail pane and is invisible when no conversation is selected).
  const [loadError, setLoadError] = useState(null);
  const [agents, setAgents] = useState([]);
  const [assigningAgent, setAssigningAgent] = useState(false);
  const [assignError, setAssignError] = useState(null);
  const [escalatedAlert, setEscalatedAlert] = useState(null);
  const [availableTags, setAvailableTags] = useState([]);
  const [conversationTags, setConversationTags] = useState([]);
  const [showTagSelector, setShowTagSelector] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  // UX-APP-08 — bulk actions selection state. `selectedIds` (checkboxes for
  // bulk actions) is a Set<string> and is DISTINCT from `selectedConversation`
  // (the single conversation open in the detail pane) — they coexist and are
  // never mixed. pendingBulkAction is null while idle, or one of
  // 'assign' | 'status' | 'tags' | 'archive' while a batch is in flight —
  // doubles as both the "an action is running" flag and "which one" for the
  // spinner on the correct BulkActionBar button.
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [pendingBulkAction, setPendingBulkAction] = useState(null);
  const [bulkArchiveConfirmOpen, setBulkArchiveConfirmOpen] = useState(false);
  const { toast } = useToast();

  // Feature 3.2 — filter tabs
  const [activeFilter, setActiveFilter] = useState('all');

  // AUDIT-ALTO-07 — real pagination for the conversation list
  const [inboxPage, setInboxPage] = useState(0);
  const [totalConversations, setTotalConversations] = useState(0);

  // Feature 3.3 — quick replies
  const [quickReplies, setQuickReplies] = useState([]);
  const [showQuickReplies, setShowQuickReplies] = useState(false);
  const [quickReplyQuery, setQuickReplyQuery] = useState('');

  // Feature 3.4 — conversation statuses
  const [conversationStatuses, setConversationStatuses] = useState([]);

  // Sprint 5 — AI reply suggestions
  const [suggestions, setSuggestions] = useState([]);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);

  // COMP-04 — AI draft transform toolbar (change tone / translate / fix grammar / simplify)
  const { transforming, transformError, applyTransform } = useTransformDraft();
  const [pendingTransformType, setPendingTransformType] = useState(null);

  // ARQU-03 — ContactContextPanel responsive state
  // contextPanelOpen: tablet (1024-1279px) overlay panel toggle
  // drawerOpen: mobile (<1024px) drawer toggle
  // activeTagFilter: tag id to filter conversations by; null means no filter
  const [contextPanelOpen, setContextPanelOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeTagFilter, setActiveTagFilter] = useState(null);

  const messagesEndRef = useRef(null);
  // VISUAL-04 — animates conversation rows entering/leaving the list
  // (e.g. after a delete or a new real-time message reorders the list).
  const [conversationListRef] = useAutoAnimate();

  // Load quick replies and conversation statuses once on mount
  useEffect(() => {
    let cancelled = false;
    const loadQuickReplies = async () => {
      try {
        const items = await quickRepliesService.getAll();
        if (!cancelled) setQuickReplies(Array.isArray(items) ? items : []);
      } catch (_err) {
        // Non-critical — quick-reply menu simply won't appear
      }
    };
    const loadConversationStatuses = async () => {
      try {
        const items = await conversationStatusesService.getAll();
        if (!cancelled) setConversationStatuses(Array.isArray(items) ? items : []);
      } catch (_err) {
        // Non-critical — status dot falls back to built-in colors
      }
    };
    loadQuickReplies();
    loadConversationStatuses();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    let cancelled = false;
    socketService.connect();
    loadConversations(activeFilter);

    const offMessage = socketService.onMessage((data) => {
      updateConversationWithMessage(data);
    });

    const offAssigned = socketService.onConversationAssigned(({ conversationId, memberId }) => {
      setConversations((prev) =>
        prev.map((c) => (c.id === conversationId ? { ...c, assignedToMember: memberId } : c))
      );
      setSelectedConversation((prev) =>
        prev?.id === conversationId ? { ...prev, assignedToMember: memberId } : prev
      );
    });

    const offTelegram = socketService.onNewTelegramMessage(({ conversation }) => {
      if (!conversation) return;
      setIsMockData(false);
      setConversations((prev) => {
        const withoutThis = prev.filter((c) => !c._isMock && c.id !== conversation.id);
        return [conversation, ...withoutThis];
      });
    });

    const offWhatsApp = socketService.onNewWhatsAppMessage(({ conversation }) => {
      if (!conversation) return;
      setIsMockData(false);
      setConversations((prev) => {
        const withoutThis = prev.filter((c) => !c._isMock && c.id !== conversation.id);
        return [conversation, ...withoutThis];
      });
    });

    const offEscalated = socketService.onConversationEscalated((event) => {
      setConversations((prev) =>
        prev.map((c) => (c.id === event.conversationId ? { ...c, priority: 'urgent' } : c))
      );
      setEscalatedAlert((prev) =>
        prev?.conversationId === event.conversationId ? prev : event
      );
    });

    const loadAgents = async () => {
      try {
        const list = await agentService.getAgents();
        if (!cancelled) setAgents(Array.isArray(list) ? list : []);
      } catch (_err) {
        // Non-critical
      }
    };
    const loadAvailableTags = async () => {
      try {
        const tags = await tagsService.getTags();
        if (!cancelled) setAvailableTags(Array.isArray(tags) ? tags : []);
      } catch (_err) {
        // Non-critical
      }
    };
    loadAgents();
    loadAvailableTags();

    return () => {
      cancelled = true;
      offMessage();
      offAssigned();
      offTelegram();
      offWhatsApp();
      offEscalated();
    };
  }, []);

  // Feature 3.2 — re-fetch when the active filter changes (reset to first page)
  useEffect(() => {
    setInboxPage(0);
    loadConversations(activeFilter, 0);
  }, [activeFilter]);

  useEffect(() => {
    if (!selectedConversation?.id) return;
    const tenantId = authService.getUser()?.tenantId || 'default';
    socketService.joinConversation(selectedConversation.id, tenantId);
    return () => {
      socketService.leaveConversation(selectedConversation.id);
    };
  }, [selectedConversation?.id]);

  useEffect(() => {
    if (!selectedConversation?.id || isMockData) {
      setConversationTags([]);
      setShowTagSelector(false);
      return;
    }
    let cancelled = false;
    tagsService.getConversationTags(selectedConversation.id)
      .then((tags) => { if (!cancelled) setConversationTags(Array.isArray(tags) ? tags : []); })
      .catch(() => { if (!cancelled) setConversationTags([]); });
    return () => { cancelled = true; };
  }, [selectedConversation?.id, isMockData]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [selectedConversation?.messages]);

  // Sprint 5 — request AI suggestions with debounce when the draft changes.
  // Only fires when: draft has enough characters, the conversation is real,
  // and at least one client message exists (to give the AI context).
  useEffect(() => {
    const currentUserId = authService.getUser()?.id;
    const hasClientMessage = conversationHasClientMessage(selectedConversation, currentUserId);

    if (
      isMockData ||
      !selectedConversation?.id ||
      !messageText ||
      messageText.length < AI_SUGGESTION_MIN_LENGTH ||
      !hasClientMessage
    ) {
      setSuggestions([]);
      return;
    }

    const debounceTimer = setTimeout(async () => {
      setLoadingSuggestions(true);
      try {
        const result = await aiSuggestionsService.getSuggestions(
          selectedConversation.id,
          messageText
        );
        setSuggestions(result);
      } catch {
        setSuggestions([]);
      } finally {
        setLoadingSuggestions(false);
      }
    }, AI_SUGGESTION_DEBOUNCE_MS);

    return () => clearTimeout(debounceTimer);
  }, [messageText, selectedConversation?.id, isMockData]);

  // ---------------------------------------------------------------------------
  // Data loading
  // ---------------------------------------------------------------------------

  const loadConversations = async (filter, page = 0) => {
    setLoading(true);
    setLoadError(null);
    try {
      const filterParam = filter === 'all' ? undefined : filter;
      const res = await chatService.getConversations({ filter: filterParam, page, pageSize: CONVERSATIONS_PAGE_SIZE });
      const items = res?.data?.items || res?.items || [];
      const total = res?.data?.total ?? res?.total ?? items.length;
      // Mock fallback only applies to a truly empty first page — an empty later
      // page (e.g. after deleting the last item on it) should show the empty state.
      if (items.length === 0 && page === 0) {
        setConversations(MOCK_CONVERSATIONS);
        setIsMockData(true);
        setTotalConversations(MOCK_CONVERSATIONS.length);
      } else {
        setConversations(items);
        setIsMockData(false);
        setTotalConversations(total);
      }
    } catch (err) {
      setLoadError('No se pudieron cargar las conversaciones. Verifica tu conexión e intenta de nuevo.');
      if (import.meta.env.DEV) {
        console.error('Failed to load conversations from API:', err?.message);
      }
    } finally {
      setLoading(false);
    }
  };

  // Re-runs the load for the currently active filter/page — used by the
  // retry button in ConversationsLoadErrorBanner (AUDIT-MEDIO-02).
  const retryLoadConversations = () => {
    loadConversations(activeFilter, inboxPage);
  };

  // Fetches a specific page for the active filter and syncs the page state.
  const goToConversationsPage = (nextPage) => {
    setInboxPage(nextPage);
    loadConversations(activeFilter, nextPage);
  };

  // ---------------------------------------------------------------------------
  // Event handlers
  // ---------------------------------------------------------------------------

  const updateConversationWithMessage = (messageData) => {
    setConversations((prev) =>
      prev.map((conv) => {
        if (conv.id !== messageData.conversationId) return conv;
        return {
          ...conv,
          lastMessage: messageData.message.content,
          messages: [...(conv.messages || []), messageData.message],
        };
      })
    );
    setSelectedConversation((prev) => {
      if (!prev || prev.id !== messageData.conversationId) return prev;
      return {
        ...prev,
        lastMessage: messageData.message.content,
        messages: [...(prev.messages || []), messageData.message],
      };
    });
  };

  const handleSendMessage = async () => {
    if (!messageText.trim()) { setError('El mensaje no puede estar vacío'); return; }
    if (!selectedConversation) { setError('Selecciona una conversación primero'); return; }
    try {
      await dispatchSendMessage(selectedConversation, messageText);
      setMessageText('');
      setSuggestions([]);
      setError(null);
    } catch (err) {
      setError(err.response?.data?.error || 'Error enviando mensaje');
    }
  };

  const handleAssignAgent = async (agentId) => {
    if (!selectedConversation) return;
    setAssigningAgent(true);
    setAssignError(null);
    try {
      await agentService.assignConversation(selectedConversation.id, agentId || null);
      const assignedAgent = agents.find((a) => a.id === agentId);
      const updatedConv = {
        ...selectedConversation,
        assignedToMember: agentId || null,
        agentName: assignedAgent?.name || null,
      };
      setSelectedConversation(updatedConv);
      setConversations((prev) =>
        prev.map((c) => (c.id === updatedConv.id ? { ...c, assignedToMember: agentId, agentName: assignedAgent?.name || null } : c))
      );
    } catch (_err) {
      setAssignError('No se pudo asignar el agente. Intenta de nuevo.');
    } finally {
      setAssigningAgent(false);
    }
  };

  const handleAddTag = async (tagId) => {
    if (!selectedConversation?.id) return;
    try {
      await tagsService.addTag(selectedConversation.id, tagId);
      const tag = availableTags.find((t) => t.id === tagId);
      if (tag) setConversationTags((prev) => [...prev.filter((t) => t.id !== tagId), tag]);
    } catch (_err) {
      // Non-critical
    }
    setShowTagSelector(false);
  };

  const handleRemoveTag = async (tagId) => {
    if (!selectedConversation?.id) return;
    try {
      await tagsService.removeTag(selectedConversation.id, tagId);
      setConversationTags((prev) => prev.filter((t) => t.id !== tagId));
    } catch (_err) {
      // Non-critical
    }
  };

  const handleDeleteConversation = async (e, conv) => {
    e.stopPropagation();
    if (confirmDeleteId !== conv.id) {
      setConfirmDeleteId(conv.id);
      return;
    }
    setConfirmDeleteId(null);
    try {
      await chatService.deleteConversation(conv.id);
      setConversations((prev) => prev.filter((c) => c.id !== conv.id));
      if (selectedConversation?.id === conv.id) setSelectedConversation(null);
    } catch (_err) {
      // Deletion failure leaves the conversation in the list
    }
  };

  // ---------------------------------------------------------------------------
  // UX-APP-08 — Bulk actions: selection + shared Promise.allSettled core
  // ---------------------------------------------------------------------------

  // Toggles a single conversation's checkbox (row click stopPropagation
  // happens in RowSelectionCheckbox — this only ever flips the Set).
  const toggleConversationSelected = (conversationId) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(conversationId)) next.delete(conversationId);
      else next.add(conversationId);
      return next;
    });
  };

  // "Select all" toggle in SelectionHeader — only affects conversations
  // currently visible under the active filter/search/tag, never other pages
  // or other filters (selections there are preserved untouched — see below).
  const toggleSelectAllVisible = () => {
    const visibleIds = filteredConversations.map((c) => c.id);
    const allVisibleSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.has(id));
    setSelectedIds((prev) => {
      if (allVisibleSelected) {
        const next = new Set(prev);
        visibleIds.forEach((id) => next.delete(id));
        return next;
      }
      return new Set([...prev, ...visibleIds]);
    });
  };

  const clearSelection = () => setSelectedIds(new Set());

  // Runs `actionFn` for every item in `items` via Promise.allSettled — never
  // Promise.all, which would abort the whole batch on the first rejection.
  // Returns which items succeeded vs failed so each bulk handler can apply
  // its own optimistic-update/revert/toast logic around this shared core.
  const runBulkAction = async (items, actionFn) => {
    const results = await Promise.allSettled(items.map((item) => actionFn(item)));
    const succeeded = [];
    const failed = [];
    results.forEach((result, index) => {
      if (result.status === 'fulfilled') succeeded.push(items[index]);
      else failed.push(items[index]);
    });
    return { succeeded, failed };
  };

  // Applies the same partial patch to every selected conversation, in both
  // the list state and the open detail pane if it's one of them — the
  // optimistic half of a bulk action (Assign / Status / Archive reuse this).
  const applyBulkConversationPatch = (ids, patch) => {
    const idSet = new Set(ids);
    setConversations((prev) => prev.map((c) => (idSet.has(c.id) ? { ...c, ...patch } : c)));
    setSelectedConversation((prev) => (prev && idSet.has(prev.id) ? { ...prev, ...patch } : prev));
  };

  // Reverts only the conversations whose bulk call failed, using the full
  // pre-action snapshot captured right before the batch was fired.
  const revertBulkConversationPatch = (failedIds, previousConversations) => {
    if (failedIds.length === 0) return;
    const failedIdSet = new Set(failedIds);
    const previousById = new Map(previousConversations.map((c) => [c.id, c]));
    setConversations((prev) =>
      prev.map((c) => (failedIdSet.has(c.id) && previousById.has(c.id) ? previousById.get(c.id) : c))
    );
    setSelectedConversation((prev) =>
      prev && failedIdSet.has(prev.id) && previousById.has(prev.id) ? previousById.get(prev.id) : prev
    );
  };

  // Optimistically merges the tags being applied into each selected
  // conversation (list row + detail pane + the dedicated conversationTags
  // state driving the tags panel), de-duplicated by tag id.
  const mergeTagsList = (existingTags, tagsToApply) => {
    const merged = [...(existingTags || [])];
    tagsToApply.forEach((tag) => {
      if (!merged.some((t) => (t.id || t) === tag.id)) merged.push(tag);
    });
    return merged;
  };

  const applyOptimisticTagsToConversations = (ids, tagsToApply) => {
    const idSet = new Set(ids);
    setConversations((prev) =>
      prev.map((c) => (idSet.has(c.id) ? { ...c, tags: mergeTagsList(c.tags, tagsToApply) } : c))
    );
    setSelectedConversation((prev) =>
      prev && idSet.has(prev.id) ? { ...prev, tags: mergeTagsList(prev.tags, tagsToApply) } : prev
    );
    if (selectedConversation && idSet.has(selectedConversation.id)) {
      setConversationTags((prev) => mergeTagsList(prev, tagsToApply));
    }
  };

  // Shared success/partial/failure toast + selectedIds outcome after a bulk
  // batch resolves, reused by Assign/Status/Tags/Archive so the exact
  // wording and selection rule from the spec lives in one place:
  // - success total  -> toast success, selection cleared entirely.
  // - failure total   -> toast error, selection kept intact for retry.
  // - partial success -> toast warning, selection reduced to failed ids only.
  const applyBulkActionOutcome = (succeededIds, failedIds) => {
    const total = succeededIds.length + failedIds.length;
    if (failedIds.length === 0) {
      toast.success(`${total} conversaciones actualizadas`);
      clearSelection();
      return;
    }
    if (succeededIds.length === 0) {
      toast.error('No se pudo actualizar ninguna conversación. Intenta de nuevo.');
      return;
    }
    toast.warning(
      `${succeededIds.length} de ${total} conversaciones actualizadas. ${failedIds.length} no se pudieron actualizar — siguen seleccionadas para reintentar.`
    );
    setSelectedIds(new Set(failedIds));
  };

  // "Asignar" bulk action — PATCH .../assign per conversation.
  const handleBulkAssign = async (memberId) => {
    if (pendingBulkAction) return;
    setPendingBulkAction('assign');
    const ids = Array.from(selectedIds);
    const previousConversations = conversations;
    const assignedAgent = agents.find((a) => a.id === memberId);
    applyBulkConversationPatch(ids, { assignedToMember: memberId || null, agentName: assignedAgent?.name || null });
    const { succeeded, failed } = await runBulkAction(ids, (id) => agentService.assignConversation(id, memberId || null));
    revertBulkConversationPatch(failed, previousConversations);
    applyBulkActionOutcome(succeeded, failed);
    setPendingBulkAction(null);
  };

  // Shared core for "Cambiar estado" and "Archivar" (archive is just
  // status:'closed' through the same endpoint) — only the pending-action
  // label differs between the two callers, so the right button spins.
  const runBulkStatusChange = async (status) => {
    const ids = Array.from(selectedIds);
    const previousConversations = conversations;
    applyBulkConversationPatch(ids, { status });
    const { succeeded, failed } = await runBulkAction(ids, (id) => chatService.updateBuiltinStatus(id, status));
    revertBulkConversationPatch(failed, previousConversations);
    applyBulkActionOutcome(succeeded, failed);
  };

  // "Cambiar estado" bulk action — PUT .../status per conversation.
  const handleBulkStatusChange = async (status) => {
    if (pendingBulkAction) return;
    setPendingBulkAction('status');
    await runBulkStatusChange(status);
    setPendingBulkAction(null);
  };

  // "Etiquetar" bulk action — applies every tag marked in the popover to
  // every selected conversation. Fires one addTag call per (conversation,
  // tag) pair via Promise.allSettled; a conversation counts as failed if any
  // of its own tag calls failed — tags have no single "previous value" to
  // revert to, so a failed conversation simply loses the tags this batch
  // just tried to add (reverted to the pre-action snapshot).
  const handleBulkApplyTags = async (tagIds) => {
    if (pendingBulkAction || tagIds.length === 0) return;
    setPendingBulkAction('tags');
    const ids = Array.from(selectedIds);
    const previousConversations = conversations;
    const tagsToApply = availableTags.filter((t) => tagIds.includes(t.id));
    applyOptimisticTagsToConversations(ids, tagsToApply);

    const pairs = ids.flatMap((conversationId) => tagIds.map((tagId) => ({ conversationId, tagId })));
    const { failed: failedPairs } = await runBulkAction(pairs, (pair) => tagsService.addTag(pair.conversationId, pair.tagId));
    const failedConversationIds = [...new Set(failedPairs.map((pair) => pair.conversationId))];

    revertBulkConversationPatch(failedConversationIds, previousConversations);
    const succeededConversationIds = ids.filter((id) => !failedConversationIds.includes(id));
    applyBulkActionOutcome(succeededConversationIds, failedConversationIds);
    setPendingBulkAction(null);
  };

  // "Archivar" bulk action — confirmed via ConfirmModal, then runs the same
  // Promise.allSettled flow as "Cambiar estado" with status: 'closed'.
  const handleBulkArchiveConfirm = async () => {
    setBulkArchiveConfirmOpen(false);
    if (pendingBulkAction) return;
    setPendingBulkAction('archive');
    await runBulkStatusChange('closed');
    setPendingBulkAction(null);
  };

  // Cancelling the archive confirmation leaves the selection untouched.
  const handleBulkArchiveCancel = () => setBulkArchiveConfirmOpen(false);

  // "Exportar selección" — 100% client-side, no backend call. Reads only the
  // conversations already in `filteredConversations` that are selected (per
  // spec — not the full `selectedIds` set across other filters/pages).
  const handleExportSelection = () => {
    const selectedVisibleConversations = filteredConversations.filter((conv) => selectedIds.has(conv.id));
    const rows = selectedVisibleConversations.map(conversationToCsvRow);
    const csvContent = buildCsvContent(BULK_EXPORT_CSV_COLUMNS, rows);
    const dateTag = new Date().toISOString().slice(0, 10);
    downloadCsv(`conversaciones_seleccionadas_${dateTag}.csv`, csvContent);
    toast.success(`CSV exportado — ${rows.length} conversaciones`);
  };

  // Feature 3.3 — quick reply selection: inserts content and closes the menu
  const handleQuickReplySelect = (content) => {
    setMessageText(content);
    setShowQuickReplies(false);
    setQuickReplyQuery('');
  };

  // Feature 3.3 — track "/" trigger in the message input
  const handleMessageChange = (e) => {
    const value = e.target.value;
    setMessageText(value);
    if (value.startsWith('/')) {
      setQuickReplyQuery(value.slice(1));
      setShowQuickReplies(true);
    } else {
      setShowQuickReplies(false);
      setQuickReplyQuery('');
    }
  };

  const handleMessageKeyDown = (e) => {
    if (e.key === 'Escape' && showQuickReplies) {
      // UX-APP-07: stops the key from reaching the global Escape shortcut
      // below (deselect conversation) — closing the quick-reply menu should
      // not also deselect the conversation in the same keystroke.
      e.stopPropagation();
      setShowQuickReplies(false);
      setQuickReplyQuery('');
      return;
    }
    if (e.key === 'Enter' && !e.shiftKey && !isMockData && !showQuickReplies) {
      // UX-APP-07: stops the key from reaching the global Ctrl+Enter shortcut
      // below — this plain-Enter path already sends the message, so letting
      // it also bubble to the document listener would send it twice when
      // Ctrl is held while the composer has focus.
      e.stopPropagation();
      handleSendMessage();
    }
  };

  // Sprint 5 — apply an AI suggestion: fills the input and clears the panel
  const handleApplySuggestion = (suggestion) => {
    setMessageText(suggestion);
    setSuggestions([]);
  };

  // COMP-04 — send the current draft to the AI transform endpoint and
  // replace the composer with the result. Silently no-ops on throttle or
  // provider-unavailable responses (surfaced via `transformError` instead).
  const handleTransformDraft = async (transformType) => {
    if (!messageText.trim() || transforming) return;
    setPendingTransformType(transformType);
    const transformedText = await applyTransform(messageText, transformType);
    if (transformedText) setMessageText(transformedText);
    setPendingTransformType(null);
  };

  // Feature 3.4 — optimistic update for custom status change
  const handleStatusChange = async (statusId) => {
    if (!selectedConversation) return;
    const previousStatusId = selectedConversation.statusId;

    // Optimistic update
    const updatedConv = { ...selectedConversation, statusId };
    setSelectedConversation(updatedConv);
    setConversations((prev) =>
      prev.map((c) => (c.id === updatedConv.id ? { ...c, statusId } : c))
    );

    try {
      await conversationStatusesService.updateConversationStatus(selectedConversation.id, statusId);
    } catch (_err) {
      // Revert on failure
      setSelectedConversation((prev) => prev ? { ...prev, statusId: previousStatusId } : prev);
      setConversations((prev) =>
        prev.map((c) => (c.id === selectedConversation.id ? { ...c, statusId: previousStatusId } : c))
      );
      setError('No se pudo actualizar el estado. Intenta de nuevo.');
    }
  };

  // ARQU-03 — navigate to a conversation by id (from ContactContextPanel history click)
  // Uses local state when available; falls back to a service fetch.
  const handleNavigateToConversation = async (convId) => {
    const existing = conversations.find((c) => c.id === convId);
    if (existing) { setSelectedConversation(existing); return; }
    try {
      const result = await chatService.getConversationById(convId);
      if (result) setSelectedConversation(result);
    } catch (_err) {
      // Navigation failure is non-critical; the current conversation stays active
    }
  };

  // ARQU-03 — toggle tag filter on the conversation list
  const handleFilterByTag = (tagId) => {
    setActiveTagFilter((prev) => (prev === tagId ? null : tagId));
  };

  // Sprint 1D — optimistic update for built-in text status field
  // Uses PUT /chat/conversations/:id/status with body { status }
  const handleBuiltinStatusChange = async (newStatus) => {
    if (!selectedConversation) return;
    const previousStatus = selectedConversation.status;

    // Optimistic update — reflect change immediately in UI
    setSelectedConversation((prev) => prev ? { ...prev, status: newStatus } : prev);
    setConversations((prev) =>
      prev.map((c) => (c.id === selectedConversation.id ? { ...c, status: newStatus } : c))
    );

    try {
      await chatService.updateBuiltinStatus(selectedConversation.id, newStatus);
    } catch (_err) {
      // Revert to previous status on failure
      setSelectedConversation((prev) => prev ? { ...prev, status: previousStatus } : prev);
      setConversations((prev) =>
        prev.map((c) => (c.id === selectedConversation.id ? { ...c, status: previousStatus } : c))
      );
      setError('No se pudo actualizar el estado. Intenta de nuevo.');
    }
  };

  // ---------------------------------------------------------------------------
  // Derived data
  // ---------------------------------------------------------------------------

  const urgencyRank = (conv) => {
    const u = getResponseUrgency(conv);
    if (u === 'high')   return 0;
    if (u === 'medium') return 1;
    return 2;
  };

  const filteredConversations = conversations
    .filter((conv) => {
      const term = searchTerm.toLowerCase();
      const matchesSearch =
        !searchTerm ||
        (conv.name || '').toLowerCase().includes(term) ||
        (conv.contactName || '').toLowerCase().includes(term) ||
        (conv.lastMessage || '').toLowerCase().includes(term);
      const matchesStatus =
        filterStatus === 'all' || conv.status === filterStatus;
      // ARQU-03 — tag filter (AND with existing filters — orthogonal dimensions)
      const matchesTag =
        !activeTagFilter ||
        (conv.tags || []).some((t) => (t.id || t) === activeTagFilter);
      return matchesSearch && matchesStatus && matchesTag;
    })
    .sort((a, b) => urgencyRank(a) - urgencyRank(b));

  const totalUnread = filteredConversations.reduce(
    (sum, conv) => sum + (typeof conv.unread === 'number' ? conv.unread : 0),
    0
  );

  // ---------------------------------------------------------------------------
  // UX-APP-07 — contextual keyboard shortcuts
  // ---------------------------------------------------------------------------

  // Moves the active selection by `offset` positions within the currently
  // filtered/sorted list (J = +1, K = -1), clamped to the list bounds so
  // repeated presses at either end are a no-op instead of wrapping around.
  const selectConversationByOffset = (offset) => {
    if (filteredConversations.length === 0) return;
    const currentIndex = filteredConversations.findIndex((c) => c.id === selectedConversation?.id);
    const targetIndex = currentIndex === -1
      ? 0
      : Math.min(Math.max(currentIndex + offset, 0), filteredConversations.length - 1);
    setSelectedConversation(filteredConversations[targetIndex]);
  };

  // These shortcuts are registered on `document` for as long as Inbox is
  // mounted, so they would otherwise still fire underneath a modal (e.g.
  // ShortcutsHelpModal) that has trapped focus on top of it. While a dialog
  // owns focus, Escape/J/K/Ctrl+Enter belong to it, not to the inbox.
  useKeyboardShortcut({ key: 'j' }, () => {
    if (isFocusInsideDialog()) return;
    selectConversationByOffset(1);
  });
  useKeyboardShortcut({ key: 'k' }, () => {
    if (isFocusInsideDialog()) return;
    selectConversationByOffset(-1);
  });
  useKeyboardShortcut({ key: 'Escape', allowInInputs: true }, () => {
    if (isFocusInsideDialog()) return;
    setSelectedConversation(null);
  });
  useKeyboardShortcut({ key: 'Enter', ctrl: true, meta: true, allowInInputs: true }, () => {
    // Reuses handleSendMessage — the exact function the "Enviar" button
    // calls — instead of duplicating the send logic. allowInInputs lets it
    // fire while the composer has focus; handleMessageKeyDown's own Enter
    // branch stops propagation so this listener never double-sends in that case.
    if (isFocusInsideDialog()) return;
    handleSendMessage();
  });

  // AUDIT-ALTO-07 — pagination derived state. Hidden entirely in mock-data mode
  // since the demo dataset has no server-side total to page through.
  const totalConversationPages = Math.max(1, Math.ceil(totalConversations / CONVERSATIONS_PAGE_SIZE));
  const canGoPrevPage = inboxPage > 0;
  const canGoNextPage = inboxPage < totalConversationPages - 1;

  if (loading) {
    return (
      <div data-testid="inbox-skeleton" className="flex flex-col h-full bg-slate-900">
        {Array.from({ length: INBOX_SKELETON_ROW_COUNT }).map((_, rowIndex) => (
          <SkeletonRow
            key={rowIndex}
            avatarSize={SKELETON_AVATAR_SIZE_MD}
            lineWidths={['w-1/3', 'w-2/3']}
          />
        ))}
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full bg-slate-900">
      {isMockData && showDemoBanner && (
        <DemoBanner onDismiss={() => setShowDemoBanner(false)} />
      )}

      {loadError && (
        <ConversationsLoadErrorBanner message={loadError} onRetry={retryLoadConversations} />
      )}

      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* Conversation list */}
        <div className={`border-r border-slate-700 flex flex-col shrink-0
          w-full md:w-[280px]
          ${selectedConversation ? 'hidden md:flex' : 'flex'}
        `}>
          {/* Feature 3.2 — Filter tabs */}
          <FilterTabs
            activeFilter={activeFilter}
            onFilterChange={setActiveFilter}
            count={filteredConversations.length}
          />

          {/* UX-APP-08 — always-visible selection header (select-all checkbox + counter) */}
          <SelectionHeader
            filteredConversations={filteredConversations}
            selectedIds={selectedIds}
            onToggleSelectAll={toggleSelectAllVisible}
          />

          {/* UX-APP-08 — bulk action bar: in normal document flow, pushes the list
              down (never floats over it). Only rendered while there's a selection. */}
          <AnimatePresence initial={false}>
            {selectedIds.size > 0 && (
              <motion.div
                key="bulk-action-bar"
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                className="overflow-hidden shrink-0"
              >
                <BulkActionBar
                  selectedCount={selectedIds.size}
                  agents={agents}
                  availableTags={availableTags}
                  pendingBulkAction={pendingBulkAction}
                  onAssign={handleBulkAssign}
                  onStatusChange={handleBulkStatusChange}
                  onApplyTags={handleBulkApplyTags}
                  onArchiveClick={() => setBulkArchiveConfirmOpen(true)}
                  onExport={handleExportSelection}
                  onDeselectAll={clearSelection}
                />
              </motion.div>
            )}
          </AnimatePresence>

          {/* Unread counter header — hidden while the bulk action bar is showing
              (UX-APP-08: avoids two competing counters stacked on top of each other) */}
          {totalUnread > 0 && selectedIds.size === 0 && (
            <div className="px-4 py-2 border-b border-slate-700/50 flex items-center gap-2">
              <span className="text-xs text-slate-400">Sin leer</span>
              <span className="min-w-[22px] h-5 px-1.5 bg-red-600 text-white text-xs font-bold rounded-full flex items-center justify-center">
                {totalUnread > 99 ? '99+' : totalUnread}
              </span>
            </div>
          )}

          <div ref={conversationListRef} className="flex-1 overflow-y-auto">
            {filteredConversations.length === 0 ? (
              <EmptyStateWithCTA
                icon={MessageCircle}
                title={t('inbox.empty')}
                subtitle={t('inbox.emptyDesc')}
                ctaLabel="Conectar un canal"
                onCTA={onNavigateToSettings}
              />
            ) : (
              filteredConversations.map((conv) => {
                const meta         = getChannelMeta(conv.channel);
                const statusMeta   = STATUS_META[conv.status] || STATUS_META.open;
                const isUrgent     = conv.priority === 'urgent';
                const urgency      = getResponseUrgency(conv);
                const unreadCount  = typeof conv.unread === 'number' ? conv.unread : 0;
                const displayTimestamp = conv.timestamp || '';
                const agentLabel   = conv.agentName || '';
                return (
                  <div
                    key={conv.id}
                    onClick={() => { setSelectedConversation(conv); setConfirmDeleteId(null); }}
                    className={`relative group p-4 border-b border-slate-800 cursor-pointer transition ${
                      selectedConversation?.id === conv.id ? 'bg-slate-800' : 'hover:bg-slate-800/50'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      {/* UX-APP-08 — bulk-select checkbox: fixed column, never replaces the avatar */}
                      <RowSelectionCheckbox
                        conversation={conv}
                        isSelected={selectedIds.has(conv.id)}
                        forceVisible={selectedIds.size > 0}
                        onToggle={toggleConversationSelected}
                      />

                      {/* Avatar with channel indicator dot */}
                      <div className="relative shrink-0">
                        <div className="w-11 h-11 bg-gradient-to-br from-indigo-400 to-indigo-600 rounded-full flex items-center justify-center text-white font-semibold text-sm">
                          {(conv.contactAvatar || conv.name || 'U').slice(0, 2).toUpperCase()}
                        </div>
                        <span className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-slate-900 ${meta.dot}`} />
                      </div>

                      <div className="flex-1 min-w-0">
                        {/* Row 1: name + timestamp + status dot (Feature 3.4) */}
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <StatusDot conversation={conv} conversationStatuses={conversationStatuses} />
                            <h3 className={`font-semibold truncate ${unreadCount > 0 ? 'text-white' : 'text-slate-200'}`}>
                              {conv.contactName || conv.name || 'Sin nombre'}
                            </h3>
                          </div>
                          <span className="shrink-0 text-xs text-slate-500">{displayTimestamp}</span>
                        </div>

                        {/* Row 2: last message + unread badge */}
                        <div className="flex items-center gap-2 mt-0.5">
                          <p className={`text-sm truncate flex-1 ${unreadCount > 0 ? 'text-slate-200 font-medium' : 'text-slate-400'}`}>
                            {conv.lastMessage || 'Sin mensajes'}
                          </p>
                          {unreadCount > 0 && (
                            <span className="shrink-0 min-w-[20px] h-5 px-1.5 bg-indigo-600 text-white text-xs font-bold rounded-full flex items-center justify-center">
                              {unreadCount}
                            </span>
                          )}
                        </div>

                        {/* Row 3: channel + status + urgency + priority + agent */}
                        <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                          <span className={`text-xs px-1.5 py-0.5 rounded font-medium ${meta.color}`}>
                            {meta.label}
                          </span>
                          <span className={`text-xs px-1.5 py-0.5 rounded font-medium ${statusMeta.color}`}>
                            {statusMeta.label}
                          </span>
                          <ResponseUrgencyBadge urgency={urgency} />
                          {isUrgent && (
                            <span className="flex items-center gap-0.5 text-xs px-1.5 py-0.5 rounded bg-red-900/40 text-red-400 border border-red-700/50 font-medium">
                              <AlertCircle size={10} />
                              Urgente
                            </span>
                          )}
                          {(conv.tags || []).slice(0, 2).map((tag) => (
                            <span
                              key={tag.id || tag}
                              className="text-xs px-1.5 py-0.5 rounded font-medium"
                              style={{ backgroundColor: `${tag.color || '#6B7280'}30`, color: tag.color || '#9CA3AF', border: `1px solid ${tag.color || '#6B7280'}60` }}
                            >
                              {tag.name || tag}
                            </span>
                          ))}
                          {agentLabel && (
                            <span className="flex items-center gap-0.5 text-xs text-slate-500 ml-auto">
                              <User size={10} />
                              {agentLabel}
                            </span>
                          )}
                        </div>

                        {/* Inline delete confirmation */}
                        {confirmDeleteId === conv.id && (
                          <div className="flex items-center gap-2 mt-2" onClick={(e) => e.stopPropagation()}>
                            <span className="text-xs text-red-400">¿Eliminar conversación?</span>
                            <button
                              onClick={(e) => handleDeleteConversation(e, conv)}
                              className="text-xs px-2 py-0.5 rounded bg-red-700 hover:bg-red-600 text-white transition"
                            >
                              Sí
                            </button>
                            <button
                              onClick={(e) => { e.stopPropagation(); setConfirmDeleteId(null); }}
                              className="text-xs px-2 py-0.5 rounded bg-slate-600 hover:bg-slate-500 text-white transition"
                            >
                              No
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Trash icon — visible on hover */}
                    {!isMockData && confirmDeleteId !== conv.id && (
                      <button
                        onClick={(e) => handleDeleteConversation(e, conv)}
                        className="absolute top-3 right-3 p-1.5 rounded-lg opacity-0 group-hover:opacity-100 hover:bg-red-900/40 text-slate-500 hover:text-red-400 transition"
                        aria-label="Eliminar conversación"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* AUDIT-ALTO-07 — pagination controls, hidden for the demo dataset */}
          {!isMockData && totalConversations > CONVERSATIONS_PAGE_SIZE && (
            <div className="flex items-center justify-between px-4 py-2 border-t border-slate-700/50 text-xs text-slate-400 shrink-0">
              <button
                onClick={() => goToConversationsPage(inboxPage - 1)}
                disabled={!canGoPrevPage}
                aria-label="Página anterior de conversaciones"
                className="flex items-center gap-1 px-2 py-1 rounded hover:bg-slate-700 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent disabled:hover:text-slate-400 transition"
              >
                <ChevronLeft size={14} />
                Anterior
              </button>
              <span>Página {inboxPage + 1} de {totalConversationPages}</span>
              <button
                onClick={() => goToConversationsPage(inboxPage + 1)}
                disabled={!canGoNextPage}
                aria-label="Página siguiente de conversaciones"
                className="flex items-center gap-1 px-2 py-1 rounded hover:bg-slate-700 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent disabled:hover:text-slate-400 transition"
              >
                Siguiente
                <ChevronRight size={14} />
              </button>
            </div>
          )}
        </div>

        {/* UX-APP-08 — "Archivar" bulk action confirmation (reused as-is, per spec) */}
        <ConfirmModal
          isOpen={bulkArchiveConfirmOpen}
          title="Archivar conversaciones"
          message={`Se marcarán como cerradas ${selectedIds.size} conversaciones. Podrás volver a abrirlas cambiando su estado manualmente.`}
          confirmLabel="Archivar"
          onConfirm={handleBulkArchiveConfirm}
          onCancel={handleBulkArchiveCancel}
        />

        {/* Conversation detail — position:relative needed for the tablet toggle button */}
        {selectedConversation ? (
          <div className="relative flex-1 flex flex-col bg-slate-800 min-w-0">
            <div className="p-4 border-b border-slate-700 flex items-center gap-3">
              <button
                onClick={() => setSelectedConversation(null)}
                className="md:hidden p-1.5 rounded-lg hover:bg-slate-700 text-slate-400 hover:text-white transition shrink-0"
                aria-label="Volver a conversaciones"
              >
                <ArrowLeft size={18} />
              </button>
              <div className="relative shrink-0">
                <div className="w-10 h-10 bg-gradient-to-br from-indigo-400 to-indigo-600 rounded-full flex items-center justify-center text-white font-semibold">
                  {(selectedConversation.contactAvatar || selectedConversation.name || 'U').slice(0, 2).toUpperCase()}
                </div>
                <span className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-slate-800 ${getChannelMeta(selectedConversation.channel).dot}`} />
              </div>
              <div className="flex-1 min-w-0">
                <h2 className="text-white font-semibold truncate">{selectedConversation.contactName || selectedConversation.name}</h2>
                <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${getChannelMeta(selectedConversation.channel).color}`}>
                  {getChannelMeta(selectedConversation.channel).label}
                </span>
              </div>

              {/* Feature 3.4 — status selector in header (only for real conversations) */}
              {!isMockData && (
                <StatusSelector
                  conversation={selectedConversation}
                  conversationStatuses={conversationStatuses}
                  onStatusChange={handleStatusChange}
                />
              )}

              {/* Agent assignment selector */}
              {agents.length > 0 && !isMockData && (
                <div className="shrink-0 flex flex-col items-end gap-1">
                  <label className="flex items-center gap-1 text-xs text-slate-400">
                    <UserCheck size={12} />
                    Agente
                  </label>
                  <select
                    value={selectedConversation.assignedToMember || ''}
                    onChange={(e) => handleAssignAgent(e.target.value || null)}
                    disabled={assigningAgent}
                    className="bg-slate-700 border border-slate-600 text-white text-xs rounded-lg px-2 py-1.5 focus:outline-none focus:border-indigo-500 transition disabled:opacity-50 min-w-[120px]"
                  >
                    <option value="">Sin asignar</option>
                    {agents.map((agent) => (
                      <option key={agent.id} value={agent.id}>{agent.name}</option>
                    ))}
                  </select>
                  {assignError && <p className="text-red-400 text-xs">{assignError}</p>}
                </div>
              )}

              {/* ARQU-03 — Info button: opens drawer on mobile (<1024px) */}
              <button
                onClick={() => setDrawerOpen(true)}
                aria-label="Ver contexto del contacto"
                className="p-1.5 rounded-lg hover:bg-slate-700 text-slate-400 hover:text-slate-200
                           transition-colors duration-150 lg:hidden shrink-0"
              >
                <Info size={18} />
              </button>
            </div>

            {escalatedAlert?.conversationId === selectedConversation.id && (
              <div className="mx-4 mt-3 p-3 bg-orange-900/40 border border-orange-700/50 rounded-lg flex items-center gap-2 text-orange-300 text-sm">
                <AlertTriangle size={16} className="shrink-0" />
                <span className="flex-1">Esta conversación requiere atención de un agente. {escalatedAlert.reason ? `Motivo: ${escalatedAlert.reason}` : ''}</span>
                <button onClick={() => setEscalatedAlert(null)} className="text-orange-400 hover:text-orange-200 transition" aria-label="Cerrar alerta de escalamiento">
                  <X size={14} />
                </button>
              </div>
            )}

            {/* Tags panel */}
            {!isMockData && availableTags.length > 0 && (
              <div className="mx-4 mt-2 flex items-center gap-2 flex-wrap relative">
                <Tag size={14} className="text-slate-500 shrink-0" />
                {conversationTags.map((tag) => (
                  <span
                    key={tag.id}
                    className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full font-medium"
                    style={{ backgroundColor: `${tag.color}30`, color: tag.color, border: `1px solid ${tag.color}60` }}
                  >
                    {tag.name}
                    <button onClick={() => handleRemoveTag(tag.id)} className="hover:opacity-70 transition" aria-label={`Quitar tag ${tag.name}`}>
                      <X size={10} />
                    </button>
                  </span>
                ))}
                <button
                  onClick={() => setShowTagSelector((prev) => !prev)}
                  className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-slate-700 hover:bg-slate-600 text-slate-400 transition"
                  aria-label="Agregar tag"
                >
                  <Plus size={10} />
                  Tag
                </button>
                {showTagSelector && (
                  <>
                    <div className="fixed inset-0 z-30" onClick={() => setShowTagSelector(false)} aria-hidden="true" />
                    <div className="absolute left-0 top-full mt-1 w-48 bg-slate-800 border border-slate-700 rounded-lg shadow-xl z-40 overflow-hidden">
                      {availableTags
                        .filter((t) => !conversationTags.some((ct) => ct.id === t.id))
                        .map((tag) => (
                          <button
                            key={tag.id}
                            onClick={() => handleAddTag(tag.id)}
                            className="w-full flex items-center gap-2 px-3 py-2 text-sm hover:bg-slate-700 transition text-left"
                          >
                            <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: tag.color }} />
                            <span className="text-slate-300">{tag.name}</span>
                          </button>
                        ))}
                      {availableTags.filter((t) => !conversationTags.some((ct) => ct.id === t.id)).length === 0 && (
                        <p className="px-3 py-2 text-xs text-slate-500">Todos los tags asignados</p>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {selectedConversation.messages?.length > 0 ? (
                selectedConversation.messages.map((msg) => (
                  <div key={msg.id} className={`flex ${msg.senderId === 'agent' ? 'justify-end' : 'justify-start'}`}>
                    <div className={`rounded-2xl px-4 py-2 max-w-xs shadow-sm ${
                      msg.senderId === 'agent'
                        ? 'bg-indigo-600 text-white rounded-br-sm'
                        : msg.senderId === 'ai' || msg.senderId === 'system'
                          ? 'bg-purple-900/60 border border-purple-700/50 text-purple-100 rounded-bl-sm'
                          : 'bg-slate-700 text-slate-100 rounded-bl-sm'
                    }`}>
                      {(msg.senderId === 'ai' || msg.senderId === 'system') && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs bg-indigo-900/60 border border-indigo-700/50 text-indigo-300 font-medium mb-1">
                          <Brain size={10} />
                          IA
                        </span>
                      )}
                      <p className="text-sm">{msg.content}</p>
                      <p className="text-xs mt-1 opacity-60 text-right">
                        {formatTime(msg.createdAt)}
                      </p>
                    </div>
                  </div>
                ))
              ) : (
                <div className="flex items-center justify-center h-full text-slate-500">
                  <p>{t('inbox.noMessages')}</p>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Message input — Feature 3.3: quick reply menu, Sprint 5: AI suggestions */}
            <div className="p-4 border-t border-slate-700">
              {isMockData && (
                <p className="text-xs text-indigo-400/70 mb-2">Conversación de demostración — conecta un canal real para responder.</p>
              )}
              {(error || transformError) && (
                <p className="text-red-400 text-sm mb-2">{error || transformError}</p>
              )}

              {/* Sprint 5 — AI suggestions panel */}
              <AiSuggestionsPanel
                suggestions={suggestions}
                loading={loadingSuggestions}
                onApply={handleApplySuggestion}
                onDismiss={() => setSuggestions([])}
              />

              {/* COMP-04 — AI draft transform toolbar: same visibility condition
                  as the send button (needs a real, non-mock composer with text) */}
              {!isMockData && messageText.trim() && (
                <DraftTransformToolbar
                  transforming={transforming}
                  pendingTransformType={pendingTransformType}
                  onTransform={handleTransformDraft}
                />
              )}

              <div className="flex gap-2 relative">
                {showQuickReplies && !isMockData && (
                  <QuickReplyMenu
                    items={quickReplies}
                    query={quickReplyQuery}
                    onSelect={handleQuickReplySelect}
                    onClose={() => setShowQuickReplies(false)}
                  />
                )}
                <input
                  type="text"
                  value={messageText}
                  onChange={handleMessageChange}
                  onKeyDown={handleMessageKeyDown}
                  placeholder={
                    isMockData
                      ? 'Conecta un canal para responder...'
                      : `${t('inbox.replyVia')} ${getChannelMeta(selectedConversation.channel).label}... (escribe / para respuestas rápidas)`
                  }
                  disabled={isMockData}
                  className="flex-1 bg-slate-700 text-white placeholder-slate-500 rounded-xl px-4 py-2.5 outline-none focus:ring-2 focus:ring-indigo-500 text-sm disabled:opacity-50 disabled:cursor-not-allowed"
                />
                <button
                  onClick={handleSendMessage}
                  disabled={!messageText.trim() || isMockData}
                  className="bg-indigo-600 hover:bg-indigo-500 disabled:bg-slate-600 text-white rounded-xl px-4 py-2.5 transition"
                  aria-label="Enviar mensaje"
                >
                  <Send size={18} />
                </button>
              </div>
            </div>

            {/* ARQU-03 — Tablet toggle button (1024-1279px): absolute on right edge of chat */}
            <button
              onClick={() => setContextPanelOpen((prev) => !prev)}
              aria-label={contextPanelOpen ? 'Cerrar panel de contacto' : 'Abrir panel de contacto'}
              className="absolute right-0 top-1/2 -translate-y-1/2 z-10
                         hidden lg:flex xl:hidden
                         items-center justify-center
                         w-6 h-12 bg-slate-700 hover:bg-slate-600
                         border border-slate-600 border-r-0
                         rounded-l-lg cursor-pointer transition-colors duration-150"
            >
              {contextPanelOpen
                ? <ChevronRight size={14} className="text-slate-400" />
                : <ChevronLeft size={14} className="text-slate-400" />}
            </button>
          </div>
        ) : (
          <EmptyStateWithCTA
            icon={MessageCircle}
            title={t('inbox.select')}
            subtitle="Haz clic en una conversación de la lista para responder."
          />
        )}

        {/* ARQU-03 — Desktop panel (>= 1280px): always visible, never closeable */}
        <div className="hidden xl:flex w-[320px] shrink-0 h-full">
          <ContactContextPanel
            isVisible={true}
            conversationId={selectedConversation?.id || null}
            contactId={selectedConversation?.contactId || null}
            conversationTags={conversationTags}
            activeTagFilter={activeTagFilter}
            onClose={() => {}}
            onNavigateToConversation={handleNavigateToConversation}
            onFilterByTag={handleFilterByTag}
          />
        </div>

        {/* ARQU-03 — Tablet overlay panel (1024-1279px): fixed, overlaps chat, z-20 */}
        <div
          className="hidden lg:block xl:hidden fixed right-0 top-[64px] bottom-0 w-[320px] z-20"
          style={{
            transform: contextPanelOpen ? 'translateX(0)' : 'translateX(100%)',
            transition: 'transform 200ms ease-out',
          }}
        >
          <ContactContextPanel
            isVisible={contextPanelOpen}
            conversationId={selectedConversation?.id || null}
            contactId={selectedConversation?.contactId || null}
            conversationTags={conversationTags}
            activeTagFilter={activeTagFilter}
            onClose={() => setContextPanelOpen(false)}
            onNavigateToConversation={handleNavigateToConversation}
            onFilterByTag={handleFilterByTag}
          />
        </div>

        {/* ARQU-03 — Mobile drawer (<1024px): overlay + slide-in from right */}
        {drawerOpen && (
          <div
            className="fixed inset-0 bg-black/60 z-40 lg:hidden"
            onClick={() => setDrawerOpen(false)}
          />
        )}
        <div
          className="lg:hidden fixed right-0 top-0 bottom-0 w-[320px] z-50 shadow-2xl"
          style={{
            transform: drawerOpen ? 'translateX(0)' : 'translateX(100%)',
            transition: 'transform 200ms ease-out',
          }}
        >
          <ContactContextPanel
            isVisible={drawerOpen}
            conversationId={selectedConversation?.id || null}
            contactId={selectedConversation?.contactId || null}
            conversationTags={conversationTags}
            activeTagFilter={activeTagFilter}
            onClose={() => setDrawerOpen(false)}
            onNavigateToConversation={handleNavigateToConversation}
            onFilterByTag={handleFilterByTag}
          />
        </div>
      </div>
    </div>
  );
}
