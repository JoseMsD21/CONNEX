import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useAutoAnimate } from '@formkit/auto-animate/react';
import {
  DndContext,
  DragOverlay,
  closestCorners,
  pointerWithin,
  useDroppable,
  useSensor,
  useSensors,
  PointerSensor,
  KeyboardSensor,
} from '@dnd-kit/core';
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
  sortableKeyboardCoordinates,
  arrayMove,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { motion } from 'framer-motion';
import { AlertCircle, TrendingUp, RefreshCw, GripVertical } from 'lucide-react';
import pipelineService from '../../services/pipelineService';
import chatService from '../../services/chatService';
import { useToast } from '../../hooks/useToast';
import Spinner from '../ui/Spinner';
import EmptyStateWithCTA from './EmptyStateWithCTA';

// Default values applied when the user creates their first stage from the
// empty-state CTA — kept editable afterwards via the stage management API.
const DEFAULT_FIRST_STAGE_NAME = 'Nueva etapa';
const DEFAULT_FIRST_STAGE_COLOR = '#6366F1';

// Synthetic column id for conversations with no pipelineStageId. Not a real
// stage — never sent to the backend as-is (mapped to `stageId: null`).
const NO_STAGE_COLUMN_ID = '__no_stage__';

// Minimum pointer travel before a drag starts. Keeps clicks on the drag
// handle (or, in the future, on the card body) from being misread as drags.
const DRAG_ACTIVATION_DISTANCE_PX = 8;

// Visual weight of the DragOverlay "ghost" card that follows the cursor.
const DRAG_OVERLAY_SCALE = 1.03;
const DRAG_OVERLAY_SHADOW = '0 20px 40px -10px rgba(0, 0, 0, 0.55)';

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

// Figures out which column a dnd-kit `over` target belongs to. Dropping on
// empty column space reports the column id directly (its useDroppable id);
// dropping on top of a card reports that card's SortableContext containerId,
// which we set to the column id below (`<SortableContext id={columnKey}>`).
function resolveTargetColumnKey(over, columnKeys) {
  if (!over) return null;
  if (columnKeys.includes(over.id)) return over.id;
  return over.data?.current?.sortable?.containerId ?? null;
}

// Custom collision strategy for the multi-column board. Required because a
// dnd-kit sortable item is BOTH draggable and droppable (useSortable wraps
// useDroppable under the same id), so the default closestCorners algorithm
// can resolve `over` to the dragged card's own droppable rect — most easily
// reproduced when the source column has exactly one card and the pointer
// moves toward an empty destination column with no other card rects to
// out-compete it for "closest". When that happens over.id === active.id,
// resolveTargetColumnKey() falls back to the dragged item's own
// sortable.containerId (its source column), targetColumnKey ends up equal
// to sourceColumnKey, and moveConversationToStage() is never called.
// Excluding the active id from every candidate list closes that gap.
function createCollisionDetection(columnKeys) {
  return function detectPipelineCollisions(args) {
    const activeId = args.active.id;
    const pointerHits = pointerWithin(args).filter((hit) => hit.id !== activeId);

    if (pointerHits.length > 0) {
      // A card hit gives a precise reorder position; a column hit means the
      // pointer is over empty column space with no card to be precise about.
      const cardHit = pointerHits.find((hit) => !columnKeys.includes(hit.id));
      return [cardHit ?? pointerHits[0]];
    }

    // Pointer moved fast enough to skip every droppable rect this frame —
    // fall back to nearest-corner matching, still excluding the active card.
    const otherContainers = args.droppableContainers.filter((c) => c.id !== activeId);
    return closestCorners({ ...args, droppableContainers: otherContainers });
  };
}

// Single conversation card shown inside a Kanban column. Presentational only —
// dragging is wired up by the SortableConversationCard wrapper below, so this
// component can also be reused as-is for the DragOverlay "ghost".
function ConversationCard({ conversation, stageColor, isOverlay = false }) {
  const channelKey    = (conversation.channel || '').toLowerCase();
  const channelColor  = CHANNEL_COLORS[channelKey] || '#94A3B8';
  const channelLabel  = CHANNEL_LABELS[channelKey] || (conversation.channel || '?').slice(0, 2).toUpperCase();
  const contactName   = conversation.name || 'Sin nombre';
  const lastMessage   = truncate(conversation.lastMessage, MAX_LAST_MESSAGE_LENGTH);
  const timeAgo       = formatRelativeTime(conversation.lastMessageAt || conversation.createdAt);

  return (
    <div
      className={`bg-slate-800 border border-slate-700 rounded-lg p-3 hover:border-slate-500 transition-colors select-none ${isOverlay ? 'cursor-grabbing' : ''}`}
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

// Wraps ConversationCard with dnd-kit's sortable behavior. The drag handle is
// a dedicated grip icon (not the whole card) so a future click-to-open
// interaction on the card body won't fight with drag activation.
function SortableConversationCard({ conversation, stageColor }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: conversation.id,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    // The original card stays as a faded placeholder while its DragOverlay
    // "ghost" follows the cursor — standard dnd-kit drag affordance.
    opacity: isDragging ? 0.4 : 1,
  };

  return (
    <div ref={setNodeRef} style={style} className="group relative">
      <ConversationCard conversation={conversation} stageColor={stageColor} />
      <button
        type="button"
        {...attributes}
        {...listeners}
        aria-label="Arrastrar para mover conversación"
        className="absolute top-2 right-2 p-1 rounded text-slate-500 opacity-0 group-hover:opacity-100 hover:text-slate-300 cursor-grab active:cursor-grabbing transition-opacity"
      >
        <GripVertical size={14} />
      </button>
    </div>
  );
}

// Column header — stage color dot, name, and conversation count.
function KanbanColumnHeader({ color, label, count }) {
  return (
    <div className="p-3 border-b border-slate-700 flex items-center gap-2">
      <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: color }} />
      <span className="text-white text-sm font-semibold flex-1 truncate">{label}</span>
      <span className="text-xs text-slate-400 bg-slate-700 rounded-full px-2 py-0.5 shrink-0">
        {count}
      </span>
    </div>
  );
}

// Scrollable card list for a single column, wrapped by the caller's SortableContext.
function KanbanColumnCards({ cardsContainerRef, conversations, stageColor }) {
  return (
    <div ref={cardsContainerRef} className="flex-1 overflow-y-auto p-2 space-y-2 min-h-24">
      {conversations.map((conv) => (
        <SortableConversationCard key={conv.id} conversation={conv} stageColor={stageColor} />
      ))}
      {conversations.length === 0 && (
        <div className="flex items-center justify-center h-16 text-slate-600 text-xs">
          Sin conversaciones
        </div>
      )}
    </div>
  );
}

// A single Kanban column — represents one pipeline stage or the "no stage" bucket.
function KanbanColumn({ columnKey, stage, conversations, isDragActive, isDropTarget }) {
  const stageColor       = stage.color || '#6366F1';
  const stageLabel       = stage.name || 'Sin nombre';
  const conversationIds  = useMemo(() => conversations.map((conv) => conv.id), [conversations]);
  // VISUAL-04 — one ref per KanbanColumn instance so cards animate in/out
  // (real-time reassignments) independently per column.
  const [cardsContainerRef, setCardsAnimationsEnabled] = useAutoAnimate();
  // Registers the whole column as a drop target so dropping on empty space
  // (a column with zero cards, or below the last card) still resolves to
  // this column's id — SortableContext alone has nothing to be "over" then.
  const { setNodeRef } = useDroppable({ id: columnKey });

  // auto-animate and dnd-kit both try to own the `transform` CSS property on
  // the dragged card's DOM node while a drag is in flight, and fight each
  // other for it (visible as jitter). Pausing auto-animate for the duration
  // of any drag lets dnd-kit fully control that motion; auto-animate is
  // re-enabled right after, so non-drag list changes (e.g. a stage
  // reassignment pushed over Socket.IO by another agent) still animate.
  useEffect(() => {
    setCardsAnimationsEnabled(!isDragActive);
  }, [isDragActive, setCardsAnimationsEnabled]);

  return (
    <div
      ref={setNodeRef}
      className={`w-64 min-w-64 flex flex-col bg-slate-800/50 border rounded-xl overflow-hidden transition-colors ${
        isDropTarget ? 'border-indigo-400 bg-indigo-900/10' : 'border-slate-700'
      }`}
    >
      <KanbanColumnHeader color={stageColor} label={stageLabel} count={conversations.length} />
      <SortableContext id={columnKey} items={conversationIds} strategy={verticalListSortingStrategy}>
        <KanbanColumnCards
          cardsContainerRef={cardsContainerRef}
          conversations={conversations}
          stageColor={stageColor}
        />
      </SortableContext>
    </div>
  );
}

export default function Pipeline() {
  const [stages, setStages]             = useState([]);
  const [conversations, setConversations] = useState([]);
  const [loading, setLoading]           = useState(true);
  const [error, setError]               = useState(null);
  const [isCreatingStage, setIsCreatingStage] = useState(false);
  const [activeConversationId, setActiveConversationId] = useState(null);
  const [overColumnKey, setOverColumnKey] = useState(null);
  const [isDragActive, setIsDragActive] = useState(false);
  const { toast } = useToast();

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: DRAG_ACTIVATION_DISTANCE_PX } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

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
  // Conversations without a stage go to the NO_STAGE_COLUMN_ID bucket.
  const conversationsByStage = useCallback(() => {
    const map = { [NO_STAGE_COLUMN_ID]: [] };
    stages.forEach((s) => { map[s.id] = []; });
    conversations.forEach((conv) => {
      const key = conv.pipelineStageId ?? NO_STAGE_COLUMN_ID;
      if (map[key] !== undefined) {
        map[key].push(conv);
      } else {
        map[NO_STAGE_COLUMN_ID].push(conv);
      }
    });
    return map;
  }, [stages, conversations]);

  const columnKeys = useMemo(
    () => [NO_STAGE_COLUMN_ID, ...stages.map((s) => s.id)],
    [stages]
  );

  // Rebuilt whenever the set of columns changes (stage created/removed) —
  // see createCollisionDetection() above for why this replaces closestCorners.
  const collisionDetection = useMemo(() => createCollisionDetection(columnKeys), [columnKeys]);

  const handleDragStart = useCallback((event) => {
    setIsDragActive(true);
    setActiveConversationId(event.active.id);
  }, []);

  const handleDragOver = useCallback((event) => {
    setOverColumnKey(resolveTargetColumnKey(event.over, columnKeys));
  }, [columnKeys]);

  // Cosmetic-only reorder inside the same column. Conversations have no
  // `order`/`position` field and there is no endpoint to persist card
  // ordering within a stage, so this only touches local state — it resets
  // to the backend's natural order on the next reload or refetch.
  const reorderWithinColumn = useCallback((draggedId, overId) => {
    if (draggedId === overId) return;
    setConversations((prev) => {
      const oldIndex = prev.findIndex((c) => c.id === draggedId);
      const newIndex = prev.findIndex((c) => c.id === overId);
      if (oldIndex === -1 || newIndex === -1) return prev;
      return arrayMove(prev, oldIndex, newIndex);
    });
  }, []);

  // Cross-column move — same optimistic-update + revert-on-failure pattern
  // the previous HTML5 drag&drop implementation used, now driven by
  // dnd-kit's onDragEnd instead of a native onDrop handler.
  const moveConversationToStage = useCallback(async (conversationId, columnKey) => {
    const targetStageId = columnKey === NO_STAGE_COLUMN_ID ? null : columnKey;

    setConversations((prev) =>
      prev.map((c) => (c.id === conversationId ? { ...c, pipelineStageId: targetStageId } : c))
    );

    try {
      await pipelineService.assignConversationToStage(conversationId, targetStageId);
    } catch {
      toast.error('No se pudo mover la conversación. Restaurando estado anterior...');
      const convsResponse = await chatService.getConversations();
      setConversations(convsResponse?.items ?? []);
    }
  }, [toast]);

  const handleDragEnd = useCallback((event) => {
    const { active, over } = event;
    setIsDragActive(false);
    setOverColumnKey(null);
    setActiveConversationId(null);
    if (!over) return;

    const draggedConversation = conversations.find((c) => c.id === active.id);
    if (!draggedConversation) return;

    const sourceColumnKey = draggedConversation.pipelineStageId ?? NO_STAGE_COLUMN_ID;
    const targetColumnKey = resolveTargetColumnKey(over, columnKeys);
    if (!targetColumnKey) return;

    if (targetColumnKey === sourceColumnKey) {
      reorderWithinColumn(active.id, over.id);
      return;
    }
    moveConversationToStage(active.id, targetColumnKey);
  }, [conversations, columnKeys, reorderWithinColumn, moveConversationToStage]);

  // dnd-kit fires onDragCancel (not onDragEnd) when a drag is aborted — e.g.
  // pressing Escape, or losing the drag surface. Without resetting here,
  // isDragActive would stay stuck true forever, permanently disabling
  // auto-animate on every column.
  const handleDragCancel = useCallback(() => {
    setIsDragActive(false);
    setOverColumnKey(null);
    setActiveConversationId(null);
  }, []);

  // Creates a single starter stage so the board stops being empty. Users can
  // rename/recolor it (or add more stages) later through the stage management API.
  const handleCreateFirstStage = useCallback(async () => {
    setIsCreatingStage(true);
    setError(null);
    try {
      await pipelineService.createStage({
        name: DEFAULT_FIRST_STAGE_NAME,
        color: DEFAULT_FIRST_STAGE_COLOR,
      });
      await loadData();
    } catch (err) {
      setError('No se pudo crear la etapa. Intenta de nuevo.');
    } finally {
      setIsCreatingStage(false);
    }
  }, [loadData]);

  const inPipelineCount = conversations.filter((c) => c.pipelineStageId).length;
  const stageMap        = conversationsByStage();

  // Synthetic "no stage" bucket rendered as the first column.
  const noStageEntry = {
    id:    NO_STAGE_COLUMN_ID,
    name:  'Sin etapa',
    color: '#475569',
  };

  const activeConversation = conversations.find((c) => c.id === activeConversationId) ?? null;
  const activeConversationStageColor = activeConversation
    ? (stages.find((s) => s.id === activeConversation.pipelineStageId)?.color ?? noStageEntry.color)
    : null;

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

  // No stages configured yet — show a dedicated full-panel empty state
  // instead of the Kanban board (a single dashed placeholder column reads
  // as broken UI, not as "nothing here yet").
  if (stages.length === 0) {
    return (
      <div className="h-full flex flex-col bg-slate-900">
        <div className="p-6 border-b border-slate-700 flex items-center gap-3 shrink-0">
          <TrendingUp size={24} className="text-indigo-400" />
          <h1 className="text-xl font-bold text-white">Pipeline de Ventas</h1>
        </div>
        <div className="flex-1 overflow-y-auto">
          <EmptyStateWithCTA
            icon={TrendingUp}
            title="Aún no tienes oportunidades en el pipeline"
            subtitle="Crea tu primera etapa para empezar a organizar conversaciones por oportunidad de venta."
            ctaLabel={isCreatingStage ? 'Creando etapa...' : 'Crear etapa'}
            onCTA={isCreatingStage ? undefined : handleCreateFirstStage}
          />
        </div>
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
      <DndContext
        sensors={sensors}
        collisionDetection={collisionDetection}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragEnd={handleDragEnd}
        onDragCancel={handleDragCancel}
      >
        <div className="flex-1 overflow-x-auto p-4">
          <div className="flex gap-4 h-full min-w-max">
            {/* "No stage" column — conversations not yet placed in the pipeline */}
            <KanbanColumn
              columnKey={NO_STAGE_COLUMN_ID}
              stage={noStageEntry}
              conversations={stageMap[NO_STAGE_COLUMN_ID] ?? []}
              isDragActive={isDragActive}
              isDropTarget={overColumnKey === NO_STAGE_COLUMN_ID}
            />

            {/* One column per configured pipeline stage */}
            {stages.map((stage) => (
              <KanbanColumn
                key={stage.id}
                columnKey={stage.id}
                stage={stage}
                conversations={stageMap[stage.id] ?? []}
                isDragActive={isDragActive}
                isDropTarget={overColumnKey === stage.id}
              />
            ))}
          </div>
        </div>

        <DragOverlay>
          {activeConversation ? (
            <motion.div
              initial={{ scale: 1, boxShadow: 'none' }}
              animate={{ scale: DRAG_OVERLAY_SCALE, boxShadow: DRAG_OVERLAY_SHADOW }}
              transition={{ duration: 0.15 }}
              className="w-60"
            >
              <ConversationCard
                conversation={activeConversation}
                stageColor={activeConversationStageColor}
                isOverlay
              />
            </motion.div>
          ) : null}
        </DragOverlay>
      </DndContext>
    </div>
  );
}
