import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { FileText, Plus, AlertCircle, Clock, CheckCircle, XCircle, ChevronLeft, Loader, MessageSquare } from 'lucide-react';
import pqrService from '../../services/pqrService';
import Spinner from '../ui/Spinner';

// ─── Constants ────────────────────────────────────────────────────────────────

const TICKET_TYPES = ['peticion', 'queja', 'reclamo'];

const STATUS_OPTIONS = ['recibido', 'en_proceso', 'resuelto', 'cerrado'];

const STATUS_META = {
  recibido:   { label: 'Recibido',    color: 'bg-indigo-900/40 text-indigo-400 border-indigo-700/50',   icon: Clock },
  en_proceso: { label: 'En proceso',  color: 'bg-yellow-900/40 text-yellow-400 border-yellow-700/50', icon: Clock },
  resuelto:   { label: 'Resuelto',    color: 'bg-green-900/40 text-green-400 border-green-700/50', icon: CheckCircle },
  cerrado:    { label: 'Cerrado',     color: 'bg-slate-700/60 text-slate-400 border-slate-600/50',   icon: XCircle },
};

const TYPE_LABELS = { peticion: 'Petición', queja: 'Queja', reclamo: 'Reclamo' };

const SLA_DAYS = { peticion: 30, queja: 15, reclamo: 10 };

// ─── Helpers ──────────────────────────────────────────────────────────────────

const getSlaColor = (ticket) => {
  if (!ticket.slaDeadline) return 'bg-slate-500';
  if (ticket.slaBreached) return 'bg-red-500';
  const daysLeft = (new Date(ticket.slaDeadline) - Date.now()) / 86400000;
  if (daysLeft <= 2) return 'bg-orange-500';
  return 'bg-green-500';
};

const formatDate = (isoString) => {
  if (!isoString) return '—';
  return new Date(isoString).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' });
};

// ─── Sub-components ───────────────────────────────────────────────────────────

function StatusBadge({ status }) {
  const meta = STATUS_META[status] || STATUS_META.recibido;
  const Icon = meta.icon;
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${meta.color}`}>
      <Icon size={12} />
      {meta.label}
    </span>
  );
}

function SlaSemaphore({ ticket }) {
  const color = getSlaColor(ticket);
  const daysLabel = ticket.slaDeadline
    ? `SLA: ${formatDate(ticket.slaDeadline)}`
    : `SLA: ${SLA_DAYS[ticket.type] ?? '?'} días hábiles`;
  return (
    <span className="flex items-center gap-1.5 text-xs text-slate-400">
      <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${color}`} />
      {daysLabel}
    </span>
  );
}

// ─── TicketList ───────────────────────────────────────────────────────────────

function TicketList({ onSelect, onNew }) {
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError]   = useState(null);
  const [filterStatus, setFilterStatus] = useState('all');

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const data = await pqrService.listTickets({ status: filterStatus });
        if (!cancelled) setTickets(data.tickets ?? data.items ?? []);
      } catch {
        if (!cancelled) setError('No se pudo cargar los tickets.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [filterStatus]);

  return (
    <div className="flex flex-col h-full">
      {/* Toolbar */}
      <div className="flex items-center justify-between gap-4 p-4 border-b border-slate-700">
        <div className="flex items-center gap-2">
          {STATUS_OPTIONS.map((s) => (
            <button
              key={s}
              onClick={() => setFilterStatus(s)}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium transition ${
                filterStatus === s ? 'bg-indigo-600 text-white' : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
              }`}
            >
              {STATUS_META[s]?.label ?? s}
            </button>
          ))}
          <button
            onClick={() => setFilterStatus('all')}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium transition ${
              filterStatus === 'all' ? 'bg-indigo-600 text-white' : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
            }`}
          >
            Todos
          </button>
        </div>
        <motion.button
          onClick={onNew}
          whileTap={{ scale: 0.97 }}
          className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-sm font-semibold transition"
        >
          <Plus size={16} />
          Nuevo ticket
        </motion.button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto p-4">
        {loading && (
          <div className="flex justify-center items-center py-16 text-slate-400">
            <Spinner size="sm" variant="dots" className="mr-2" />
            Cargando tickets...
          </div>
        )}
        {error && (
          <div className="flex items-center gap-2 p-4 bg-red-900/30 border border-red-700/50 rounded-lg text-red-400">
            <AlertCircle size={18} />
            {error}
          </div>
        )}
        {!loading && !error && tickets.length === 0 && (
          <div className="flex flex-col items-center justify-center py-16 text-slate-500 gap-3">
            <FileText size={40} />
            <p className="font-semibold">Sin tickets en esta categoría</p>
            <p className="text-sm">Crea el primer ticket usando el botón "Nuevo ticket".</p>
          </div>
        )}
        {!loading && !error && tickets.length > 0 && (
          <div className="space-y-3">
            {tickets.map((ticket) => (
              <button
                key={ticket.id}
                onClick={() => onSelect(ticket)}
                className="w-full text-left p-4 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg transition group"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-xs font-mono text-slate-500">{ticket.radicado}</span>
                      <span className="text-xs text-slate-500 uppercase">{TYPE_LABELS[ticket.type] ?? ticket.type}</span>
                    </div>
                    <p className="font-semibold text-white truncate group-hover:text-indigo-300 transition">{ticket.subject}</p>
                    <p className="text-sm text-slate-400 mt-1 line-clamp-1">{ticket.description}</p>
                  </div>
                  <div className="flex flex-col items-end gap-2 shrink-0">
                    <StatusBadge status={ticket.status} />
                    <SlaSemaphore ticket={ticket} />
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── TicketForm ───────────────────────────────────────────────────────────────

const EMPTY_FORM = { type: 'peticion', subject: '', description: '', channel: '' };

function TicketForm({ onCreated, onCancel }) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError]   = useState(null);

  const handleChange = (field) => (e) => setForm((prev) => ({ ...prev, [field]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.subject.trim()) { setError('El asunto es obligatorio.'); return; }
    if (!form.description.trim()) { setError('La descripción es obligatoria.'); return; }
    setSaving(true);
    setError(null);
    try {
      const data = await pqrService.createTicket(form);
      onCreated(data.ticket ?? data);
    } catch (err) {
      setError(err.response?.data?.message ?? 'Error al crear el ticket. Intenta de nuevo.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-3 p-4 border-b border-slate-700">
        <button onClick={onCancel} className="p-1.5 hover:bg-slate-700 rounded-lg transition" aria-label="Volver">
          <ChevronLeft size={20} className="text-slate-400" />
        </button>
        <h2 className="text-lg font-bold">Nuevo ticket PQR</h2>
      </div>

      <form onSubmit={handleSubmit} className="flex-1 overflow-auto p-6 space-y-5">
        {error && (
          <div className="flex items-center gap-2 p-3 bg-red-900/30 border border-red-700/50 rounded-lg text-red-400 text-sm">
            <AlertCircle size={16} />
            {error}
          </div>
        )}

        <div>
          <label className="block text-sm font-semibold text-slate-300 mb-1.5">Tipo *</label>
          <select
            value={form.type}
            onChange={handleChange('type')}
            className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white focus:outline-none focus:border-indigo-500"
          >
            {TICKET_TYPES.map((t) => (
              <option key={t} value={t}>{TYPE_LABELS[t]}</option>
            ))}
          </select>
          <p className="text-xs text-slate-500 mt-1">
            SLA: {SLA_DAYS[form.type]} días hábiles
          </p>
        </div>

        <div>
          <label className="block text-sm font-semibold text-slate-300 mb-1.5">Asunto *</label>
          <input
            type="text"
            value={form.subject}
            onChange={handleChange('subject')}
            placeholder="Describe brevemente el motivo"
            maxLength={200}
            className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white placeholder-slate-400 focus:outline-none focus:border-indigo-500"
          />
        </div>

        <div>
          <label className="block text-sm font-semibold text-slate-300 mb-1.5">Descripción *</label>
          <textarea
            value={form.description}
            onChange={handleChange('description')}
            placeholder="Describe el caso con el mayor detalle posible"
            rows={5}
            className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white placeholder-slate-400 focus:outline-none focus:border-indigo-500 resize-none"
          />
        </div>

        <div className="flex gap-3 pt-2">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 py-2.5 bg-slate-700 hover:bg-slate-600 text-slate-300 rounded-lg font-semibold transition"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving}
            className="flex-1 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-lg font-semibold transition flex items-center justify-center gap-2"
          >
            {saving && <Loader size={16} className="animate-spin" />}
            {saving ? 'Creando...' : 'Crear ticket'}
          </button>
        </div>
      </form>
    </div>
  );
}

// ─── TicketDetail — sub-components ───────────────────────────────────────────

function NoteAuthorAvatar({ authorName }) {
  const initials = authorName?.slice(0, 2).toUpperCase() || 'AG';
  return (
    <span className="w-7 h-7 rounded-full bg-indigo-700 flex items-center justify-center text-xs font-bold text-white shrink-0">
      {initials}
    </span>
  );
}

function NoteItem({ note }) {
  return (
    <div className="flex gap-3">
      <NoteAuthorAvatar authorName={note.authorName} />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-1">
          <span className="text-sm font-semibold text-white">{note.authorName ?? 'Agente'}</span>
          <span className="text-xs text-slate-500">{formatDate(note.createdAt)}</span>
        </div>
        <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-wrap">{note.content}</p>
      </div>
    </div>
  );
}

function NotesPanel({ ticketId }) {
  const [notes, setNotes]           = useState([]);
  const [notesLoading, setNotesLoading] = useState(true);
  const [noteContent, setNoteContent]   = useState('');
  const [noteAdding, setNoteAdding]     = useState(false);
  const [noteError, setNoteError]       = useState(null);

  useEffect(() => {
    let cancelled = false;
    const loadNotes = async () => {
      try {
        const res = await pqrService.listNotes(ticketId);
        if (!cancelled) setNotes(res.notes ?? []);
      } catch {
        // Notes are supplementary — silently fail, don't block the detail view
      } finally {
        if (!cancelled) setNotesLoading(false);
      }
    };
    loadNotes();
    return () => { cancelled = true; };
  }, [ticketId]);

  const handleAddNote = async () => {
    if (!noteContent.trim()) return;
    setNoteAdding(true);
    setNoteError(null);
    try {
      const res = await pqrService.addNote(ticketId, { content: noteContent });
      setNotes((prev) => [...prev, res.note]);
      setNoteContent('');
    } catch {
      setNoteError('No se pudo agregar la nota. Intenta de nuevo.');
    } finally {
      setNoteAdding(false);
    }
  };

  return (
    <div className="p-4 bg-slate-800 border border-slate-700 rounded-lg space-y-4">
      <div className="flex items-center gap-2">
        <MessageSquare size={16} className="text-slate-400" />
        <p className="text-sm font-semibold text-slate-300">Historial / Notas internas</p>
      </div>

      <div className="space-y-4">
        {notesLoading && (
          <div className="flex items-center gap-2 text-slate-500 text-sm py-2">
            <Spinner size="sm" variant="dots" />
            Cargando notas...
          </div>
        )}
        {!notesLoading && notes.length === 0 && (
          <p className="text-sm text-slate-500 py-2">Sin notas internas. Agrega la primera.</p>
        )}
        {!notesLoading && notes.length > 0 && (
          <div className="space-y-4">
            {notes.map((note, index) => (
              <NoteItem key={note.id ?? index} note={note} />
            ))}
          </div>
        )}
      </div>

      <div className="border-t border-slate-700 pt-4 space-y-2">
        <div className="flex gap-3 items-start">
          <textarea
            value={noteContent}
            onChange={(e) => setNoteContent(e.target.value)}
            placeholder="Agregar nota interna..."
            rows={2}
            className="flex-1 px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white placeholder-slate-400 focus:outline-none focus:border-indigo-500 text-sm resize-none"
          />
          <button
            onClick={handleAddNote}
            disabled={noteAdding || !noteContent.trim()}
            className="py-2 px-4 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-lg font-semibold text-sm transition flex items-center gap-2 shrink-0"
          >
            {noteAdding && <Loader size={13} className="animate-spin" />}
            {noteAdding ? 'Agregando...' : 'Agregar'}
          </button>
        </div>
        {noteError && (
          <p className="text-red-500 text-sm mt-1">{noteError}</p>
        )}
      </div>
    </div>
  );
}

// ─── TicketDetail ─────────────────────────────────────────────────────────────

function TicketDetail({ ticket: initialTicket, onBack }) {
  const [ticket, setTicket]           = useState(initialTicket);
  const [newStatus, setNewStatus]     = useState(initialTicket.status);
  const [resolution, setResolution]   = useState('');
  const [saving, setSaving]           = useState(false);
  const [error, setError]             = useState(null);
  const [success, setSuccess]         = useState(false);

  // Auto-dismiss success badge after 3 seconds
  useEffect(() => {
    if (!success) return;
    const timer = setTimeout(() => setSuccess(false), 3000);
    return () => clearTimeout(timer);
  }, [success]);

  const handleStatusChange = async () => {
    if (newStatus === ticket.status) return;
    setSaving(true);
    setError(null);
    setSuccess(false);
    try {
      const data = await pqrService.updateStatus(ticket.id, newStatus, resolution || undefined);
      setTicket(data.ticket ?? data);
      setSuccess(true);
      setResolution('');
    } catch (err) {
      setError(err.response?.data?.message ?? 'Error al cambiar el estado.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center gap-3 p-4 border-b border-slate-700">
        <button onClick={onBack} className="p-1.5 hover:bg-slate-700 rounded-lg transition" aria-label="Volver">
          <ChevronLeft size={20} className="text-slate-400" />
        </button>
        <div className="flex-1 min-w-0">
          <p className="text-xs font-mono text-slate-500">{ticket.radicado}</p>
          <h2 className="text-base font-bold truncate">{ticket.subject}</h2>
        </div>
        <StatusBadge status={ticket.status} />
      </div>

      <div className="flex-1 overflow-auto p-6 space-y-6">
        {/* Metadata grid */}
        <div className="grid grid-cols-2 gap-4 p-4 bg-slate-800 rounded-lg border border-slate-700 text-sm">
          <div>
            <p className="text-slate-500 text-xs uppercase font-semibold mb-1">Tipo</p>
            <p className="text-white">{TYPE_LABELS[ticket.type] ?? ticket.type}</p>
          </div>
          <div>
            <p className="text-slate-500 text-xs uppercase font-semibold mb-1">Creado</p>
            <p className="text-white">{formatDate(ticket.createdAt)}</p>
          </div>
          <div>
            <p className="text-slate-500 text-xs uppercase font-semibold mb-1">SLA</p>
            <SlaSemaphore ticket={ticket} />
          </div>
          {ticket.resolvedAt && (
            <div>
              <p className="text-slate-500 text-xs uppercase font-semibold mb-1">Resuelto</p>
              <p className="text-white">{formatDate(ticket.resolvedAt)}</p>
            </div>
          )}
        </div>

        {/* Description */}
        <div>
          <p className="text-sm font-semibold text-slate-400 mb-2">Descripción</p>
          <p className="text-white text-sm leading-relaxed whitespace-pre-wrap">{ticket.description}</p>
        </div>

        {/* Resolution (only when populated) */}
        {ticket.resolution && (
          <div>
            <p className="text-sm font-semibold text-slate-400 mb-2">Resolución</p>
            <p className="text-white text-sm leading-relaxed whitespace-pre-wrap">{ticket.resolution}</p>
          </div>
        )}

        {/* Change status panel (hidden when closed) */}
        {ticket.status !== 'cerrado' && (
          <div className="p-4 bg-slate-800 border border-slate-700 rounded-lg space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-slate-300">Cambiar estado</p>
              {success && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-green-900/50 text-green-400 border border-green-700/50">
                  <CheckCircle size={11} />
                  Actualizado
                </span>
              )}
            </div>

            {error && (
              <div className="flex items-center gap-2 text-red-400 text-sm">
                <AlertCircle size={14} />
                {error}
              </div>
            )}

            <select
              value={newStatus}
              onChange={(e) => { setNewStatus(e.target.value); setSuccess(false); }}
              className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white focus:outline-none focus:border-indigo-500 text-sm"
            >
              {STATUS_OPTIONS.map((s) => (
                <option key={s} value={s}>{STATUS_META[s]?.label ?? s}</option>
              ))}
            </select>

            {(newStatus === 'resuelto' || newStatus === 'cerrado') && (
              <textarea
                value={resolution}
                onChange={(e) => setResolution(e.target.value)}
                placeholder="Descripción de la resolución (opcional)"
                rows={3}
                className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white placeholder-slate-400 focus:outline-none focus:border-indigo-500 text-sm resize-none"
              />
            )}

            {newStatus === ticket.status && !success && (
              <p className="text-xs text-slate-500">Selecciona un estado diferente al actual para habilitar el guardado.</p>
            )}

            <button
              onClick={handleStatusChange}
              disabled={saving || newStatus === ticket.status}
              className="w-full py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-lg font-semibold text-sm transition flex items-center justify-center gap-2"
            >
              {saving && <Loader size={14} className="animate-spin" />}
              {saving ? 'Guardando...' : 'Guardar cambio de estado'}
            </button>
          </div>
        )}

        {/* Notes panel */}
        <NotesPanel ticketId={ticket.id} />
      </div>
    </div>
  );
}

// ─── Main PQR component ───────────────────────────────────────────────────────

export default function PQR() {
  const [view, setView]     = useState('list'); // 'list' | 'new' | 'detail'
  const [selected, setSelected] = useState(null);

  const handleSelectTicket = (ticket) => {
    setSelected(ticket);
    setView('detail');
  };

  const handleTicketCreated = (ticket) => {
    setSelected(ticket);
    setView('detail');
  };

  return (
    <div className="h-full flex flex-col bg-slate-900 text-white">
      {/* Page header — always visible */}
      {view === 'list' && (
        <div className="flex items-center gap-3 px-6 py-4 border-b border-slate-700">
          <FileText size={22} className="text-indigo-400 shrink-0" />
          <div>
            <h1 className="text-xl font-bold">PQR — Peticiones, Quejas y Reclamos</h1>
            <p className="text-sm text-slate-400">Gestión de tickets de atención al cliente</p>
          </div>
        </div>
      )}

      <div className="flex-1 overflow-hidden">
        {view === 'list' && (
          <TicketList onSelect={handleSelectTicket} onNew={() => setView('new')} />
        )}
        {view === 'new' && (
          <TicketForm onCreated={handleTicketCreated} onCancel={() => setView('list')} />
        )}
        {view === 'detail' && selected && (
          <TicketDetail ticket={selected} onBack={() => setView('list')} />
        )}
      </div>
    </div>
  );
}
