/**
 * AgentFormModal.jsx — Create/edit modal for AI agent personas (Phase 6B, preview only).
 * Handles both flows (agent prop present = edit, absent = create) since the
 * form fields and validation are identical — only the submit target differs,
 * and that is decided by the caller via the `onSubmit` prop.
 *
 * The form intentionally has no document-association selector — that is out
 * of scope for this preview per UX_SPEC_KB_TRAINING "Restricciones explícitas".
 */
import React, { useState, useRef } from 'react';
import { X, Loader, Save } from 'lucide-react';
import useFocusTrap from '../../hooks/useFocusTrap';
import { CharCounter, ModalErrorBanner, AgentsPreviewBannerCompact } from './kbTrainingHelpers';

const MAX_NAME_LENGTH          = 100;
const MAX_SYSTEM_PROMPT_LENGTH = 10000;

const DEFAULT_400_MESSAGE = 'Datos inválidos. Revisa los campos e intenta de nuevo.';
const DEFAULT_500_MESSAGE = 'No se pudo guardar el agente. Intenta de nuevo.';

// Maps a backend validation message to the form field it refers to, so the
// error renders directly under the offending input instead of a generic banner.
const resolveErrorField = (message = '') => {
  if (message.includes('systemPrompt')) return 'systemPrompt';
  return 'name'; // covers the "name" message and acts as a defensive fallback
};

// Extracts a human-readable message from either the sendError shape
// ({ error }) or a raw Fastify schema-validation error ({ message }).
const extractErrorMessage = (err, fallback) =>
  err?.response?.data?.error || err?.response?.data?.message || fallback;

export default function AgentFormModal({ agent, onSubmit, onSaved, onClose }) {
  const dialogRef   = useRef(null);
  const nameInputRef = useRef(null);
  const isEditing   = Boolean(agent);

  const [name, setName]                 = useState(agent?.name || '');
  const [systemPrompt, setSystemPrompt] = useState(agent?.systemPrompt || '');
  const [isActive, setIsActive]         = useState(agent ? agent.isActive : false);
  const [fieldErrors, setFieldErrors]   = useState({});
  const [submitError, setSubmitError]   = useState(null);
  const [submitting, setSubmitting]     = useState(false);

  useFocusTrap(dialogRef, { isOpen: true, onClose, initialFocusRef: nameInputRef });

  const exceedsLimit = name.length > MAX_NAME_LENGTH || systemPrompt.length > MAX_SYSTEM_PROMPT_LENGTH;

  const submitPayload = async () => {
    setFieldErrors({});
    setSubmitError(null);
    setSubmitting(true);
    try {
      const savedAgent = await onSubmit({ name, systemPrompt, isActive });
      onSaved(savedAgent);
    } catch (err) {
      if (err?.response?.status === 400) {
        const message = extractErrorMessage(err, DEFAULT_400_MESSAGE);
        setFieldErrors({ [resolveErrorField(message)]: message });
      } else {
        setSubmitError(extractErrorMessage(err, DEFAULT_500_MESSAGE));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    submitPayload();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="agent-form-modal-title"
        className="bg-slate-800 border border-slate-700 rounded-xl w-full max-w-lg shadow-xl"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-700">
          <h2 id="agent-form-modal-title" className="text-white font-semibold text-base">
            {isEditing ? 'Editar agente IA' : 'Crear agente IA'}
          </h2>
          <button onClick={onClose} aria-label="Cerrar" className="text-slate-400 hover:text-slate-200 transition">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="px-6 py-5 space-y-4 max-h-[70vh] overflow-y-auto">
            {/* Compact repeat of the tab-level banner — intentional, not redundant */}
            <AgentsPreviewBannerCompact />

            {submitError && <ModalErrorBanner message={submitError} onRetry={submitPayload} />}

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="agent-name" className="text-sm text-slate-300">Nombre</label>
                <CharCounter value={name} max={MAX_NAME_LENGTH} />
              </div>
              <input
                id="agent-name"
                ref={nameInputRef}
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Soporte Técnico"
                className={`w-full px-4 py-2.5 bg-slate-700 border rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 text-sm ${
                  name.length > MAX_NAME_LENGTH ? 'border-red-500' : 'border-slate-600'
                }`}
              />
              {fieldErrors.name && <p className="text-red-500 text-xs mt-1">{fieldErrors.name}</p>}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="agent-system-prompt" className="text-sm text-slate-300">
                  Instrucciones (system prompt)
                </label>
                <CharCounter value={systemPrompt} max={MAX_SYSTEM_PROMPT_LENGTH} />
              </div>
              <textarea
                id="agent-system-prompt"
                rows={10}
                value={systemPrompt}
                onChange={(e) => setSystemPrompt(e.target.value)}
                placeholder="Eres un experto en soporte técnico..."
                className={`w-full px-4 py-2.5 bg-slate-700 border rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 text-sm resize-none ${
                  systemPrompt.length > MAX_SYSTEM_PROMPT_LENGTH ? 'border-red-500' : 'border-slate-600'
                }`}
              />
              {fieldErrors.systemPrompt && <p className="text-red-500 text-xs mt-1">{fieldErrors.systemPrompt}</p>}
            </div>

            <div className="flex items-center justify-between p-4 bg-slate-700 rounded-lg">
              <div>
                <p className="text-white font-semibold text-sm">Activo (aplicará cuando se conecte)</p>
                <p className="text-slate-400 text-xs mt-0.5">No tiene efecto en conversaciones reales todavía.</p>
              </div>
              <input
                type="checkbox"
                checked={isActive}
                onChange={() => setIsActive((prev) => !prev)}
                aria-label="Activo (aplicará cuando se conecte)"
                className="w-5 h-5 rounded accent-indigo-500 cursor-pointer"
              />
            </div>
          </div>

          <div className="flex gap-3 justify-end px-6 py-4 border-t border-slate-700">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-sm text-slate-300 hover:bg-slate-700 transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting || exceedsLimit || !name.trim() || !systemPrompt.trim()}
              className="flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:bg-indigo-800 disabled:cursor-not-allowed rounded-lg text-white font-semibold text-sm transition"
            >
              {submitting ? <Loader size={15} className="animate-spin" /> : <Save size={15} />}
              {submitting ? 'Guardando...' : 'Guardar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
