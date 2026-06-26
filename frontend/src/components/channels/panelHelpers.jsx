import { CheckCircle, XCircle } from 'lucide-react';

/**
 * Displays connection status for a channel integration.
 * Used by WhatsAppPanel and TelegramPanel.
 */
export function StatusBanner({ isConnected, primaryText, secondaryText, colorConnected, colorDisconnected }) {
  const connected = isConnected;
  return (
    <div className={`flex items-center gap-3 p-4 rounded-xl border ${
      connected ? colorConnected : colorDisconnected
    }`}>
      {connected
        ? <CheckCircle size={20} className="text-green-400 shrink-0" />
        : <XCircle size={20} className="text-slate-500 shrink-0" />}
      <div>
        <p className={`font-semibold text-sm ${connected ? 'text-green-300' : 'text-slate-400'}`}>
          {primaryText}
        </p>
        {secondaryText && <p className="text-xs text-slate-500 truncate max-w-sm">{secondaryText}</p>}
      </div>
    </div>
  );
}

/**
 * Displays success or error feedback after a save operation.
 * Returns null when feedback is absent — callers can always render it unconditionally.
 */
export function FeedbackAlert({ feedback }) {
  if (!feedback) return null;
  const isSuccess = feedback.type === 'success';
  return (
    <div className={`flex items-start gap-2 p-3 rounded-lg text-sm ${
      isSuccess
        ? 'bg-green-900/30 border border-green-700 text-green-300'
        : 'bg-red-900/30 border border-red-700 text-red-400'
    }`}>
      {isSuccess
        ? <CheckCircle size={15} className="mt-0.5 shrink-0" />
        : <XCircle size={15} className="mt-0.5 shrink-0" />}
      {feedback.text}
    </div>
  );
}
