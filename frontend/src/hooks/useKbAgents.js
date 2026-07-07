/**
 * useKbAgents.js — Loads and mutates the tenant's preview AI agent personas (Phase 6B).
 *
 * Mirrors the loadItems()-returns-cleanup pattern already used by QuickRepliesPanel
 * and ConversationStatusesPanel in Settings.jsx, so the hook can be re-invoked
 * both from the mount effect and from a manual "Reintentar" click.
 */
import { useState, useCallback, useEffect } from 'react';
import { kbAgentsService } from '../services/knowledgeBaseTrainingService';

const LOAD_ERROR_MESSAGE = 'No se pudieron cargar los agentes IA.';

export function useKbAgents() {
  const [agents, setAgents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadAgents = useCallback(async () => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    try {
      const { agents: list } = await kbAgentsService.listAgents();
      if (!cancelled) setAgents(list);
    } catch (_err) {
      if (!cancelled) setError(LOAD_ERROR_MESSAGE);
    } finally {
      if (!cancelled) setLoading(false);
    }
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    const cleanup = loadAgents();
    return () => { cleanup?.then?.((fn) => fn?.()); };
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
