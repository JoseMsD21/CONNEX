/**
 * AddDocumentModal.jsx — Modal to add a new KB source (Phase 6B + COMP-02).
 * Three source types share this single form via a TypeToggle: "text" and
 * "url" create a kb_documents row (onSubmitDocument); "website" creates a
 * kb_website_sources row that triggers an async crawler job on the backend
 * (onSubmitWebsiteSource). Only one of the two submit handlers ever fires
 * per submission, decided by the current sourceType.
 *
 * Documents/website sources only support alta/baja — there is no edit flow,
 * so this modal is create-only (unlike AgentFormModal, which handles both).
 */
import React, { useState, useRef } from 'react';
import { X, Loader, Save } from 'lucide-react';
import useFocusTrap from '../../hooks/useFocusTrap';
import { CharCounter, ModalErrorBanner } from './kbTrainingHelpers';

const MAX_TITLE_LENGTH      = 200;
const MAX_CONTENT_LENGTH    = 100000;
const MAX_SOURCE_URL_LENGTH = 2048;
const MIN_CRAWL_DEPTH       = 0;
const MAX_CRAWL_DEPTH       = 10;
const DEFAULT_CRAWL_DEPTH   = 3;

// Only "text" and "url" create a kb_documents row even though the backend
// schema also accepts "pdf" — no upload flow exists yet, so offering it
// would be a dead end. "website" creates a kb_website_sources row instead.
const SOURCE_TYPE_OPTIONS = [
  { value: 'text',    label: 'Texto' },
  { value: 'url',     label: 'URL de referencia' },
  { value: 'website', label: 'Sitio web' },
];

const RESYNC_SCHEDULE_OPTIONS = [
  { value: 'never',  label: 'Nunca' },
  { value: 'daily',  label: 'Diario' },
  { value: 'weekly', label: 'Semanal' },
];

const MODAL_TITLE_WEBSITE  = 'Agregar fuente de sitio web';
const MODAL_TITLE_DOCUMENT = 'Agregar documento';

const DEFAULT_400_MESSAGE = 'Datos inválidos. Revisa los campos e intenta de nuevo.';
const DEFAULT_500_MESSAGE = 'No se pudo guardar. Intenta de nuevo.';

// Splits a comma-separated glob-pattern input into a trimmed, non-empty array
// — the shape the backend's includeGlobs/excludeGlobs fields expect.
const splitGlobPatterns = (raw) => raw.split(',').map((pattern) => pattern.trim()).filter(Boolean);

// Maps a backend validation message to the form field it refers to, so the
// error renders directly under the offending input instead of a generic banner.
const resolveErrorField = (message = '', sourceType) => {
  if (message.includes('content')) return 'content';
  if (message.includes('sourceUrl')) return 'sourceUrl';
  if (message.includes('maxDepth')) return 'maxDepth';
  if (message.includes('includeGlobs')) return 'includeGlobs';
  if (message.includes('excludeGlobs')) return 'excludeGlobs';
  if (message.includes('resyncSchedule')) return 'resyncSchedule';
  if (message.includes('sourceType')) return 'sourceType';
  return sourceType === 'website' ? 'sourceUrl' : 'title'; // defensive fallback per mode
};

// Extracts a human-readable message from either the sendError shape
// ({ error }) or a raw Fastify schema-validation error ({ message }).
const extractErrorMessage = (err, fallback) =>
  err?.response?.data?.error || err?.response?.data?.message || fallback;

const buildDocumentPayload = (title, sourceType, content, sourceUrl) => {
  const payload = { title, sourceType, content };
  if (sourceType === 'url' && sourceUrl) payload.sourceUrl = sourceUrl;
  return payload;
};

const buildWebsiteSourcePayload = ({ sourceUrl, maxDepth, includeGlobsRaw, excludeGlobsRaw, resyncSchedule }) => ({
  sourceUrl,
  maxDepth: Number(maxDepth) || DEFAULT_CRAWL_DEPTH,
  includeGlobs: splitGlobPatterns(includeGlobsRaw),
  excludeGlobs: splitGlobPatterns(excludeGlobsRaw),
  resyncSchedule,
});

/**
 * Segmented Texto/URL/Sitio web toggle. Implements the radiogroup keyboard
 * pattern (ArrowLeft/ArrowRight moves selection) per the accessibility
 * requirements.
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

function TitleField({ title, onChange, error, inputRef }) {
  return (
    <div>
      <div className="flex items-center justify-between mb-1.5">
        <label htmlFor="doc-title" className="text-sm text-slate-300">Título</label>
        <CharCounter value={title} max={MAX_TITLE_LENGTH} />
      </div>
      <input
        id="doc-title"
        ref={inputRef}
        type="text"
        value={title}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Política de devoluciones"
        className={`w-full px-4 py-2.5 bg-slate-700 border rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 text-sm ${
          title.length > MAX_TITLE_LENGTH ? 'border-red-500' : 'border-slate-600'
        }`}
      />
      {error && <p className="text-red-500 text-xs mt-1">{error}</p>}
    </div>
  );
}

function ContentField({ content, onChange, error }) {
  return (
    <div>
      <div className="flex items-center justify-between mb-1.5">
        <label htmlFor="doc-content" className="text-sm text-slate-300">Contenido</label>
        <CharCounter value={content} max={MAX_CONTENT_LENGTH} />
      </div>
      <textarea
        id="doc-content"
        rows={8}
        value={content}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Tienes 30 días para devolver un producto sin usar..."
        className={`w-full px-4 py-2.5 bg-slate-700 border rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 text-sm resize-none ${
          content.length > MAX_CONTENT_LENGTH ? 'border-red-500' : 'border-slate-600'
        }`}
      />
      {error && <p className="text-red-500 text-xs mt-1">{error}</p>}
    </div>
  );
}

function UrlReferenceField({ sourceUrl, onChange }) {
  return (
    <div>
      <label htmlFor="doc-source-url" className="block text-sm text-slate-300 mb-1.5">
        URL de referencia
      </label>
      <input
        id="doc-source-url"
        type="url"
        value={sourceUrl}
        onChange={(e) => onChange(e.target.value)}
        placeholder="https://ejemplo.com/politica-devoluciones"
        className={`w-full px-4 py-2.5 bg-slate-700 border rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 text-sm ${
          sourceUrl.length > MAX_SOURCE_URL_LENGTH ? 'border-red-500' : 'border-slate-600'
        }`}
      />
      <p className="text-xs text-slate-500 mt-1">El sistema no visita esta URL.</p>
    </div>
  );
}

function SourceUrlField({ sourceUrl, onChange, error }) {
  return (
    <div>
      <label htmlFor="site-source-url" className="block text-sm text-slate-300 mb-1.5">
        URL del sitio
      </label>
      <input
        id="site-source-url"
        type="url"
        value={sourceUrl}
        onChange={(e) => onChange(e.target.value)}
        placeholder="https://miempresa.com/sitemap.xml o https://miempresa.com"
        className={`w-full px-4 py-2.5 bg-slate-700 border rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 text-sm ${
          sourceUrl.length > MAX_SOURCE_URL_LENGTH ? 'border-red-500' : 'border-slate-600'
        }`}
      />
      {error && <p className="text-red-500 text-xs mt-1">{error}</p>}
    </div>
  );
}

function MaxDepthField({ maxDepth, onChange, error }) {
  return (
    <div>
      <label htmlFor="site-max-depth" className="block text-sm text-slate-300 mb-1.5">
        Profundidad máxima de rastreo
      </label>
      <input
        id="site-max-depth"
        type="number"
        min={MIN_CRAWL_DEPTH}
        max={MAX_CRAWL_DEPTH}
        value={maxDepth}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-4 py-2.5 bg-slate-700 border border-slate-600 rounded-lg text-white focus:outline-none focus:border-indigo-500 text-sm"
      />
      <p className="text-xs text-slate-500 mt-1">
        Profundidad máxima de rastreo (páginas enlazadas desde la raíz).
      </p>
      {error && <p className="text-red-500 text-xs mt-1">{error}</p>}
    </div>
  );
}

function GlobPatternField({ id, label, value, onChange, placeholder, error }) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm text-slate-300 mb-1.5">{label}</label>
      <input
        id={id}
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={`w-full px-4 py-2.5 bg-slate-700 border rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 text-sm ${
          error ? 'border-red-500' : 'border-slate-600'
        }`}
      />
      <p className="text-xs text-slate-500 mt-1">Patrones separados por coma.</p>
      {error && <p className="text-red-500 text-xs mt-1">{error}</p>}
    </div>
  );
}

function ResyncScheduleField({ resyncSchedule, onChange, error }) {
  return (
    <div>
      <label htmlFor="site-resync-schedule" className="block text-sm text-slate-300 mb-1.5">
        Resincronización
      </label>
      <select
        id="site-resync-schedule"
        value={resyncSchedule}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-4 py-2.5 bg-slate-700 border border-slate-600 rounded-lg text-white focus:outline-none focus:border-indigo-500 text-sm"
      >
        {RESYNC_SCHEDULE_OPTIONS.map((opt) => (
          <option key={opt.value} value={opt.value}>{opt.label}</option>
        ))}
      </select>
      {error && <p className="text-red-500 text-xs mt-1">{error}</p>}
    </div>
  );
}

function WebsiteSourceFields({
  sourceUrl, setSourceUrl,
  maxDepth, setMaxDepth,
  includeGlobsRaw, setIncludeGlobsRaw,
  excludeGlobsRaw, setExcludeGlobsRaw,
  resyncSchedule, setResyncSchedule,
  fieldErrors,
}) {
  return (
    <>
      <SourceUrlField sourceUrl={sourceUrl} onChange={setSourceUrl} error={fieldErrors.sourceUrl} />
      <MaxDepthField maxDepth={maxDepth} onChange={setMaxDepth} error={fieldErrors.maxDepth} />
      <GlobPatternField
        id="site-include-globs"
        label="Incluir patrones (opcional)"
        value={includeGlobsRaw}
        onChange={setIncludeGlobsRaw}
        placeholder="/blog/*, /docs/*"
        error={fieldErrors.includeGlobs}
      />
      <GlobPatternField
        id="site-exclude-globs"
        label="Excluir patrones (opcional)"
        value={excludeGlobsRaw}
        onChange={setExcludeGlobsRaw}
        placeholder="/admin/*, /login"
        error={fieldErrors.excludeGlobs}
      />
      <ResyncScheduleField resyncSchedule={resyncSchedule} onChange={setResyncSchedule} error={fieldErrors.resyncSchedule} />
    </>
  );
}

/**
 * Root modal. `onSubmitDocument`/`onSubmitWebsiteSource` are the hooks'
 * addDocument()/addSource() functions (passed down by the parent tab) — this
 * component never imports a service directly. `initialSourceType` lets a
 * caller open the modal pre-set to a given mode (e.g. the website-sources
 * section's own "Agregar" CTA opens straight into "website").
 */
export default function AddDocumentModal({
  onSubmitDocument,
  onSubmitWebsiteSource,
  onDocumentCreated,
  onWebsiteSourceCreated,
  onClose,
  initialSourceType = 'text',
}) {
  const dialogRef     = useRef(null);
  const titleInputRef = useRef(null);

  const [title, setTitle]           = useState('');
  const [sourceType, setSourceType] = useState(initialSourceType);
  const [sourceUrl, setSourceUrl]   = useState('');
  const [content, setContent]       = useState('');
  const [maxDepth, setMaxDepth]                 = useState(String(DEFAULT_CRAWL_DEPTH));
  const [includeGlobsRaw, setIncludeGlobsRaw]   = useState('');
  const [excludeGlobsRaw, setExcludeGlobsRaw]   = useState('');
  const [resyncSchedule, setResyncSchedule]     = useState('never');
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState(null);
  const [submitting, setSubmitting]   = useState(false);

  useFocusTrap(dialogRef, { isOpen: true, onClose, initialFocusRef: titleInputRef });

  const isWebsiteMode = sourceType === 'website';

  const exceedsLimit =
    title.length > MAX_TITLE_LENGTH ||
    content.length > MAX_CONTENT_LENGTH ||
    ((sourceType === 'url' || isWebsiteMode) && sourceUrl.length > MAX_SOURCE_URL_LENGTH);

  const submitDisabled = submitting || (isWebsiteMode
    ? !sourceUrl.trim() || sourceUrl.length > MAX_SOURCE_URL_LENGTH
    : exceedsLimit || !title.trim() || !content.trim());

  const submitPayload = async () => {
    setFieldErrors({});
    setSubmitError(null);
    setSubmitting(true);
    try {
      if (isWebsiteMode) {
        const source = await onSubmitWebsiteSource(
          buildWebsiteSourcePayload({ sourceUrl, maxDepth, includeGlobsRaw, excludeGlobsRaw, resyncSchedule })
        );
        onWebsiteSourceCreated(source);
      } else {
        const document = await onSubmitDocument(buildDocumentPayload(title, sourceType, content, sourceUrl));
        onDocumentCreated(document);
      }
    } catch (err) {
      if (err?.response?.status === 400) {
        const message = extractErrorMessage(err, DEFAULT_400_MESSAGE);
        setFieldErrors({ [resolveErrorField(message, sourceType)]: message });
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

  const modalTitle = isWebsiteMode ? MODAL_TITLE_WEBSITE : MODAL_TITLE_DOCUMENT;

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
            {modalTitle}
          </h2>
          <button onClick={onClose} aria-label="Cerrar" className="text-slate-400 hover:text-slate-200 transition">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="px-6 py-5 space-y-4 max-h-[70vh] overflow-y-auto">
            {submitError && <ModalErrorBanner message={submitError} onRetry={submitPayload} />}

            {!isWebsiteMode && (
              <TitleField title={title} onChange={setTitle} error={fieldErrors.title} inputRef={titleInputRef} />
            )}

            <div>
              <label className="block text-sm text-slate-300 mb-1.5">Tipo</label>
              <TypeToggle sourceType={sourceType} onChange={setSourceType} />
              {fieldErrors.sourceType && <p className="text-red-500 text-xs mt-1">{fieldErrors.sourceType}</p>}
            </div>

            {sourceType === 'url' && <UrlReferenceField sourceUrl={sourceUrl} onChange={setSourceUrl} />}

            {isWebsiteMode && (
              <WebsiteSourceFields
                sourceUrl={sourceUrl} setSourceUrl={setSourceUrl}
                maxDepth={maxDepth} setMaxDepth={setMaxDepth}
                includeGlobsRaw={includeGlobsRaw} setIncludeGlobsRaw={setIncludeGlobsRaw}
                excludeGlobsRaw={excludeGlobsRaw} setExcludeGlobsRaw={setExcludeGlobsRaw}
                resyncSchedule={resyncSchedule} setResyncSchedule={setResyncSchedule}
                fieldErrors={fieldErrors}
              />
            )}

            {!isWebsiteMode && (
              <ContentField content={content} onChange={setContent} error={fieldErrors.content} />
            )}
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
              disabled={submitDisabled}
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
