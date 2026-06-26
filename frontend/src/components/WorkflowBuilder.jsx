/**
 * WorkflowBuilder.jsx — Fullscreen visual workflow builder.
 *
 * Layout: Header | Canvas + Properties Panel | Footer
 * Canvas: TriggerNode → ConnectorLine → ActionNode (vertical linear layout)
 * Properties Panel: dynamic form for the selected node (trigger or action)
 *
 * Props:
 *   workflow  {object|null}  — null = new workflow, object = edit existing
 *   onClose   {function}     — called when builder closes (with or without saving)
 *   onSaved   {function}     — called after successful save (triggers list reload)
 */
import React, { useState, useMemo, useCallback } from 'react';
import {
  ChevronLeft,
  X,
  Loader,
  Zap,
  PlayCircle,
  Plus,
  ArrowDown,
  MessageSquare,
  Wifi,
  Globe,
  MessageCircle,
  UserCheck,
  Tag,
  MousePointer,
  AlertCircle,
} from 'lucide-react';
import { createWorkflow, updateWorkflow } from '../services/workflowsService';
import ConfirmModal from './ConfirmModal';

// ─── Constants ────────────────────────────────────────────────────────────────

const MAX_WORKFLOW_NAME_LENGTH = 80;
const MAX_AUTO_REPLY_LENGTH    = 500;

const EMPTY_WORKFLOW_FORM = {
  name:         '',
  triggerType:  'keyword',
  triggerValue: '',
  actionType:   'auto_reply',
  actionValue:  '',
  isActive:     true,
};

const TRIGGER_TYPE_OPTIONS = [
  { value: 'keyword', label: 'Palabra clave', Icon: MessageSquare, color: 'text-amber-400' },
  { value: 'channel', label: 'Canal',         Icon: Wifi,          color: 'text-blue-400'  },
  { value: 'all',     label: 'Todos los mens.',Icon: Globe,         color: 'text-violet-400'},
];

const ACTION_TYPE_OPTIONS = [
  { value: 'auto_reply', label: 'Respuesta automática', Icon: MessageCircle, color: 'text-indigo-400'  },
  { value: 'assign',     label: 'Asignar agente',       Icon: UserCheck,     color: 'text-emerald-400' },
  { value: 'tag',        label: 'Etiquetar',            Icon: Tag,           color: 'text-violet-400'  },
];

const CHANNEL_CHIPS = [
  { value: 'whatsapp', label: 'WhatsApp' },
  { value: 'telegram', label: 'Telegram' },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Returns true if any field of the form has been filled in. */
function formHasAnyData(form) {
  return (
    form.name.trim() !== '' ||
    form.triggerValue.trim() !== '' ||
    form.actionValue.trim() !== '' ||
    form.triggerType !== 'keyword' ||
    form.actionType !== 'auto_reply' ||
    !form.isActive
  );
}

/** Builds initial form state from an existing workflow object. */
function buildFormFromWorkflow(workflow) {
  return {
    name:         workflow.name,
    triggerType:  workflow.triggerType,
    triggerValue: workflow.triggerValue || '',
    actionType:   workflow.actionType,
    actionValue:  workflow.actionValue || '',
    isActive:     workflow.isActive,
  };
}

/** Returns true when the trigger configuration is complete. */
function isTriggerComplete(form) {
  if (form.triggerType === 'all') return true;
  return form.triggerValue.trim() !== '';
}

/** Returns true when the action configuration is complete. */
function isActionComplete(form) {
  return form.actionValue.trim() !== '';
}

// ─── ConnectorLine ────────────────────────────────────────────────────────────

function ConnectorLine() {
  return (
    <div className="flex flex-col items-center py-1" aria-hidden="true">
      <div className="w-px h-6 bg-slate-600" />
      <div className="w-6 h-6 rounded-full bg-slate-700 border border-slate-600 flex items-center justify-center">
        <ArrowDown size={12} className="text-slate-400" />
      </div>
      <div className="w-px h-6 bg-slate-600" />
    </div>
  );
}

// ─── TriggerNode ─────────────────────────────────────────────────────────────

function TriggerNode({ form, isSelected, hasError, onClick }) {
  const triggerOption = TRIGGER_TYPE_OPTIONS.find((o) => o.value === form.triggerType);
  const isConfigured  = isTriggerComplete(form);

  const borderClass = isSelected
    ? 'border-indigo-500 shadow-lg shadow-indigo-500/10'
    : hasError
    ? 'border-red-500/60'
    : isConfigured
    ? 'border-slate-600'
    : 'border-slate-700';

  const hoverClass = isSelected ? '' : 'hover:border-slate-500';

  return (
    <div className="flex flex-col items-center">
      <div
        role="button"
        aria-pressed={isSelected}
        tabIndex={0}
        onClick={onClick}
        onKeyDown={(e) => e.key === 'Enter' && onClick()}
        className={`w-72 bg-slate-800 rounded-xl border-2 cursor-pointer transition-all duration-150 select-none ${borderClass} ${hoverClass}`}
      >
        {/* Node header */}
        <div className="flex items-center gap-2.5 px-4 py-3 rounded-t-xl bg-slate-700/40">
          <Zap size={14} className="text-amber-400 shrink-0" />
          <span className="text-xs font-semibold text-slate-400 uppercase tracking-wide">
            Trigger
          </span>
          {isConfigured && triggerOption && (
            <span className="ml-auto bg-amber-500/10 text-amber-400 text-xs px-2 py-0.5 rounded-full">
              {triggerOption.label}
            </span>
          )}
        </div>

        {/* Node body */}
        <div className="px-4 py-3 border-t border-slate-700">
          {!isConfigured && (
            <div className="text-slate-500 text-sm flex items-center gap-2 py-1">
              <Plus size={14} />
              <span>Selecciona qué dispara este workflow</span>
            </div>
          )}

          {isConfigured && form.triggerType === 'keyword' && (
            <div className="space-y-1">
              <p className="text-xs text-slate-400 uppercase tracking-wide">Palabra clave</p>
              <p className="text-sm text-slate-100 font-medium">"{form.triggerValue}"</p>
            </div>
          )}

          {isConfigured && form.triggerType === 'channel' && (
            <div className="space-y-1">
              <p className="text-xs text-slate-400 uppercase tracking-wide">Canal</p>
              <p className="text-sm text-slate-100 font-medium capitalize">{form.triggerValue}</p>
            </div>
          )}

          {isConfigured && form.triggerType === 'all' && (
            <div>
              <p className="text-sm text-slate-300">Todos los mensajes entrantes</p>
            </div>
          )}
        </div>
      </div>

      {hasError && (
        <p className="text-xs text-red-400 mt-1.5 flex items-center gap-1">
          <AlertCircle size={11} />
          Configura el trigger antes de guardar
        </p>
      )}
    </div>
  );
}

// ─── ActionNode ───────────────────────────────────────────────────────────────

function ActionNode({ form, isSelected, hasError, onClick }) {
  const actionOption = ACTION_TYPE_OPTIONS.find((o) => o.value === form.actionType);
  const isConfigured = isActionComplete(form);

  const borderClass = isSelected
    ? 'border-indigo-500 shadow-lg shadow-indigo-500/10'
    : hasError
    ? 'border-red-500/60'
    : isConfigured
    ? 'border-slate-600'
    : 'border-slate-700';

  const hoverClass = isSelected ? '' : 'hover:border-slate-500';

  return (
    <div className="flex flex-col items-center">
      <div
        role="button"
        aria-pressed={isSelected}
        tabIndex={0}
        onClick={onClick}
        onKeyDown={(e) => e.key === 'Enter' && onClick()}
        className={`w-72 bg-slate-800 rounded-xl border-2 cursor-pointer transition-all duration-150 select-none ${borderClass} ${hoverClass}`}
      >
        {/* Node header */}
        <div className="flex items-center gap-2.5 px-4 py-3 rounded-t-xl bg-slate-700/40">
          <PlayCircle size={14} className="text-indigo-400 shrink-0" />
          <span className="text-xs font-semibold text-slate-400 uppercase tracking-wide">
            Accion
          </span>
          {isConfigured && actionOption && (
            <span className="ml-auto bg-indigo-500/10 text-indigo-400 text-xs px-2 py-0.5 rounded-full">
              {actionOption.label}
            </span>
          )}
        </div>

        {/* Node body */}
        <div className="px-4 py-3 border-t border-slate-700">
          {!isConfigured && (
            <div className="text-slate-500 text-sm flex items-center gap-2 py-1">
              <Plus size={14} />
              <span>Selecciona qué debe hacer el workflow</span>
            </div>
          )}

          {isConfigured && form.actionType === 'auto_reply' && (
            <div className="space-y-1">
              <p className="text-xs text-slate-400 uppercase tracking-wide">Mensaje automático</p>
              <p className="text-sm text-slate-100 line-clamp-2">{form.actionValue}</p>
            </div>
          )}

          {isConfigured && form.actionType === 'assign' && (
            <div className="space-y-1">
              <p className="text-xs text-slate-400 uppercase tracking-wide">Asignar a</p>
              <p className="text-sm text-slate-100">{form.actionValue}</p>
            </div>
          )}

          {isConfigured && form.actionType === 'tag' && (
            <div className="space-y-1">
              <p className="text-xs text-slate-400 uppercase tracking-wide">Etiqueta</p>
              <span className="inline-flex items-center gap-1 text-sm text-violet-300">
                <Tag size={12} />
                {form.actionValue}
              </span>
            </div>
          )}
        </div>
      </div>

      {hasError && (
        <p className="text-xs text-red-400 mt-1.5 flex items-center gap-1">
          <AlertCircle size={11} />
          Configura la acción antes de guardar
        </p>
      )}
    </div>
  );
}

// ─── TriggerPanel — Properties panel content for TriggerNode ─────────────────

function TriggerPanel({ form, onUpdateForm, onApply }) {
  // Local draft state so the user can configure without affecting the canvas
  const [localTriggerType,  setLocalTriggerType]  = useState(form.triggerType);
  const [localTriggerValue, setLocalTriggerValue] = useState(form.triggerValue);

  const handleApply = () => {
    onUpdateForm({ triggerType: localTriggerType, triggerValue: localTriggerValue });
    onApply();
  };

  const handleTypeChange = (value) => {
    setLocalTriggerType(value);
    // Reset value when switching types
    if (value === 'all') setLocalTriggerValue('');
    if (value !== localTriggerType) setLocalTriggerValue('');
  };

  return (
    <div className="flex flex-col flex-1 overflow-y-auto">
      {/* Panel header */}
      <div className="flex items-center gap-2.5 px-4 py-4 border-b border-slate-700 shrink-0">
        <Zap size={16} className="text-amber-400" />
        <span className="text-sm font-semibold text-slate-100">Configurar Trigger</span>
      </div>

      <div className="flex flex-col gap-5 p-4 flex-1">
        {/* Trigger type selector */}
        <div>
          <label className="block text-xs font-medium text-slate-400 uppercase tracking-wide mb-2">
            Cuando...
          </label>
          <div role="group" aria-label="Tipo de trigger" className="flex gap-2">
            {TRIGGER_TYPE_OPTIONS.map(({ value, label, Icon }) => {
              const isActive = localTriggerType === value;
              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => handleTypeChange(value)}
                  className={`flex-1 flex flex-col items-center gap-1.5 px-2 py-2.5 rounded-lg text-xs font-medium border transition-all duration-150 cursor-pointer ${
                    isActive
                      ? 'bg-amber-500/10 text-amber-400 border-amber-500/40'
                      : 'bg-slate-700 text-slate-400 border-slate-600 hover:border-slate-500 hover:text-slate-200'
                  }`}
                >
                  <Icon size={14} />
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Trigger value — keyword */}
        {localTriggerType === 'keyword' && (
          <div>
            <label className="block text-xs font-medium text-slate-400 uppercase tracking-wide mb-1.5">
              Palabra clave
            </label>
            <input
              type="text"
              value={localTriggerValue}
              onChange={(e) => setLocalTriggerValue(e.target.value)}
              placeholder="Ej: precio, horario, soporte"
              className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500 text-sm"
            />
            <p className="text-xs text-slate-500 mt-1.5">
              El workflow se activa cuando el mensaje contiene esta palabra
            </p>
          </div>
        )}

        {/* Trigger value — channel */}
        {localTriggerType === 'channel' && (
          <div>
            <label className="block text-xs font-medium text-slate-400 uppercase tracking-wide mb-1.5">
              Canal
            </label>
            <div className="flex gap-2">
              {CHANNEL_CHIPS.map(({ value, label }) => {
                const isActive = localTriggerValue === value;
                return (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setLocalTriggerValue(value)}
                    className={`px-3 py-1.5 rounded-lg text-sm border transition-all ${
                      isActive
                        ? 'bg-blue-500/10 border-blue-500/40 text-blue-300'
                        : 'bg-slate-700 border-slate-600 text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Apply button pinned to bottom */}
      <div className="p-4 shrink-0">
        <button
          type="button"
          onClick={handleApply}
          className="w-full bg-indigo-600 hover:bg-indigo-500 text-white py-2 rounded-lg font-medium text-sm transition-colors duration-150"
        >
          Aplicar
        </button>
      </div>
    </div>
  );
}

// ─── ActionPanel — Properties panel content for ActionNode ───────────────────

function ActionPanel({ form, onUpdateForm, onApply }) {
  const [localActionType,  setLocalActionType]  = useState(form.actionType);
  const [localActionValue, setLocalActionValue] = useState(form.actionValue);

  const handleApply = () => {
    onUpdateForm({ actionType: localActionType, actionValue: localActionValue });
    onApply();
  };

  const handleTypeChange = (value) => {
    setLocalActionType(value);
    setLocalActionValue('');
  };

  return (
    <div className="flex flex-col flex-1 overflow-y-auto">
      {/* Panel header */}
      <div className="flex items-center gap-2.5 px-4 py-4 border-b border-slate-700 shrink-0">
        <PlayCircle size={16} className="text-indigo-400" />
        <span className="text-sm font-semibold text-slate-100">Configurar Accion</span>
      </div>

      <div className="flex flex-col gap-5 p-4 flex-1">
        {/* Action type selector — column layout */}
        <div>
          <label className="block text-xs font-medium text-slate-400 uppercase tracking-wide mb-2">
            Entonces...
          </label>
          <div role="group" aria-label="Tipo de accion" className="flex flex-col gap-2">
            {ACTION_TYPE_OPTIONS.map(({ value, label, Icon, color }) => {
              const isActive = localActionType === value;
              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => handleTypeChange(value)}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm border transition-all duration-150 cursor-pointer w-full ${
                    isActive
                      ? 'bg-indigo-500/10 text-indigo-300 border-indigo-500/40'
                      : 'bg-slate-700/50 text-slate-300 border-slate-600 hover:border-slate-500 hover:text-slate-100'
                  }`}
                >
                  <Icon size={16} className={isActive ? 'text-indigo-400' : color} />
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Action value — auto_reply */}
        {localActionType === 'auto_reply' && (
          <div>
            <label className="block text-xs font-medium text-slate-400 uppercase tracking-wide mb-1.5">
              Mensaje a enviar
            </label>
            <textarea
              rows={4}
              value={localActionValue}
              onChange={(e) => setLocalActionValue(e.target.value.slice(0, MAX_AUTO_REPLY_LENGTH))}
              placeholder="Hola, gracias por contactarnos. En breve te atendemos..."
              className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500 text-sm resize-none"
            />
            <p className="text-xs text-slate-500 mt-1 text-right">
              {localActionValue.length}/{MAX_AUTO_REPLY_LENGTH}
            </p>
          </div>
        )}

        {/* Action value — assign */}
        {localActionType === 'assign' && (
          <div>
            <label className="block text-xs font-medium text-slate-400 uppercase tracking-wide mb-1.5">
              ID del agente
            </label>
            <input
              type="text"
              value={localActionValue}
              onChange={(e) => setLocalActionValue(e.target.value)}
              placeholder="UUID del agente"
              className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500 text-sm"
            />
            <p className="text-xs text-slate-500 mt-1.5">
              Puedes encontrar los IDs en Ajustes → Equipo
            </p>
          </div>
        )}

        {/* Action value — tag */}
        {localActionType === 'tag' && (
          <div>
            <label className="block text-xs font-medium text-slate-400 uppercase tracking-wide mb-1.5">
              Nombre de la etiqueta
            </label>
            <input
              type="text"
              value={localActionValue}
              onChange={(e) => setLocalActionValue(e.target.value)}
              placeholder="Ej: urgente, venta, soporte"
              className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500 text-sm"
            />
          </div>
        )}
      </div>

      {/* Apply button pinned to bottom */}
      <div className="p-4 shrink-0">
        <button
          type="button"
          onClick={handleApply}
          className="w-full bg-indigo-600 hover:bg-indigo-500 text-white py-2 rounded-lg font-medium text-sm transition-colors duration-150"
        >
          Aplicar
        </button>
      </div>
    </div>
  );
}

// ─── PropertiesPanel — Right panel that shows node config ─────────────────────

function PropertiesPanel({ selectedNode, form, onUpdateForm, onDeselect }) {
  if (!selectedNode) {
    return (
      <div className="w-80 bg-slate-800 border-l border-slate-700 flex flex-col overflow-y-auto shrink-0">
        <div className="px-4 py-4 border-b border-slate-700 shrink-0">
          <span className="text-sm font-semibold text-slate-100">Panel de propiedades</span>
        </div>
        <div className="flex-1 flex flex-col items-center justify-center gap-3 text-center p-6">
          <MousePointer size={32} className="text-slate-600" />
          <p className="text-slate-500 text-sm">Selecciona un nodo para configurarlo</p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-80 bg-slate-800 border-l border-slate-700 flex flex-col overflow-hidden shrink-0">
      {selectedNode === 'trigger' ? (
        <TriggerPanel
          form={form}
          onUpdateForm={onUpdateForm}
          onApply={onDeselect}
        />
      ) : (
        <ActionPanel
          form={form}
          onUpdateForm={onUpdateForm}
          onApply={onDeselect}
        />
      )}
    </div>
  );
}

// ─── WorkflowBuilder — Main component ────────────────────────────────────────

export default function WorkflowBuilder({ workflow, onClose, onSaved }) {
  const isEditing = Boolean(workflow);

  const originalForm = useMemo(
    () => (workflow ? buildFormFromWorkflow(workflow) : EMPTY_WORKFLOW_FORM),
    [workflow]
  );

  const [form,          setForm]          = useState(originalForm);
  const [selectedNode,  setSelectedNode]  = useState(null); // null | 'trigger' | 'action'
  const [fieldErrors,   setFieldErrors]   = useState({ name: false, trigger: false, action: false });
  const [saving,        setSaving]        = useState(false);
  const [saveError,     setSaveError]     = useState(null);
  const [discardOpen,   setDiscardOpen]   = useState(false);

  // Detect unsaved changes to know whether to show the discard confirm modal
  const hasUnsavedChanges = useMemo(() => {
    if (!isEditing) return formHasAnyData(form);
    return JSON.stringify(form) !== JSON.stringify(originalForm);
  }, [form, isEditing, originalForm]);

  const updateFormFields = useCallback((fields) => {
    setForm((prev) => ({ ...prev, ...fields }));
    setSaveError(null);
  }, []);

  const handleNodeSelect = useCallback((nodeKey) => {
    setSelectedNode((prev) => (prev === nodeKey ? null : nodeKey));
  }, []);

  const handleDeselectNode = useCallback(() => {
    setSelectedNode(null);
  }, []);

  // Attempt to close — show confirm modal if there are unsaved changes
  const handleRequestClose = useCallback(() => {
    if (hasUnsavedChanges) {
      setDiscardOpen(true);
    } else {
      onClose();
    }
  }, [hasUnsavedChanges, onClose]);

  const handleDiscardConfirmed = useCallback(() => {
    setDiscardOpen(false);
    onClose();
  }, [onClose]);

  const handleDiscardCancelled = useCallback(() => {
    setDiscardOpen(false);
  }, []);

  // Validate and submit the workflow
  const handleSave = async () => {
    const nameEmpty    = !form.name.trim();
    const triggerError = !isTriggerComplete(form);
    const actionError  = !isActionComplete(form);

    if (nameEmpty || triggerError || actionError) {
      setFieldErrors({ name: nameEmpty, trigger: triggerError, action: actionError });
      // Auto-select the first node that has an error
      if (triggerError) setSelectedNode('trigger');
      else if (actionError) setSelectedNode('action');
      return;
    }

    setSaving(true);
    setSaveError(null);
    setFieldErrors({ name: false, trigger: false, action: false });

    try {
      if (isEditing) {
        await updateWorkflow(workflow.id, form);
      } else {
        await createWorkflow(form);
      }
      onSaved();
    } catch (err) {
      const message = err.response?.data?.message || 'No se pudo guardar el workflow.';
      setSaveError(message);
    } finally {
      setSaving(false);
    }
  };

  // Derived: save button is enabled only when all 3 required fields are present
  const canSave = useMemo(
    () => form.name.trim() !== '' && isTriggerComplete(form) && isActionComplete(form),
    [form]
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Editor de workflow"
      className="fixed inset-0 z-50 bg-slate-900 flex flex-col"
    >
      {/* ── Builder header ───────────────────────────────────────────────── */}
      <header className="h-14 flex items-center gap-4 px-6 bg-slate-900 border-b border-slate-700 shrink-0">
        {/* Back button */}
        <button
          type="button"
          onClick={handleRequestClose}
          className="flex items-center gap-1.5 text-slate-400 hover:text-slate-100 text-sm transition-colors duration-150"
        >
          <ChevronLeft size={16} />
          Volver
        </button>

        {/* Divider */}
        <div className="h-5 w-px bg-slate-700" aria-hidden="true" />

        {/* Workflow name input */}
        <input
          type="text"
          value={form.name}
          onChange={(e) => updateFormFields({ name: e.target.value.slice(0, MAX_WORKFLOW_NAME_LENGTH) })}
          placeholder="Nombre del workflow"
          maxLength={MAX_WORKFLOW_NAME_LENGTH}
          aria-label="Nombre del workflow"
          className={`flex-1 bg-transparent border-none outline-none text-slate-100 font-medium text-base placeholder-slate-500 focus:ring-0 transition-all focus:ring-1 focus:ring-indigo-500 focus:rounded focus:px-2 focus:-mx-2 ${
            fieldErrors.name ? 'ring-1 ring-red-500 rounded px-2 -mx-2' : ''
          }`}
        />

        {/* Status badge — only visible when editing an existing workflow */}
        {isEditing && (
          <span
            className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
              form.isActive
                ? 'bg-emerald-500/10 text-emerald-400'
                : 'bg-slate-500/10 text-slate-400'
            }`}
          >
            {form.isActive ? 'Activo' : 'Inactivo'}
          </span>
        )}

        {/* Save error banner */}
        {saveError && (
          <div className="text-red-400 text-sm bg-red-900/30 border border-red-700 rounded-lg px-3 py-1.5 flex items-center gap-2">
            <AlertCircle size={14} />
            {saveError}
          </div>
        )}

        {/* Save button */}
        <button
          type="button"
          onClick={handleSave}
          disabled={saving || !canSave}
          className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-2 rounded-lg font-medium text-sm transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {saving && <Loader size={14} className="animate-spin" />}
          {saving ? 'Guardando...' : 'Guardar'}
        </button>

        {/* Close button */}
        <button
          type="button"
          onClick={handleRequestClose}
          className="p-1.5 rounded hover:bg-slate-700 text-slate-400 hover:text-slate-100 transition-colors duration-150"
          aria-label="Cerrar editor"
        >
          <X size={18} />
        </button>
      </header>

      {/* ── Body (canvas + properties panel) ─────────────────────────────── */}
      <div className="flex-1 flex overflow-hidden">
        {/* Canvas */}
        <main
          className={`flex-1 flex items-center justify-center p-8 overflow-auto ${
            saving ? 'pointer-events-none' : ''
          }`}
        >
          <div className="flex flex-col items-center">
            <TriggerNode
              form={form}
              isSelected={selectedNode === 'trigger'}
              hasError={fieldErrors.trigger}
              onClick={() => handleNodeSelect('trigger')}
            />

            <ConnectorLine />

            <ActionNode
              form={form}
              isSelected={selectedNode === 'action'}
              hasError={fieldErrors.action}
              onClick={() => handleNodeSelect('action')}
            />
          </div>
        </main>

        {/* Properties panel */}
        <PropertiesPanel
          selectedNode={selectedNode}
          form={form}
          onUpdateForm={updateFormFields}
          onDeselect={handleDeselectNode}
        />
      </div>

      {/* ── Builder footer ────────────────────────────────────────────────── */}
      <footer className="h-10 flex items-center px-6 gap-6 bg-slate-900 border-t border-slate-700 shrink-0">
        {/* Active toggle */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setForm((prev) => ({ ...prev, isActive: !prev.isActive }))}
            className={`relative w-9 h-5 rounded-full transition-colors ${
              form.isActive ? 'bg-indigo-600' : 'bg-slate-600'
            }`}
            aria-label={
              form.isActive
                ? 'El workflow comienza activo'
                : 'Activar workflow desde el inicio'
            }
          >
            <span
              className={`absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform ${
                form.isActive ? 'translate-x-4' : 'translate-x-0.5'
              }`}
            />
          </button>
          <span className="text-sm text-slate-300">
            {form.isActive ? 'Activo desde el inicio' : 'Inactivo hasta activar manualmente'}
          </span>
        </div>

        {/* Spacer */}
        <div className="flex-1" />

        {/* Cancel button */}
        <button
          type="button"
          onClick={handleRequestClose}
          className="text-sm text-slate-400 hover:text-slate-100 transition-colors duration-150"
        >
          Cancelar
        </button>
      </footer>

      {/* ── Discard changes confirmation modal ───────────────────────────── */}
      <ConfirmModal
        isOpen={discardOpen}
        title="Descartar cambios"
        message="Tienes cambios sin guardar. ¿Quieres salir y perderlos?"
        confirmLabel="Descartar"
        cancelLabel="Seguir editando"
        onConfirm={handleDiscardConfirmed}
        onCancel={handleDiscardCancelled}
      />
    </div>
  );
}
