import React, { useState, useEffect, useRef, useCallback } from 'react';
import { X, Search, ChevronLeft, ChevronRight, AlertTriangle, CheckCircle, Loader, Users } from 'lucide-react';
import campaignService from '../../services/campaignService';
import contactsService from '../../services/contactsService';
import useFocusTrap from '../../hooks/useFocusTrap';

const RECIPIENTS_PAGE_SIZE = 20;
const MAX_RECIPIENTS_PER_CALL = 2000;
const SEARCH_DEBOUNCE_MS = 300;

// Loads one page of tenant contacts, optionally filtered by search term.
const fetchContactsPage = (page, search) => {
  const params = { page, pageSize: RECIPIENTS_PAGE_SIZE };
  if (search) params.search = search;
  return contactsService.getContacts(params);
};

// Informational banner (never an error) shown when some selected contacts were
// excluded server-side for lacking a connected WhatsApp channel.
function SkippedNoticeBanner({ count }) {
  if (!count) return null;
  return (
    <div className="flex items-start gap-2 p-3 rounded-lg text-sm bg-amber-950/40 border border-amber-700/40 text-amber-500">
      <AlertTriangle size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
      <span>
        {count} contacto{count !== 1 ? 's' : ''} excluido{count !== 1 ? 's' : ''} por no tener WhatsApp conectado.
      </span>
    </div>
  );
}

function AddedSuccessBanner({ result }) {
  if (!result) return null;
  return (
    <div className="flex items-start gap-2 p-3 rounded-lg text-sm bg-emerald-950/40 border border-emerald-700/40 text-emerald-500">
      <CheckCircle size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
      <span>
        {result.added} contacto{result.added !== 1 ? 's' : ''} agregado{result.added !== 1 ? 's' : ''}.
        Total de destinatarios: {result.recipientCount}.
      </span>
    </div>
  );
}

function ContactCheckboxRow({ contact, checked, onToggle }) {
  return (
    <label className="flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-slate-700/50 cursor-pointer transition">
      <input
        type="checkbox"
        checked={checked}
        onChange={() => onToggle(contact.id)}
        className="w-4 h-4 rounded border-slate-600 bg-slate-900 text-indigo-600 focus:ring-2 focus:ring-indigo-500 focus:ring-offset-0"
      />
      <div className="min-w-0 flex-1">
        <p className="text-sm text-slate-100 truncate">{contact.name || 'Sin nombre'}</p>
        <p className="text-xs text-slate-500 truncate">{contact.phone || contact.email || '—'}</p>
      </div>
    </label>
  );
}

function ContactsPagination({ page, totalPages, onPrev, onNext }) {
  return (
    <div className="flex items-center justify-between pt-2 text-xs text-slate-400">
      <span>Página {page + 1} de {totalPages}</span>
      <div className="flex gap-1">
        <button
          type="button"
          onClick={onPrev}
          disabled={page === 0}
          aria-label="Página anterior"
          className="p-1.5 rounded-md hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition"
        >
          <ChevronLeft size={14} />
        </button>
        <button
          type="button"
          onClick={onNext}
          disabled={page >= totalPages - 1}
          aria-label="Página siguiente"
          className="p-1.5 rounded-md hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition"
        >
          <ChevronRight size={14} />
        </button>
      </div>
    </div>
  );
}

// Loads and renders the checklist body: loading state, error state, empty
// state, or the list of contacts with checkboxes. Kept separate from the
// modal shell so CampaignRecipientsModal itself stays under the 30-line limit.
function ContactsChecklist({ contacts, loading, error, selectedIds, onToggle }) {
  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 h-40 text-slate-400 text-sm">
        <Loader size={16} className="animate-spin" />Cargando contactos...
      </div>
    );
  }
  if (error) {
    return (
      <div className="p-3 rounded-lg bg-red-950/40 border border-red-700/40 text-red-400 text-sm">
        {error}
      </div>
    );
  }
  if (contacts.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 py-10 text-slate-500 text-sm">
        <Users size={28} aria-hidden="true" />
        No se encontraron contactos.
      </div>
    );
  }
  return (
    <div className="max-h-64 overflow-y-auto space-y-0.5 border border-slate-700 rounded-lg p-1.5">
      {contacts.map((contact) => (
        <ContactCheckboxRow
          key={contact.id}
          contact={contact}
          checked={selectedIds.has(contact.id)}
          onToggle={onToggle}
        />
      ))}
    </div>
  );
}

// Validates the current selection before calling the API.
// Returns an error message string, or null when the selection is valid.
const validateSelection = (selectedIds) => {
  if (selectedIds.size === 0) return 'Selecciona al menos un contacto';
  if (selectedIds.size > MAX_RECIPIENTS_PER_CALL) {
    return `Puedes agregar máximo ${MAX_RECIPIENTS_PER_CALL} contactos por vez`;
  }
  return null;
};

// Modal to select tenant contacts and add them as recipients of a draft campaign
// (GAP-CAMPAIGNS-01). Reopens for both a freshly created campaign and an
// existing draft (via the Users icon in CampaignRow).
//
// campaign: { id, name } — the draft campaign to add recipients to.
// onRecipientsAdded(campaignId, recipientCount): called after a successful add
// so the parent list can refresh recipientCount without a full reload.
export default function CampaignRecipientsModal({ campaign, onClose, onRecipientsAdded }) {
  const [contacts, setContacts] = useState([]);
  const [loadingContacts, setLoadingContacts] = useState(true);
  const [contactsError, setContactsError] = useState(null);
  const [page, setPage] = useState(0);
  const [totalContacts, setTotalContacts] = useState(0);
  const [searchInput, setSearchInput] = useState('');
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const [lastResult, setLastResult] = useState(null);
  const dialogRef = useRef(null);
  const searchInputRef = useRef(null);

  useFocusTrap(dialogRef, { isOpen: true, onClose, initialFocusRef: searchInputRef });

  // Reset to the first page whenever the search term changes.
  useEffect(() => {
    setPage(0);
  }, [searchInput]);

  // Debounced load of the current page/search — mirrors Contacts.jsx pattern.
  useEffect(() => {
    let cancelled = false;
    const trimmedSearch = searchInput.trim();
    const timer = setTimeout(async () => {
      setLoadingContacts(true);
      try {
        const res = await fetchContactsPage(page, trimmedSearch);
        if (cancelled) return;
        setContacts(res?.items || []);
        setTotalContacts(res?.total || 0);
        setContactsError(null);
      } catch (err) {
        if (!cancelled) setContactsError(err.message || 'No se pudieron cargar los contactos');
      } finally {
        if (!cancelled) setLoadingContacts(false);
      }
    }, SEARCH_DEBOUNCE_MS);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [page, searchInput]);

  const toggleContact = useCallback((contactId) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(contactId)) next.delete(contactId);
      else next.add(contactId);
      return next;
    });
  }, []);

  const totalPages = Math.max(1, Math.ceil(totalContacts / RECIPIENTS_PAGE_SIZE));

  const handleSubmit = async () => {
    const validationError = validateSelection(selectedIds);
    if (validationError) {
      setSubmitError(validationError);
      return;
    }
    setSubmitting(true);
    setSubmitError(null);
    try {
      const contactIds = Array.from(selectedIds);
      const result = await campaignService.addRecipients(campaign.id, contactIds);
      setLastResult(result);
      setSelectedIds(new Set());
      onRecipientsAdded(campaign.id, result?.recipientCount ?? 0);
    } catch (err) {
      setSubmitError(err.message || 'No se pudieron agregar los destinatarios');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={`Agregar destinatarios a ${campaign.name}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
    >
      <div className="w-full max-w-lg bg-slate-800 rounded-xl shadow-2xl border border-slate-700 flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-700">
          <div>
            <h2 className="text-base font-semibold text-slate-100">Agregar destinatarios</h2>
            <p className="text-xs text-slate-500 mt-0.5 truncate max-w-xs">{campaign.name}</p>
          </div>
          <button
            onClick={onClose}
            aria-label="Cerrar modal de destinatarios"
            className="p-1.5 rounded-lg hover:bg-slate-700 text-slate-400 hover:text-white transition"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          <div className="relative">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Buscar contacto por nombre, teléfono o correo..."
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-slate-900 border border-slate-600 text-slate-100 text-sm placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
            />
          </div>

          <ContactsChecklist
            contacts={contacts}
            loading={loadingContacts}
            error={contactsError}
            selectedIds={selectedIds}
            onToggle={toggleContact}
          />

          {!loadingContacts && !contactsError && contacts.length > 0 && (
            <ContactsPagination
              page={page}
              totalPages={totalPages}
              onPrev={() => setPage((p) => Math.max(0, p - 1))}
              onNext={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
            />
          )}

          <p className="text-sm text-slate-400">
            {selectedIds.size} contacto{selectedIds.size !== 1 ? 's' : ''} seleccionado{selectedIds.size !== 1 ? 's' : ''}
          </p>

          <AddedSuccessBanner result={lastResult} />
          <SkippedNoticeBanner count={lastResult?.skippedNoWhatsAppChannel} />

          {submitError && (
            <p className="text-sm text-red-400 bg-red-950/40 border border-red-700/40 rounded-md px-3 py-2">
              {submitError}
            </p>
          )}
        </div>

        {/* Footer */}
        <div className="flex justify-end gap-3 px-6 py-4 border-t border-slate-700">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-sm font-medium text-slate-300 hover:bg-slate-700 transition"
          >
            Cerrar
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={submitting || selectedIds.size === 0}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium transition disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {submitting ? <Loader size={14} className="animate-spin" /> : <Users size={14} aria-hidden="true" />}
            {submitting ? 'Agregando...' : 'Agregar destinatarios'}
          </button>
        </div>
      </div>
    </div>
  );
}
