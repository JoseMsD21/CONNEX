/**
 * Workflows.jsx — View for managing automation workflows.
 *
 * Features:
 *   - List workflows as vertical cards with trigger/action details
 *   - Toggle on/off per workflow
 *   - Create / edit workflow in a modal
 *   - Delete with confirmation
 *   - Empty state with explanation and CTA
 */
import React, { useState, useEffect, useCallback } from 'react';
import { Plus, Zap, Edit2, Trash2, ArrowRight } from 'lucide-react';
import Spinner from '../ui/Spinner';
import {
  getWorkflows,
  deleteWorkflow,
  toggleWorkflow,
} from '../../services/workflowsService';
import EmptyStateWithCTA from './EmptyStateWithCTA';
import ConfirmModal from './ConfirmModal';
import WorkflowBuilder from './WorkflowBuilder';

// ─── Display helpers ──────────────────────────────────────────────────────────

const TRIGGER_LABELS = {
  keyword: 'Palabra clave',
  channel: 'Canal',
  all:     'Todos los mensajes',
};

const ACTION_LABELS = {
  auto_reply: 'Respuesta automática',
  assign:     'Asignar agente',
  tag:        'Etiquetar',
};

function TriggerBadge({ triggerType }) {
  const label = TRIGGER_LABELS[triggerType] || triggerType;
  return (
    <span className="text-xs bg-slate-700 text-slate-300 px-2 py-0.5 rounded">{label}</span>
  );
}

function ActionBadge({ actionType }) {
  const label = ACTION_LABELS[actionType] || actionType;
  return (
    <span className="text-xs bg-indigo-900 text-indigo-300 px-2 py-0.5 rounded">{label}</span>
  );
}

// ─── Workflow card ────────────────────────────────────────────────────────────

function WorkflowCard({ workflow, onEdit, onDelete, onToggle }) {
  const [toggling, setToggling] = useState(false);

  const handleToggle = async () => {
    setToggling(true);
    try {
      await onToggle(workflow.id);
    } finally {
      setToggling(false);
    }
  };

  const triggerText = workflow.triggerValue
    ? `"${workflow.triggerValue}"`
    : TRIGGER_LABELS[workflow.triggerType] || workflow.triggerType;

  return (
    <div className="bg-slate-800 rounded-lg p-4 border border-slate-700 flex items-center justify-between gap-4">
      <div className="flex-1 min-w-0 space-y-1.5">
        <p className="text-white font-medium text-sm truncate">{workflow.name}</p>
        <div className="flex items-center gap-2 flex-wrap">
          <TriggerBadge triggerType={workflow.triggerType} />
          <span className="text-xs text-slate-500">{triggerText}</span>
          <ArrowRight size={12} className="text-slate-600" />
          <ActionBadge actionType={workflow.actionType} />
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {/* Toggle */}
        <button
          onClick={handleToggle}
          disabled={toggling}
          className={`relative w-10 h-5 rounded-full transition-colors ${
            workflow.isActive ? 'bg-indigo-600' : 'bg-slate-600'
          } disabled:opacity-50`}
          aria-label={workflow.isActive ? 'Desactivar' : 'Activar'}
        >
          <span
            className={`absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform ${
              workflow.isActive ? 'translate-x-5' : 'translate-x-0.5'
            }`}
          />
        </button>

        <button
          onClick={() => onEdit(workflow)}
          className="p-1.5 rounded hover:bg-slate-700 text-slate-400 hover:text-white transition"
          aria-label="Editar"
        >
          <Edit2 size={14} />
        </button>
        <button
          onClick={() => onDelete(workflow)}
          className="p-1.5 rounded hover:bg-red-900/40 text-slate-400 hover:text-red-400 transition"
          aria-label="Eliminar"
        >
          <Trash2 size={14} />
        </button>
      </div>
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function Workflows() {
  const [workflows, setWorkflows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [modalWorkflow, setModalWorkflow] = useState(undefined); // undefined = closed, null = new
  const [deleteConfirm, setDeleteConfirm] = useState({ show: false, workflow: null });

  // Load workflows with cancellation guard to prevent setState on unmounted component
  const loadWorkflows = useCallback(async (signal) => {
    setLoading(true);
    setError(null);
    try {
      const res = await getWorkflows();
      // apiClient interceptor returns response.data (the raw HTTP body).
      // sendSuccess spreads payload at top level: { success, workflows, total, timestamp }.
      // Access workflows directly — there is no nested .data wrapper.
      const items = Array.isArray(res?.workflows) ? res.workflows : [];
      if (!signal?.cancelled) setWorkflows(items);
    } catch (_err) {
      if (!signal?.cancelled) setError('No se pudieron cargar los workflows.');
    } finally {
      if (!signal?.cancelled) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const signal = { cancelled: false };
    loadWorkflows(signal);
    return () => { signal.cancelled = true; };
  }, [loadWorkflows]);

  const handleDelete = (workflow) => {
    setDeleteConfirm({ show: true, workflow });
  };

  const handleDeleteConfirmed = async () => {
    const workflow = deleteConfirm.workflow;
    setDeleteConfirm({ show: false, workflow: null });
    try {
      await deleteWorkflow(workflow.id);
      setWorkflows((prev) => prev.filter((w) => w.id !== workflow.id));
    } catch (_err) {
      setError('No se pudo eliminar el workflow.');
    }
  };

  const handleDeleteCancelled = () => {
    setDeleteConfirm({ show: false, workflow: null });
  };

  const handleToggle = async (id) => {
    const previousWorkflows = workflows;
    // Apply optimistic update before the PATCH so the toggle feels instant
    setWorkflows((prev) =>
      prev.map((w) => (w.id === id ? { ...w, isActive: !w.isActive } : w))
    );
    try {
      const res = await toggleWorkflow(id);
      // Toggle endpoint returns { success, workflow: {...}, timestamp }
      // (sendSuccess spreads payload at top level — no .data wrapper).
      const updated = res?.workflow ?? null;
      if (updated) {
        // Replace with server-confirmed value to stay in sync
        setWorkflows((prev) => prev.map((w) => (w.id === id ? updated : w)));
      }
    } catch (_err) {
      // Rollback to previous state on failure
      setWorkflows(previousWorkflows);
      setError('No se pudo cambiar el estado del workflow.');
    }
  };

  const handleModalSaved = () => {
    setModalWorkflow(undefined);
    loadWorkflows({});
  };

  return (
    <div className="p-6 space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Zap size={22} className="text-indigo-400" />
          <h1 className="text-xl font-bold text-white">Automatizaciones</h1>
        </div>
        <button
          onClick={() => setModalWorkflow(null)}
          className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-sm font-semibold transition"
        >
          <Plus size={16} />
          Nuevo workflow
        </button>
      </div>

      {/* Error */}
      {error && (
        <p className="text-red-400 text-sm bg-red-900/20 border border-red-700/50 rounded-lg px-3 py-2">
          {error}
        </p>
      )}

      {/* Content */}
      {loading ? (
        <div className="flex items-center gap-2 text-slate-400 py-10 justify-center">
          <Spinner size="sm" variant="dots" />
          Cargando automatizaciones...
        </div>
      ) : workflows.length === 0 ? (
        <EmptyStateWithCTA
          icon={Zap}
          title="Sin automatizaciones"
          subtitle="Los workflows te permiten responder automáticamente cuando un mensaje contiene cierta palabra, llega por un canal específico o cualquier otro trigger. Crea tu primer workflow para empezar."
          ctaLabel="Crear primer workflow"
          onCTA={() => setModalWorkflow(null)}
        />
      ) : (
        <div className="space-y-3">
          {workflows.map((workflow) => (
            <WorkflowCard
              key={workflow.id}
              workflow={workflow}
              onEdit={(w) => setModalWorkflow(w)}
              onDelete={handleDelete}
              onToggle={handleToggle}
            />
          ))}
        </div>
      )}

      {/* Workflow builder — fullscreen overlay */}
      {modalWorkflow !== undefined && (
        <WorkflowBuilder
          workflow={modalWorkflow}
          onClose={() => setModalWorkflow(undefined)}
          onSaved={handleModalSaved}
        />
      )}

      {/* Delete confirmation modal */}
      <ConfirmModal
        isOpen={deleteConfirm.show}
        title="Eliminar workflow"
        message={
          <>
            ¿Estás seguro de eliminar{' '}
            <span className="text-white font-medium">"{deleteConfirm.workflow?.name}"</span>?
            Esta acción no se puede deshacer.
          </>
        }
        onConfirm={handleDeleteConfirmed}
        onCancel={handleDeleteCancelled}
      />
    </div>
  );
}
