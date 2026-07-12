/**
 * AgentActionsEditor.jsx — COMP-01: renders the 5 fixed structured actions an
 * AI agent can execute (close_conversation, assign_to_agent, update_lifecycle,
 * update_tags, add_internal_comment). Rows are always rendered in this exact
 * order and count — never added or removed — matching the backend's
 * materialized `actions[]` contract: GET/POST/PUT /api/kb/agents always
 * return exactly 5 entries (see backend/src/controllers/knowledgeBaseDocumentController.js).
 *
 * Consumed by AgentFormModal.jsx, which owns the `actions` state and passes
 * it down alongside a setter — this component never talks to a service.
 */
import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle, UserPlus, TrendingUp, Tag, MessageSquare } from 'lucide-react';
import { CharCounter } from './kbTrainingHelpers';

export const MAX_ACTION_INSTRUCTIONS_LENGTH = 2000;

// Fixed metadata for the 5 action rows — order matches ACTION_TYPES in
// backend/src/config/constants.js exactly, per the UX spec table.
const ACTION_METADATA = [
  {
    actionType: 'close_conversation',
    label: 'Cerrar conversación',
    icon: CheckCircle,
    placeholder: 'Ej: cerrar automáticamente cuando el cliente confirme que su problema fue resuelto',
  },
  {
    actionType: 'assign_to_agent',
    label: 'Asignar a un agente',
    icon: UserPlus,
    placeholder: 'Ej: asignar a cualquiera del equipo cuando el cliente esté muy molesto o la IA no tenga la respuesta',
  },
  {
    actionType: 'update_lifecycle',
    label: 'Actualizar etapa del pipeline',
    icon: TrendingUp,
    placeholder: "Ej: mover a 'Calificado' cuando el cliente pregunte por precios",
  },
  {
    actionType: 'update_tags',
    label: 'Actualizar etiquetas',
    icon: Tag,
    placeholder: "Ej: etiquetar como 'Urgente' cuando el cliente mencione pérdida de dinero",
  },
  {
    actionType: 'add_internal_comment',
    label: 'Agregar comentario interno',
    icon: MessageSquare,
    placeholder: 'Ej: dejar una nota con el resumen del problema cuando se escale a un humano',
  },
];

/**
 * Builds the 5-row initial local state for the form. Prefers the matching
 * entry from agent.actions (the backend always returns all 5 materialized,
 * per COMP-01), but falls back to a disabled/empty row — this covers both a
 * brand-new agent (no actions yet) and, defensively, an agent object that
 * doesn't carry an actions field at all.
 */
export function buildInitialActions(agent) {
  const existing = agent?.actions || [];
  return ACTION_METADATA.map(({ actionType }) => {
    const match = existing.find((a) => a.actionType === actionType);
    return {
      actionType,
      isEnabled: match?.isEnabled || false,
      instructions: match?.instructions || '',
    };
  });
}

/**
 * Converts the editor's local state (instructions always a string, possibly
 * empty) into the payload shape the backend expects — empty text becomes
 * null, matching the same convention already used by GET /api/kb/agents.
 */
export function serializeActionsForSubmit(actions) {
  return actions.map(({ actionType, isEnabled, instructions }) => ({
    actionType,
    isEnabled,
    instructions: instructions.trim() ? instructions : null,
  }));
}

// True when any enabled row's instructions exceed the backend's limit —
// blocks submit client-side, mirroring the name/systemPrompt exceedsLimit
// check already used by AgentFormModal.
export function actionsExceedLimit(actions) {
  return actions.some((a) => a.isEnabled && a.instructions.length > MAX_ACTION_INSTRUCTIONS_LENGTH);
}

function ActionInstructions({ instructions, placeholder, exceedsLimit, onChange, label }) {
  return (
    <motion.div
      initial={{ height: 0, opacity: 0, marginTop: 0 }}
      animate={{ height: 'auto', opacity: 1, marginTop: 10 }}
      exit={{ height: 0, opacity: 0, marginTop: 0 }}
      transition={{ duration: 0.18, ease: 'easeInOut' }}
      className="overflow-hidden"
    >
      <div className="flex items-center justify-end mb-1">
        <CharCounter value={instructions} max={MAX_ACTION_INSTRUCTIONS_LENGTH} />
      </div>
      <textarea
        rows={3}
        value={instructions}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={`Instrucciones para ${label}`}
        className={`w-full px-3 py-2 bg-slate-800 border rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 text-xs resize-none ${
          exceedsLimit ? 'border-red-500' : 'border-slate-600'
        }`}
      />
      {exceedsLimit && (
        <p className="text-red-500 text-xs mt-1">
          Las instrucciones no pueden superar {MAX_ACTION_INSTRUCTIONS_LENGTH} caracteres.
        </p>
      )}
    </motion.div>
  );
}

function ActionRow({ meta, isEnabled, instructions, onToggle, onInstructionsChange }) {
  const Icon = meta.icon;
  const exceedsLimit = isEnabled && instructions.length > MAX_ACTION_INSTRUCTIONS_LENGTH;

  return (
    <div className="p-3 bg-slate-700/60 rounded-lg">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <Icon size={16} className="text-slate-400 shrink-0" />
          <span className="text-sm text-slate-200 truncate">{meta.label}</span>
        </div>
        <input
          type="checkbox"
          checked={isEnabled}
          onChange={onToggle}
          aria-label={meta.label}
          className="w-5 h-5 rounded accent-indigo-500 cursor-pointer shrink-0"
        />
      </div>
      <AnimatePresence initial={false}>
        {isEnabled && (
          <ActionInstructions
            instructions={instructions}
            placeholder={meta.placeholder}
            exceedsLimit={exceedsLimit}
            onChange={onInstructionsChange}
            label={meta.label}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

export default function AgentActionsEditor({ actions, onChange }) {
  const updateAction = (actionType, patch) => {
    onChange(actions.map((a) => (a.actionType === actionType ? { ...a, ...patch } : a)));
  };

  return (
    <div>
      <p className="text-sm text-slate-300 font-medium mb-1">Acciones automáticas</p>
      <p className="text-xs text-slate-500 mb-3">
        Habilita las acciones que este agente puede ejecutar y describe cuándo debe hacerlo.
      </p>
      <div className="space-y-2">
        {ACTION_METADATA.map((meta) => {
          const action = actions.find((a) => a.actionType === meta.actionType);
          return (
            <ActionRow
              key={meta.actionType}
              meta={meta}
              isEnabled={action?.isEnabled || false}
              instructions={action?.instructions || ''}
              onToggle={() => updateAction(meta.actionType, { isEnabled: !action?.isEnabled })}
              onInstructionsChange={(value) => updateAction(meta.actionType, { instructions: value })}
            />
          );
        })}
      </div>
    </div>
  );
}
