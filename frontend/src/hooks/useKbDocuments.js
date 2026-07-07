/**
 * useKbDocuments.js — Loads and mutates the tenant's trainable KB documents (Phase 6B).
 *
 * Mirrors the loadItems()-returns-cleanup pattern already used by QuickRepliesPanel
 * and ConversationStatusesPanel in Settings.jsx, so the hook can be re-invoked
 * both from the mount effect and from a manual "Reintentar" click.
 */
import { useState, useCallback, useEffect } from 'react';
import { kbDocumentsService } from '../services/knowledgeBaseTrainingService';

const LOAD_ERROR_MESSAGE = 'No se pudieron cargar los documentos de entrenamiento.';

export function useKbDocuments() {
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadDocuments = useCallback(async () => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    try {
      const { documents: list } = await kbDocumentsService.listDocuments();
      if (!cancelled) setDocuments(list);
    } catch (_err) {
      if (!cancelled) setError(LOAD_ERROR_MESSAGE);
    } finally {
      if (!cancelled) setLoading(false);
    }
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    const cleanup = loadDocuments();
    return () => { cleanup?.then?.((fn) => fn?.()); };
  }, [loadDocuments]);

  // Adds a document. The POST response includes the real chunkCount — the GET
  // list endpoint does not return it, so this locally-created entry is the only
  // place chunkCount is reliably known for a document within this session.
  const addDocument = useCallback(async (payload) => {
    const document = await kbDocumentsService.addDocument(payload);
    setDocuments((prev) => [document, ...prev]);
    return document;
  }, []);

  // Removes a document. A 404 means it was already deleted (e.g. by another
  // tab/session) — that is treated as a benign outcome, not an error, so the
  // caller can show an "info" toast instead of blocking the user with a retry.
  const removeDocument = useCallback(async (id) => {
    let alreadyDeleted = false;
    try {
      await kbDocumentsService.deleteDocument(id);
    } catch (err) {
      if (err?.response?.status === 404) {
        alreadyDeleted = true;
      } else {
        throw err;
      }
    }
    setDocuments((prev) => prev.filter((d) => d.id !== id));
    return { alreadyDeleted };
  }, []);

  return { documents, loading, error, retry: loadDocuments, addDocument, removeDocument };
}

export default useKbDocuments;
