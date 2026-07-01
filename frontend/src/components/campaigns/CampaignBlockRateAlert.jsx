import React from 'react';
import { AlertTriangle, X } from 'lucide-react';

// Sticky top banner shown when the backend emits a campaignBlockRateAlert event.
// Caller owns the visibility state and passes a dismiss callback.
export default function CampaignBlockRateAlert({ alert, onDismiss }) {
  if (!alert) return null;

  return (
    <div
      role="alert"
      className="flex items-start gap-3 px-4 py-3 bg-red-950/80 border border-red-700/60 text-red-300 text-sm rounded-lg mx-6 mt-4"
    >
      <AlertTriangle size={18} className="shrink-0 text-red-400 mt-0.5" aria-hidden="true" />
      <p className="flex-1 leading-snug">
        <span className="font-semibold text-red-200">Tasa de bloqueo &gt;1.5% detectada</span>
        {alert.campaignName && (
          <> en la campaña <span className="font-semibold">{alert.campaignName}</span></>
        )}
        . La campaña ha sido pausada automaticamente.
      </p>
      <button
        onClick={onDismiss}
        aria-label="Cerrar alerta"
        className="shrink-0 p-1 rounded hover:bg-red-900/60 transition"
      >
        <X size={16} />
      </button>
    </div>
  );
}
