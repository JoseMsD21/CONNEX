import React, { useState, useEffect, useCallback } from 'react';
import { RefreshCw, Trash2, Phone } from 'lucide-react';
import campaignAntiSpamService from '../../services/campaignAntiSpamService';
import Spinner from '../ui/Spinner';

// Formats an ISO date string to a short, readable locale format.
const formatDate = (isoString) => {
  if (!isoString) return '—';
  return new Date(isoString).toLocaleDateString('es-CO', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

// Row action button — deletes a phone from the opt-out list.
function DeleteButton({ phone, onDeleted, onError }) {
  const [deleting, setDeleting] = useState(false);

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await campaignAntiSpamService.deleteOptOut(phone);
      onDeleted(phone);
    } catch (err) {
      onError(err.message || 'Error al eliminar el número');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <button
      onClick={handleDelete}
      disabled={deleting}
      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-red-900/40 text-red-400 border border-red-700/40 hover:bg-red-800/60 hover:text-red-300 transition disabled:opacity-50 disabled:cursor-not-allowed"
      aria-label={`Eliminar ${phone} de la lista de exclusión`}
    >
      <Trash2 size={12} aria-hidden="true" />
      {deleting ? 'Eliminando...' : 'Eliminar'}
    </button>
  );
}

// Standalone table that lists all opt-outs and allows removing entries.
export default function OptOutsTable() {
  const [optOuts, setOptOuts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [deleteError, setDeleteError] = useState(null);

  const loadOptOuts = useCallback(async () => {
    setLoading(true);
    setError(null);
    let cancelled = false;
    try {
      const data = await campaignAntiSpamService.getOptOuts();
      if (!cancelled) setOptOuts(data);
    } catch (err) {
      if (!cancelled) setError(err.message || 'No se pudo cargar la lista de exclusión');
    } finally {
      if (!cancelled) setLoading(false);
    }
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    loadOptOuts();
  }, [loadOptOuts]);

  const handleDeleted = (phone) => {
    setOptOuts((prev) => prev.filter((entry) => entry.phone !== phone));
    setDeleteError(null);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-10 text-slate-400 text-sm">
        <Spinner size="sm" variant="dots" />
        Cargando lista de exclusión...
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-4 rounded-lg bg-red-950/40 border border-red-700/40 text-red-400 text-sm">
        {error}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-400">
          {optOuts.length === 0
            ? 'No hay números en lista de exclusión'
            : `${optOuts.length} número${optOuts.length !== 1 ? 's' : ''} excluido${optOuts.length !== 1 ? 's' : ''}`}
        </p>
        <button
          onClick={loadOptOuts}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-slate-700 text-slate-300 hover:bg-slate-600 transition"
          aria-label="Actualizar lista"
        >
          <RefreshCw size={12} aria-hidden="true" />
          Actualizar
        </button>
      </div>

      {deleteError && (
        <p className="text-xs text-red-400 bg-red-950/40 border border-red-700/40 rounded-md px-3 py-2">
          {deleteError}
        </p>
      )}

      {optOuts.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-10 text-slate-500">
          <Phone size={32} aria-hidden="true" />
          <p className="text-sm">No hay números en lista de exclusión</p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-700">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-700 bg-slate-800/60">
                <th className="text-left px-4 py-3 text-slate-400 font-medium">Teléfono</th>
                <th className="text-left px-4 py-3 text-slate-400 font-medium">Razón</th>
                <th className="text-left px-4 py-3 text-slate-400 font-medium">Fecha</th>
                <th className="text-right px-4 py-3 text-slate-400 font-medium">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-700/50">
              {optOuts.map((entry) => (
                <tr key={entry.id} className="hover:bg-slate-800/40 transition">
                  <td className="px-4 py-3 text-slate-200 font-mono text-xs">{entry.phone}</td>
                  <td className="px-4 py-3 text-slate-400">{entry.reason || '—'}</td>
                  <td className="px-4 py-3 text-slate-400">{formatDate(entry.optedOutAt)}</td>
                  <td className="px-4 py-3 text-right">
                    <DeleteButton
                      phone={entry.phone}
                      onDeleted={handleDeleted}
                      onError={setDeleteError}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
