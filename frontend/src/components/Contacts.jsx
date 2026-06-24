import React, { useState, useEffect } from 'react';
import { Plus, Mail, Phone, Users, Loader, XCircle, Pencil, Trash2 } from 'lucide-react';
import { contactsService } from '../services/contactsService';
import EmptyStateWithCTA from './EmptyStateWithCTA';
import { MOCK_CONTACTS } from '../data/mockConversations';

const EMPTY_FORM = { name: '', email: '', phone: '', company: '', notes: '' };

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
  const [contacts, setContacts]               = useState([]);
  const [selectedContact, setSelectedContact] = useState(null);
  const [showNewForm, setShowNewForm]         = useState(false);
  const [showEditForm, setShowEditForm]       = useState(false);
  const [isDeleting, setIsDeleting]           = useState(false);
  const [loading, setLoading]                 = useState(true);
  const [error, setError]                     = useState(null);
  const [isMockData, setIsMockData]           = useState(false);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      try {
        const res = await contactsService.getContacts();
        const items = res?.items || [];
        if (!cancelled) {
          if (items.length === 0) {
            setContacts(MOCK_CONTACTS);
            setIsMockData(true);
          } else {
            setContacts(items);
            setIsMockData(false);
          }
        }
      } catch (err) {
        if (!cancelled) {
          setContacts(MOCK_CONTACTS);
          setIsMockData(true);
          console.error('Failed to load contacts from API:', err.message);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, []);

  const filtered = contacts.filter(c => {
    const term = searchTerm.toLowerCase();
    return (
      !searchTerm ||
      c.name.toLowerCase().includes(term) ||
      (c.email   && c.email.toLowerCase().includes(term)) ||
      (c.phone   && c.phone.includes(searchTerm)) ||
      (c.company && c.company.toLowerCase().includes(term))
    );
  });

  const handleContactCreated = async (form) => {
    const created = await contactsService.createContact(form);
    setContacts(prev => [created, ...prev]);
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
      <div className="flex items-center justify-center h-full text-slate-400 gap-3">
        <Loader size={20} className="animate-spin" /><span>Cargando contactos...</span>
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
          <button onClick={openNewContactForm}
            className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 rounded-lg text-white font-semibold transition">
            <Plus size={18} />Nuevo Contacto
          </button>
        </div>
        {isMockData && (
          <p className="text-xs text-indigo-400/70 px-4 py-2 border-b border-slate-800">
            Contactos de demostración
          </p>
        )}
        <div className="flex-1 overflow-y-auto">
          {filtered.length === 0 ? (
            <EmptyStateWithCTA
              icon={Users}
              title={contacts.length === 0 ? 'Aún no hay contactos' : 'Sin resultados'}
              subtitle={
                contacts.length === 0
                  ? 'Agrega tu primer contacto para comenzar a gestionarlos desde CONNEX.'
                  : 'Ningún contacto coincide con tu búsqueda.'
              }
              ctaLabel={contacts.length === 0 ? 'Agregar contacto' : undefined}
              onCTA={contacts.length === 0 ? openNewContactForm : undefined}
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
      </div>

      {renderDetail()}
    </div>
  );
}
