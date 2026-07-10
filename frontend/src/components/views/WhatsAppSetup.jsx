import React, { useState, useEffect } from 'react';
import { MessageCircle, Save, Check, AlertCircle, Copy, ExternalLink, Loader } from 'lucide-react';
import whatsappService from '../../services/whatsappService';

const BACKEND_URL = (import.meta.env.VITE_API_URL || 'http://localhost:4000/api').replace('/api', '');
const WEBHOOK_URL = `${BACKEND_URL}/api/whatsapp/webhook`;

const FIELD_CLASS = 'w-full bg-slate-900 border border-slate-600 rounded-lg px-4 py-2 text-white placeholder-slate-500 focus:outline-none focus:border-green-500 text-sm';

function StatusBadge({ isConnected }) {
  if (isConnected) {
    return (
      <span className="flex items-center gap-1.5 text-green-400 text-sm font-medium">
        <Check size={14} /> Conectado
      </span>
    );
  }
  return (
    <span className="flex items-center gap-1.5 text-slate-500 text-sm font-medium">
      <AlertCircle size={14} /> Sin configurar
    </span>
  );
}

function CopyableValue({ label, value }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div>
      <label className="block text-xs text-slate-400 mb-1">{label}</label>
      <div className="flex items-center gap-2 bg-slate-900 border border-slate-700 rounded-lg px-4 py-2">
        <code className="flex-1 text-green-400 text-sm break-all">{value}</code>
        <button onClick={handleCopy} className="text-slate-400 hover:text-white transition flex-shrink-0" title="Copiar">
          {copied ? <Check size={16} className="text-green-400" /> : <Copy size={16} />}
        </button>
      </div>
    </div>
  );
}

function AlertBanner({ type, message }) {
  const styles = type === 'error'
    ? 'bg-red-900/30 border-red-700 text-red-400'
    : 'bg-green-900/30 border-green-700 text-green-400';
  const Icon = type === 'error' ? AlertCircle : Check;
  return (
    <div className={`flex items-center gap-2 p-3 border rounded-lg text-sm ${styles}`}>
      <Icon size={16} className="flex-shrink-0" />
      {message}
    </div>
  );
}

function CredentialsForm({ config, onChange }) {
  return (
    <div className="bg-slate-800 rounded-xl border border-slate-700 p-6 space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-white font-semibold">Credenciales de la API</h2>
        <a
          href="https://developers.facebook.com/apps"
          target="_blank"
          rel="noreferrer"
          className="text-indigo-400 hover:text-indigo-300 text-xs flex items-center gap-1"
        >
          Meta for Developers <ExternalLink size={11} />
        </a>
      </div>

      <div>
        <label className="block text-sm text-slate-400 mb-1">Phone Number ID *</label>
        <input name="phoneNumberId" value={config.phoneNumberId} onChange={onChange}
          placeholder="123456789012345" className={FIELD_CLASS} />
        <p className="text-xs text-slate-500 mt-1">WhatsApp → Configuración → Número de teléfono</p>
      </div>

      <div>
        <label className="block text-sm text-slate-400 mb-1">Business Account ID</label>
        <input name="businessAccountId" value={config.businessAccountId} onChange={onChange}
          placeholder="987654321098765" className={FIELD_CLASS} />
      </div>

      <div>
        <label className="block text-sm text-slate-400 mb-1">Access Token *</label>
        <input name="accessToken" type="password" value={config.accessToken} onChange={onChange}
          placeholder="EAAxxxxxxxx..." className={FIELD_CLASS} />
        <p className="text-xs text-slate-500 mt-1">Token permanente desde Meta Business Suite → API Setup</p>
      </div>

      <div>
        <label className="block text-sm text-slate-400 mb-1">Verify Token *</label>
        <input name="verifyToken" value={config.verifyToken} onChange={onChange}
          placeholder="mi_token_secreto_connex" className={FIELD_CLASS} />
        <p className="text-xs text-slate-500 mt-1">Texto secreto que tú defines — también se pega en Meta al configurar el webhook</p>
      </div>
    </div>
  );
}

function WebhookSection({ verifyToken }) {
  return (
    <div className="bg-slate-800 rounded-xl border border-slate-700 p-6 space-y-4">
      <h2 className="text-white font-semibold">Configurar Webhook en Meta</h2>
      <p className="text-slate-400 text-sm">
        En Meta Business Suite → Tu App → WhatsApp → Configuración → Webhooks, pega estos valores:
      </p>
      <CopyableValue label="URL de Callback" value={WEBHOOK_URL} />
      {verifyToken && <CopyableValue label="Token de Verificación" value={verifyToken} />}
      <div className="p-3 bg-indigo-900/20 border border-indigo-700/40 rounded-lg text-indigo-300 text-xs space-y-1">
        <p className="font-semibold mb-1">Campos a suscribir en el webhook:</p>
        <p><code className="bg-indigo-900/40 px-1 rounded">messages</code> — mensajes entrantes de clientes</p>
        <p><code className="bg-indigo-900/40 px-1 rounded">message_deliveries</code> — acuses de entrega (opcional)</p>
      </div>
    </div>
  );
}

export default function WhatsAppSetup({ onBack }) {
  const [config, setConfig] = useState({
    phoneNumberId: '',
    businessAccountId: '',
    accessToken: '',
    verifyToken: '',
    isConnected: false,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [successMsg, setSuccessMsg] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const savedConfig = await whatsappService.getConfig();
        if (!cancelled) setConfig((prev) => ({ ...prev, ...savedConfig }));
      } catch (_err) {
        if (!cancelled) setError('No se pudo cargar la configuración guardada');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, []);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setConfig((prev) => ({ ...prev, [name]: value }));
  };

  const handleSave = async () => {
    if (!config.phoneNumberId || !config.accessToken || !config.verifyToken) {
      setError('Phone Number ID, Access Token y Verify Token son obligatorios');
      return;
    }
    setSaving(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const saved = await whatsappService.saveConfig({
        phoneNumberId: config.phoneNumberId,
        businessAccountId: config.businessAccountId,
        accessToken: config.accessToken,
        verifyToken: config.verifyToken,
      });
      setConfig((prev) => ({ ...prev, ...saved, isConnected: true }));
      setSuccessMsg('Configuración guardada. Ahora configura el webhook en Meta Business Suite.');
    } catch (_err) {
      setError('Error al guardar. Verifica que los datos sean correctos.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader size={24} className="text-green-400 animate-spin" />
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-green-600 rounded-xl flex items-center justify-center">
            <MessageCircle size={20} className="text-white" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-white">WhatsApp Business</h1>
            <StatusBadge isConnected={config.isConnected} />
          </div>
        </div>
        {onBack && (
          <button onClick={onBack} className="text-slate-400 hover:text-white text-sm transition">
            ← Volver
          </button>
        )}
      </div>

      {error && <AlertBanner type="error" message={error} />}
      {successMsg && <AlertBanner type="success" message={successMsg} />}

      <CredentialsForm config={config} onChange={handleChange} />

      <button
        onClick={handleSave}
        disabled={saving}
        className="w-full flex items-center justify-center gap-2 py-3 bg-green-600 hover:bg-green-700 disabled:bg-slate-600 text-white rounded-xl font-semibold text-sm transition"
      >
        {saving ? <Loader size={16} className="animate-spin" /> : <Save size={16} />}
        {saving ? 'Guardando...' : 'Guardar Configuración'}
      </button>

      <WebhookSection verifyToken={config.verifyToken} />
    </div>
  );
}
