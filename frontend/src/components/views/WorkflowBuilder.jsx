/**
 * WorkflowBuilder.jsx — Visual workflow builder with vertical step layout.
 *
 * Layout: fullscreen overlay with a header, a vertical step canvas, and a
 * right-side properties panel for the selected step.
 *
 * Steps are typed as 'trigger' | 'condition' | 'action'. A workflow must have
 * exactly one trigger (always the first step) and at least one action. Any
 * number of condition steps can be inserted between them.
 *
 * Props:
 *   workflow  {object|null}  — null = new workflow, object = edit existing
 *   onClose   {function}     — called when builder closes (with or without saving)
 *   onSaved   {function}     — called after successful save (triggers list reload)
 */
import React, { useState, useMemo, useCallback, useRef, useEffect } from 'react';
import {
  ChevronLeft,
  X,
  Loader,
  Zap,
  Bell,
  GitBranch,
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
  ChevronDown,
  Slack,
  ToggleLeft,
} from 'lucide-react';
import { createWorkflow, updateWorkflow } from '../../services/workflowsService';
import ConfirmModal from './ConfirmModal';
import useFocusTrap from '../../hooks/useFocusTrap';

// ─── Constants ────────────────────────────────────────────────────────────────

const MAX_WORKFLOW_NAME_LENGTH = 80;
const MAX_AUTO_REPLY_LENGTH    = 500;

// Visual style per step type — APPROVED PALETTE (2026-06-30):
//   trigger   → indigo  (primary entry point, matches brand color)
//   condition → amber   (decision node, communicates caution/branching)
//   action    → emerald (outcome/execution, communicates success/green-light)
// This extended palette is functionally superior to the original UX_SPEC_WORKFLOW_BUILDER.md
// spec and is now the canonical definition. No revert to the original spec.
const STEP_STYLES = {
  trigger: {
    border:     'border-indigo-500',
    bg:         'bg-indigo-500/10',
    headerBg:   'bg-indigo-500/10',
    icon:       Bell,
    badgeLabel: 'TRIGGER',
    badgeColor: 'text-indigo-400',
    chipBg:     'bg-indigo-500/10 text-indigo-400',
  },
  condition: {
    border:     'border-amber-500',
    bg:         'bg-amber-500/10',
    headerBg:   'bg-amber-500/10',
    icon:       GitBranch,
    badgeLabel: 'CONDICIÓN',
    badgeColor: 'text-amber-400',
    chipBg:     'bg-amber-500/10 text-amber-400',
  },
  action: {
    border:     'border-emerald-500',
    bg:         'bg-emerald-500/10',
    headerBg:   'bg-emerald-500/10',
    icon:       Zap,
    badgeLabel: 'ACCIÓN',
    badgeColor: 'text-emerald-400',
    chipBg:     'bg-emerald-500/10 text-emerald-400',
  },
};

const TRIGGER_OPTIONS = [
  { value: 'new_message',           label: 'Nuevo mensaje entrante',   Icon: MessageSquare },
  { value: 'conversation_assigned', label: 'Conversación asignada',    Icon: UserCheck     },
  { value: 'scheduled_time',        label: 'Hora programada',          Icon: Bell          },
];

const CONDITION_OPTIONS = [
  { value: 'channel_equals',        label: 'Canal igual a',            Icon: Wifi          },
  { value: 'message_contains',      label: 'Contiene texto',           Icon: MessageSquare },
  { value: 'business_hours',        label: 'Horario de atención',      Icon: Globe         },
];

const ACTION_OPTIONS = [
  { value: 'assign_agent',          label: 'Asignar a agente',         Icon: UserCheck     },
  { value: 'send_auto_reply',       label: 'Enviar respuesta automática', Icon: MessageCircle },
  { value: 'change_status',         label: 'Cambiar estado',           Icon: ToggleLeft    },
  { value: 'notify_slack',          label: 'Notificar por Slack',      Icon: Slack         },
];

const CHANNEL_CHIPS = [
  { value: 'whatsapp',  label: 'WhatsApp' },
  { value: 'telegram',  label: 'Telegram' },
  { value: 'instagram', label: 'Instagram'},
];

const ADD_STEP_MENU = [
  { type: 'condition', label: 'Condición',  Icon: GitBranch },
  { type: 'action',    label: 'Acción',     Icon: Zap       },
];

const OPTIONS_BY_TYPE = {
  trigger:   TRIGGER_OPTIONS,
  condition: CONDITION_OPTIONS,
  action:    ACTION_OPTIONS,
};

// ─── ID generation ────────────────────────────────────────────────────────────

let stepIdCounter = 0;
function generateStepId() {
  stepIdCounter += 1;
  return `step-${Date.now()}-${stepIdCounter}`;
}

// ─── Initial state builders ───────────────────────────────────────────────────

function buildStep(type, valueOverride) {
  const options = OPTIONS_BY_TYPE[type] || [];
  const defaultOption = options[0] || { value: '', label: '' };
  return {
    id:     generateStepId(),
    type,
    config: valueOverride || defaultOption.value,
    label:  defaultOption.label,
    detail: '',     // free-text detail (keyword text, agent id, etc.)
  };
}

function buildInitialSteps() {
  return [
    buildStep('trigger'),
    buildStep('action'),
  ];
}

/**
 * Reconstructs steps from an existing workflow object saved in stepsMetadata,
 * or falls back to a 2-step trigger+action using the top-level fields.
 */
function buildStepsFromWorkflow(workflow) {
  if (workflow.stepsMetadata) {
    try {
      const parsed = JSON.parse(workflow.stepsMetadata);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    } catch (_e) {
      // JSON malformed — fall through to fallback
    }
  }
  return [
    { ...buildStep('trigger', workflow.triggerType), detail: workflow.triggerValue || '' },
    { ...buildStep('action',  workflow.actionType),  detail: workflow.actionValue  || '' },
  ];
}

// ─── Validation helpers ───────────────────────────────────────────────────────

/** A step is considered complete when it has a config value selected. */
function isStepConfigured(step) {
  return Boolean(step.config);
}

/** Returns true if the entire steps array is valid for saving. */
function validateSteps(steps) {
  const hasTrigger = steps.some((s) => s.type === 'trigger');
  const hasAction  = steps.some((s) => s.type === 'action');
  const allConfigured = steps.every(isStepConfigured);
  return { hasTrigger, hasAction, allConfigured, valid: hasTrigger && hasAction && allConfigured };
}

// ─── Serializer ───────────────────────────────────────────────────────────────

/**
 * Maps the steps array to the flat workflow payload expected by the backend.
 * The backend schema uses triggerType/triggerValue/actionType/actionValue.
 * Full step metadata is stored in stepsMetadata for round-trip reconstruction.
 */
function serializeWorkflowPayload(name, steps, isActive) {
  const triggerStep = steps.find((s) => s.type === 'trigger');
  const actionStep  = steps.find((s) => s.type === 'action');
  return {
    name,
    triggerType:   triggerStep?.config   || 'new_message',
    triggerValue:  triggerStep?.detail   || '',
    actionType:    actionStep?.config    || 'send_auto_reply',
    actionValue:   actionStep?.detail    || '',
    isActive,
    stepsMetadata: JSON.stringify(steps),
  };
}

// ─── ConnectorLine ────────────────────────────────────────────────────────────

function ConnectorLine() {
  return (
    <div className="flex flex-col items-center" aria-hidden="true">
      <div className="w-px h-5 bg-slate-600 ml-0" />
      <div className="w-5 h-5 rounded-full bg-slate-700 border border-slate-600 flex items-center justify-center">
        <ArrowDown size={11} className="text-slate-500" />
      </div>
      <div className="w-px h-5 bg-slate-600" />
    </div>
  );
}

// ─── AddStepButton ────────────────────────────────────────────────────────────

/**
 * Floating "+" button with a dropdown to insert a new step after a given index.
 */
function AddStepButton({ onAdd, disabled }) {
  const [open, setOpen] = useState(false);
  const wrapperRef      = useRef(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  const handleSelect = (type) => {
    onAdd(type);
    setOpen(false);
  };

  return (
    <div ref={wrapperRef} className="relative flex flex-col items-center">
      <div className="w-px h-4 bg-slate-600" aria-hidden="true" />
      <div className="relative">
        <button
          type="button"
          disabled={disabled}
          onClick={() => setOpen((prev) => !prev)}
          className="
            flex items-center gap-1.5 px-3 py-1.5
            bg-slate-700 hover:bg-slate-600
            border border-dashed border-slate-500 hover:border-slate-400
            rounded-lg text-slate-400 hover:text-slate-200
            text-xs font-medium transition
            disabled:opacity-40 disabled:cursor-not-allowed
          "
          aria-label="Agregar paso"
        >
          <Plus size={13} />
          Agregar paso
          <ChevronDown size={11} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>

        {open && (
          <div className="
            absolute top-full mt-1 left-1/2 -translate-x-1/2 z-30
            bg-slate-800 border border-slate-700 rounded-xl shadow-2xl
            min-w-44 overflow-hidden
          ">
            {ADD_STEP_MENU.map(({ type, label, Icon }) => {
              const style = STEP_STYLES[type];
              return (
                <button
                  key={type}
                  type="button"
                  onClick={() => handleSelect(type)}
                  className="
                    flex items-center gap-2 w-full px-4 py-2.5
                    text-slate-300 hover:bg-slate-700 text-sm
                    transition text-left
                  "
                >
                  <Icon size={14} className={style.badgeColor} />
                  {label}
                </button>
              );
            })}
          </div>
        )}
      </div>
      <div className="w-px h-4 bg-slate-600" aria-hidden="true" />
    </div>
  );
}

// ─── StepNode ─────────────────────────────────────────────────────────────────

/**
 * A single step card in the vertical canvas.
 * Selected state is indicated by a colored border glow.
 * Non-trigger steps show a remove button.
 */
function StepNode({ step, isSelected, hasError, onClick, onRemove, canRemove }) {
  const style   = STEP_STYLES[step.type];
  const Icon    = style.icon;
  const options = OPTIONS_BY_TYPE[step.type] || [];
  const currentOption = options.find((o) => o.value === step.config);

  const borderClass = isSelected
    ? `${style.border} shadow-lg`
    : hasError
    ? 'border-red-500/60'
    : 'border-slate-700';

  return (
    <div className={`relative w-72 bg-slate-800 rounded-xl border-2 transition-all duration-150 ${borderClass}`}>
      {/* Step type badge */}
      <div
        role="button"
        tabIndex={0}
        aria-pressed={isSelected}
        onClick={onClick}
        onKeyDown={(e) => e.key === 'Enter' && onClick()}
        className={`flex items-center gap-2 px-4 py-3 rounded-t-xl cursor-pointer ${style.headerBg}`}
      >
        <Icon size={14} className={style.badgeColor} />
        <span className={`text-xs font-bold tracking-wider ${style.badgeColor}`}>
          {style.badgeLabel}
        </span>
        {currentOption && (
          <span className={`ml-auto text-xs px-2 py-0.5 rounded-full ${style.chipBg}`}>
            {currentOption.label}
          </span>
        )}
      </div>

      {/* Step body — click to open properties panel */}
      <div
        role="button"
        tabIndex={-1}
        onClick={onClick}
        onKeyDown={(e) => e.key === 'Enter' && onClick()}
        className="px-4 py-3 border-t border-slate-700 cursor-pointer"
      >
        {!step.config ? (
          <div className="text-slate-500 text-sm flex items-center gap-2 py-1">
            <Plus size={13} />
            <span>Haz clic para configurar este paso</span>
          </div>
        ) : step.detail ? (
          <p className="text-slate-200 text-sm font-medium line-clamp-2">{step.detail}</p>
        ) : (
          <p className="text-slate-400 text-sm italic">Sin detalle adicional</p>
        )}
      </div>

      {/* Remove button — only for non-trigger removable steps */}
      {canRemove && (
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); onRemove(step.id); }}
          aria-label={`Eliminar paso ${step.type}`}
          className="
            absolute top-2.5 right-2.5
            p-1 rounded-lg
            text-slate-500 hover:text-red-400 hover:bg-red-900/20
            transition
          "
        >
          <X size={13} />
        </button>
      )}

      {/* Validation error hint */}
      {hasError && (
        <div className="px-4 pb-2 flex items-center gap-1">
          <AlertCircle size={11} className="text-red-400" />
          <p className="text-xs text-red-400">Configura este paso antes de guardar</p>
        </div>
      )}
    </div>
  );
}

// ─── StepPropertiesPanel ──────────────────────────────────────────────────────

/**
 * Right-side panel that renders configuration controls for the selected step.
 * Edits are applied to the parent steps array immediately via onUpdate.
 */
function StepPropertiesPanel({ step, onUpdate, onDeselect }) {
  if (!step) {
    return (
      <div className="w-80 bg-slate-800 border-l border-slate-700 flex flex-col overflow-y-auto shrink-0">
        <div className="px-4 py-4 border-b border-slate-700">
          <span className="text-sm font-semibold text-slate-100">Panel de propiedades</span>
        </div>
        <div className="flex-1 flex flex-col items-center justify-center gap-3 text-center p-6">
          <MousePointer size={32} className="text-slate-600" />
          <p className="text-slate-500 text-sm">Selecciona un paso para configurarlo</p>
        </div>
      </div>
    );
  }

  const style   = STEP_STYLES[step.type];
  const options = OPTIONS_BY_TYPE[step.type] || [];
  const Icon    = style.icon;

  const handleConfigChange = (value) => {
    const option = options.find((o) => o.value === value);
    onUpdate({ config: value, label: option?.label || value, detail: '' });
  };

  const handleDetailChange = (value) => {
    onUpdate({ detail: value });
  };

  const needsDetail = step.type !== 'trigger' || step.config !== 'scheduled_time'
    ? step.config !== 'business_hours'
    : false;

  const detailPlaceholders = {
    // Triggers
    new_message:           '',
    conversation_assigned: '',
    scheduled_time:        'Ej: 09:00, lunes a viernes',
    // Conditions
    channel_equals:        'Ej: whatsapp, telegram, instagram',
    message_contains:      'Ej: precio, horario, soporte',
    business_hours:        '',
    // Actions
    assign_agent:          'UUID del agente — ver Ajustes → Equipo',
    send_auto_reply:       'Hola, gracias por contactarnos...',
    change_status:         'Ej: pendiente, en_espera, resuelto',
    notify_slack:          'URL del webhook de Slack',
  };

  const detailLabel = {
    channel_equals:   'Canales (separados por coma)',
    message_contains: 'Palabras clave (separadas por coma)',
    assign_agent:     'ID del agente',
    send_auto_reply:  'Mensaje automático',
    change_status:    'Nuevo estado',
    notify_slack:     'Webhook URL de Slack',
    scheduled_time:   'Frecuencia / hora',
  };

  const showDetailField = Boolean(step.config) && step.config !== 'business_hours';
  const isLongDetail    = step.config === 'send_auto_reply';

  return (
    <div className="w-80 bg-slate-800 border-l border-slate-700 flex flex-col overflow-hidden shrink-0">
      {/* Panel header */}
      <div className={`flex items-center gap-2.5 px-4 py-4 border-b border-slate-700 ${style.headerBg}`}>
        <Icon size={16} className={style.badgeColor} />
        <span className="text-sm font-semibold text-slate-100">
          {style.badgeLabel.charAt(0) + style.badgeLabel.slice(1).toLowerCase()}
        </span>
        <button
          type="button"
          onClick={onDeselect}
          className="ml-auto p-1 text-slate-500 hover:text-slate-200 transition"
          aria-label="Cerrar panel"
        >
          <X size={14} />
        </button>
      </div>

      {/* Config options */}
      <div className="flex flex-col gap-4 p-4 flex-1 overflow-y-auto">
        <div>
          <label className="block text-xs font-medium text-slate-400 uppercase tracking-wide mb-2">
            {step.type === 'trigger' ? 'Cuando...' : step.type === 'condition' ? 'Si...' : 'Entonces...'}
          </label>
          <div className="flex flex-col gap-1.5" role="group">
            {options.map(({ value, label, Icon: OptionIcon }) => {
              const isActive = step.config === value;
              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => handleConfigChange(value)}
                  className={`
                    flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm border transition-all w-full text-left
                    ${isActive
                      ? `${style.border} ${style.bg} ${style.badgeColor}`
                      : 'bg-slate-700/50 text-slate-300 border-slate-600 hover:border-slate-500 hover:text-slate-100'
                    }
                  `}
                >
                  {OptionIcon && <OptionIcon size={14} className={isActive ? style.badgeColor : 'text-slate-400'} />}
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Channel chip selector for condition channel_equals */}
        {step.type === 'condition' && step.config === 'channel_equals' && (
          <div>
            <label className="block text-xs font-medium text-slate-400 uppercase tracking-wide mb-2">
              Canal
            </label>
            <div className="flex flex-wrap gap-2">
              {CHANNEL_CHIPS.map(({ value, label }) => {
                const selected = (step.detail || '').split(',').map((v) => v.trim()).includes(value);
                return (
                  <button
                    key={value}
                    type="button"
                    onClick={() => {
                      const current = (step.detail || '').split(',').map((v) => v.trim()).filter(Boolean);
                      const updated = selected
                        ? current.filter((v) => v !== value)
                        : [...current, value];
                      handleDetailChange(updated.join(', '));
                    }}
                    className={`
                      px-3 py-1.5 rounded-lg text-xs border transition
                      ${selected
                        ? 'bg-amber-500/10 border-amber-500/50 text-amber-300'
                        : 'bg-slate-700 border-slate-600 text-slate-300 hover:border-slate-500'
                      }
                    `}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Generic detail field */}
        {showDetailField && step.config !== 'channel_equals' && (
          <div>
            <label className="block text-xs font-medium text-slate-400 uppercase tracking-wide mb-1.5">
              {detailLabel[step.config] || 'Detalle'}
            </label>
            {isLongDetail ? (
              <textarea
                rows={4}
                value={step.detail || ''}
                onChange={(e) => handleDetailChange(e.target.value.slice(0, MAX_AUTO_REPLY_LENGTH))}
                placeholder={detailPlaceholders[step.config] || ''}
                className="
                  w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2
                  text-slate-100 placeholder-slate-500
                  focus:outline-none focus:border-indigo-500
                  text-sm resize-none
                "
              />
            ) : (
              <input
                type="text"
                value={step.detail || ''}
                onChange={(e) => handleDetailChange(e.target.value)}
                placeholder={detailPlaceholders[step.config] || ''}
                className="
                  w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2
                  text-slate-100 placeholder-slate-500
                  focus:outline-none focus:border-indigo-500
                  text-sm
                "
              />
            )}
          </div>
        )}

        {needsDetail === false && step.config === 'business_hours' && (
          <p className="text-xs text-slate-400 bg-slate-700/50 border border-slate-600 rounded-lg px-3 py-2.5">
            Esta condición verifica automáticamente el horario comercial configurado en Ajustes.
          </p>
        )}
      </div>

      {/* Apply / close footer */}
      <div className="p-4 border-t border-slate-700 shrink-0">
        <button
          type="button"
          onClick={onDeselect}
          className="w-full bg-indigo-600 hover:bg-indigo-500 text-white py-2 rounded-lg font-medium text-sm transition"
        >
          Aplicar
        </button>
      </div>
    </div>
  );
}

// ─── WorkflowBuilder — Main component ────────────────────────────────────────

export default function WorkflowBuilder({ workflow, onClose, onSaved }) {
  const isEditing = Boolean(workflow);

  const [workflowName,    setWorkflowName]    = useState(workflow?.name       || '');
  const [isActive,        setIsActive]        = useState(workflow?.isActive   ?? true);
  const [steps,           setSteps]           = useState(
    () => isEditing ? buildStepsFromWorkflow(workflow) : buildInitialSteps()
  );
  const [selectedStepId,  setSelectedStepId]  = useState(null);
  const [fieldErrors,     setFieldErrors]     = useState({});
  const [nameError,       setNameError]       = useState(false);
  const [saving,          setSaving]          = useState(false);
  const [saveError,       setSaveError]       = useState(null);
  const [discardOpen,     setDiscardOpen]     = useState(false);

  const dialogRef = useRef(null);
  const nameInputRef = useRef(null);

  const selectedStep = steps.find((s) => s.id === selectedStepId) || null;

  const handleStepClick = useCallback((stepId) => {
    setSelectedStepId((prev) => (prev === stepId ? null : stepId));
  }, []);

  const handleDeselect = useCallback(() => {
    setSelectedStepId(null);
  }, []);

  // Updates a single step's fields in the steps array
  const handleStepUpdate = useCallback((updates) => {
    setSteps((prev) =>
      prev.map((s) => (s.id === selectedStepId ? { ...s, ...updates } : s))
    );
  }, [selectedStepId]);

  // Inserts a new step before the last action (to keep action at the bottom)
  const handleAddStep = useCallback((type) => {
    const newStep = buildStep(type);
    setSteps((prev) => {
      // Insert before the last action, or at the end if no action exists
      const lastActionIdx = [...prev].map((s) => s.type).lastIndexOf('action');
      if (lastActionIdx === -1) return [...prev, newStep];
      const copy = [...prev];
      copy.splice(lastActionIdx, 0, newStep);
      return copy;
    });
    // Immediately select the new step so the user can configure it
    setSelectedStepId(newStep.id);
  }, []);

  const handleRemoveStep = useCallback((stepId) => {
    setSteps((prev) => prev.filter((s) => s.id !== stepId));
    setSelectedStepId((prev) => (prev === stepId ? null : prev));
    setFieldErrors((prev) => { const copy = { ...prev }; delete copy[stepId]; return copy; });
  }, []);

  const handleRequestClose = useCallback(() => {
    const hasData = workflowName.trim() !== '' || steps.some((s) => s.detail);
    if (!isEditing && hasData) {
      setDiscardOpen(true);
    } else {
      onClose();
    }
  }, [isEditing, workflowName, steps, onClose]);

  useFocusTrap(dialogRef, { isOpen: true, onClose: handleRequestClose, initialFocusRef: nameInputRef });

  const handleSave = async () => {
    const trimmedName = workflowName.trim();
    const { hasTrigger, hasAction, allConfigured } = validateSteps(steps);

    const errors = {};
    if (!allConfigured) {
      steps.forEach((s) => { if (!isStepConfigured(s)) errors[s.id] = true; });
    }

    if (!trimmedName || !hasTrigger || !hasAction || !allConfigured) {
      setNameError(!trimmedName);
      setFieldErrors(errors);
      // Auto-select first unconfigured step
      const first = steps.find((s) => errors[s.id]);
      if (first) setSelectedStepId(first.id);
      return;
    }

    setSaving(true);
    setSaveError(null);
    setFieldErrors({});
    setNameError(false);

    const payload = serializeWorkflowPayload(trimmedName, steps, isActive);

    try {
      if (isEditing) {
        await updateWorkflow(workflow.id, payload);
      } else {
        await createWorkflow(payload);
      }
      onSaved();
    } catch (err) {
      const message = err?.response?.data?.message || 'No se pudo guardar el workflow.';
      setSaveError(message);
    } finally {
      setSaving(false);
    }
  };

  const canSave = workflowName.trim() !== '' && validateSteps(steps).valid;

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label="Editor de workflow"
      className="fixed inset-0 z-50 bg-slate-900 flex flex-col"
    >
      {/* ── Builder header ────────────────────────────────────────────────── */}
      <header className="h-14 flex items-center gap-4 px-6 bg-slate-900 border-b border-slate-700 shrink-0">
        <button
          type="button"
          onClick={handleRequestClose}
          className="flex items-center gap-1.5 text-slate-400 hover:text-slate-100 text-sm transition shrink-0"
        >
          <ChevronLeft size={16} />
          Volver
        </button>

        <div className="h-5 w-px bg-slate-700 shrink-0" aria-hidden="true" />

        {/* Workflow name input */}
        <input
          ref={nameInputRef}
          type="text"
          value={workflowName}
          onChange={(e) => { setWorkflowName(e.target.value.slice(0, MAX_WORKFLOW_NAME_LENGTH)); setNameError(false); }}
          placeholder="Nombre del workflow"
          aria-label="Nombre del workflow"
          className={`
            flex-1 bg-transparent border-none outline-none
            text-slate-100 font-medium text-base placeholder-slate-500
            focus:ring-0
            ${nameError ? 'ring-1 ring-red-500 rounded px-2 -mx-2' : ''}
          `}
        />

        {/* Active toggle badge */}
        <button
          type="button"
          onClick={() => setIsActive((prev) => !prev)}
          className={`
            shrink-0 flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border transition
            ${isActive
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
              : 'bg-slate-700 border-slate-600 text-slate-400'
            }
          `}
        >
          {isActive ? 'Activo' : 'Inactivo'}
        </button>

        {/* Save error inline banner */}
        {saveError && (
          <div className="text-red-400 text-xs bg-red-900/30 border border-red-700 rounded-lg px-3 py-1.5 flex items-center gap-1.5 shrink-0">
            <AlertCircle size={13} />
            {saveError}
          </div>
        )}

        {/* Save button */}
        <button
          type="button"
          onClick={handleSave}
          disabled={saving || !canSave}
          className="
            shrink-0 flex items-center gap-2
            bg-indigo-600 hover:bg-indigo-500
            disabled:opacity-50 disabled:cursor-not-allowed
            text-white px-4 py-2 rounded-lg font-medium text-sm transition
          "
        >
          {saving && <Loader size={14} className="animate-spin" />}
          {saving ? 'Guardando...' : isEditing ? 'Guardar cambios' : 'Guardar Workflow'}
        </button>

        <button
          type="button"
          onClick={handleRequestClose}
          className="shrink-0 p-1.5 rounded hover:bg-slate-700 text-slate-400 hover:text-slate-100 transition"
          aria-label="Cerrar editor"
        >
          <X size={18} />
        </button>
      </header>

      {/* ── Body: vertical canvas + right properties panel ─────────────────── */}
      <div className="flex-1 flex overflow-hidden">
        {/* Vertical step canvas */}
        <main className="flex-1 flex items-start justify-center p-8 overflow-auto">
          <div className="flex flex-col items-center gap-0 w-72">
            {steps.map((step, index) => (
              <React.Fragment key={step.id}>
                <StepNode
                  step={step}
                  isSelected={selectedStepId === step.id}
                  hasError={Boolean(fieldErrors[step.id])}
                  onClick={() => handleStepClick(step.id)}
                  onRemove={handleRemoveStep}
                  canRemove={step.type !== 'trigger'}
                />
                {/* After each step except the last, show connector + add button */}
                {index < steps.length - 1 && (
                  <AddStepButton
                    onAdd={handleAddStep}
                    disabled={saving}
                  />
                )}
              </React.Fragment>
            ))}
            {/* Final add-step button below the last step */}
            <ConnectorLine />
            <AddStepButton onAdd={handleAddStep} disabled={saving} />
          </div>
        </main>

        {/* Properties panel */}
        <StepPropertiesPanel
          step={selectedStep}
          onUpdate={handleStepUpdate}
          onDeselect={handleDeselect}
        />
      </div>

      {/* ── Discard confirmation modal ───────────────────────────────────── */}
      <ConfirmModal
        isOpen={discardOpen}
        title="Descartar cambios"
        message="Tienes cambios sin guardar. ¿Quieres salir y perderlos?"
        confirmLabel="Descartar"
        cancelLabel="Seguir editando"
        onConfirm={() => { setDiscardOpen(false); onClose(); }}
        onCancel={() => setDiscardOpen(false)}
      />
    </div>
  );
}
