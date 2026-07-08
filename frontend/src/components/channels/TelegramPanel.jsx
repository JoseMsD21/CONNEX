import React, { useState, useEffect } from 'react';
import { Save, Loader, Unlink } from 'lucide-react';
import { StatusBanner, FeedbackAlert } from './panelHelpers';
import Spinner from '../ui/Spinner';
import telegramService from '../../services/telegramService';

export default function TelegramPanel() {
  const [botToken, setBotToken] = useState('');
  const [config, setConfig] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [feedback, setFeedback] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const data = await telegramService.getConfig();
        if (!cancelled) setConfig(data);
      } catch (_err) {
        if (!cancelled) setFeedback({ type: 'error', text: 'No se pudo cargar la configuración de Telegram.' });
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!botToken.trim()) { setFeedback({ type: 'error', text: 'El Bot Token es obligatorio.' }); return; }
    setSaving(true);
    setFeedback(null);
    try {
      const result = await telegramService.saveConfig({ botToken });
      setConfig(result.config);
      setBotToken('');
      const botName = result.botInfo?.username ? `@${result.botInfo.username}` : '';
      setFeedback({ type: 'success', text: `Bot ${botName} conectado. Webhook registrado automáticamente.` });
    } catch (err) {
      const serverMessage = err.response?.data?.message || err.response?.data?.error;
      const isTimeout = err.code === 'ECONNABORTED' || err.message?.includes('timeout');
      const displayText = isTimeout
        ? 'La operación tardó demasiado. Verifica tu conexión o que el token sea válido e intenta de nuevo.'
        : serverMessage || err.message || 'Error al guardar.';
      setFeedback({ type: 'error', text: displayText });
    } finally {
      setSaving(false);
    }
  };

  const handleDisconnect = async () => {
    setDisconnecting(true);
    setFeedback(null);
    try {
      // Saving an empty botToken clears the connection in the backend
      await telegramService.saveConfig({ botToken: ' ' });
      setConfig((prev) => ({ ...prev, isConnected: false, botUsername: '', webhookUrl: '' }));
      setFeedback({ type: 'success', text: 'Bot desconectado correctamente.' });
    } catch (_err) {
      setFeedback({ type: 'error', text: 'No se pudo desconectar el bot. Intenta de nuevo.' });
    } finally {
      setDisconnecting(false);
    }
  };

  if (loading) {
    return <div className="flex items-center gap-2 text-slate-400 py-4"><Spinner size="sm" variant="ring" />Cargando...</div>;
  }

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-4">
        <StatusBanner
          isConnected={config?.isConnected}
          primaryText={config?.isConnected ? `Conectado${config.botUsername ? ` — @${config.botUsername}` : ''}` : 'No configurado'}
          secondaryText={config?.isConnected && config?.webhookUrl ? `Webhook: ${config.webhookUrl}` : undefined}
          colorConnected="bg-green-900/20 border-green-700/50"
          colorDisconnected="bg-slate-700/40 border-slate-600"
        />
        {config?.isConnected && (
          <button
            type="button"
            onClick={handleDisconnect}
            disabled={disconnecting}
            title="Desconectar bot"
            className="shrink-0 flex items-center gap-1.5 px-3 py-2 text-xs text-red-400 border border-red-800/60 rounded-lg hover:bg-red-900/20 disabled:opacity-50 disabled:cursor-not-allowed transition"
          >
            {disconnecting ? <Loader size={13} className="animate-spin" /> : <Unlink size={13} />}
            Desconectar
          </button>
        )}
      </div>
      <FeedbackAlert feedback={feedback} />
      <div className="p-4 bg-indigo-900/20 border border-indigo-700/40 rounded-xl text-sm text-indigo-300 space-y-2">
        <p className="font-semibold">Pasos para conectar</p>
        <ol className="list-decimal list-inside space-y-1 text-indigo-400 text-xs">
          <li>Habla con <span className="font-mono bg-indigo-900/40 px-1 rounded">@BotFather</span> → <span className="font-mono bg-indigo-900/40 px-1 rounded">/newbot</span></li>
          <li>Sigue las instrucciones y copia el Bot Token que te entrega BotFather</li>
          <li>Pega el token aquí. El webhook se registra automáticamente.</li>
        </ol>
      </div>
      <form onSubmit={handleSave} className="space-y-4">
        <div>
          <label className="block text-sm text-slate-300 mb-1.5">Bot Token <span className="text-red-400">*</span></label>
          <input type="password" value={botToken} onChange={(e) => setBotToken(e.target.value)}
            placeholder={config?.isConnected ? '(deja en blanco para conservar)' : '123456789:AABBcc...'}
            className="w-full px-4 py-2.5 bg-slate-700 border border-slate-600 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 font-mono text-sm" />
        </div>
        <button type="submit" disabled={saving}
          className="flex items-center gap-2 px-6 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:bg-indigo-800 disabled:cursor-not-allowed rounded-lg text-white font-semibold text-sm transition">
          {saving ? <Loader size={16} className="animate-spin" /> : <Save size={16} />}
          {saving ? 'Guardando...' : 'Guardar y activar webhook'}
        </button>
      </form>
    </div>
  );
}
