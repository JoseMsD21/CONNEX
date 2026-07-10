/**
 * KbAgentsTab.jsx — "Agentes IA" tab of the trainable KB page (Phase 6B, preview only).
 * Rows are clickable to edit — unlike the documents tab, which has no
 * edit/detail flow. The preview banner is always the first element rendered,
 * regardless of loading/error/empty state.
 *
 * Receives all data/state from the parent (KnowledgeBaseTraining.jsx), which
 * owns the useKbAgents() hook — this keeps the fetch alive across tab
 * switches instead of refetching every time the user comes back to this tab.
 */
import React, { useState } from 'react';
import { Plus, Pencil, Trash2, Bot } from 'lucide-react';
import { useToast } from '../../hooks/useToast';
import EmptyStateWithCTA from '../views/EmptyStateWithCTA';
import ConfirmModal from '../views/ConfirmModal';
import AgentFormModal from './AgentFormModal';
import { AgentsPreviewBanner, KbLoadErrorBanner, TableSkeletonRows } from './kbTrainingHelpers';

const AGENT_TABLE_COLUMNS = 4;

// Deliberately amber, never emerald/green — these agents don't run yet, so a
// "success" color would misrepresent their actual effect on conversations.
function AgentStatusBadge({ isActive }) {
  return isActive ? (
    <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-amber-500/10 text-amber-400">
      Activo (aplicará cuando se conecte)
    </span>
  ) : (
    <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-slate-500/10 text-slate-400">
      Inactivo
    </span>
  );
}

function AgentRow({ agent, onSelect, onRequestDelete, isDeleting }) {
  return (
    <tr
      className="border-b border-slate-700/50 hover:bg-slate-700/30 transition cursor-pointer"
      onClick={() => onSelect(agent)}
    >
      <td className="py-3 px-4 text-slate-100 text-sm font-medium">{agent.name}</td>
      <td className="py-3 px-4"><AgentStatusBadge isActive={agent.isActive} /></td>
      <td className="py-3 px-4 text-slate-400 text-sm">
        {new Date(agent.createdAt).toLocaleDateString('es-CO')}
      </td>
      <td className="py-3 px-4 text-right">
        <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <button
            onClick={() => onSelect(agent)}
            aria-label={`Editar agente ${agent.name}`}
            className="p-1.5 text-slate-500 hover:text-indigo-400 hover:bg-indigo-900/20 rounded-lg transition"
          >
            <Pencil size={15} />
          </button>
          <button
            onClick={() => onRequestDelete(agent)}
            disabled={isDeleting}
            aria-label={`Eliminar agente ${agent.name}`}
            className="p-1.5 text-slate-500 hover:text-red-400 hover:bg-red-900/20 rounded-lg transition disabled:opacity-50"
          >
            <Trash2 size={15} />
          </button>
        </div>
      </td>
    </tr>
  );
}

function AgentsTable({ agents, loading, onSelect, onRequestDelete, deletingId }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-700">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-slate-700 bg-slate-800/60 text-left">
            <th className="px-4 py-3 text-slate-400 font-medium">Nombre</th>
            <th className="px-4 py-3 text-slate-400 font-medium">Estado</th>
            <th className="px-4 py-3 text-slate-400 font-medium">Fecha</th>
            <th className="px-4 py-3 text-right text-slate-400 font-medium">Acciones</th>
          </tr>
        </thead>
        <tbody>
          {loading ? (
            <TableSkeletonRows columns={AGENT_TABLE_COLUMNS} />
          ) : (
            agents.map((agent) => (
              <AgentRow
                key={agent.id}
                agent={agent}
                onSelect={onSelect}
                onRequestDelete={onRequestDelete}
                isDeleting={deletingId === agent.id}
              />
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

export default function KbAgentsTab({ agents, loading, error, retry, addAgent, editAgent, removeAgent }) {
  const { toast } = useToast();
  const [formModal, setFormModal] = useState({ show: false, agent: null });
  const [deleteConfirm, setDeleteConfirm] = useState({ show: false, agent: null });
  const [deletingId, setDeletingId] = useState(null);

  const handleSubmit = (payload) =>
    formModal.agent ? editAgent(formModal.agent.id, payload) : addAgent(payload);

  const handleSaved = () => {
    toast.success(formModal.agent ? 'Agente actualizado.' : 'Agente creado — vista previa guardada.');
    setFormModal({ show: false, agent: null });
  };

  const handleDeleteConfirmed = async () => {
    const agent = deleteConfirm.agent;
    setDeleteConfirm({ show: false, agent: null });
    setDeletingId(agent.id);
    try {
      const { alreadyDeleted } = await removeAgent(agent.id);
      toast[alreadyDeleted ? 'info' : 'success'](
        alreadyDeleted ? 'Este agente ya fue eliminado.' : 'Agente eliminado correctamente.'
      );
    } catch (_err) {
      toast.error('No se pudo eliminar el agente.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Always visible — never collapsible/dismissible, first element of the tab */}
      <AgentsPreviewBanner />

      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-400">
          {agents.length} agente{agents.length !== 1 ? 's' : ''}
        </p>
        <button
          onClick={() => setFormModal({ show: true, agent: null })}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium transition"
        >
          <Plus size={16} />
          Crear agente IA
        </button>
      </div>

      {error && <KbLoadErrorBanner message={error} onRetry={retry} />}

      {loading ? (
        <AgentsTable agents={[]} loading onSelect={() => {}} onRequestDelete={() => {}} deletingId={null} />
      ) : agents.length === 0 ? (
        !error && (
          <EmptyStateWithCTA
            icon={Bot}
            title="Sin agentes IA todavía"
            subtitle="Vista previa: crea agentes con nombre e instrucciones propias. Quedan guardados para cuando se conecte el motor de ejecución."
            ctaLabel="Crear agente IA"
            onCTA={() => setFormModal({ show: true, agent: null })}
          />
        )
      ) : (
        <AgentsTable
          agents={agents}
          loading={false}
          onSelect={(agent) => setFormModal({ show: true, agent })}
          onRequestDelete={(agent) => setDeleteConfirm({ show: true, agent })}
          deletingId={deletingId}
        />
      )}

      {formModal.show && (
        <AgentFormModal
          agent={formModal.agent}
          onSubmit={handleSubmit}
          onSaved={handleSaved}
          onClose={() => setFormModal({ show: false, agent: null })}
        />
      )}

      <ConfirmModal
        isOpen={deleteConfirm.show}
        title="Eliminar agente IA"
        message={
          <>
            El agente <span className="text-white font-medium">"{deleteConfirm.agent?.name}"</span>{' '}
            se eliminará permanentemente y no se puede deshacer.
          </>
        }
        onConfirm={handleDeleteConfirmed}
        onCancel={() => setDeleteConfirm({ show: false, agent: null })}
      />
    </div>
  );
}
