/**
 * KbWebsiteSourcesSection.jsx — "Fuentes de sitio web" table shown below the
 * documents table in KbDocumentsTab.jsx (COMP-02). Extracted into its own
 * file because KbDocumentsTab.jsx was already at its natural size limit for
 * a single-responsibility component.
 *
 * Receives all data/state from the parent tab, which owns the
 * useKbWebsiteSources() hook — same pattern as documents/agents.
 */
import React, { useState } from 'react';
import { Plus, Trash2, Loader, Globe } from 'lucide-react';
import { useToast } from '../../hooks/useToast';
import EmptyStateWithCTA from '../views/EmptyStateWithCTA';
import ConfirmModal from '../views/ConfirmModal';
import { KbLoadErrorBanner, TableSkeletonRows } from './kbTrainingHelpers';

const WEBSITE_SOURCE_TABLE_COLUMNS = 5;

const STATUS_LABELS = {
  pending: 'Pendiente',
  in_progress: 'En progreso',
  completed: 'Completado',
  failed: 'Fallido',
};

function WebsiteSourceStatusBadge({ status, lastError }) {
  if (status === 'in_progress') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium bg-indigo-500/10 text-indigo-400">
        <Loader size={12} className="animate-spin" aria-hidden="true" />
        {STATUS_LABELS.in_progress}
      </span>
    );
  }
  if (status === 'completed') {
    return (
      <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-500">
        {STATUS_LABELS.completed}
      </span>
    );
  }
  if (status === 'failed') {
    return (
      <span
        title={lastError || 'El rastreo falló.'}
        className="px-2 py-0.5 rounded-full text-xs font-medium bg-red-500/10 text-red-500"
      >
        {STATUS_LABELS.failed}
      </span>
    );
  }
  return (
    <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-slate-500/10 text-slate-400">
      {STATUS_LABELS.pending}
    </span>
  );
}

function WebsiteSourceRow({ source, onRequestDelete, isDeleting }) {
  const lastSyncedLabel = source.lastSyncedAt
    ? new Date(source.lastSyncedAt).toLocaleDateString('es-CO')
    : '—';
  return (
    <tr className="border-b border-slate-700/50 hover:bg-slate-700/30 transition">
      <td className="py-3 px-4 text-slate-100 text-sm font-medium max-w-xs truncate" title={source.sourceUrl}>
        {source.sourceUrl}
      </td>
      <td className="py-3 px-4">
        <WebsiteSourceStatusBadge status={source.status} lastError={source.lastError} />
      </td>
      <td className="py-3 px-4 text-slate-400 text-sm">
        {typeof source.pagesIndexed === 'number' ? source.pagesIndexed : '—'}
      </td>
      <td className="py-3 px-4 text-slate-400 text-sm">{lastSyncedLabel}</td>
      <td className="py-3 px-4 text-right">
        <button
          onClick={() => onRequestDelete(source)}
          disabled={isDeleting}
          aria-label={`Eliminar fuente de sitio web ${source.sourceUrl}`}
          className="p-1.5 text-slate-500 hover:text-red-400 hover:bg-red-900/20 rounded-lg transition disabled:opacity-50"
        >
          <Trash2 size={15} />
        </button>
      </td>
    </tr>
  );
}

function WebsiteSourcesTable({ sources, loading, onRequestDelete, deletingId }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-700">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-slate-700 bg-slate-800/60 text-left">
            <th className="px-4 py-3 text-slate-400 font-medium">URL</th>
            <th className="px-4 py-3 text-slate-400 font-medium">Estado</th>
            <th className="px-4 py-3 text-slate-400 font-medium">Páginas indexadas</th>
            <th className="px-4 py-3 text-slate-400 font-medium">Última sincronización</th>
            <th className="px-4 py-3 text-right text-slate-400 font-medium">Acciones</th>
          </tr>
        </thead>
        <tbody>
          {loading ? (
            <TableSkeletonRows columns={WEBSITE_SOURCE_TABLE_COLUMNS} />
          ) : (
            sources.map((source) => (
              <WebsiteSourceRow
                key={source.id}
                source={source}
                onRequestDelete={onRequestDelete}
                isDeleting={deletingId === source.id}
              />
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

export default function KbWebsiteSourcesSection({ sources, loading, error, retry, removeSource, onRequestAdd }) {
  const { toast } = useToast();
  const [deleteConfirm, setDeleteConfirm] = useState({ show: false, source: null });
  const [deletingId, setDeletingId] = useState(null);

  const handleDeleteConfirmed = async () => {
    const source = deleteConfirm.source;
    setDeleteConfirm({ show: false, source: null });
    setDeletingId(source.id);
    try {
      const { alreadyDeleted } = await removeSource(source.id);
      toast[alreadyDeleted ? 'info' : 'success'](
        alreadyDeleted ? 'Esta fuente ya fue eliminada.' : 'Fuente de sitio web eliminada correctamente.'
      );
    } catch (_err) {
      toast.error('No se pudo eliminar la fuente de sitio web.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-4 pt-2">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-slate-200">Fuentes de sitio web</h2>
          <p className="text-xs text-slate-500">
            {sources.length} fuente{sources.length !== 1 ? 's' : ''}
          </p>
        </div>
        <button
          onClick={onRequestAdd}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium transition"
        >
          <Plus size={16} />
          Agregar fuente de sitio web
        </button>
      </div>

      {error && <KbLoadErrorBanner message={error} onRetry={retry} />}

      {loading ? (
        <WebsiteSourcesTable sources={[]} loading onRequestDelete={() => {}} deletingId={null} />
      ) : sources.length === 0 ? (
        !error && (
          <EmptyStateWithCTA
            icon={Globe}
            title="Sin fuentes de sitio web"
            subtitle="Agrega la URL de tu sitio para que el crawler indexe sus páginas como contexto del Asistente IA."
            ctaLabel="Agregar fuente de sitio web"
            onCTA={onRequestAdd}
          />
        )
      ) : (
        <WebsiteSourcesTable
          sources={sources}
          loading={false}
          onRequestDelete={(source) => setDeleteConfirm({ show: true, source })}
          deletingId={deletingId}
        />
      )}

      <ConfirmModal
        isOpen={deleteConfirm.show}
        title="Eliminar fuente de sitio web"
        message={
          <>
            La fuente <span className="text-white font-medium">"{deleteConfirm.source?.sourceUrl}"</span>{' '}
            se eliminará permanentemente y no se puede deshacer.
          </>
        }
        onConfirm={handleDeleteConfirmed}
        onCancel={() => setDeleteConfirm({ show: false, source: null })}
      />
    </div>
  );
}
