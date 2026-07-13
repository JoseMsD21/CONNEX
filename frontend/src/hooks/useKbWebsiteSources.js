/**
 * useKbWebsiteSources.js — Loads and mutates the tenant's KB website crawler
 * sources (COMP-02). Mirrors useKbDocuments.js: loadSources is exposed as
 * `retry`, every setState is guarded with isMountedRef instead of a local
 * `cancelled` flag (see useIsMountedRef.js for why).
 *
 * Extra behavior vs useKbDocuments: a newly created source starts crawling
 * asynchronously on the backend (status 'pending' -> 'in_progress' ->
 * 'completed'/'failed'). While at least one source is still in one of the
 * two in-flight statuses, a 4s interval re-runs loadSources() so the table
 * reflects progress without a manual refresh. No interval is scheduled when
 * every source has already settled, to avoid polling forever on an idle tab.
 */
import { useState, useCallback, useEffect } from 'react';
import { kbWebsiteSourcesService } from '../services/knowledgeBaseTrainingService';
import { useIsMountedRef } from './useIsMountedRef';

const LOAD_ERROR_MESSAGE = 'No se pudieron cargar las fuentes de sitio web.';
const POLL_INTERVAL_MS = 4000;
const IN_FLIGHT_STATUSES = ['pending', 'in_progress'];

const hasInFlightSource = (sources) =>
  sources.some((source) => IN_FLIGHT_STATUSES.includes(source.status));

export function useKbWebsiteSources() {
  const [sources, setSources] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const isMountedRef = useIsMountedRef();

  const loadSources = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { sources: list } = await kbWebsiteSourcesService.listWebsiteSources();
      if (isMountedRef.current) setSources(list);
    } catch (_err) {
      if (isMountedRef.current) setError(LOAD_ERROR_MESSAGE);
    } finally {
      if (isMountedRef.current) setLoading(false);
    }
  }, [isMountedRef]);

  useEffect(() => {
    loadSources();
  }, [loadSources]);

  // Re-runs loadSources() every POLL_INTERVAL_MS while at least one source is
  // still crawling. Re-evaluates on every `sources` change so the interval is
  // torn down as soon as the last in-flight source settles.
  useEffect(() => {
    if (!hasInFlightSource(sources)) return undefined;
    const intervalId = setInterval(() => {
      if (isMountedRef.current) loadSources();
    }, POLL_INTERVAL_MS);
    return () => clearInterval(intervalId);
  }, [sources, loadSources, isMountedRef]);

  // Adds a source. The POST response already includes jobId/status — the
  // crawl itself runs asynchronously on the backend, picked up by the
  // polling effect above once this optimistic entry lands in state.
  const addSource = useCallback(async (payload) => {
    const source = await kbWebsiteSourcesService.createWebsiteSource(payload);
    setSources((prev) => [source, ...prev]);
    return source;
  }, []);

  // Removes a source. A 404 means it was already deleted (e.g. by another
  // tab/session) — treated as benign, not an error, mirroring removeDocument.
  const removeSource = useCallback(async (id) => {
    let alreadyDeleted = false;
    try {
      await kbWebsiteSourcesService.deleteWebsiteSource(id);
    } catch (err) {
      if (err?.response?.status === 404) {
        alreadyDeleted = true;
      } else {
        throw err;
      }
    }
    setSources((prev) => prev.filter((s) => s.id !== id));
    return { alreadyDeleted };
  }, []);

  return { sources, loading, error, retry: loadSources, addSource, removeSource };
}

export default useKbWebsiteSources;
