import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  User, Link2, MessageSquare, Tag, StickyNote, BarChart2,
  X, AlertCircle, UserX, Phone, Mail, Building2, Calendar,
  CheckCircle2, Clock, Activity, BarChart, ChevronRight,
  Circle,
} from 'lucide-react';
import { SiWhatsapp, SiTelegram, SiInstagram, SiFacebook } from 'react-icons/si';
import contactsService from '../services/contactsService';
import pipelineService from '../services/pipelineService';

// ---------------------------------------------------------------------------
// CHANNEL_META — same source as Inbox.jsx; duplicated here because Inbox.jsx
// does not export it. If Inbox.jsx ever exports it, import from there instead.
// ---------------------------------------------------------------------------
const CHANNEL_META = {
  telegram:  { label: 'Telegram',  color: 'bg-indigo-500/20 text-indigo-300',  dot: 'bg-indigo-400' },
  whatsapp:  { label: 'WhatsApp',  color: 'bg-green-500/20 text-green-300',    dot: 'bg-green-400' },
  instagram: { label: 'Instagram', color: 'bg-pink-500/20 text-pink-300',      dot: 'bg-pink-400' },
  facebook:  { label: 'Facebook',  color: 'bg-indigo-500/20 text-indigo-300',  dot: 'bg-indigo-400' },
  email:     { label: 'Email',     color: 'bg-yellow-500/20 text-yellow-300',  dot: 'bg-yellow-400' },
  web:       { label: 'Web',       color: 'bg-slate-500/20 text-slate-300',    dot: 'bg-slate-400' },
};

// Brand icons per channel — uses react-icons/si for logos, Circle fallback for generic
const CHANNEL_ICONS = {
  telegram:  SiTelegram,
  whatsapp:  SiWhatsapp,
  instagram: SiInstagram,
  facebook:  SiFacebook,
  email:     null,
  web:       null,
};

// Debounce delay before auto-saving contact notes (ms)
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

// Contact active/inactive badge styles
const CONTACT_STATUS_STYLES = {
  active:   'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30',
  inactive: 'bg-slate-700/60 text-slate-400 border border-slate-600/50',
};

// Tab definitions — id maps to the active tab state
const PANEL_TABS = [
  { id: 'info',     label: 'Info',      icon: User },
  { id: 'history',  label: 'Historial', icon: MessageSquare },
  { id: 'pipeline', label: 'Pipeline',  icon: BarChart },
];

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
  const diffMs  = Date.now() - new Date(isoTimestamp).getTime();
  const diffMin = Math.floor(diffMs / 60_000);
  if (diffMin < 1)  return 'hace un momento';
  if (diffMin < 60) return `hace ${diffMin}m`;
  const diffH = Math.floor(diffMin / 60);
  if (diffH < 24)   return `hace ${diffH}h`;
  const diffD = Math.floor(diffH / 24);
  return `hace ${diffD}d`;
};

// Formats an ISO date to "DD MMM YYYY" in Spanish locale
const formatShortDate = (isoTimestamp) => {
  if (!isoTimestamp) return '';
  return new Date(isoTimestamp).toLocaleDateString('es-CO', {
    day: '2-digit', month: 'short', year: 'numeric',
  });
};

// Returns first 80 chars of a string, appending ellipsis if truncated
const truncatePreview = (text, maxLength = 80) => {
  if (!text) return '';
  return text.length > maxLength ? `${text.slice(0, maxLength)}...` : text;
};

// ---------------------------------------------------------------------------
// Skeleton sub-components
// ---------------------------------------------------------------------------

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

function SkeletonPipelineSection() {
  return (
    <div aria-busy="true" className="px-4 py-3 space-y-3">
      <div className="h-4 w-24 rounded bg-slate-700 animate-pulse" />
      <div className="h-9 w-full rounded-lg bg-slate-700 animate-pulse" />
      <div className="h-4 w-20 rounded bg-slate-700 animate-pulse mt-2" />
      <div className="h-20 w-full rounded-lg bg-slate-700 animate-pulse" />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Section sub-components (Tab 1 — Info)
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

// Badge showing whether a contact is active or inactive
function ContactStatusBadge({ status }) {
  const isActive   = status !== 'inactive';
  const label      = isActive ? 'Activo' : 'Inactivo';
  const badgeClass = isActive
    ? CONTACT_STATUS_STYLES.active
    : CONTACT_STATUS_STYLES.inactive;
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${badgeClass}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${isActive ? 'bg-emerald-400' : 'bg-slate-500'}`} />
      {label}
    </span>
  );
}

// Section A — contact identity (avatar + name + channel badge + status badge + fields)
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
        <div className="flex flex-col gap-1 min-w-0">
          <span className="text-base font-semibold text-slate-100 truncate">{contact.name}</span>
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs
                              font-medium ${meta.color}`}>
              {meta.label}
            </span>
            <ContactStatusBadge status={contact.status} />
          </div>
        </div>
      </div>
      <ContactField icon={Phone} value={contact.phone} fallback="Sin teléfono" />
      <ContactField icon={Mail}  value={contact.email} fallback="Sin email" />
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
                const meta     = getChannelMeta(ch.channel);
                const isActive = ch.channel === activeChannel;
                const BrandIcon = CHANNEL_ICONS[ch.channel] || null;
                return (
                  <span
                    key={ch.id || ch.channel}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full
                                text-xs font-medium ${meta.color}
                                ${isActive ? 'ring-1 ring-current ring-opacity-30' : 'opacity-60'}`}
                  >
                    {BrandIcon
                      ? <BrandIcon size={10} />
                      : isActive && <span className="w-1.5 h-1.5 rounded-full bg-current opacity-70" />}
                    {meta.label}
                  </span>
                );
              })}
            </div>
          )}
    </>
  );
}

// Section D — tags (from Inbox.jsx state — no fetch)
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

// ---------------------------------------------------------------------------
// Section sub-components (Tab 2 — History)
// ---------------------------------------------------------------------------

// Channel chip shown inline in each history item
function HistoryChannelChip({ channel }) {
  const meta      = getChannelMeta(channel);
  const BrandIcon = CHANNEL_ICONS[channel] || null;
  return (
    <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-medium ${meta.color}`}>
      {BrandIcon ? <BrandIcon size={9} /> : <Circle size={9} />}
      {meta.label}
    </span>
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
          ? (
            <div className="flex flex-col items-center gap-2 px-4 py-6">
              <MessageSquare size={24} className="text-slate-600" />
              <p className="text-xs text-slate-500 text-center leading-relaxed">
                Sin conversaciones previas con este contacto
              </p>
            </div>
          )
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

  // Use aiSummary if available; otherwise first 80 chars of lastMessage
  const preview = conv.aiSummary
    ? truncatePreview(conv.aiSummary, 80)
    : truncatePreview(conv.lastMessage || conv.name, 80) || '(Sin mensaje)';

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
      <span className={`w-2 h-2 rounded-full shrink-0 mt-1.5 ${dotClass}`} />
      <div className="flex flex-col min-w-0 flex-1 gap-1">
        <span className="text-xs text-slate-300 truncate leading-relaxed">{preview}</span>
        <div className="flex items-center gap-1.5 flex-wrap">
          {conv.channel && <HistoryChannelChip channel={conv.channel} />}
          <span className="text-xs text-slate-500">{formatRelativeTime(conv.createdAt)}</span>
        </div>
      </div>
      <ChevronRight size={12} className="text-slate-600 shrink-0 mt-1" />
    </div>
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

// ---------------------------------------------------------------------------
// Section sub-components (Tab 3 — Pipeline)
// ---------------------------------------------------------------------------

// Single stage button within the stage-mover list
function StageButton({ stage, isCurrentStage, movingStage, contactId, onMoveToStage }) {
  return (
    <button
      disabled={isCurrentStage || movingStage || !contactId}
      onClick={() => onMoveToStage(stage.id)}
      className={`flex items-center gap-2 w-full px-3 py-2 rounded-lg text-sm
                  text-left transition-colors duration-150
                  ${isCurrentStage
                    ? 'bg-indigo-600/15 border border-indigo-500/40 text-indigo-300 cursor-default'
                    : 'bg-slate-700/50 hover:bg-slate-700 text-slate-300 border border-transparent hover:border-slate-600'}
                  disabled:opacity-50 disabled:cursor-not-allowed`}
    >
      <span
        className="w-2.5 h-2.5 rounded-full shrink-0"
        style={{ backgroundColor: stage.color }}
      />
      <span className="truncate">{stage.name}</span>
      {isCurrentStage && (
        <span className="ml-auto text-xs text-indigo-400 shrink-0">Actual</span>
      )}
    </button>
  );
}

// Stage mover: list of all stages the agent can move the contact to
function StageSelector({ stages, currentStageId, movingStage, contactId, onMoveToStage }) {
  return (
    <div className="px-4 py-3">
      {stages.length === 0 ? (
        <p className="text-xs text-slate-500">No hay etapas configuradas</p>
      ) : (
        <div className="flex flex-col gap-1.5">
          {stages.map((stage) => (
            <StageButton
              key={stage.id}
              stage={stage}
              isCurrentStage={stage.id === currentStageId}
              movingStage={movingStage}
              contactId={contactId}
              onMoveToStage={onMoveToStage}
            />
          ))}
        </div>
      )}
      {movingStage && (
        <p className="text-xs text-slate-500 mt-2">Actualizando etapa...</p>
      )}
    </div>
  );
}

// CRM notes textarea with debounced save indicator
function CrmNotesField({ notes, onNotesChange, saveStatus, disabled }) {
  return (
    <div className="px-4 py-3 space-y-2">
      <textarea
        value={notes}
        onChange={(e) => onNotesChange(e.target.value)}
        disabled={disabled}
        aria-label="Notas CRM del pipeline"
        placeholder={disabled
          ? 'Vincula un contacto para agregar notas'
          : 'Agrega notas de seguimiento comercial...'}
        className="w-full bg-slate-900/60 border border-slate-600 rounded-lg
                   px-3 py-2 text-sm text-slate-200 placeholder-slate-600
                   focus:outline-none focus:ring-1 focus:ring-indigo-500
                   focus:border-indigo-500 resize-none min-h-[80px] max-h-[160px]
                   disabled:opacity-40 disabled:cursor-not-allowed"
      />
      <div className="text-right h-4">
        {saveStatus === 'saving' && <span className="text-xs text-slate-500">Guardando...</span>}
        {saveStatus === 'saved'   && <span className="text-xs text-emerald-500">Guardado</span>}
        {saveStatus === 'error'   && <span className="text-xs text-red-400">Error al guardar</span>}
      </div>
    </div>
  );
}

// Current stage badge shown at the top of the Pipeline tab
function CurrentStageBadge({ stages, currentStageId }) {
  const currentStage = stages.find((s) => s.id === currentStageId) || null;
  return (
    <div className="px-4 py-3">
      {currentStage ? (
        <div className="flex items-center gap-2">
          <span
            className="w-3 h-3 rounded-full shrink-0"
            style={{ backgroundColor: currentStage.color }}
          />
          <span className="text-sm font-semibold text-slate-100">{currentStage.name}</span>
        </div>
      ) : (
        <p className="text-sm text-slate-500 italic">Sin etapa asignada</p>
      )}
    </div>
  );
}

function SectionPipeline({
  stages,
  currentStageId,
  crmNotes,
  onCrmNotesChange,
  crmNotesSaveStatus,
  onMoveToStage,
  movingStage,
  loading,
  contactId,
}) {
  if (loading) return <SkeletonPipelineSection />;

  return (
    <div className="flex flex-col gap-0">
      <SectionHeader icon={BarChart} label="Etapa actual" />
      <CurrentStageBadge stages={stages} currentStageId={currentStageId} />

      <SectionHeader icon={ChevronRight} label="Mover a etapa" />
      <StageSelector
        stages={stages}
        currentStageId={currentStageId}
        movingStage={movingStage}
        contactId={contactId}
        onMoveToStage={onMoveToStage}
      />

      <SectionHeader icon={StickyNote} label="Notas CRM" />
      <CrmNotesField
        notes={crmNotes}
        onNotesChange={onCrmNotesChange}
        saveStatus={crmNotesSaveStatus}
        disabled={!contactId}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Empty and error states
// ---------------------------------------------------------------------------

function EmptyNoConversation() {
  return (
    <div className="flex flex-col items-center justify-center h-full gap-3 px-6">
      <User size={32} className="text-slate-600" />
      <p className="text-sm text-slate-500 text-center leading-relaxed">
        Selecciona una conversacion para ver el contexto del contacto
      </p>
    </div>
  );
}

function EmptyNoContact() {
  return (
    <div className="flex flex-col items-center justify-center h-full gap-4 px-6">
      <UserX size={32} className="text-slate-600" />
      <p className="text-sm text-slate-500 text-center leading-relaxed">
        Esta conversacion no tiene un contacto vinculado en el CRM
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

function ContactLoadError() {
  return (
    <div className="flex items-center gap-2 px-4 py-3">
      <AlertCircle size={14} className="text-red-400 shrink-0" />
      <p className="text-xs text-red-400">No se pudo cargar el contacto</p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Tab bar
// ---------------------------------------------------------------------------

function TabBar({ activeTab, onTabChange }) {
  return (
    <div className="flex border-b border-slate-700 shrink-0">
      {PANEL_TABS.map((tab) => {
        const isActive = activeTab === tab.id;
        const Icon     = tab.icon;
        return (
          <button
            key={tab.id}
            onClick={() => onTabChange(tab.id)}
            className={`flex-1 flex items-center justify-center gap-1.5 px-2 py-2.5
                        text-xs font-medium uppercase tracking-wider border-b-2 transition-colors duration-150
                        ${isActive
                          ? 'border-indigo-500 text-indigo-400'
                          : 'border-transparent text-slate-500 hover:text-slate-300'}`}
          >
            <Icon size={12} />
            {tab.label}
          </button>
        );
      })}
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
  const [activeTab, setActiveTab]                        = useState('info');
  const [contactData, setContactData]                    = useState(null);
  const [linkedChannels, setLinkedChannels]              = useState([]);
  const [previousConversations, setPreviousConversations] = useState([]);
  const [contactStats, setContactStats]                  = useState(null);
  const [notes, setNotes]                                = useState('');
  const [loadingContact, setLoadingContact]              = useState(false);
  const [loadingStats, setLoadingStats]                  = useState(false);
  const [noteSaveStatus, setNoteSaveStatus]              = useState('idle');
  const [errorContact, setErrorContact]                  = useState(null);

  // Pipeline tab state
  const [pipelineStages, setPipelineStages]              = useState([]);
  const [currentStageId, setCurrentStageId]              = useState(null);
  const [crmNotes, setCrmNotes]                          = useState('');
  const [loadingPipeline, setLoadingPipeline]            = useState(false);
  const [movingStage, setMovingStage]                    = useState(false);
  const [crmNotesSaveStatus, setCrmNotesSaveStatus]      = useState('idle');

  // Ref for the close button — used to move focus when drawer opens on mobile
  const closeBtnRef = useRef(null);

  // Ref for the contact notes debounce timer
  const noteDebounceRef = useRef(null);

  // Ref for the CRM notes debounce timer
  const crmNoteDebounceRef = useRef(null);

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

  // Load pipeline data when contactId changes
  // Reads the full Kanban board and finds which stage the current contact belongs to.
  // This approach is necessary because there is no dedicated GET /pipeline/contacts/:id/stage
  // endpoint in the current API; getKanbanBoard() covers the lookup via board traversal.
  useEffect(() => {
    if (!contactId) {
      setPipelineStages([]);
      setCurrentStageId(null);
      setCrmNotes('');
      return;
    }

    let cancelled = false;
    setLoadingPipeline(true);

    const loadPipelineData = async () => {
      try {
        const [stages, board] = await Promise.all([
          pipelineService.getStages(),
          pipelineService.getKanbanBoard(),
        ]);
        if (cancelled) return;

        setPipelineStages(Array.isArray(stages) ? stages : []);

        // Traverse board stages to locate the current contact's stage and CRM notes
        const boardStages    = board?.stages ?? [];
        let foundStageId     = null;
        let foundCrmNotes    = '';

        for (const stage of boardStages) {
          const match = (stage.contacts || []).find((c) => c.contactId === contactId);
          if (match) {
            foundStageId  = stage.id;
            foundCrmNotes = match.notes || '';
            break;
          }
        }

        setCurrentStageId(foundStageId);
        setCrmNotes(foundCrmNotes);
      } catch (_err) {
        if (!cancelled) {
          setPipelineStages([]);
          setCurrentStageId(null);
        }
      } finally {
        if (!cancelled) setLoadingPipeline(false);
      }
    };

    loadPipelineData();
    return () => { cancelled = true; };
  }, [contactId]);

  // Cleanup debounce timers on unmount
  useEffect(() => {
    return () => {
      if (noteDebounceRef.current)    clearTimeout(noteDebounceRef.current);
      if (crmNoteDebounceRef.current) clearTimeout(crmNoteDebounceRef.current);
    };
  }, []);

  // Auto-save contact notes with 1000ms debounce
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

  // Auto-save CRM notes with 1000ms debounce via pipeline moveContact
  const handleCrmNotesChange = useCallback(
    (value) => {
      setCrmNotes(value);
      if (crmNoteDebounceRef.current) clearTimeout(crmNoteDebounceRef.current);
      crmNoteDebounceRef.current = setTimeout(async () => {
        if (!contactId || !currentStageId) return;
        setCrmNotesSaveStatus('saving');
        try {
          await pipelineService.moveContact(contactId, currentStageId, value);
          setCrmNotesSaveStatus('saved');
          crmNoteDebounceRef.current = setTimeout(
            () => setCrmNotesSaveStatus('idle'),
            NOTE_SAVED_DISPLAY_MS,
          );
        } catch (_err) {
          setCrmNotesSaveStatus('error');
        }
      }, NOTE_SAVE_DEBOUNCE_MS);
    },
    [contactId, currentStageId],
  );

  // Move contact to a different pipeline stage
  const handleMoveToStage = useCallback(
    async (stageId) => {
      if (!contactId || stageId === currentStageId) return;
      setMovingStage(true);
      try {
        await pipelineService.moveContact(contactId, stageId, crmNotes);
        setCurrentStageId(stageId);
      } catch (_err) {
        // Stage change failure is non-critical — current stage remains unchanged
      } finally {
        setMovingStage(false);
      }
    },
    [contactId, currentStageId, crmNotes],
  );

  const handleNavigateToConversation = useCallback(
    (convId) => {
      if (onNavigateToConversation) onNavigateToConversation(convId);
    },
    [onNavigateToConversation],
  );

  // Render nothing when explicitly hidden (tablet collapsed state)
  if (!isVisible) return null;

  const showContent = conversationId && contactId && !errorContact;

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

      {/* Empty state: no conversation selected */}
      {!conversationId && <EmptyNoConversation />}

      {/* Empty state: conversation without a CRM contact */}
      {conversationId && !contactId && <EmptyNoContact />}

      {/* Contact data error state */}
      {conversationId && contactId && errorContact && (
        <div className="flex flex-col h-full">
          <ContactLoadError />
        </div>
      )}

      {/* Main content — only when all identifiers are present and no error */}
      {showContent && (
        <>
          {/* Tab bar */}
          <TabBar activeTab={activeTab} onTabChange={setActiveTab} />

          {/* Scrollable tab content */}
          <div className="flex-1 overflow-y-auto">

            {/* Tab 1 — Informacion del contacto */}
            {activeTab === 'info' && (
              <>
                {/* Section A — contact identity with status badge */}
                {loadingContact
                  ? <SkeletonContactSection />
                  : contactData && (
                    <SectionContact
                      contact={contactData}
                      activeChannel={contactData.channel || ''}
                    />
                  )}

                {/* Section B — linked channels with brand icons */}
                <SectionChannels
                  channels={linkedChannels}
                  activeChannel={contactData?.channel || ''}
                  loading={loadingContact}
                />

                {/* Section D — tags (from Inbox.jsx state — no fetch) */}
                <SectionTags
                  tags={conversationTags}
                  activeTagFilter={activeTagFilter}
                  onFilterByTag={onFilterByTag}
                />

                {/* Section E — internal contact notes */}
                <SectionNotes
                  notes={notes}
                  onNotesChange={handleNotesChange}
                  noteSaveStatus={noteSaveStatus}
                  disabled={!contactId}
                />
              </>
            )}

            {/* Tab 2 — Historial de conversaciones */}
            {activeTab === 'history' && (
              <>
                {/* Section C — conversation history with channel chips and relative time */}
                <SectionHistory
                  conversations={previousConversations}
                  activeConversationId={conversationId}
                  loading={loadingContact}
                  onNavigate={handleNavigateToConversation}
                />

                {/* Section F — metrics (loads independently without blocking history) */}
                {(contactStats || loadingStats) && (
                  <SectionMetrics stats={contactStats} loading={loadingStats} />
                )}
              </>
            )}

            {/* Tab 3 — Pipeline / CRM */}
            {activeTab === 'pipeline' && (
              <SectionPipeline
                stages={pipelineStages}
                currentStageId={currentStageId}
                crmNotes={crmNotes}
                onCrmNotesChange={handleCrmNotesChange}
                crmNotesSaveStatus={crmNotesSaveStatus}
                onMoveToStage={handleMoveToStage}
                movingStage={movingStage}
                loading={loadingPipeline}
                contactId={contactId}
              />
            )}
          </div>
        </>
      )}
    </div>
  );
}
