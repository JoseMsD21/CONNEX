import React, { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import { useAutoAnimate } from '@formkit/auto-animate/react';
import {
  Megaphone,
  Plus,
  Play,
  Trash2,
  BarChart2,
  ShieldOff,
  Settings2,
  ChevronRight,
  Loader,
  Users,
} from 'lucide-react';
import campaignService from '../../services/campaignService';
import { socketService } from '../../services/socketService';
import { useToast } from '../../hooks/useToast';
import Spinner from '../ui/Spinner';
import CampaignForm from '../campaigns/CampaignForm';
import CampaignRecipientsModal from '../campaigns/CampaignRecipientsModal';
import CampaignBlockRateAlert from '../campaigns/CampaignBlockRateAlert';
import OptOutsTable from '../campaigns/OptOutsTable';
import AntiSpamConfigPanel from '../campaigns/AntiSpamConfigPanel';
import ConfirmModal from './ConfirmModal';

// ─── Constants ─────────────────────────────────────────────────────────────────

const TABS = [
  { id: 'list',     label: 'Campanas',      icon: Megaphone  },
  { id: 'optouts',  label: 'Opt-outs',      icon: ShieldOff  },
  { id: 'antispam', label: 'Anti-spam',     icon: Settings2  },
];

const STATUS_META = {
  draft:     { label: 'Borrador',   color: 'bg-slate-700 text-slate-300' },
  active:    { label: 'Activa',     color: 'bg-indigo-900/50 text-indigo-300' },
  sending:   { label: 'Enviando',   color: 'bg-amber-900/50 text-amber-300' },
  completed: { label: 'Completada', color: 'bg-emerald-900/50 text-emerald-300' },
  paused:    { label: 'Pausada',    color: 'bg-yellow-900/50 text-yellow-300' },
  error:     { label: 'Error',      color: 'bg-red-900/50 text-red-300' },
};

// ─── Sub-components ────────────────────────────────────────────────────────────

function StatusBadge({ status }) {
  const meta = STATUS_META[status] ?? STATUS_META.draft;
  return (
    <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold ${meta.color}`}>
      {meta.label}
    </span>
  );
}

// Opt-out badge shown in recipient lists when a contact has opted out.
export function OptOutBadge() {
  return (
    <span className="inline-flex px-2 py-0.5 rounded-full text-xs font-semibold bg-red-900/50 text-red-400 border border-red-700/40">
      Opt-out
    </span>
  );
}

function CampaignRow({ campaign, onSend, onRequestDelete, isDeleting, onSelect, onOpenRecipients }) {
  const [sending, setSending] = useState(false);
  const { toast } = useToast();

  const handleSend = async (e) => {
    e.stopPropagation();
    setSending(true);
    try {
      await campaignService.sendCampaign(campaign.id);
      toast.success('Campaña iniciada correctamente');
      onSend(campaign.id);
    } catch (err) {
      toast.error(err.message || 'No se pudo iniciar la campaña');
    } finally {
      setSending(false);
    }
  };

  // Only opens the confirmation modal — the actual deletion happens in the
  // parent (CampaignListTab) after the user confirms, mirroring the pattern
  // used by Workflows.jsx (ConfirmModal before any destructive service call).
  const handleRequestDelete = (e) => {
    e.stopPropagation();
    onRequestDelete(campaign);
  };

  const handleOpenRecipients = (e) => {
    e.stopPropagation();
    onOpenRecipients(campaign);
  };

  const isDraft = campaign.status === 'draft';
  // GAP-CAMPAIGNS-01 — a draft with zero recipients must never be sendable.
  const hasNoRecipients = !campaign.recipientCount;
  const sendDisabled = sending || hasNoRecipients;
  const sendLabel = hasNoRecipients ? 'Agrega destinatarios antes de enviar' : 'Enviar campaña';

  return (
    <tr
      className="hover:bg-slate-800/50 transition cursor-pointer"
      onClick={() => onSelect(campaign)}
    >
      <td className="px-4 py-3">
        <p className="text-sm font-medium text-slate-100">{campaign.name}</p>
        <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">{campaign.message}</p>
      </td>
      <td className="px-4 py-3">
        <StatusBadge status={campaign.status} />
      </td>
      <td className="px-4 py-3 text-slate-400 text-sm">
        {campaign.hourlyRateLimit ?? '—'} msg/h
      </td>
      <td className="px-4 py-3 text-slate-400 text-sm">
        {campaign.recipientCount ?? '—'}
      </td>
      <td className="px-4 py-3">
        <div className="flex items-center justify-end gap-2" onClick={(e) => e.stopPropagation()}>
          {isDraft && (
            <button
              onClick={handleOpenRecipients}
              aria-label="Agregar destinatarios"
              title="Agregar destinatarios"
              className="p-1.5 rounded-md hover:bg-slate-700 text-slate-400 hover:text-slate-200 transition"
            >
              <Users size={14} />
            </button>
          )}
          {isDraft && (
            <motion.button
              onClick={handleSend}
              disabled={sendDisabled}
              whileTap={{ scale: 0.97 }}
              aria-label={sendLabel}
              title={sendLabel}
              className="p-1.5 rounded-md hover:bg-indigo-700/40 text-indigo-400 hover:text-indigo-300 transition disabled:opacity-50"
            >
              {sending ? <Loader size={14} className="animate-spin" /> : <Play size={14} />}
            </motion.button>
          )}
          <button
            onClick={handleRequestDelete}
            disabled={isDeleting}
            aria-label="Eliminar campaña"
            className="p-1.5 rounded-md hover:bg-red-700/30 text-red-500 hover:text-red-400 transition disabled:opacity-50"
          >
            {isDeleting ? <Loader size={14} className="animate-spin" /> : <Trash2 size={14} />}
          </button>
          <ChevronRight size={14} className="text-slate-600" />
        </div>
      </td>
    </tr>
  );
}

function CampaignStatsPanel({ campaign, onClose }) {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const data = await campaignService.getCampaignStats(campaign.id);
        if (!cancelled) setStats(data);
      } catch (err) {
        if (!cancelled) setError(err.message || 'No se pudieron cargar las estadísticas');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [campaign.id]);

  return (
    <div className="p-6 bg-slate-800 rounded-xl border border-slate-700 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-slate-100">{campaign.name}</h3>
        <button
          onClick={onClose}
          className="text-xs text-slate-400 hover:text-slate-200 transition"
        >
          Cerrar
        </button>
      </div>

      {loading && (
        <p className="flex items-center gap-2 text-sm text-slate-400">
          <Spinner size="sm" variant="dots" />Cargando estadisticas...
        </p>
      )}
      {error && <p className="text-sm text-red-400">{error}</p>}

      {stats && (
        <div className="grid grid-cols-3 gap-4">
          {[
            { label: 'Destinatarios', value: stats.recipientCount ?? 0 },
            { label: 'Enviados',      value: stats.sentCount ?? 0, color: 'text-emerald-400' },
            { label: 'Fallidos',      value: stats.failedCount ?? 0, color: 'text-red-400' },
          ].map(({ label, value, color }) => (
            <div key={label} className="bg-slate-900/60 rounded-lg p-3 text-center">
              <p className={`text-2xl font-bold ${color ?? 'text-slate-100'}`}>{value}</p>
              <p className="text-xs text-slate-400 mt-0.5">{label}</p>
            </div>
          ))}
        </div>
      )}

      <div className="text-xs text-slate-500 space-y-1 border-t border-slate-700 pt-3">
        <p>Limite por hora: {campaign.hourlyRateLimit ?? 1000} msg/h</p>
        {campaign.scheduledAt && <p>Programada: {new Date(campaign.scheduledAt).toLocaleString('es-CO')}</p>}
      </div>
    </div>
  );
}

// ─── Campaign list tab ─────────────────────────────────────────────────────────

function CampaignListTab() {
  const [campaigns, setCampaigns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [editingCampaign, setEditingCampaign] = useState(null);
  const [selectedCampaign, setSelectedCampaign] = useState(null);
  // Draft campaign currently open in CampaignRecipientsModal — null when closed.
  // Opened automatically right after creating a new campaign, or manually via
  // the Users icon in CampaignRow for any existing draft (GAP-CAMPAIGNS-01).
  const [recipientsModalCampaign, setRecipientsModalCampaign] = useState(null);
  // Delete confirmation modal state — mirrors the pattern in Workflows.jsx.
  const [deleteConfirm, setDeleteConfirm] = useState({ show: false, campaign: null });
  const [deletingCampaignId, setDeletingCampaignId] = useState(null);
  const { toast } = useToast();
  // VISUAL-04 — animates campaign rows entering/leaving the table
  // (e.g. after creating or deleting a campaign).
  const [campaignsTableRef] = useAutoAnimate();

  const loadCampaigns = useCallback(async () => {
    setLoading(true);
    setError(null);
    let cancelled = false;
    try {
      const data = await campaignService.getCampaigns();
      if (!cancelled) setCampaigns(Array.isArray(data) ? data : []);
    } catch (err) {
      if (!cancelled) setError(err.message || 'No se pudieron cargar las campañas');
    } finally {
      if (!cancelled) setLoading(false);
    }
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    loadCampaigns();
  }, [loadCampaigns]);

  const handleFormSaved = (savedCampaign) => {
    if (!savedCampaign) {
      setShowForm(false);
      setEditingCampaign(null);
      return;
    }
    // Captured before editingCampaign is reset below — determines whether this
    // save created a brand-new campaign (as opposed to editing an existing one).
    const wasCreatingNewCampaign = !editingCampaign;
    setCampaigns((prev) => {
      const exists = prev.some((c) => c.id === savedCampaign.id);
      if (exists) return prev.map((c) => (c.id === savedCampaign.id ? savedCampaign : c));
      return [savedCampaign, ...prev];
    });
    toast.success(editingCampaign ? 'Campaña actualizada' : 'Campaña creada');
    setShowForm(false);
    setEditingCampaign(null);
    // GAP-CAMPAIGNS-01 — guide the user straight into adding recipients so a
    // freshly created draft never sits with zero recipients unnoticed.
    if (wasCreatingNewCampaign) {
      setRecipientsModalCampaign(savedCampaign);
    }
  };

  // Reflects a successful addRecipients() call in the list without a full reload.
  const handleRecipientsAdded = (campaignId, recipientCount) => {
    setCampaigns((prev) =>
      prev.map((c) => (c.id === campaignId ? { ...c, recipientCount } : c))
    );
  };

  const handleOpenRecipients = (campaign) => {
    setRecipientsModalCampaign(campaign);
  };

  const handleSend = (campaignId) => {
    setCampaigns((prev) =>
      prev.map((c) => (c.id === campaignId ? { ...c, status: 'sending' } : c))
    );
  };

  // Removes the campaign from local state once the backend confirms deletion.
  const removeCampaignFromState = (campaignId) => {
    setCampaigns((prev) => prev.filter((c) => c.id !== campaignId));
    if (selectedCampaign?.id === campaignId) setSelectedCampaign(null);
  };

  // Opens the confirmation modal instead of deleting immediately (AUDIT-MEDIO-01).
  const handleRequestDeleteCampaign = (campaign) => {
    setDeleteConfirm({ show: true, campaign });
  };

  const handleDeleteConfirmed = async () => {
    const campaign = deleteConfirm.campaign;
    setDeleteConfirm({ show: false, campaign: null });
    setDeletingCampaignId(campaign.id);
    try {
      await campaignService.deleteCampaign(campaign.id);
      removeCampaignFromState(campaign.id);
      toast.success('Campaña eliminada');
    } catch (err) {
      toast.error(err.message || 'No se pudo eliminar la campaña');
    } finally {
      setDeletingCampaignId(null);
    }
  };

  const handleDeleteCancelled = () => {
    setDeleteConfirm({ show: false, campaign: null });
  };

  const handleOpenCreate = () => {
    setEditingCampaign(null);
    setShowForm(true);
  };

  const handleSelect = (campaign) => {
    setSelectedCampaign((prev) => (prev?.id === campaign.id ? null : campaign));
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 h-40 text-slate-400 text-sm">
        <Spinner size="sm" variant="dots" />Cargando campanas...
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-4 rounded-lg bg-red-950/40 border border-red-700/40 text-red-400 text-sm">
        {error}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-400">
          {campaigns.length} campaña{campaigns.length !== 1 ? 's' : ''}
        </p>
        <motion.button
          onClick={handleOpenCreate}
          whileTap={{ scale: 0.97 }}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium transition"
        >
          <Plus size={16} aria-hidden="true" />
          Nueva campaña
        </motion.button>
      </div>

      {selectedCampaign && (
        <CampaignStatsPanel
          campaign={selectedCampaign}
          onClose={() => setSelectedCampaign(null)}
        />
      )}

      {campaigns.length === 0 ? (
        <div className="flex flex-col items-center gap-3 py-16 text-slate-500">
          <Megaphone size={40} aria-hidden="true" />
          <p className="text-sm">No hay campanas aun. Crea la primera.</p>
          <motion.button
            onClick={handleOpenCreate}
            whileTap={{ scale: 0.97 }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium transition"
          >
            <Plus size={16} />
            Nueva campaña
          </motion.button>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-700">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-700 bg-slate-800/60">
                <th className="text-left px-4 py-3 text-slate-400 font-medium">Nombre</th>
                <th className="text-left px-4 py-3 text-slate-400 font-medium">Estado</th>
                <th className="text-left px-4 py-3 text-slate-400 font-medium">Limite/hora</th>
                <th className="text-left px-4 py-3 text-slate-400 font-medium">Destinatarios</th>
                <th className="text-right px-4 py-3 text-slate-400 font-medium">Acciones</th>
              </tr>
            </thead>
            <tbody ref={campaignsTableRef} className="divide-y divide-slate-700/50">
              {campaigns.map((campaign) => (
                <CampaignRow
                  key={campaign.id}
                  campaign={campaign}
                  onSend={handleSend}
                  onRequestDelete={handleRequestDeleteCampaign}
                  isDeleting={deletingCampaignId === campaign.id}
                  onSelect={handleSelect}
                  onOpenRecipients={handleOpenRecipients}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showForm && (
        <CampaignForm
          campaign={editingCampaign}
          onSaved={handleFormSaved}
          onClose={() => { setShowForm(false); setEditingCampaign(null); }}
        />
      )}

      {recipientsModalCampaign && (
        <CampaignRecipientsModal
          campaign={recipientsModalCampaign}
          onClose={() => setRecipientsModalCampaign(null)}
          onRecipientsAdded={handleRecipientsAdded}
        />
      )}

      {/* Delete confirmation modal — AUDIT-MEDIO-01: never delete without confirmation */}
      <ConfirmModal
        isOpen={deleteConfirm.show}
        title="Eliminar campaña"
        message={
          <>
            ¿Estás seguro de eliminar{' '}
            <span className="text-white font-medium">"{deleteConfirm.campaign?.name}"</span>?
            Esta acción no se puede deshacer.
          </>
        }
        onConfirm={handleDeleteConfirmed}
        onCancel={handleDeleteCancelled}
      />
    </div>
  );
}

// ─── Root component ────────────────────────────────────────────────────────────

export default function Campaigns() {
  const [activeTab, setActiveTab] = useState('list');
  // blockRateAlert holds the event payload received via Socket.IO.
  // null means no active alert.
  const [blockRateAlert, setBlockRateAlert] = useState(null);

  // Listen for campaignBlockRateAlert events from the server.
  // The server emits this when a campaign exceeds 1.5% block rate.
  useEffect(() => {
    const off = (() => {
      const socket = socketService.connect();
      if (!socket) return () => {};
      const handler = (payload) => setBlockRateAlert(payload ?? {});
      socket.on('campaignBlockRateAlert', handler);
      return () => socket.off('campaignBlockRateAlert', handler);
    })();
    return off;
  }, []);

  return (
    <div className="flex flex-col h-full bg-slate-900">
      {/* Page header */}
      <div className="px-6 pt-6 pb-4 border-b border-slate-700 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-indigo-600/20 flex items-center justify-center">
            <Megaphone size={20} className="text-indigo-400" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-slate-100">Campanas</h1>
            <p className="text-xs text-slate-500">Envios masivos por WhatsApp</p>
          </div>
        </div>

        {/* Tabs */}
        <nav className="flex gap-1 mt-5" aria-label="Secciones de campanas">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setActiveTab(id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition ${
                activeTab === id
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
              }`}
              aria-current={activeTab === id ? 'page' : undefined}
            >
              <Icon size={15} aria-hidden="true" />
              {label}
            </button>
          ))}
        </nav>
      </div>

      {/* Block rate alert banner */}
      <CampaignBlockRateAlert
        alert={blockRateAlert}
        onDismiss={() => setBlockRateAlert(null)}
      />

      {/* Tab content */}
      <div className="flex-1 overflow-y-auto p-6">
        {activeTab === 'list' && <CampaignListTab />}

        {activeTab === 'optouts' && (
          <div className="space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">Lista de exclusion</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Numeros que han solicitado no recibir mas mensajes de tus campanas.
              </p>
            </div>
            <OptOutsTable />
          </div>
        )}

        {activeTab === 'antispam' && (
          <div className="space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">Configuracion anti-spam</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Limita la velocidad de envio para proteger la reputacion de tu numero de WhatsApp.
              </p>
            </div>
            <AntiSpamConfigPanel />
          </div>
        )}
      </div>
    </div>
  );
}
