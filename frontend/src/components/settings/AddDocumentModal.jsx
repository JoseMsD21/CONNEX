/**
 * AddDocumentModal.jsx — Modal to add a new KB training document (Phase 6B).
 * Documents only support alta/baja — there is no edit flow, so this modal is
 * create-only (unlike AgentFormModal, which handles both create and edit).
 */
import React, { useState, useRef } from 'react';
import { X, Loader, Save } from 'lucide-react';
import useFocusTrap from '../../hooks/useFocusTrap';
import { CharCounter, ModalErrorBanner } from './kbTrainingHelpers';

const MAX_TITLE_LENGTH      = 200;
const MAX_CONTENT_LENGTH    = 100000;
const MAX_SOURCE_URL_LENGTH = 2048;

// Only "text" and "url" are exposed here even though the backend schema also
// accepts "pdf" — no upload flow exists yet, so offering it would be a dead end.
const SOURCE_TYPE_OPTIONS = [
  { value: 'text', label: 'Texto' },
  { value: 'url',  label: 'URL de referencia' },
];

const DEFAULT_400_MESSAGE = 'Datos inválidos. Revisa los campos e intenta de nuevo.';
const DEFAULT_500_MESSAGE = 'No se pudo guardar el documento. Intenta de nuevo.';

// Maps a backend validation message to the form field it refers to, so the
// error renders directly under the offending input instead of a generic banner.
const resolveErrorField = (message = '') => {
  if (message.includes('content')) return 'content';
  if (message.includes('sourceType')) return 'sourceType';
  return 'title'; // covers the "title" message and acts as a defensive fallback
};

// Extracts a human-readable message from either the sendError shape
// ({ error }) or a raw Fastify schema-validation error ({ message }).
const extractErrorMessage = (err, fallback) =>
  err?.response?.data?.error || err?.response?.data?.message || fallback;

/**
 * Segmented Texto/URL toggle. Implements the radiogroup keyboard pattern
 * (ArrowLeft/ArrowRight moves selection) per the accessibility requirements.
 */
function TypeToggle({ sourceType, onChange }) {
  const optionRefs = useRef([]);

  const handleKeyDown = (e, index) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const delta = e.key === 'ArrowRight' ? 1 : -1;
    const nextIndex = (index + delta + SOURCE_TYPE_OPTIONS.length) % SOURCE_TYPE_OPTIONS.length;
    onChange(SOURCE_TYPE_OPTIONS[nextIndex].value);
    optionRefs.current[nextIndex]?.focus();
  };

  return (
    <div role="radiogroup" aria-label="Tipo de documento" className="flex gap-2">
      {SOURCE_TYPE_OPTIONS.map((opt, index) => (
        <button
          key={opt.value}
          ref={(el) => { optionRefs.current[index] = el; }}
          type="button"
          role="radio"
          aria-checked={sourceType === opt.value}
          tabIndex={sourceType === opt.value ? 0 : -1}
          onClick={() => onChange(opt.value)}
          onKeyDown={(e) => handleKeyDown(e, index)}
          className={`flex-1 px-3 py-2 rounded-lg text-sm font-medium border transition ${
            sourceType === opt.value
              ? 'bg-indigo-600 border-indigo-500 text-white'
              : 'bg-slate-700 border-slate-600 text-slate-300 hover:bg-slate-600'
          }`}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

/**
 * Root modal. `onSubmit` is the hook's addDocument() function (passed down by
 * the parent tab) — this component never imports the service directly.
 */
export default function AddDocumentModal({ onSubmit, onCreated, onClose }) {
  const dialogRef    = useRef(null);
  const titleInputRef = useRef(null);

  const [title, setTitle]           = useState('');
  const [sourceType, setSourceType] = useState('text');
  const [sourceUrl, setSourceUrl]   = useState('');
  const [content, setContent]       = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState(null);
  const [submitting, setSubmitting]   = useState(false);

  useFocusTrap(dialogRef, { isOpen: true, onClose, initialFocusRef: titleInputRef });

  const exceedsLimit =
    title.length > MAX_TITLE_LENGTH ||
    content.length > MAX_CONTENT_LENGTH ||
    (sourceType === 'url' && sourceUrl.length > MAX_SOURCE_URL_LENGTH);

  const submitPayload = async () => {
    setFieldErrors({});
    setSubmitError(null);
    setSubmitting(true);
    const payload = { title, sourceType, content };
    if (sourceType === 'url' && sourceUrl) payload.sourceUrl = sourceUrl;
    try {
      const document = await onSubmit(payload);
      onCreated(document);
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
        aria-labelledby="add-document-modal-title"
        className="bg-slate-800 border border-slate-700 rounded-xl w-full max-w-lg shadow-xl"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-700">
          <h2 id="add-document-modal-title" className="text-white font-semibold text-base">
            Agregar documento
          </h2>
          <button onClick={onClose} aria-label="Cerrar" className="text-slate-400 hover:text-slate-200 transition">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="px-6 py-5 space-y-4 max-h-[70vh] overflow-y-auto">
            {submitError && <ModalErrorBanner message={submitError} onRetry={submitPayload} />}

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="doc-title" className="text-sm text-slate-300">Título</label>
                <CharCounter value={title} max={MAX_TITLE_LENGTH} />
              </div>
              <input
                id="doc-title"
                ref={titleInputRef}
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Política de devoluciones"
                className={`w-full px-4 py-2.5 bg-slate-700 border rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 text-sm ${
                  title.length > MAX_TITLE_LENGTH ? 'border-red-500' : 'border-slate-600'
                }`}
              />
              {fieldErrors.title && <p className="text-red-500 text-xs mt-1">{fieldErrors.title}</p>}
            </div>

            <div>
              <label className="block text-sm text-slate-300 mb-1.5">Tipo</label>
              <TypeToggle sourceType={sourceType} onChange={setSourceType} />
              {fieldErrors.sourceType && <p className="text-red-500 text-xs mt-1">{fieldErrors.sourceType}</p>}
            </div>

            {sourceType === 'url' && (
              <div>
                <label htmlFor="doc-source-url" className="block text-sm text-slate-300 mb-1.5">
                  URL de referencia
                </label>
                <input
                  id="doc-source-url"
                  type="url"
                  value={sourceUrl}
                  onChange={(e) => setSourceUrl(e.target.value)}
                  placeholder="https://ejemplo.com/politica-devoluciones"
                  className={`w-full px-4 py-2.5 bg-slate-700 border rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 text-sm ${
                    sourceUrl.length > MAX_SOURCE_URL_LENGTH ? 'border-red-500' : 'border-slate-600'
                  }`}
                />
                <p className="text-xs text-slate-500 mt-1">El sistema no visita esta URL.</p>
              </div>
            )}

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="doc-content" className="text-sm text-slate-300">Contenido</label>
                <CharCounter value={content} max={MAX_CONTENT_LENGTH} />
              </div>
              <textarea
                id="doc-content"
                rows={8}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Tienes 30 días para devolver un producto sin usar..."
                className={`w-full px-4 py-2.5 bg-slate-700 border rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 text-sm resize-none ${
                  content.length > MAX_CONTENT_LENGTH ? 'border-red-500' : 'border-slate-600'
                }`}
              />
              {fieldErrors.content && <p className="text-red-500 text-xs mt-1">{fieldErrors.content}</p>}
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
              disabled={submitting || exceedsLimit || !title.trim() || !content.trim()}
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
