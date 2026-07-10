import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useAutoAnimate } from '@formkit/auto-animate/react';
import { Plus, Mail, Phone, Users, XCircle, Pencil, Trash2, ChevronLeft, ChevronRight } from 'lucide-react';
import { contactsService } from '../../services/contactsService';
import EmptyStateWithCTA from './EmptyStateWithCTA';
import SkeletonRow, { SKELETON_AVATAR_SIZE_LG } from '../ui/SkeletonRow';
import { MOCK_CONTACTS } from '../../data/mockConversations';

const EMPTY_FORM = { name: '', email: '', phone: '', company: '', notes: '' };

// Number of contacts fetched per page — mirrors the backend default pageSize
const CONTACTS_PAGE_SIZE = 20;

// Number of placeholder rows shown while the contact list is loading —
// mirrors CONTACTS_PAGE_SIZE's typical first-page fill without overshooting.
const CONTACTS_SKELETON_ROW_COUNT = 8;

// Debounce delay before querying the server when searchTerm changes,
// consistent with the pattern used in KnowledgeBase.jsx
const SEARCH_DEBOUNCE_MS = 300;

const buildAvatar = (name) =>
  (name || 'X').split(' ').slice(0, 2).map(w => w[0] || '').join('').toUpperCase() || 'X';

const INPUT_FIELDS = [
  { name: 'name',    label: 'Nombre completo *', type: 'text',  placeholder: 'Pedro Rojas' },
  { name: 'email',   label: 'Correo electrónico', type: 'email', placeholder: 'pedro@empresa.com' },
  { name: 'phone',   label: 'Teléfono',           type: 'tel',   placeholder: '+57 300 123 4567' },
  { name: 'company', label: 'Empresa',             type: 'text',  placeholder: 'Mi Empresa S.A.S.' },
];

function ContactItem({ contact, isSelected, onSelect }) {
  return (
    <div
      onClick={() => onSelect(contact)}
      className={`p-4 border-b border-slate-800 cursor-pointer transition ${
        isSelected ? 'bg-slate-800' : 'hover:bg-slate-800/50'
      }`}
    >
      <div className="flex items-start gap-3">
        <div className="w-12 h-12 bg-gradient-to-br from-purple-400 to-purple-600 rounded-full flex items-center justify-center text-white font-semibold shrink-0">
          {buildAvatar(contact.name)}
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="font-semibold text-white truncate">{contact.name}</h3>
          <p className="text-sm text-slate-400 truncate">{contact.company || '—'}</p>
          {contact.email && <p className="text-xs text-slate-500 truncate mt-0.5">{contact.email}</p>}
        </div>
      </div>
    </div>
  );
}

function ContactDetail({ contact, onEdit, onDelete, isDeleting }) {
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const fields = [
    { label: 'Correo Electrónico', value: contact.email },
    { label: 'Teléfono',           value: contact.phone },
    { label: 'Empresa',            value: contact.company },
    { label: 'Notas',              value: contact.notes },
    { label: 'Creado', value: contact.createdAt ? new Date(contact.createdAt).toLocaleDateString('es-CO') : null },
  ];

  const handleConfirmDelete = () => {
    setConfirmingDelete(false);
    onDelete();
  };

  return (
    <div className="flex-1 flex flex-col bg-slate-800">
      <div className="p-6 border-b border-slate-700">
        <div className="flex items-start gap-4">
          <div className="w-16 h-16 bg-gradient-to-br from-purple-400 to-purple-600 rounded-full flex items-center justify-center text-white font-bold text-xl shrink-0">
            {buildAvatar(contact.name)}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-3 mb-1">
              <h2 className="text-2xl font-bold text-white">{contact.name}</h2>
              {confirmingDelete ? (
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-sm text-slate-400">¿Eliminar contacto?</span>
                  <button
                    onClick={handleConfirmDelete}
                    disabled={isDeleting}
                    className="px-3 py-1.5 bg-red-600 hover:bg-red-700 disabled:opacity-50 rounded-lg text-white text-sm font-semibold transition"
                  >
                    {isDeleting ? 'Eliminando...' : 'Sí, eliminar'}
                  </button>
                  <button
                    onClick={() => setConfirmingDelete(false)}
                    className="px-3 py-1.5 bg-slate-700 hover:bg-slate-600 rounded-lg text-slate-300 text-sm transition"
                  >
                    Cancelar
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={onEdit}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-700 hover:bg-slate-600 rounded-lg text-slate-300 text-sm transition"
                  >
                    <Pencil size={14} />Editar
                  </button>
                  <button
                    onClick={() => setConfirmingDelete(true)}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-red-900/40 hover:bg-red-800/60 rounded-lg text-red-400 text-sm transition"
                  >
                    <Trash2 size={14} />Eliminar
                  </button>
                </div>
              )}
            </div>
            {contact.company && <p className="text-slate-400 mb-3">{contact.company}</p>}
            <div className="flex flex-wrap gap-2">
              {contact.email && (
                <a href={`mailto:${contact.email}`} className="flex items-center gap-2 px-3 py-1.5 bg-slate-700 hover:bg-slate-600 rounded-lg text-white text-sm transition">
                  <Mail size={14} />{contact.email}
                </a>
              )}
              {contact.phone && (
                <a href={`tel:${contact.phone}`} className="flex items-center gap-2 px-3 py-1.5 bg-slate-700 hover:bg-slate-600 rounded-lg text-white text-sm transition">
                  <Phone size={14} />{contact.phone}
                </a>
              )}
            </div>
          </div>
        </div>
      </div>
      <div className="p-6 space-y-4">
        {fields.filter(f => f.value).map(({ label, value }) => (
          <div key={label}>
            <p className="text-sm text-slate-400 mb-0.5">{label}</p>
            <p className="text-slate-200">{value}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

function ContactForm({ title, initialValues, submitLabel, onCancel, onSubmit }) {
  const [form, setForm]     = useState(initialValues);
  const [saving, setSaving] = useState(false);
  const [error, setError]   = useState(null);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    if (!form.name.trim()) { setError('El nombre es obligatorio.'); return; }
    setSaving(true);
    try {
      await onSubmit(form);
    } catch (err) {
      setError(err.response?.data?.error || 'Error al guardar el contacto.');
      setSaving(false);
    }
  };

  return (
    <div className="flex-1 flex items-start justify-center bg-slate-800 p-8">
      <div className="w-full max-w-md">
        <h2 className="text-2xl font-bold text-white mb-6">{title}</h2>
        {error && (
          <div className="flex items-center gap-2 mb-4 p-3 bg-red-900/30 border border-red-700 rounded-lg text-red-400 text-sm">
            <XCircle size={15} className="shrink-0" />{error}
          </div>
        )}
        <form onSubmit={handleSubmit} className="space-y-4">
          {INPUT_FIELDS.map(({ name, label, type, placeholder }) => (
            <div key={name}>
              <label className="block text-sm text-slate-300 mb-1.5">{label}</label>
              <input
                type={type}
                name={name}
                value={form[name]}
                onChange={handleChange}
                placeholder={placeholder}
                className="w-full px-4 py-2.5 bg-slate-700 border border-slate-600 rounded-lg text-white placeholder-slate-400 focus:outline-none focus:border-indigo-500 transition"
              />
            </div>
          ))}
          <div>
            <label className="block text-sm text-slate-300 mb-1.5">Notas</label>
            <textarea
              name="notes"
              value={form.notes}
              onChange={handleChange}
              placeholder="Observaciones adicionales..."
              rows={3}
              className="w-full px-4 py-2.5 bg-slate-700 border border-slate-600 rounded-lg text-white placeholder-slate-400 focus:outline-none focus:border-indigo-500 transition resize-none"
            />
          </div>
          <div className="flex gap-3 pt-2">
            <button type="button" onClick={onCancel}
              className="flex-1 px-4 py-2.5 bg-slate-700 hover:bg-slate-600 rounded-lg text-white font-semibold transition">
              Cancelar
            </button>
            <button type="submit" disabled={saving}
              className="flex-1 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-800 disabled:cursor-not-allowed rounded-lg text-white font-semibold transition">
              {saving ? 'Guardando...' : submitLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function Contacts({ searchTerm = '' }) {
  // VISUAL-04 — animates contact rows entering/leaving the list
  // (e.g. after creating or deleting a contact).
  const [contactListRef] = useAutoAnimate();
  const [contacts, setContacts]               = useState([]);
  const [selectedContact, setSelectedContact] = useState(null);
  const [showNewForm, setShowNewForm]         = useState(false);
  const [showEditForm, setShowEditForm]       = useState(false);
  const [isDeleting, setIsDeleting]           = useState(false);
  const [loading, setLoading]                 = useState(true);
  const [error, setError]                     = useState(null);
  const [isMockData, setIsMockData]           = useState(false);

  // AUDIT-ALTO-07 — real pagination (page is base-0, matches GET /api/contacts contract)
  const [page, setPage]                       = useState(0);
  const [totalContacts, setTotalContacts]     = useState(0);

  // Reset to the first page whenever the search term changes — otherwise a new
  // search could silently query an out-of-range page and look like "no results".
  useEffect(() => {
    setPage(0);
  }, [searchTerm]);

  // Loads the current page (and, when present, the current search term) from the
  // server. Debounced so fast typing in the search box doesn't fire a request per
  // keystroke — same pattern as the debounced search in KnowledgeBase.jsx.
  useEffect(() => {
    let cancelled = false;
    const trimmedSearch = searchTerm.trim();

    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const params = { page, pageSize: CONTACTS_PAGE_SIZE };
        if (trimmedSearch) params.search = trimmedSearch;
        const res = await contactsService.getContacts(params);
        if (cancelled) return;
        const items = res?.items || [];
        if (items.length === 0 && page === 0 && !trimmedSearch) {
          setContacts(MOCK_CONTACTS);
          setIsMockData(true);
          setTotalContacts(MOCK_CONTACTS.length);
        } else {
          setContacts(items);
          setIsMockData(false);
          setTotalContacts(res?.total || 0);
        }
        setError(null);
      } catch (err) {
        if (!cancelled) {
          setError('No se pudieron cargar los datos.');
          console.error('Failed to load contacts from API:', err.message);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, SEARCH_DEBOUNCE_MS);

    return () => { cancelled = true; clearTimeout(timer); };
  }, [page, searchTerm]);

  // The server already applies the search filter — `contacts` is the current page's data.
  const filtered = contacts;
  const totalPages = Math.max(1, Math.ceil(totalContacts / CONTACTS_PAGE_SIZE));
  const canGoPrevPage = page > 0;
  const canGoNextPage = page < totalPages - 1;

  const handleContactCreated = async (form) => {
    const created = await contactsService.createContact(form);
    setContacts(prev => [created, ...prev]);
    setTotalContacts(prev => prev + 1);
    setSelectedContact(created);
    setIsMockData(false);
    setShowNewForm(false);
  };

  const handleContactUpdated = async (form) => {
    const updated = await contactsService.updateContact(selectedContact.id, form);
    setContacts(prev => prev.map(c => c.id === updated.id ? updated : c));
    setSelectedContact(updated);
    setShowEditForm(false);
  };

  const handleDeleteContact = async () => {
    setIsDeleting(true);
    try {
      await contactsService.deleteContact(selectedContact.id);
      setContacts(prev => prev.filter(c => c.id !== selectedContact.id));
      setTotalContacts(prev => Math.max(0, prev - 1));
      setSelectedContact(null);
    } catch (err) {
      setError(err.response?.data?.error || 'Error al eliminar el contacto.');
    } finally {
      setIsDeleting(false);
    }
  };

  const openNewContactForm = () => {
    setShowNewForm(true);
    setShowEditForm(false);
    setSelectedContact(null);
  };

  const openEditForm = () => {
    setShowEditForm(true);
    setShowNewForm(false);
  };

  const handleSelectContact = (contact) => {
    setSelectedContact(contact);
    setShowNewForm(false);
    setShowEditForm(false);
  };

  if (loading) {
    return (
      <div data-testid="contacts-skeleton" className="flex flex-col h-full bg-slate-900">
        {Array.from({ length: CONTACTS_SKELETON_ROW_COUNT }).map((_, rowIndex) => (
          <SkeletonRow
            key={rowIndex}
            avatarSize={SKELETON_AVATAR_SIZE_LG}
            lineWidths={['w-1/2', 'w-1/3']}
          />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center h-full text-red-400 gap-2">
        <XCircle size={20} /><span>{error}</span>
      </div>
    );
  }

  const renderDetail = () => {
    if (showNewForm) {
      return (
        <ContactForm
          title="Nuevo Contacto"
          initialValues={EMPTY_FORM}
          submitLabel="Crear Contacto"
          onCancel={() => setShowNewForm(false)}
          onSubmit={handleContactCreated}
        />
      );
    }
    if (showEditForm && selectedContact) {
      return (
        <ContactForm
          title="Editar Contacto"
          initialValues={{
            name:    selectedContact.name    || '',
            email:   selectedContact.email   || '',
            phone:   selectedContact.phone   || '',
            company: selectedContact.company || '',
            notes:   selectedContact.notes   || '',
          }}
          submitLabel="Guardar Cambios"
          onCancel={() => setShowEditForm(false)}
          onSubmit={handleContactUpdated}
        />
      );
    }
    if (selectedContact) {
      return (
        <ContactDetail
          contact={selectedContact}
          onEdit={openEditForm}
          onDelete={handleDeleteContact}
          isDeleting={isDeleting}
        />
      );
    }
    return (
      <EmptyStateWithCTA
        icon={Users}
        title="Selecciona un contacto"
        subtitle="O crea uno nuevo para gestionar su información y conversaciones."
        ctaLabel="Nuevo Contacto"
        onCTA={openNewContactForm}
      />
    );
  };

  return (
    <div className="flex h-full bg-slate-900">
      <div className="w-96 border-r border-slate-700 flex flex-col">
        <div className="p-4 border-b border-slate-700">
          <motion.button
            onClick={openNewContactForm}
            whileTap={{ scale: 0.97 }}
            className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 rounded-lg text-white font-semibold transition"
          >
            <Plus size={18} />Nuevo Contacto
          </motion.button>
        </div>
        {isMockData && (
          <p className="text-xs text-indigo-400/70 px-4 py-2 border-b border-slate-800">
            Contactos de demostración
          </p>
        )}
        <div ref={contactListRef} className="flex-1 overflow-y-auto">
          {filtered.length === 0 ? (
            <EmptyStateWithCTA
              icon={Users}
              title={searchTerm.trim() ? 'Sin resultados' : 'Aún no hay contactos'}
              subtitle={
                searchTerm.trim()
                  ? 'Ningún contacto coincide con tu búsqueda.'
                  : 'Agrega tu primer contacto para comenzar a gestionarlos desde CONNEX.'
              }
              ctaLabel={searchTerm.trim() ? undefined : 'Agregar contacto'}
              onCTA={searchTerm.trim() ? undefined : openNewContactForm}
            />
          ) : filtered.map(c => (
            <ContactItem
              key={c.id}
              contact={c}
              isSelected={selectedContact?.id === c.id && !showNewForm && !showEditForm}
              onSelect={handleSelectContact}
            />
          ))}
        </div>

        {/* AUDIT-ALTO-07 — pagination controls, hidden for the demo dataset */}
        {!isMockData && totalContacts > CONTACTS_PAGE_SIZE && (
          <div className="flex items-center justify-between px-4 py-2 border-t border-slate-700/50 text-xs text-slate-400 shrink-0">
            <button
              onClick={() => setPage(p => p - 1)}
              disabled={!canGoPrevPage}
              aria-label="Página anterior de contactos"
              className="flex items-center gap-1 px-2 py-1 rounded hover:bg-slate-700 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent disabled:hover:text-slate-400 transition"
            >
              <ChevronLeft size={14} />
              Anterior
            </button>
            <span>Página {page + 1} de {totalPages}</span>
            <button
              onClick={() => setPage(p => p + 1)}
              disabled={!canGoNextPage}
              aria-label="Página siguiente de contactos"
              className="flex items-center gap-1 px-2 py-1 rounded hover:bg-slate-700 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent disabled:hover:text-slate-400 transition"
            >
              Siguiente
              <ChevronRight size={14} />
            </button>
          </div>
        )}
      </div>

      {renderDetail()}
    </div>
  );
}
