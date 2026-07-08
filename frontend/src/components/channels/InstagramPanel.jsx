import React, { useState, useEffect } from 'react';
import { Save, Loader, ExternalLink } from 'lucide-react';
import { StatusBanner, FeedbackAlert } from './panelHelpers';
import Spinner from '../ui/Spinner';
import instagramService from '../../services/instagramService';

function InstagramSetupGuide() {
  return (
    <div className="p-4 bg-pink-900/20 border border-pink-700/40 rounded-xl text-sm text-pink-300 space-y-2">
      <p className="font-semibold">Pasos para conectar</p>
      <ol className="list-decimal list-inside space-y-1 text-pink-400 text-xs">
        <li>Entra a <a href="https://developers.facebook.com" target="_blank" rel="noreferrer" className="underline inline-flex items-center gap-0.5">Meta for Developers <ExternalLink size={10} /></a> y crea una App de tipo Business</li>
        <li>Agrega el producto <strong>Instagram</strong> y vincula tu cuenta de Instagram Business</li>
        <li>Obtén el Page ID y el Page Access Token de larga duración</li>
        <li>Expón el backend: <span className="font-mono bg-pink-900/40 px-1 rounded">ngrok http 4000</span></li>
        <li>URL del webhook: <span className="font-mono bg-pink-900/40 px-1 rounded">https://TU_NGROK/api/instagram/webhook</span></li>
        <li>Usa el Verify Token que definas abajo al configurar el webhook en Meta</li>
      </ol>
    </div>
  );
}

function InstagramFormFields({ form, onChange, isConnected }) {
  return (
    <div className="space-y-4">
      <div>
        <label className="block text-sm text-slate-300 mb-1.5">Page ID <span className="text-red-400">*</span></label>
        <input type="text" name="pageId" value={form.pageId} onChange={onChange}
          placeholder="1234567890"
          className="w-full px-4 py-2.5 bg-slate-700 border border-slate-600 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-pink-500 font-mono text-sm" />
        <p className="text-xs text-slate-500 mt-1">Lo encuentras en Meta → Instagram → API Setup</p>
      </div>
      <div>
        <label className="block text-sm text-slate-300 mb-1.5">Page Access Token <span className="text-red-400">*</span></label>
        <input type="password" name="pageAccessToken" value={form.pageAccessToken} onChange={onChange}
          placeholder={isConnected ? '(deja en blanco para conservar)' : 'EAAx...'}
          className="w-full px-4 py-2.5 bg-slate-700 border border-slate-600 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-pink-500 font-mono text-sm" />
      </div>
      <div>
        <label className="block text-sm text-slate-300 mb-1.5">App Secret</label>
        <input type="password" name="appSecret" value={form.appSecret} onChange={onChange}
          placeholder={isConnected ? '(deja en blanco para conservar)' : 'Clave secreta de tu app de Meta'}
          className="w-full px-4 py-2.5 bg-slate-700 border border-slate-600 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-pink-500 font-mono text-sm" />
        <p className="text-xs text-slate-500 mt-1">
          Requerido para verificar la firma HMAC-SHA256 de los webhooks de Meta. Lo encuentras en Meta → App → Configuracion → Basica.
        </p>
      </div>
      <div>
        <label className="block text-sm text-slate-300 mb-1.5">Verify Token <span className="text-red-400">*</span></label>
        <input type="text" name="verifyToken" value={form.verifyToken} onChange={onChange}
          placeholder="mi_token_secreto_para_meta"
          className="w-full px-4 py-2.5 bg-slate-700 border border-slate-600 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-pink-500 text-sm" />
        <p className="text-xs text-slate-500 mt-1">Tu lo defines. Meta lo usara para verificar el webhook.</p>
      </div>
    </div>
  );
}

export default function InstagramPanel() {
  // pageAccessToken and appSecret are cleared after save so they do not
  // linger in the DOM. Leaving them blank on subsequent saves preserves
  // the previously stored values (backend merges with existing config).
  const EMPTY_FORM = { pageId: '', pageAccessToken: '', appSecret: '', verifyToken: '' };
  const [form, setForm] = useState(EMPTY_FORM);
  const [config, setConfig] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const data = await instagramService.getConfig();
        if (!cancelled) {
          setConfig(data);
          setForm((prev) => ({ ...prev, pageId: data.pageId || '' }));
        }
      } catch (_err) {
        if (!cancelled) setFeedback({ type: 'error', text: 'No se pudo cargar la configuracion de Instagram.' });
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
    if (!form.pageId.trim() || !form.verifyToken.trim()) {
      setFeedback({ type: 'error', text: 'Page ID y Verify Token son obligatorios.' });
      return;
    }
    if (!config?.isConnected && !form.pageAccessToken.trim()) {
      setFeedback({ type: 'error', text: 'El Page Access Token es obligatorio para la primera conexion.' });
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      const saved = await instagramService.saveConfig(form);
      setConfig(saved);
      // Clear sensitive fields from state after a successful save.
      setForm((prev) => ({ ...prev, pageAccessToken: '', appSecret: '' }));
      setFeedback({ type: 'success', text: `Canal de Instagram configurado. Pagina: ${saved.pageId}` });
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
        primaryText={config?.isConnected ? `Conectado — Pagina: ${config.pageId}` : 'No configurado'}
        secondaryText={config?.isConnected ? 'Webhook activo' : null}
        colorConnected="bg-pink-900/20 border-pink-700/50"
        colorDisconnected="bg-slate-700/40 border-slate-600"
      />
      <FeedbackAlert feedback={feedback} />
      <InstagramSetupGuide />
      <form onSubmit={handleSave} className="space-y-4">
        <InstagramFormFields form={form} onChange={handleChange} isConnected={config?.isConnected} />
        <button type="submit" disabled={saving}
          className="flex items-center gap-2 px-6 py-2.5 bg-pink-600 hover:bg-pink-500 disabled:bg-pink-800 disabled:cursor-not-allowed rounded-lg text-white font-semibold text-sm transition">
          {saving ? <Loader size={16} className="animate-spin" /> : <Save size={16} />}
          {saving ? 'Guardando...' : 'Guardar configuracion'}
        </button>
      </form>
    </div>
  );
}
