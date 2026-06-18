import React, { useState, useEffect } from 'react';
import { Save, Loader } from 'lucide-react';
import { StatusBanner, FeedbackAlert } from './panelHelpers';
import telegramService from '../../services/telegramService';

export default function TelegramPanel() {
  const [botToken, setBotToken] = useState('');
  const [config, setConfig] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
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
      setFeedback({ type: 'error', text: err.response?.data?.error || err.message || 'Error al guardar.' });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="flex items-center gap-2 text-gray-400 py-4"><Loader size={16} className="animate-spin" />Cargando...</div>;
  }

  return (
    <div className="space-y-5">
      <StatusBanner
        isConnected={config?.isConnected}
        primaryText={config?.isConnected ? `Conectado${config.botUsername ? ` — @${config.botUsername}` : ''}` : 'No configurado'}
        secondaryText={config?.isConnected && config?.webhookUrl ? `Webhook: ${config.webhookUrl}` : undefined}
        colorConnected="bg-green-900/20 border-green-700/50"
        colorDisconnected="bg-gray-700/40 border-gray-600"
      />
      <FeedbackAlert feedback={feedback} />
      <div className="p-4 bg-blue-900/20 border border-blue-700/40 rounded-xl text-sm text-blue-300 space-y-2">
        <p className="font-semibold">Pasos para conectar</p>
        <ol className="list-decimal list-inside space-y-1 text-blue-400 text-xs">
          <li>Habla con <span className="font-mono bg-blue-900/40 px-1 rounded">@BotFather</span> → <span className="font-mono bg-blue-900/40 px-1 rounded">/newbot</span></li>
          <li>Sigue las instrucciones y copia el Bot Token que te entrega BotFather</li>
          <li>Pega el token aquí. El webhook se registra automáticamente.</li>
        </ol>
      </div>
      <form onSubmit={handleSave} className="space-y-4">
        <div>
          <label className="block text-sm text-gray-300 mb-1.5">Bot Token <span className="text-red-400">*</span></label>
          <input type="password" value={botToken} onChange={(e) => setBotToken(e.target.value)}
            placeholder={config?.isConnected ? '(deja en blanco para conservar)' : '123456789:AABBcc...'}
            className="w-full px-4 py-2.5 bg-gray-700 border border-gray-600 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 font-mono text-sm" />
        </div>
        <button type="submit" disabled={saving}
          className="flex items-center gap-2 px-6 py-2.5 bg-blue-600 hover:bg-blue-500 disabled:bg-blue-800 disabled:cursor-not-allowed rounded-lg text-white font-semibold text-sm transition">
          {saving ? <Loader size={16} className="animate-spin" /> : <Save size={16} />}
          {saving ? 'Guardando...' : 'Guardar y activar webhook'}
        </button>
      </form>
    </div>
  );
}
