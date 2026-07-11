/**
 * useKbAgents.js — Loads and mutates the tenant's preview AI agent personas (Phase 6B).
 *
 * loadAgents is exposed as `retry` so it can be re-invoked both from the
 * mount effect and from a manual "Reintentar" click. Guards every setState
 * with isMountedRef (see useIsMountedRef.js) instead of a `cancelled` flag
 * scoped inside the callback — the latter can never be flipped before the
 * async call already resolved and already called setState.
 */
import { useState, useCallback, useEffect } from 'react';
import { kbAgentsService } from '../services/knowledgeBaseTrainingService';
import { useIsMountedRef } from './useIsMountedRef';

const LOAD_ERROR_MESSAGE = 'No se pudieron cargar los agentes IA.';

export function useKbAgents() {
  const [agents, setAgents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const isMountedRef = useIsMountedRef();

  const loadAgents = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { agents: list } = await kbAgentsService.listAgents();
      if (isMountedRef.current) setAgents(list);
    } catch (_err) {
      if (isMountedRef.current) setError(LOAD_ERROR_MESSAGE);
    } finally {
      if (isMountedRef.current) setLoading(false);
    }
  }, [isMountedRef]);

  useEffect(() => {
    loadAgents();
  }, [loadAgents]);

  const addAgent = useCallback(async (payload) => {
    const agent = await kbAgentsService.createAgent(payload);
    setAgents((prev) => [agent, ...prev]);
    return agent;
  }, []);

  const editAgent = useCallback(async (id, payload) => {
    const agent = await kbAgentsService.updateAgent(id, payload);
    setAgents((prev) => prev.map((a) => (a.id === id ? agent : a)));
    return agent;
  }, []);

  // A 404 means the agent was already deleted elsewhere — treated as benign,
  // same convention as useKbDocuments.removeDocument.
  const removeAgent = useCallback(async (id) => {
    let alreadyDeleted = false;
    try {
      await kbAgentsService.deleteAgent(id);
    } catch (err) {
      if (err?.response?.status === 404) {
        alreadyDeleted = true;
      } else {
        throw err;
      }
    }
    setAgents((prev) => prev.filter((a) => a.id !== id));
    return { alreadyDeleted };
  }, []);

  return { agents, loading, error, retry: loadAgents, addAgent, editAgent, removeAgent };
}

export default useKbAgents;
