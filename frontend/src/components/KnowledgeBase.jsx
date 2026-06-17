/**
 * KnowledgeBase.jsx — View for managing knowledge base articles.
 *
 * Features:
 *   - List articles in a responsive grid with search (debounced 300ms)
 *   - Create / edit article in a modal (title, content, category)
 *   - Optimistic UI: new article appears immediately after POST success
 *   - Toast notification on create / edit / delete success
 *   - Soft-delete with confirmation
 *   - Empty state using the shared EmptyStateWithCTA component
 */
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Plus, Search, Edit2, Trash2, BookOpen, Loader, X, AlertTriangle, CheckCircle } from 'lucide-react';
import {
  getArticles,
  createArticle,
  updateArticle,
  deleteArticle,
  searchArticles,
} from '../services/knowledgeBaseService';
import EmptyStateWithCTA from './EmptyStateWithCTA';

const DEBOUNCE_MS = 300;
const TOAST_DURATION_MS = 3000;

// ─── Toast notification ───────────────────────────────────────────────────────

function Toast({ message, onDismiss }) {
  return (
    <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2 bg-gray-800 border border-green-700 text-green-300 text-sm px-4 py-3 rounded-lg shadow-xl animate-in slide-in-from-bottom-2">
      <CheckCircle size={16} className="shrink-0" />
      <span>{message}</span>
      <button onClick={onDismiss} className="ml-2 text-gray-400 hover:text-white transition">
        <X size={14} />
      </button>
    </div>
  );
}

// ─── Article card ─────────────────────────────────────────────────────────────

function ArticleCard({ article, onEdit, onDelete }) {
  return (
    <div className="bg-gray-800 rounded-lg p-4 border border-gray-700 flex flex-col gap-2">
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-white font-medium text-sm leading-snug flex-1">{article.title}</h3>
        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={() => onEdit(article)}
            className="p-1.5 rounded hover:bg-gray-700 text-gray-400 hover:text-white transition"
            aria-label="Editar"
          >
            <Edit2 size={14} />
          </button>
          <button
            onClick={() => onDelete(article)}
            className="p-1.5 rounded hover:bg-red-900/40 text-gray-400 hover:text-red-400 transition"
            aria-label="Eliminar"
          >
            <Trash2 size={14} />
          </button>
        </div>
      </div>

      {article.category && (
        <span className="self-start bg-blue-900 text-blue-300 text-xs px-2 py-0.5 rounded">
          {article.category}
        </span>
      )}

      <p className="text-gray-400 text-xs line-clamp-2">{article.content}</p>

      <p className="text-gray-500 text-xs mt-auto">
        {article.updatedAt
          ? new Date(article.updatedAt).toLocaleDateString('es-CO')
          : new Date(article.createdAt).toLocaleDateString('es-CO')}
      </p>
    </div>
  );
}

// ─── Article modal (create / edit) ────────────────────────────────────────────

const EMPTY_FORM = { title: '', content: '', category: '' };

/**
 * ArticleModal calls onSaved(savedArticle) passing the full article object
 * returned by the API so the parent can update the list optimistically.
 */
function ArticleModal({ article, onClose, onSaved }) {
  const [form, setForm] = useState(
    article ? { title: article.title, content: article.content, category: article.category || '' } : EMPTY_FORM
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const isEditing = Boolean(article);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) { setError('El título es obligatorio.'); return; }
    if (!form.content.trim()) { setError('El contenido es obligatorio.'); return; }

    setSaving(true);
    setError(null);
    try {
      let savedArticle;
      if (isEditing) {
        // PUT returns { article: updatedArticle }
        const res = await updateArticle(article.id, form);
        savedArticle = res?.article ?? { ...article, ...form, updatedAt: new Date().toISOString() };
      } else {
        // POST returns { article: newArticle }
        const res = await createArticle(form);
        savedArticle = res?.article ?? { ...form, id: crypto.randomUUID(), createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
      }
      onSaved(savedArticle, isEditing);
    } catch (_err) {
      setError('No se pudo guardar el artículo. Intenta de nuevo.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
      <div className="bg-gray-800 border border-gray-700 rounded-xl w-full max-w-lg shadow-xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-700">
          <h2 className="text-white font-semibold text-base">
            {isEditing ? 'Editar artículo' : 'Nuevo artículo'}
          </h2>
          <button onClick={onClose} className="text-gray-400 hover:text-white transition">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <p className="text-red-400 text-sm bg-red-900/30 border border-red-700 rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-300 mb-1.5">
              Título <span className="text-red-400">*</span>
            </label>
            <input
              type="text"
              name="title"
              value={form.title}
              onChange={handleChange}
              placeholder="Ej: Política de devoluciones"
              className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 text-sm"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-300 mb-1.5">
              Contenido <span className="text-red-400">*</span>
            </label>
            <textarea
              name="content"
              value={form.content}
              onChange={handleChange}
              rows={6}
              placeholder="Escribe el contenido del artículo aquí..."
              className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 text-sm resize-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-300 mb-1.5">Categoría</label>
            <input
              type="text"
              name="category"
              value={form.category}
              onChange={handleChange}
              placeholder="Ej: políticas, precios, soporte"
              className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 text-sm"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm text-gray-300 hover:text-white hover:bg-gray-700 rounded-lg transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex items-center gap-2 px-5 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-800 disabled:cursor-not-allowed text-white rounded-lg text-sm font-semibold transition"
            >
              {saving && <Loader size={14} className="animate-spin" />}
              {saving ? 'Guardando...' : isEditing ? 'Guardar cambios' : 'Crear artículo'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ─── Delete-confirmation modal ─────────────────────────────────────────────────

function DeleteConfirmModal({ articleTitle, onConfirm, onCancel }) {
  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
      <div className="bg-gray-800 border border-gray-700 rounded-xl w-full max-w-sm shadow-xl p-6 space-y-4">
        <div className="flex items-center gap-2 text-red-400">
          <AlertTriangle size={18} />
          <h2 className="text-white font-semibold text-base">Eliminar artículo</h2>
        </div>
        <p className="text-gray-300 text-sm">
          ¿Estás seguro de eliminar <span className="text-white font-medium">"{articleTitle}"</span>?
          Esta acción no se puede deshacer.
        </p>
        <div className="flex gap-3 pt-1">
          <button
            onClick={onCancel}
            className="flex-1 py-2 bg-gray-700 hover:bg-gray-600 text-gray-300 rounded-lg text-sm font-semibold transition"
          >
            Cancelar
          </button>
          <button
            onClick={onConfirm}
            className="flex-1 py-2 bg-red-700 hover:bg-red-600 text-white rounded-lg text-sm font-semibold transition"
          >
            Eliminar
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function KnowledgeBase() {
  const [articles, setArticles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [modalArticle, setModalArticle] = useState(undefined); // undefined = closed, null = new
  const [deleteConfirm, setDeleteConfirm] = useState({ show: false, article: null });
  const [toast, setToast] = useState(null); // { message: string }
  const debounceRef = useRef(null);
  const toastTimerRef = useRef(null);

  // Load articles with cancellation guard to prevent setState on unmounted component
  const loadArticles = useCallback(async (signal) => {
    setLoading(true);
    setError(null);
    try {
      const res = await getArticles();
      // apiClient interceptor returns response.data (the raw HTTP body).
      // sendSuccess spreads the payload at top level: { success, items, total, timestamp }.
      // Access items directly — there is no nested .data wrapper.
      const items = Array.isArray(res?.items) ? res.items : [];
      if (!signal?.cancelled) setArticles(items);
    } catch (_err) {
      if (!signal?.cancelled) setError('No se pudieron cargar los artículos.');
    } finally {
      if (!signal?.cancelled) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const signal = { cancelled: false };
    loadArticles(signal);
    return () => { signal.cancelled = true; };
  }, [loadArticles]);

  // Auto-dismiss toast after TOAST_DURATION_MS milliseconds
  const showToast = useCallback((message) => {
    clearTimeout(toastTimerRef.current);
    setToast({ message });
    toastTimerRef.current = setTimeout(() => setToast(null), TOAST_DURATION_MS);
  }, []);

  useEffect(() => () => clearTimeout(toastTimerRef.current), []);

  // Debounced search
  const handleSearchChange = (e) => {
    const query = e.target.value;
    setSearchQuery(query);
    clearTimeout(debounceRef.current);

    if (!query.trim()) {
      loadArticles({});
      return;
    }

    debounceRef.current = setTimeout(async () => {
      setIsSearching(true);
      try {
        const res = await searchArticles(query.trim());
        // Search endpoint returns { success, articles: [...], total, timestamp }
        // (sendSuccess spreads payload at top level — no .data wrapper).
        const found = Array.isArray(res?.articles) ? res.articles : [];
        setArticles(found);
      } catch (_err) {
        setError('Error en la búsqueda.');
      } finally {
        setIsSearching(false);
      }
    }, DEBOUNCE_MS);
  };

  const handleDelete = (article) => {
    setDeleteConfirm({ show: true, article });
  };

  const handleDeleteConfirmed = async () => {
    const article = deleteConfirm.article;
    setDeleteConfirm({ show: false, article: null });
    try {
      await deleteArticle(article.id);
      setArticles((prev) => prev.filter((a) => a.id !== article.id));
      showToast('Artículo eliminado correctamente.');
    } catch (_err) {
      setError('No se pudo eliminar el artículo.');
    }
  };

  const handleDeleteCancelled = () => {
    setDeleteConfirm({ show: false, article: null });
  };

  /**
   * Called by ArticleModal after a successful POST or PUT.
   * savedArticle is the full article object returned by the API.
   * wasEditing distinguishes create (prepend) from update (replace in place).
   */
  const handleModalSaved = (savedArticle, wasEditing) => {
    setModalArticle(undefined);

    if (wasEditing) {
      // Replace the updated article in the existing list without a network round-trip
      setArticles((prev) => prev.map((a) => (a.id === savedArticle.id ? savedArticle : a)));
      showToast('Artículo actualizado correctamente.');
    } else {
      // Prepend the new article so it appears at the top immediately
      setArticles((prev) => [savedArticle, ...prev]);
      showToast('Artículo creado correctamente.');
    }
  };

  return (
    <div className="p-6 space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <BookOpen size={22} className="text-blue-400" />
          <h1 className="text-xl font-bold text-white">Base de conocimiento</h1>
        </div>
        <button
          onClick={() => setModalArticle(null)}
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-semibold transition"
        >
          <Plus size={16} />
          Nuevo artículo
        </button>
      </div>

      {/* Search */}
      <div className="relative">
        <Search size={16} className="absolute left-3 top-2.5 text-gray-400" />
        <input
          type="text"
          value={searchQuery}
          onChange={handleSearchChange}
          placeholder="Buscar artículos..."
          className="w-full bg-gray-800 border border-gray-700 rounded-lg pl-9 pr-4 py-2 text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 text-sm"
        />
        {isSearching && (
          <Loader size={14} className="absolute right-3 top-2.5 text-gray-400 animate-spin" />
        )}
      </div>

      {/* Error */}
      {error && (
        <p className="text-red-400 text-sm bg-red-900/20 border border-red-700/50 rounded-lg px-3 py-2">
          {error}
        </p>
      )}

      {/* Content */}
      {loading ? (
        <div className="flex items-center gap-2 text-gray-400 py-10 justify-center">
          <Loader size={18} className="animate-spin" />
          Cargando artículos...
        </div>
      ) : articles.length === 0 ? (
        <EmptyStateWithCTA
          icon={BookOpen}
          title={searchQuery ? 'Sin resultados' : 'Base de conocimiento vacía'}
          subtitle={
            searchQuery
              ? `No se encontraron artículos para "${searchQuery}".`
              : 'Agrega artículos para que la IA los use al responder preguntas frecuentes.'
          }
          ctaLabel={searchQuery ? undefined : 'Crear primer artículo'}
          onCTA={searchQuery ? undefined : () => setModalArticle(null)}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {articles.map((article) => (
            <ArticleCard
              key={article.id}
              article={article}
              onEdit={(a) => setModalArticle(a)}
              onDelete={handleDelete}
            />
          ))}
        </div>
      )}

      {/* Article modal */}
      {modalArticle !== undefined && (
        <ArticleModal
          article={modalArticle}
          onClose={() => setModalArticle(undefined)}
          onSaved={handleModalSaved}
        />
      )}

      {/* Delete confirmation modal */}
      {deleteConfirm.show && (
        <DeleteConfirmModal
          articleTitle={deleteConfirm.article?.title}
          onConfirm={handleDeleteConfirmed}
          onCancel={handleDeleteCancelled}
        />
      )}

      {/* Toast notification */}
      {toast && (
        <Toast
          message={toast.message}
          onDismiss={() => { clearTimeout(toastTimerRef.current); setToast(null); }}
        />
      )}
    </div>
  );
}
