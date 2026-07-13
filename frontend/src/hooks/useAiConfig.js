/**
 * useAiConfig.js — Manages loading and saving the tenant AI configuration.
 *
 * Separates network I/O from the Settings component, keeping the component
 * focused on rendering and user interaction.
 */
import { useState, useEffect, useCallback } from 'react';
import { getAiConfig, updateAiConfig, getAiUsage } from '../services/aiService.js';

const DEFAULT_CONFIG = {
  isEnabled:                false,
  autoReplyEnabled:         false,
  systemPrompt:             '',
  escalationEnabled:        true,
  escalationKeywords:       [],
  monthlyTokenLimit:        100000,
  apiKeyConfigured:         false,
  // COMP-03 — brand persona + knowledge-source toggles
  aiPersona:                '',
  allowGeneralKnowledge:    true,
  useQuickRepliesAsSource:  false,
};

const DEFAULT_USAGE = {
  tokensUsed:  0,
  limit:       100000,
  percentage:  0,
  resetDate:   null,
};

export const useAiConfig = () => {
  const [config, setConfig]   = useState(DEFAULT_CONFIG);
  const [usage, setUsage]     = useState(DEFAULT_USAGE);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving]   = useState(false);
  const [error, setError]     = useState(null);
  const [saved, setSaved]     = useState(false);

  // Load config and usage in parallel on mount
  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const [configRes, usageRes] = await Promise.all([getAiConfig(), getAiUsage()]);
        if (cancelled) return;

        const incoming = configRes.data?.config || configRes.config || {};
        setConfig({ ...DEFAULT_CONFIG, ...incoming });
        setUsage(usageRes.data || usageRes || DEFAULT_USAGE);
      } catch (_err) {
        if (!cancelled) setError('No se pudo cargar la configuración de IA.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();
    return () => { cancelled = true; };
  }, []);

  const saveConfig = useCallback(async (updates) => {
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      const res = await updateAiConfig(updates);
      // sendSuccess spreads payload at top level: { success, config, timestamp }.
      const updated = res?.config || {};
      setConfig((prev) => ({ ...prev, ...updated }));
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (_err) {
      setError('No se pudo guardar la configuración.');
    } finally {
      setSaving(false);
    }
  }, []);

  return { config, usage, loading, saving, saved, error, saveConfig };
};
