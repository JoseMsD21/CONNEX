import React, { useState, useEffect } from 'react';
import { Save, ShieldAlert } from 'lucide-react';
import campaignAntiSpamService from '../../services/campaignAntiSpamService';
import Spinner from '../ui/Spinner';

const MIN_HOURLY_RATE = 1;
const MAX_HOURLY_RATE = 5000;
const DEFAULT_HOURLY_RATE = 1000;

// Validates that the rate value is within the allowed range.
const isValidRate = (value) => {
  const num = Number(value);
  return Number.isInteger(num) && num >= MIN_HOURLY_RATE && num <= MAX_HOURLY_RATE;
};

// Panel that shows and edits the tenant hourly rate limit for campaigns.
export default function AntiSpamConfigPanel() {
  const [hourlyRateLimit, setHourlyRateLimit] = useState(DEFAULT_HOURLY_RATE);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [saveError, setSaveError] = useState(null);
  const [saved, setSaved] = useState(false);
  const [validationError, setValidationError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const config = await campaignAntiSpamService.getAntiSpamConfig();
        if (!cancelled) setHourlyRateLimit(config.hourlyRateLimit ?? DEFAULT_HOURLY_RATE);
      } catch (err) {
        if (!cancelled) setLoadError(err.message || 'No se pudo cargar la configuración');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, []);

  const handleRateChange = (e) => {
    const value = e.target.value;
    setHourlyRateLimit(value);
    setSaved(false);
    if (!isValidRate(value)) {
      setValidationError(`Debe ser un número entero entre ${MIN_HOURLY_RATE} y ${MAX_HOURLY_RATE}`);
    } else {
      setValidationError(null);
    }
  };

  const handleSave = async () => {
    if (!isValidRate(hourlyRateLimit)) return;
    setSaving(true);
    setSaveError(null);
    setSaved(false);
    try {
      await campaignAntiSpamService.saveAntiSpamConfig({ hourlyRateLimit: Number(hourlyRateLimit) });
      setSaved(true);
    } catch (err) {
      setSaveError(err.message || 'No se pudo guardar la configuración');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-slate-400 text-sm py-4">
        <Spinner size="sm" variant="dots" />
        Cargando configuración...
      </div>
    );
  }

  if (loadError) {
    return (
      <p className="text-sm text-red-400 bg-red-950/40 border border-red-700/40 rounded-md px-3 py-2">
        {loadError}
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3 p-4 bg-amber-950/30 border border-amber-700/40 rounded-lg">
        <ShieldAlert size={18} className="shrink-0 text-amber-400 mt-0.5" aria-hidden="true" />
        <p className="text-sm text-amber-300 leading-snug">
          Meta puede suspender tu numero si superas el 2% de tasa de bloqueo en una campaña.
          Configura un limite conservador para mantener la reputacion del numero.
        </p>
      </div>

      <div className="space-y-2">
        <label
          htmlFor="hourly-rate-limit"
          className="block text-sm font-medium text-slate-300"
        >
          Limite de mensajes por hora
        </label>
        <div className="flex items-center gap-3">
          <input
            id="hourly-rate-limit"
            type="number"
            min={MIN_HOURLY_RATE}
            max={MAX_HOURLY_RATE}
            value={hourlyRateLimit}
            onChange={handleRateChange}
            className="w-40 px-3 py-2 rounded-lg bg-slate-800 border border-slate-600 text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
            aria-describedby="hourly-rate-hint"
          />
          <button
            onClick={handleSave}
            disabled={saving || !!validationError}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium transition disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Save size={14} aria-hidden="true" />
            {saving ? 'Guardando...' : 'Guardar'}
          </button>
        </div>

        {validationError && (
          <p className="text-xs text-red-400">{validationError}</p>
        )}
        {saveError && (
          <p className="text-xs text-red-400">{saveError}</p>
        )}
        {saved && !saveError && (
          <p className="text-xs text-emerald-400">Configuracion guardada correctamente</p>
        )}

        <p id="hourly-rate-hint" className="text-xs text-slate-500">
          Rango permitido: {MIN_HOURLY_RATE}–{MAX_HOURLY_RATE} mensajes/hora. Valor por defecto: {DEFAULT_HOURLY_RATE}.
        </p>
      </div>
    </div>
  );
}
