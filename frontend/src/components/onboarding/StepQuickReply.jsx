import React, { useState } from 'react';
import { Check, Inbox, Loader2 } from 'lucide-react';
import quickRepliesService from '../../services/quickRepliesService';

// Shortcuts are stored without the "/" prefix — we strip it on input and add it for display.
const SHORTCUT_REGEX = /^[a-z0-9_-]+$/i;
const MAX_CONTENT_LENGTH = 500;

// ── Sub-components ────────────────────────────────────────────────────────────

function StepHeader() {
  return (
    <div>
      <h2 className="text-xl font-bold text-white">Crea tu primera respuesta rápida</h2>
      <p className="text-slate-400 text-sm mt-1">
        Las respuestas rápidas te permiten responder preguntas frecuentes con un solo comando.
      </p>
    </div>
  );
}

function SuccessScreen({ onGoToInbox }) {
  return (
    <div className="space-y-6">
      <div className="text-center space-y-2">
        <div className="w-16 h-16 bg-emerald-600 rounded-2xl flex items-center justify-center mx-auto">
          <Check size={32} className="text-white" />
        </div>
        <h2 className="text-2xl font-bold text-white">Todo listo</h2>
        <p className="text-slate-400 text-sm">
          Tu espacio CONNEX está configurado y listo para recibir conversaciones.
        </p>
      </div>

      <button
        type="button"
        onClick={onGoToInbox}
        className="w-full flex items-center justify-center gap-2 px-5 py-3 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl transition font-semibold"
      >
        <Inbox size={18} />
        Ir al Inbox
      </button>
    </div>
  );
}

// ── Main step component ───────────────────────────────────────────────────────

export default function StepQuickReply({ alreadyCreated, onComplete, onNavigateToInbox }) {
  const [shortcut, setShortcut]     = useState('');
  const [content, setContent]       = useState('');
  const [loading, setLoading]       = useState(false);
  const [error, setError]           = useState('');
  const [showSuccess, setShowSuccess] = useState(false);

  const handleCreate = async () => {
    const cleanShortcut = shortcut.trim().replace(/^\//, '');
    if (!cleanShortcut) {
      setError('El atajo no puede estar vacío.');
      return;
    }
    if (!SHORTCUT_REGEX.test(cleanShortcut)) {
      setError('El atajo solo puede contener letras, números, guiones y guiones bajos.');
      return;
    }
    if (!content.trim()) {
      setError('El mensaje no puede estar vacío.');
      return;
    }

    setLoading(true);
    setError('');
    try {
      await quickRepliesService.create(cleanShortcut, content.trim());
      setShowSuccess(true);
      onComplete();
    } catch (err) {
      setError(
        err?.response?.data?.error ||
        'No se pudo crear la respuesta rápida. Inténtalo después desde Configuración.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleShortcutChange = (e) => {
    setShortcut(e.target.value);
    if (error) setError('');
  };

  const handleContentChange = (e) => {
    setContent(e.target.value);
    if (error) setError('');
  };

  const handleGoToInbox = () => {
    localStorage.setItem('connex_onboarding_completed', 'true');
    onNavigateToInbox();
  };

  if (showSuccess || alreadyCreated) {
    return <SuccessScreen onGoToInbox={handleGoToInbox} />;
  }

  return (
    <div className="space-y-5">
      <StepHeader />

      <div className="space-y-3">
        <div>
          <label className="block text-sm font-medium text-slate-300 mb-1">
            Atajo
          </label>
          <div className="flex items-center bg-slate-900 border border-slate-700 rounded-lg overflow-hidden focus-within:border-indigo-500 transition">
            <span className="px-3 text-slate-500 text-sm select-none">/</span>
            <input
              type="text"
              value={shortcut}
              onChange={handleShortcutChange}
              placeholder="bienvenida"
              className="flex-1 bg-transparent py-2.5 pr-4 text-white placeholder-slate-500 focus:outline-none text-sm"
            />
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Escribe <span className="text-slate-300 font-mono">/bienvenida</span> en el chat para insertar este mensaje.
          </p>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-300 mb-1">
            Mensaje
          </label>
          <textarea
            value={content}
            onChange={handleContentChange}
            rows={4}
            maxLength={MAX_CONTENT_LENGTH}
            placeholder="Hola, bienvenido a nuestro servicio de atención al cliente. ¿En qué podemos ayudarte?"
            className="w-full bg-slate-900 border border-slate-700 rounded-lg px-4 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition text-sm resize-none"
          />
          <p className="text-xs text-slate-500 text-right mt-0.5">
            {content.length}/{MAX_CONTENT_LENGTH}
          </p>
        </div>
      </div>

      {error && <p className="text-red-400 text-xs">{error}</p>}

      <button
        type="button"
        onClick={handleCreate}
        disabled={loading}
        className="w-full flex items-center justify-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:bg-slate-700 disabled:text-slate-500 text-white rounded-lg transition text-sm font-medium"
      >
        {loading && <Loader2 size={14} className="animate-spin" />}
        {loading ? 'Creando…' : 'Crear respuesta rápida'}
      </button>
    </div>
  );
}
