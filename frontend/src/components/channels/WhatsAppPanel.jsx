import React, { useState, useEffect } from 'react';
import { Save, Loader, ExternalLink } from 'lucide-react';
import { StatusBanner, FeedbackAlert } from './panelHelpers';
import Spinner from '../ui/Spinner';
import whatsappService from '../../services/whatsappService';

function WhatsAppSetupGuide() {
  return (
    <div className="p-4 bg-green-900/20 border border-green-700/40 rounded-xl text-sm text-green-300 space-y-2">
      <p className="font-semibold">Pasos para conectar</p>
      <ol className="list-decimal list-inside space-y-1 text-green-400 text-xs">
        <li>Entra a <a href="https://developers.facebook.com" target="_blank" rel="noreferrer" className="underline inline-flex items-center gap-0.5">Meta for Developers <ExternalLink size={10} /></a> y crea una App de tipo Business</li>
        <li>Agrega el producto <strong>WhatsApp</strong> y obtén el Phone Number ID y Access Token</li>
        <li>Expón el backend: <span className="font-mono bg-green-900/40 px-1 rounded">ngrok http 4000</span></li>
        <li>URL del webhook: <span className="font-mono bg-green-900/40 px-1 rounded">https://TU_NGROK/api/whatsapp/webhook</span></li>
        <li>Usa el Verify Token que definas abajo al configurar el webhook en Meta</li>
      </ol>
    </div>
  );
}

function WhatsAppFormFields({ form, onChange, isConnected }) {
  return (
    <div className="space-y-4">
      <div>
        <label className="block text-sm text-slate-300 mb-1.5">Phone Number ID <span className="text-red-400">*</span></label>
        <input type="text" name="phoneNumberId" value={form.phoneNumberId} onChange={onChange}
          placeholder="123456789012345"
          className="w-full px-4 py-2.5 bg-slate-700 border border-slate-600 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 font-mono text-sm" />
        <p className="text-xs text-slate-500 mt-1">Lo encuentras en Meta → WhatsApp → API Setup</p>
      </div>
      <div>
        <label className="block text-sm text-slate-300 mb-1.5">Business Account ID</label>
        <input type="text" name="businessAccountId" value={form.businessAccountId} onChange={onChange}
          placeholder="987654321098765 (opcional)"
          className="w-full px-4 py-2.5 bg-slate-700 border border-slate-600 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 font-mono text-sm" />
      </div>
      <div>
        <label className="block text-sm text-slate-300 mb-1.5">Access Token <span className="text-red-400">*</span></label>
        <input type="password" name="accessToken" value={form.accessToken} onChange={onChange}
          placeholder={isConnected ? '(deja en blanco para conservar)' : 'EAAx...'}
          className="w-full px-4 py-2.5 bg-slate-700 border border-slate-600 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 font-mono text-sm" />
      </div>
      <div>
        <label className="block text-sm text-slate-300 mb-1.5">App Secret</label>
        <input type="password" name="appSecret" value={form.appSecret} onChange={onChange}
          placeholder={isConnected ? '(deja en blanco para conservar)' : 'Clave secreta de tu app de Meta'}
          className="w-full px-4 py-2.5 bg-slate-700 border border-slate-600 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 font-mono text-sm" />
        <p className="text-xs text-slate-500 mt-1">
          Requerido para verificar la firma HMAC-SHA256 de los webhooks de Meta. Lo encuentras en Meta → App → Configuración → Básica.
        </p>
      </div>
      <div>
        <label className="block text-sm text-slate-300 mb-1.5">Verify Token <span className="text-red-400">*</span></label>
        <input type="text" name="verifyToken" value={form.verifyToken} onChange={onChange}
          placeholder="mi_token_secreto_para_meta"
          className="w-full px-4 py-2.5 bg-slate-700 border border-slate-600 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 text-sm" />
        <p className="text-xs text-slate-500 mt-1">Tú lo defines. Meta lo usará para verificar el webhook.</p>
      </div>
    </div>
  );
}

export default function WhatsAppPanel() {
  // appSecret is included so the backend receives it and can update HMAC-SHA256 verification.
  // Leaving it blank on save preserves the previously stored value (backend merges with existing).
  const EMPTY_FORM = { phoneNumberId: '', businessAccountId: '', accessToken: '', appSecret: '', verifyToken: '' };
  const [form, setForm] = useState(EMPTY_FORM);
  const [config, setConfig] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const data = await whatsappService.getConfig();
        if (!cancelled) {
          setConfig(data);
          setForm((prev) => ({ ...prev, phoneNumberId: data.phoneNumberId || '', businessAccountId: data.businessAccountId || '' }));
        }
      } catch (_err) {
        if (!cancelled) setFeedback({ type: 'error', text: 'No se pudo cargar la configuración de WhatsApp.' });
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, []);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.phoneNumberId.trim() || !form.verifyToken.trim()) {
      setFeedback({ type: 'error', text: 'Phone Number ID y Verify Token son obligatorios.' });
      return;
    }
    if (!config?.isConnected && !form.accessToken.trim()) {
      setFeedback({ type: 'error', text: 'El Access Token es obligatorio para la primera conexión.' });
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      const saved = await whatsappService.saveConfig(form);
      setConfig(saved);
      // Clear sensitive fields from state after a successful save — they should
      // not linger in the DOM longer than necessary.
      setForm((prev) => ({ ...prev, accessToken: '', appSecret: '' }));
      setFeedback({ type: 'success', text: `Canal de WhatsApp configurado. Número: ${saved.phoneNumberId}` });
    } catch (err) {
      setFeedback({ type: 'error', text: err.response?.data?.error || err.message || 'Error al guardar.' });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="flex items-center gap-2 text-slate-400 py-4"><Spinner size="sm" variant="ring" />Cargando...</div>;
  }

  return (
    <div className="space-y-5">
      <StatusBanner
        isConnected={config?.isConnected}
        primaryText={config?.isConnected ? `Conectado — Número: ${config.phoneNumberId}` : 'No configurado'}
        secondaryText={config?.isConnected ? 'Webhook activo' : null}
        colorConnected="bg-green-900/20 border-green-700/50"
        colorDisconnected="bg-slate-700/40 border-slate-600"
      />
      <FeedbackAlert feedback={feedback} />
      <WhatsAppSetupGuide />
      <form onSubmit={handleSave} className="space-y-4">
        <WhatsAppFormFields form={form} onChange={handleChange} isConnected={config?.isConnected} />
        <button type="submit" disabled={saving}
          className="flex items-center gap-2 px-6 py-2.5 bg-green-600 hover:bg-green-500 disabled:bg-green-800 disabled:cursor-not-allowed rounded-lg text-white font-semibold text-sm transition">
          {saving ? <Loader size={16} className="animate-spin" /> : <Save size={16} />}
          {saving ? 'Guardando...' : 'Guardar configuración'}
        </button>
      </form>
    </div>
  );
}
