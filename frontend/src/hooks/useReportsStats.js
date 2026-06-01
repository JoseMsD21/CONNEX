import { useState, useEffect } from 'react';
import reportsService from '../services/reportsService';

export default function useReportsStats(range) {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const data = await reportsService.getStats(range);
        if (!cancelled) setStats(data);
      } catch (err) {
        if (!cancelled) setError(err?.message || 'Error al cargar estadísticas');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();
    return () => { cancelled = true; };
  }, [range]);

  return { stats, loading, error };
}
