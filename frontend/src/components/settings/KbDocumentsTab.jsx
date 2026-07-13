/**
 * KbDocumentsTab.jsx — "Documentos de Entrenamiento" tab of the trainable KB
 * page (Phase 6B, extended by COMP-02's website crawler sources). Table-only
 * view: add (modal) and delete (ConfirmModal) — there is no edit flow and no
 * detail screen for documents or website sources.
 *
 * Receives all data/state from the parent (KnowledgeBaseTraining.jsx), which
 * owns both useKbDocuments() and useKbWebsiteSources() — this keeps both
 * fetches alive across tab switches instead of refetching every time the
 * user comes back to this tab.
 *
 * A single AddDocumentModal instance is shared by both sections — its
 * initialSourceType prop is set by whichever "Agregar" button opened it, so
 * the website-sources section's own CTA opens straight into "website" mode.
 */
import React, { useState } from 'react';
import { Plus, Trash2, FileText } from 'lucide-react';
import { useToast } from '../../hooks/useToast';
import EmptyStateWithCTA from '../views/EmptyStateWithCTA';
import ConfirmModal from '../views/ConfirmModal';
import AddDocumentModal from './AddDocumentModal';
import KbWebsiteSourcesSection from './KbWebsiteSourcesSection';
import { KbLoadErrorBanner, TableSkeletonRows } from './kbTrainingHelpers';

const DOCUMENT_TABLE_COLUMNS = 5;

function SourceTypeBadge({ sourceType }) {
  const isUrl = sourceType === 'url';
  const classes = isUrl ? 'bg-indigo-500/10 text-indigo-400' : 'bg-slate-500/10 text-slate-400';
  return <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${classes}`}>{isUrl ? 'URL' : 'Texto'}</span>;
}

// The GET /api/kb/documents list endpoint does not return chunkCount (only the
// POST response does) — a document loaded from the list shows "—" until this
// session recreates it, rather than a misleading 0.
function ChunkCountBadge({ chunkCount }) {
  const hasCount = typeof chunkCount === 'number';
  return (
    <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-violet-500/10 text-violet-400">
      {hasCount ? chunkCount : '—'}
    </span>
  );
}

function DocumentRow({ document, onRequestDelete, isDeleting }) {
  return (
    <tr className="border-b border-slate-700/50 hover:bg-slate-700/30 transition">
      <td className="py-3 px-4 text-slate-100 text-sm font-medium">{document.title}</td>
      <td className="py-3 px-4"><SourceTypeBadge sourceType={document.sourceType} /></td>
      <td className="py-3 px-4 text-slate-400 text-sm">
        {new Date(document.createdAt).toLocaleDateString('es-CO')}
      </td>
      <td className="py-3 px-4"><ChunkCountBadge chunkCount={document.chunkCount} /></td>
      <td className="py-3 px-4 text-right">
        <button
          onClick={() => onRequestDelete(document)}
          disabled={isDeleting}
          aria-label={`Eliminar documento ${document.title}`}
          className="p-1.5 text-slate-500 hover:text-red-400 hover:bg-red-900/20 rounded-lg transition disabled:opacity-50"
        >
          <Trash2 size={15} />
        </button>
      </td>
    </tr>
  );
}

function DocumentsTable({ documents, loading, onRequestDelete, deletingId }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-700">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-slate-700 bg-slate-800/60 text-left">
            <th className="px-4 py-3 text-slate-400 font-medium">Título</th>
            <th className="px-4 py-3 text-slate-400 font-medium">Tipo</th>
            <th className="px-4 py-3 text-slate-400 font-medium">Fecha</th>
            <th className="px-4 py-3 text-slate-400 font-medium">Chunks</th>
            <th className="px-4 py-3 text-right text-slate-400 font-medium">Acciones</th>
          </tr>
        </thead>
        <tbody>
          {loading ? (
            <TableSkeletonRows columns={DOCUMENT_TABLE_COLUMNS} />
          ) : (
            documents.map((document) => (
              <DocumentRow
                key={document.id}
                document={document}
                onRequestDelete={onRequestDelete}
                isDeleting={deletingId === document.id}
              />
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

export default function KbDocumentsTab({
  documents, loading, error, retry, addDocument, removeDocument,
  websiteSources, websiteSourcesLoading, websiteSourcesError, retryWebsiteSources,
  addWebsiteSource, removeWebsiteSource,
}) {
  const { toast } = useToast();
  const [showAddModal, setShowAddModal] = useState(false);
  const [addModalInitialType, setAddModalInitialType] = useState('text');
  const [deleteConfirm, setDeleteConfirm] = useState({ show: false, document: null });
  const [deletingId, setDeletingId] = useState(null);

  const openAddModal = (initialType) => {
    setAddModalInitialType(initialType);
    setShowAddModal(true);
  };

  const handleDocumentCreated = () => {
    setShowAddModal(false);
    toast.success('Documento agregado — ya disponible para el Asistente IA.');
  };

  const handleWebsiteSourceCreated = () => {
    setShowAddModal(false);
    toast.success('Fuente de sitio web agregada — el rastreo comenzará en breve.');
  };

  const handleDeleteConfirmed = async () => {
    const document = deleteConfirm.document;
    setDeleteConfirm({ show: false, document: null });
    setDeletingId(document.id);
    try {
      const { alreadyDeleted } = await removeDocument(document.id);
      toast[alreadyDeleted ? 'info' : 'success'](
        alreadyDeleted ? 'Este documento ya fue eliminado.' : 'Documento eliminado correctamente.'
      );
    } catch (_err) {
      toast.error('No se pudo eliminar el documento.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-400">
          {documents.length} documento{documents.length !== 1 ? 's' : ''}
        </p>
        <button
          onClick={() => openAddModal('text')}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium transition"
        >
          <Plus size={16} />
          Agregar documento
        </button>
      </div>

      {error && <KbLoadErrorBanner message={error} onRetry={retry} />}

      {loading ? (
        <DocumentsTable documents={[]} loading onRequestDelete={() => {}} deletingId={null} />
      ) : documents.length === 0 ? (
        !error && (
          <EmptyStateWithCTA
            icon={FileText}
            title="Sin documentos de entrenamiento"
            subtitle="Agrega políticas, preguntas frecuentes o cualquier texto que quieras que el Asistente IA use como contexto."
            ctaLabel="Agregar documento"
            onCTA={() => openAddModal('text')}
          />
        )
      ) : (
        <DocumentsTable
          documents={documents}
          loading={false}
          onRequestDelete={(document) => setDeleteConfirm({ show: true, document })}
          deletingId={deletingId}
        />
      )}

      <KbWebsiteSourcesSection
        sources={websiteSources}
        loading={websiteSourcesLoading}
        error={websiteSourcesError}
        retry={retryWebsiteSources}
        removeSource={removeWebsiteSource}
        onRequestAdd={() => openAddModal('website')}
      />

      {showAddModal && (
        <AddDocumentModal
          initialSourceType={addModalInitialType}
          onSubmitDocument={addDocument}
          onSubmitWebsiteSource={addWebsiteSource}
          onDocumentCreated={handleDocumentCreated}
          onWebsiteSourceCreated={handleWebsiteSourceCreated}
          onClose={() => setShowAddModal(false)}
        />
      )}

      <ConfirmModal
        isOpen={deleteConfirm.show}
        title="Eliminar documento"
        message={
          <>
            El documento <span className="text-white font-medium">"{deleteConfirm.document?.title}"</span>{' '}
            se eliminará permanentemente y no se puede deshacer.
          </>
        }
        onConfirm={handleDeleteConfirmed}
        onCancel={() => setDeleteConfirm({ show: false, document: null })}
      />
    </div>
  );
}
