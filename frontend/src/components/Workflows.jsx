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
import { Plus, Zap, Edit2, Trash2, Loader, X, ArrowRight, AlertTriangle } from 'lucide-react';
import {
  getWorkflows,
  createWorkflow,
  updateWorkflow,
  deleteWorkflow,
  toggleWorkflow,
} from '../services/workflowsService';
import EmptyStateWithCTA from './EmptyStateWithCTA';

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
    <span className="text-xs bg-gray-700 text-gray-300 px-2 py-0.5 rounded">{label}</span>
  );
}

function ActionBadge({ actionType }) {
  const label = ACTION_LABELS[actionType] || actionType;
  return (
    <span className="text-xs bg-blue-900 text-blue-300 px-2 py-0.5 rounded">{label}</span>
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
    <div className="bg-gray-800 rounded-lg p-4 border border-gray-700 flex items-center justify-between gap-4">
      <div className="flex-1 min-w-0 space-y-1.5">
        <p className="text-white font-medium text-sm truncate">{workflow.name}</p>
        <div className="flex items-center gap-2 flex-wrap">
          <TriggerBadge triggerType={workflow.triggerType} />
          <span className="text-xs text-gray-500">{triggerText}</span>
          <ArrowRight size={12} className="text-gray-600" />
          <ActionBadge actionType={workflow.actionType} />
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {/* Toggle */}
        <button
          onClick={handleToggle}
          disabled={toggling}
          className={`relative w-10 h-5 rounded-full transition-colors ${
            workflow.isActive ? 'bg-blue-600' : 'bg-gray-600'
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
          className="p-1.5 rounded hover:bg-gray-700 text-gray-400 hover:text-white transition"
          aria-label="Editar"
        >
          <Edit2 size={14} />
        </button>
        <button
          onClick={() => onDelete(workflow)}
          className="p-1.5 rounded hover:bg-red-900/40 text-gray-400 hover:text-red-400 transition"
          aria-label="Eliminar"
        >
          <Trash2 size={14} />
        </button>
      </div>
    </div>
  );
}

// ─── Workflow modal (create / edit) ───────────────────────────────────────────

const EMPTY_FORM = {
  name:         '',
  triggerType:  'keyword',
  triggerValue: '',
  actionType:   'auto_reply',
  actionValue:  '',
  isActive:     true,
};

function WorkflowModal({ workflow, onClose, onSaved }) {
  const [form, setForm] = useState(
    workflow
      ? {
          name:         workflow.name,
          triggerType:  workflow.triggerType,
          triggerValue: workflow.triggerValue || '',
          actionType:   workflow.actionType,
          actionValue:  workflow.actionValue || '',
          isActive:     workflow.isActive,
        }
      : EMPTY_FORM
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const isEditing = Boolean(workflow);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setForm((prev) => ({ ...prev, [name]: type === 'checkbox' ? checked : value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) { setError('El nombre es obligatorio.'); return; }

    setSaving(true);
    setError(null);
    try {
      if (isEditing) {
        await updateWorkflow(workflow.id, form);
      } else {
        await createWorkflow(form);
      }
      onSaved();
    } catch (err) {
      const msg = err.response?.data?.message || 'No se pudo guardar el workflow.';
      setError(msg);
    } finally {
      setSaving(false);
    }
  };

  const triggerNeedsValue = form.triggerType !== 'all';
  const triggerPlaceholder = form.triggerType === 'keyword'
    ? 'Ej: precio, horario, soporte'
    : 'Ej: whatsapp, telegram';

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
      <div className="bg-gray-800 border border-gray-700 rounded-xl w-full max-w-lg shadow-xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-700">
          <h2 className="text-white font-semibold text-base">
            {isEditing ? 'Editar workflow' : 'Nuevo workflow'}
          </h2>
          <button onClick={onClose} className="text-gray-400 hover:text-white transition">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <p className="text-red-400 text-sm bg-red-900/30 border border-red-700 rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-300 mb-1.5">
              Nombre <span className="text-red-400">*</span>
            </label>
            <input
              type="text"
              name="name"
              value={form.name}
              onChange={handleChange}
              placeholder="Ej: Responder preguntas sobre precios"
              className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-1.5">Trigger</label>
              <select
                name="triggerType"
                value={form.triggerType}
                onChange={handleChange}
                className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-blue-500 text-sm"
              >
                <option value="keyword">Palabra clave</option>
                <option value="channel">Canal</option>
                <option value="all">Todos los mensajes</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-300 mb-1.5">Acción</label>
              <select
                name="actionType"
                value={form.actionType}
                onChange={handleChange}
                className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-blue-500 text-sm"
              >
                <option value="auto_reply">Respuesta automática</option>
                <option value="assign">Asignar agente</option>
                <option value="tag">Etiquetar</option>
              </select>
            </div>
          </div>

          {triggerNeedsValue && (
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-1.5">Valor del trigger</label>
              <input
                type="text"
                name="triggerValue"
                value={form.triggerValue}
                onChange={handleChange}
                placeholder={triggerPlaceholder}
                className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 text-sm"
              />
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-300 mb-1.5">Valor de la acción</label>
            <textarea
              name="actionValue"
              value={form.actionValue}
              onChange={handleChange}
              rows={3}
              placeholder={
                form.actionType === 'auto_reply'
                  ? 'Mensaje que se enviará automáticamente...'
                  : form.actionType === 'assign'
                  ? 'ID del agente al que asignar'
                  : 'Nombre de la etiqueta'
              }
              className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 text-sm resize-none"
            />
          </div>

          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              name="isActive"
              checked={form.isActive}
              onChange={handleChange}
              className="w-4 h-4 rounded accent-blue-500"
            />
            <span className="text-sm text-gray-300">Activo desde el inicio</span>
          </label>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm text-gray-300 hover:text-white hover:bg-gray-700 rounded-lg transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex items-center gap-2 px-5 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-800 disabled:cursor-not-allowed text-white rounded-lg text-sm font-semibold transition"
            >
              {saving && <Loader size={14} className="animate-spin" />}
              {saving ? 'Guardando...' : isEditing ? 'Guardar cambios' : 'Crear workflow'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ─── Delete-confirmation modal ─────────────────────────────────────────────────

function DeleteConfirmModal({ workflowName, onConfirm, onCancel }) {
  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
      <div className="bg-gray-800 border border-gray-700 rounded-xl w-full max-w-sm shadow-xl p-6 space-y-4">
        <div className="flex items-center gap-2 text-red-400">
          <AlertTriangle size={18} />
          <h2 className="text-white font-semibold text-base">Eliminar workflow</h2>
        </div>
        <p className="text-gray-300 text-sm">
          ¿Estás seguro de eliminar <span className="text-white font-medium">"{workflowName}"</span>?
          Esta acción no se puede deshacer.
        </p>
        <div className="flex gap-3 pt-1">
          <button
            onClick={onCancel}
            className="flex-1 py-2 bg-gray-700 hover:bg-gray-600 text-gray-300 rounded-lg text-sm font-semibold transition"
          >
            Cancelar
          </button>
          <button
            onClick={onConfirm}
            className="flex-1 py-2 bg-red-700 hover:bg-red-600 text-white rounded-lg text-sm font-semibold transition"
          >
            Eliminar
          </button>
        </div>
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
          <Zap size={22} className="text-blue-400" />
          <h1 className="text-xl font-bold text-white">Automatizaciones</h1>
        </div>
        <button
          onClick={() => setModalWorkflow(null)}
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-semibold transition"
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
        <div className="flex items-center gap-2 text-gray-400 py-10 justify-center">
          <Loader size={18} className="animate-spin" />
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

      {/* Workflow modal */}
      {modalWorkflow !== undefined && (
        <WorkflowModal
          workflow={modalWorkflow}
          onClose={() => setModalWorkflow(undefined)}
          onSaved={handleModalSaved}
        />
      )}

      {/* Delete confirmation modal */}
      {deleteConfirm.show && (
        <DeleteConfirmModal
          workflowName={deleteConfirm.workflow?.name}
          onConfirm={handleDeleteConfirmed}
          onCancel={handleDeleteCancelled}
        />
      )}
    </div>
  );
}
