// Custom hook that fetches all four analytics datasets in parallel.
// Returns a unified loading/error state so the page renders a single loading
// skeleton rather than four independent spinners.

import { useState, useEffect } from 'react';
import analyticsService from '../services/analyticsService';

const INITIAL_STATE = {
  volume: null,
  responseTime: null,
  agentPerf: null,
  messageMetrics: null,
};

export default function useAnalytics(range) {
  const [data, setData] = useState(INITIAL_STATE);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      setLoading(true);
      setError(null);

      try {
        // Fetch all four endpoints in parallel to minimise total wait time.
        const [volume, responseTime, agentPerf, messageMetrics] = await Promise.all([
          analyticsService.getVolume(range),
          analyticsService.getResponseTime(range),
          analyticsService.getAgentPerf(range),
          analyticsService.getMessageMetrics(range),
        ]);

        if (!cancelled) {
          setData({ volume, responseTime, agentPerf, messageMetrics });
        }
      } catch (err) {
        if (!cancelled) {
          setError(err?.message || 'Error al cargar analytics');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();
    return () => { cancelled = true; };
  }, [range]);

  return { data, loading, error };
}
