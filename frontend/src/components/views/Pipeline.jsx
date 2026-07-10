import React, { useState, useEffect, useCallback } from 'react';
import { useAutoAnimate } from '@formkit/auto-animate/react';
import { AlertCircle, TrendingUp, RefreshCw } from 'lucide-react';
import pipelineService from '../../services/pipelineService';
import chatService from '../../services/chatService';
import Spinner from '../ui/Spinner';

// Channel color dots — avoids importing external icon libraries.
// Colors match each platform's brand identity.
const CHANNEL_COLORS = {
  whatsapp:  '#25D366',
  telegram:  '#26A5E4',
  instagram: '#E1306C',
  web:       '#6366F1',
  email:     '#F59E0B',
};

const CHANNEL_LABELS = {
  whatsapp:  'WA',
  telegram:  'TG',
  instagram: 'IG',
  web:       'WEB',
  email:     'EM',
};

const MAX_LAST_MESSAGE_LENGTH = 60;

// Returns a human-readable relative time string from an ISO date string.
function formatRelativeTime(isoString) {
  if (!isoString) return '';
  const diffMs   = Date.now() - new Date(isoString).getTime();
  const diffMins = Math.floor(diffMs / 60_000);
  if (diffMins < 1)   return 'ahora';
  if (diffMins < 60)  return `${diffMins}m`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h`;
  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays}d`;
}

// Truncates a string to maxLength, appending ellipsis if needed.
function truncate(text, maxLength) {
  if (!text) return '';
  return text.length > maxLength ? `${text.slice(0, maxLength)}…` : text;
}

// Single conversation card shown inside a Kanban column.
function ConversationCard({ conversation, stageColor, onDragStart }) {
  const channelKey    = (conversation.channel || '').toLowerCase();
  const channelColor  = CHANNEL_COLORS[channelKey] || '#94A3B8';
  const channelLabel  = CHANNEL_LABELS[channelKey] || (conversation.channel || '?').slice(0, 2).toUpperCase();
  const contactName   = conversation.name || 'Sin nombre';
  const lastMessage   = truncate(conversation.lastMessage, MAX_LAST_MESSAGE_LENGTH);
  const timeAgo       = formatRelativeTime(conversation.lastMessageAt || conversation.createdAt);

  return (
    <div
      draggable
      onDragStart={onDragStart}
      className="bg-slate-800 border border-slate-700 rounded-lg p-3 cursor-grab active:cursor-grabbing hover:border-slate-500 transition-colors select-none"
      style={{ borderLeftWidth: '4px', borderLeftColor: stageColor || '#4B5563' }}
    >
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-white text-sm font-medium truncate flex-1 mr-2">
          {contactName}
        </span>
        <span className="text-slate-500 text-xs shrink-0">{timeAgo}</span>
      </div>

      <div className="flex items-center gap-1.5 mb-1.5">
        <span
          className="w-2 h-2 rounded-full shrink-0"
          style={{ backgroundColor: channelColor }}
        />
        <span className="text-slate-500 text-xs">{channelLabel}</span>
      </div>

      {lastMessage && (
        <p className="text-slate-400 text-xs leading-relaxed">
          {lastMessage}
        </p>
      )}
    </div>
  );
}

// A single Kanban column — represents one pipeline stage or the "no stage" bucket.
function KanbanColumn({ stage, conversations, draggingId, onDragStart, onDragOver, onDrop }) {
  const isDropTarget  = true; // all columns accept drops
  const stageColor    = stage.color || '#6366F1';
  const stageLabel    = stage.name || 'Sin nombre';
  const cardCount     = conversations.length;
  // VISUAL-04 — one ref per KanbanColumn instance so cards animate in/out
  // (drag-and-drop moves, real-time reassignments) independently per column.
  const [cardsContainerRef] = useAutoAnimate();

  return (
    <div
      className="w-64 min-w-64 flex flex-col bg-slate-800/50 border border-slate-700 rounded-xl overflow-hidden"
      onDragOver={onDragOver}
      onDrop={(e) => onDrop(e, stage.id)}
    >
      {/* Column header */}
      <div className="p-3 border-b border-slate-700 flex items-center gap-2">
        <span
          className="w-3 h-3 rounded-full shrink-0"
          style={{ backgroundColor: stageColor }}
        />
        <span className="text-white text-sm font-semibold flex-1 truncate">
          {stageLabel}
        </span>
        <span className="text-xs text-slate-400 bg-slate-700 rounded-full px-2 py-0.5 shrink-0">
          {cardCount}
        </span>
      </div>

      {/* Cards */}
      <div ref={cardsContainerRef} className="flex-1 overflow-y-auto p-2 space-y-2 min-h-24">
        {conversations.map((conv) => (
          <ConversationCard
            key={conv.id}
            conversation={conv}
            stageColor={stageColor}
            onDragStart={(e) => onDragStart(e, conv.id)}
          />
        ))}
        {cardCount === 0 && (
          <div className="flex items-center justify-center h-16 text-slate-600 text-xs">
            Sin conversaciones
          </div>
        )}
      </div>
    </div>
  );
}

export default function Pipeline() {
  const [stages, setStages]             = useState([]);
  const [conversations, setConversations] = useState([]);
  const [loading, setLoading]           = useState(true);
  const [error, setError]               = useState(null);
  const [draggingId, setDraggingId]     = useState(null);

  const loadData = useCallback(async (signal) => {
    setLoading(true);
    setError(null);
    try {
      const [fetchedStages, convsResponse] = await Promise.all([
        pipelineService.getStages(),
        chatService.getConversations(),
      ]);
      // chatService.getConversations() returns the full unwrapped response body:
      // { success, total, items, page, pageSize, timestamp }
      // The conversation array lives in .items.
      const fetchedConversations = convsResponse?.items ?? [];
      if (!signal?.aborted) {
        setStages(fetchedStages);
        setConversations(fetchedConversations);
      }
    } catch (err) {
      if (!signal?.aborted) {
        setError('No se pudo cargar el pipeline. Verifica tu conexión e intenta de nuevo.');
      }
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadData(controller.signal);
    return () => controller.abort();
  }, [loadData]);

  // Groups conversations by their pipelineStageId.
  // Conversations without a stage go to the '__no_stage__' bucket.
  const conversationsByStage = useCallback(() => {
    const map = { '__no_stage__': [] };
    stages.forEach((s) => { map[s.id] = []; });
    conversations.forEach((conv) => {
      const key = conv.pipelineStageId ?? '__no_stage__';
      if (map[key] !== undefined) {
        map[key].push(conv);
      } else {
        map['__no_stage__'].push(conv);
      }
    });
    return map;
  }, [stages, conversations]);

  const handleDragStart = useCallback((e, convId) => {
    setDraggingId(convId);
    e.dataTransfer.effectAllowed = 'move';
  }, []);

  const handleDragOver = useCallback((e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  }, []);

  const handleDrop = useCallback(async (e, stageId) => {
    e.preventDefault();
    if (!draggingId) return;

    const targetStageId = stageId === '__no_stage__' ? null : stageId;

    // Optimistic update — move the card immediately in the UI.
    setConversations((prev) =>
      prev.map((c) => c.id === draggingId ? { ...c, pipelineStageId: targetStageId } : c)
    );
    setDraggingId(null);

    try {
      await pipelineService.assignConversationToStage(draggingId, targetStageId);
    } catch {
      // Revert on API failure by re-fetching the real state from the server.
      const convsResponse = await chatService.getConversations();
      setConversations(convsResponse?.items ?? []);
    }
  }, [draggingId]);

  const inPipelineCount = conversations.filter((c) => c.pipelineStageId).length;
  const stageMap        = conversationsByStage();

  // Synthetic "no stage" bucket rendered as the first column.
  const noStageEntry = {
    id:    '__no_stage__',
    name:  'Sin etapa',
    color: '#475569',
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-3 text-slate-400">
        <Spinner size="md" variant="dots" />
        <span className="text-sm">Cargando pipeline...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-4">
        <AlertCircle size={40} className="text-red-500" />
        <p className="text-slate-300 text-sm text-center max-w-xs">{error}</p>
        <button
          onClick={() => loadData()}
          className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors"
        >
          <RefreshCw size={16} />
          Reintentar
        </button>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col bg-slate-900">
      {/* Header */}
      <div className="p-6 border-b border-slate-700 flex items-center gap-3 shrink-0">
        <TrendingUp size={24} className="text-indigo-400" />
        <h1 className="text-xl font-bold text-white">Pipeline de Ventas</h1>
        <span className="text-sm text-slate-400 ml-auto">
          {inPipelineCount} en pipeline
        </span>
      </div>

      {/* Kanban board */}
      <div className="flex-1 overflow-x-auto p-4">
        <div className="flex gap-4 h-full min-w-max">
          {/* "No stage" column — conversations not yet placed in the pipeline */}
          <KanbanColumn
            stage={noStageEntry}
            conversations={stageMap['__no_stage__'] ?? []}
            draggingId={draggingId}
            onDragStart={handleDragStart}
            onDragOver={handleDragOver}
            onDrop={handleDrop}
          />

          {/* One column per configured pipeline stage */}
          {stages.map((stage) => (
            <KanbanColumn
              key={stage.id}
              stage={stage}
              conversations={stageMap[stage.id] ?? []}
              draggingId={draggingId}
              onDragStart={handleDragStart}
              onDragOver={handleDragOver}
              onDrop={handleDrop}
            />
          ))}

          {/* Empty state when no stages are configured yet */}
          {stages.length === 0 && (
            <div className="flex flex-col items-center justify-center w-64 min-w-64 bg-slate-800/30 border border-dashed border-slate-700 rounded-xl text-slate-600 text-sm p-8 text-center">
              <TrendingUp size={32} className="mb-3 opacity-40" />
              <p>No hay etapas configuradas.</p>
              <p className="mt-1 text-xs">Crea etapas desde la API para organizar tu pipeline.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
