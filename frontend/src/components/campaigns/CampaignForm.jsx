import React, { useState, useEffect, useRef } from 'react';
import { X, Send, Save } from 'lucide-react';
import campaignService from '../../services/campaignService';
import campaignAntiSpamService from '../../services/campaignAntiSpamService';
import useFocusTrap from '../../hooks/useFocusTrap';

const MIN_HOURLY_RATE = 1;
const MAX_HOURLY_RATE = 5000;
const DEFAULT_HOURLY_RATE = 1000;

const EMPTY_FORM = {
  name: '',
  message: '',
  scheduledAt: '',
  hourlyRateLimit: DEFAULT_HOURLY_RATE,
};

// Builds the initial form state from an existing campaign or returns defaults.
const buildFormState = (campaign, tenantRateLimit) => {
  if (!campaign) {
    return { ...EMPTY_FORM, hourlyRateLimit: tenantRateLimit ?? DEFAULT_HOURLY_RATE };
  }
  return {
    name: campaign.name ?? '',
    message: campaign.message ?? '',
    scheduledAt: campaign.scheduledAt ?? '',
    hourlyRateLimit: campaign.hourlyRateLimit ?? tenantRateLimit ?? DEFAULT_HOURLY_RATE,
  };
};

// Validates all required fields and returns an error map.
const validate = (form) => {
  const errors = {};
  if (!form.name.trim()) errors.name = 'El nombre es obligatorio';
  if (!form.message.trim()) errors.message = 'El mensaje es obligatorio';
  const rate = Number(form.hourlyRateLimit);
  if (!Number.isInteger(rate) || rate < MIN_HOURLY_RATE || rate > MAX_HOURLY_RATE) {
    errors.hourlyRateLimit = `Debe ser un entero entre ${MIN_HOURLY_RATE} y ${MAX_HOURLY_RATE}`;
  }
  return errors;
};

// Modal form for creating or editing a campaign draft.
// onSaved is called with the saved campaign object.
export default function CampaignForm({ campaign, onSaved, onClose }) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const [tenantRateLimit, setTenantRateLimit] = useState(DEFAULT_HOURLY_RATE);
  const dialogRef = useRef(null);
  const nameInputRef = useRef(null);

  useFocusTrap(dialogRef, { isOpen: true, onClose, initialFocusRef: nameInputRef });

  // Load tenant rate limit to use as default for new campaigns.
  useEffect(() => {
    let cancelled = false;
    const loadConfig = async () => {
      try {
        const config = await campaignAntiSpamService.getAntiSpamConfig();
        if (!cancelled) {
          const rateLimit = config.hourlyRateLimit ?? DEFAULT_HOURLY_RATE;
          setTenantRateLimit(rateLimit);
          // Only apply tenant default when creating (no campaign prop).
          if (!campaign) {
            setForm((prev) => ({ ...prev, hourlyRateLimit: rateLimit }));
          }
        }
      } catch {
        // Non-critical: form still works with the default value.
      }
    };
    loadConfig();
    return () => { cancelled = true; };
  }, [campaign]);

  // Populate form when editing an existing campaign.
  useEffect(() => {
    setForm(buildFormState(campaign, tenantRateLimit));
    setErrors({});
    setSaveError(null);
  }, [campaign, tenantRateLimit]);

  const handleChange = (field) => (e) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: undefined }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const fieldErrors = validate(form);
    if (Object.keys(fieldErrors).length > 0) {
      setErrors(fieldErrors);
      return;
    }

    setSaving(true);
    setSaveError(null);
    try {
      const payload = {
        name: form.name.trim(),
        message: form.message.trim(),
        hourlyRateLimit: Number(form.hourlyRateLimit),
        ...(form.scheduledAt ? { scheduledAt: form.scheduledAt } : {}),
      };
      const saved = campaign
        ? await campaignService.updateCampaign(campaign.id, payload)
        : await campaignService.createCampaign(payload);
      onSaved(saved);
    } catch (err) {
      setSaveError(err.message || 'No se pudo guardar la campaña');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={campaign ? 'Editar campaña' : 'Nueva campaña'}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
    >
      <div className="w-full max-w-lg bg-slate-800 rounded-xl shadow-2xl border border-slate-700 flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-700">
          <h2 className="text-base font-semibold text-slate-100">
            {campaign ? 'Editar campaña' : 'Nueva campaña'}
          </h2>
          <button
            onClick={onClose}
            aria-label="Cerrar formulario"
            className="p-1.5 rounded-lg hover:bg-slate-700 text-slate-400 hover:text-white transition"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Name */}
          <div className="space-y-1.5">
            <label htmlFor="cf-name" className="block text-sm font-medium text-slate-300">
              Nombre de la campaña <span className="text-red-400">*</span>
            </label>
            <input
              ref={nameInputRef}
              id="cf-name"
              type="text"
              value={form.name}
              onChange={handleChange('name')}
              placeholder="Ej. Promo Julio 2026"
              className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-600 text-slate-100 text-sm placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
            />
            {errors.name && <p className="text-xs text-red-400">{errors.name}</p>}
          </div>

          {/* Message */}
          <div className="space-y-1.5">
            <label htmlFor="cf-message" className="block text-sm font-medium text-slate-300">
              Mensaje <span className="text-red-400">*</span>
            </label>
            <textarea
              id="cf-message"
              rows={4}
              value={form.message}
              onChange={handleChange('message')}
              placeholder="Escribe el mensaje que recibirán los destinatarios..."
              className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-600 text-slate-100 text-sm placeholder-slate-500 resize-none focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
            />
            {errors.message && <p className="text-xs text-red-400">{errors.message}</p>}
          </div>

          {/* Hourly rate limit */}
          <div className="space-y-1.5">
            <label htmlFor="cf-rate" className="block text-sm font-medium text-slate-300">
              Limite de mensajes por hora
            </label>
            <input
              id="cf-rate"
              type="number"
              min={MIN_HOURLY_RATE}
              max={MAX_HOURLY_RATE}
              value={form.hourlyRateLimit}
              onChange={handleChange('hourlyRateLimit')}
              className="w-40 px-3 py-2 rounded-lg bg-slate-900 border border-slate-600 text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
              aria-describedby="cf-rate-hint"
            />
            {errors.hourlyRateLimit && (
              <p className="text-xs text-red-400">{errors.hourlyRateLimit}</p>
            )}
            <p id="cf-rate-hint" className="text-xs text-slate-500">
              Meta puede suspender tu numero si superas el 2% de tasa de bloqueo.
              Rango: {MIN_HOURLY_RATE}–{MAX_HOURLY_RATE}.
            </p>
          </div>

          {/* Scheduled date (optional) */}
          <div className="space-y-1.5">
            <label htmlFor="cf-scheduled" className="block text-sm font-medium text-slate-300">
              Programar envio <span className="text-slate-500 font-normal">(opcional)</span>
            </label>
            <input
              id="cf-scheduled"
              type="datetime-local"
              value={form.scheduledAt}
              onChange={handleChange('scheduledAt')}
              className="px-3 py-2 rounded-lg bg-slate-900 border border-slate-600 text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
            />
          </div>

          {saveError && (
            <p className="text-sm text-red-400 bg-red-950/40 border border-red-700/40 rounded-md px-3 py-2">
              {saveError}
            </p>
          )}
        </form>

        {/* Footer */}
        <div className="flex justify-end gap-3 px-6 py-4 border-t border-slate-700">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-sm font-medium text-slate-300 hover:bg-slate-700 transition"
          >
            Cancelar
          </button>
          <button
            onClick={handleSubmit}
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium transition disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Save size={14} aria-hidden="true" />
            {saving ? 'Guardando...' : 'Guardar borrador'}
          </button>
        </div>
      </div>
    </div>
  );
}
