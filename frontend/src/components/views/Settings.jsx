import React, { useState, useEffect, useCallback } from 'react';
import {
  Save, User, Lock, Bell, Zap,
  CheckCircle, XCircle, Circle, Loader, Eye, EyeOff,
  AlertTriangle, Brain, Users, UserPlus, Trash2, ShieldOff, Key, Copy, Check,
  MessageSquare, Activity, Plus, X, Clock, Building2, GitBranch, BarChart2, Library,
} from 'lucide-react';
import authService from '../../services/authService';
import notificationsService from '../../services/notificationsService';
import userProfileService from '../../services/userProfileService';
import tenantMembersService from '../../services/tenantMembersService';
import apiTokensService from '../../services/apiTokensService';
import quickRepliesService from '../../services/quickRepliesService';
import conversationStatusesService from '../../services/conversationStatusesService';
import businessHoursService, { ORDERED_DAY_KEYS } from '../../services/businessHoursService';
import { getPlanDetails } from '../../services/billingService';
import { updateAiConfig } from '../../services/aiService';
import { useSettings } from '../../context/SettingsContext';
import { TIMEZONE_GROUPS } from '../../data/timezones';
import { useAiConfig } from '../../hooks/useAiConfig';
import { useIsMountedRef } from '../../hooks/useIsMountedRef';
import { FeedbackAlert } from '../channels/panelHelpers';
import ChannelCatalogPage from '../channels/ChannelCatalogPage';
import ConfirmModal from './ConfirmModal';
import KnowledgeBaseTraining from '../settings/KnowledgeBaseTraining';
import AssignmentStrategyTab from '../settings/AssignmentStrategyTab';
import Spinner from '../ui/Spinner';

// Notification fields that are persisted in the backend
const NOTIF_FIELDS = [
  { name: 'emailAlerts',      labelKey: 'notif.email.label',       descKey: 'notif.email.desc' },
  { name: 'newConversation',  labelKey: 'notif.newConv.label',     descKey: 'notif.newConv.desc' },
  { name: 'messageReceived',  labelKey: 'notif.msgReceived.label', descKey: 'notif.msgReceived.desc' },
  { name: 'agentAssigned',    labelKey: 'notif.assigned.label',    descKey: 'notif.assigned.desc' },
];

const NOTIF_DEFAULTS = {
  emailAlerts: true,
  newConversation: true,
  messageReceived: true,
  agentAssigned: true,
};

// Roles that can manage team members (per ROLES_AND_PERMISSIONS.md §3.13)
const TEAM_MANAGE_ROLES = new Set(['owner', 'admin']);

// Spanish display names for each day key used by the backend
const DAY_LABELS = {
  monday:    'Lunes',
  tuesday:   'Martes',
  wednesday: 'Miércoles',
  thursday:  'Jueves',
  friday:    'Viernes',
  saturday:  'Sábado',
  sunday:    'Domingo',
};

// Maximum length for afterHoursMessage — mirrors the DB column limit
const MAX_AFTER_HOURS_MSG_LENGTH = 500;

// Maximum length for aiPersona — mirrors MAX_AI_PERSONA_LENGTH in backend/src/routes/aiRoutes.js
const MAX_AI_PERSONA_LENGTH = 2000;

// Visual length of token IDs shown in the table
const TOKEN_VISUAL_ID_LENGTH = 8;

// Default color for new conversation statuses
const DEFAULT_NEW_STATUS_COLOR = '#6366F1';

/**
 * Returns the current user's tenant role from the auth context.
 * Falls back to 'viewer' (most restrictive) if tenantRole is unavailable —
 * this is the safe default: show less rather than more.
 */
const getCurrentTenantRole = () => authService.getUser()?.tenantRole || 'viewer';

// ---------------------------------------------------------------------------
// Hierarchical nav structure — 4 groups per UX_SPEC_SETTINGS_CATEGORIES.md
// Items with adminOnly:true are filtered at render time.
// Groups with adminOnly:true are hidden entirely for agent/viewer roles.
// ---------------------------------------------------------------------------

export const NAV_GROUPS = [
  {
    id: 'cuenta',
    label: 'Cuenta',
    adminOnly: false,
    items: [
      { id: 'general',       icon: User,          label: 'Perfil' },
      { id: 'security',      icon: Lock,          label: 'Seguridad' },
      { id: 'notifications', icon: Bell,          label: 'Notificaciones' },
    ],
  },
  {
    id: 'workspace',
    label: 'Workspace',
    adminOnly: false,
    items: [
      { id: 'integrations',   icon: Zap,       label: 'Canales',    adminOnly: true },
      { id: 'business-hours', icon: Clock,     label: 'Horario',    adminOnly: true },
      { id: 'assignment',     icon: GitBranch, label: 'Asignación', adminOnly: true },
      { id: 'team',           icon: Users,     label: 'Equipo',     adminOnly: false },
    ],
  },
  {
    id: 'automatizacion',
    label: 'Automatización',
    adminOnly: false,
    items: [
      { id: 'ai',            icon: Brain,         label: 'Asistente IA',      adminOnly: true },
      { id: 'kb-training',   icon: Library,       label: 'Base de Conocimiento IA', adminOnly: true },
      { id: 'quick-replies', icon: MessageSquare, label: 'Respuestas Rápidas', adminOnly: false },
      { id: 'conv-statuses', icon: Activity,      label: 'Estados Conv.',      adminOnly: false },
    ],
  },
  {
    id: 'developer',
    label: 'Developer',
    adminOnly: true,
    items: [
      { id: 'api', icon: Key, label: 'API Tokens', adminOnly: true },
    ],
  },
];

/**
 * Filters NAV_GROUPS to only include groups and items the current user can see.
 * Groups with adminOnly:true are removed for non-admin users.
 * Items with adminOnly:true are removed within visible groups.
 * Empty groups (after item filtering) are also removed.
 */
export const buildVisibleGroups = (isAdminOrOwner) =>
  NAV_GROUPS
    .filter((group) => !group.adminOnly || isAdminOrOwner)
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => !item.adminOnly || isAdminOrOwner),
    }))
    .filter((group) => group.items.length > 0);

// ---------------------------------------------------------------------------
// Shared sub-components
// ---------------------------------------------------------------------------

/**
 * Shown at the top of restricted sections when the user's role is read-only.
 */
function ViewerReadOnlyBanner({ role }) {
  const roleLabels = { viewer: 'Viewer', agent: 'Agent' };
  const label = roleLabels[role] || role;
  return (
    <div className="flex items-center gap-3 p-4 mb-4 bg-yellow-900/20 border border-yellow-700/50 rounded-xl">
      <ShieldOff size={18} className="text-yellow-500 shrink-0" />
      <p className="text-yellow-300 text-sm">
        Tu rol actual (<span className="font-semibold capitalize">{label}</span>) no tiene permisos
        para administrar esta sección. Contacta al propietario del workspace.
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Security Tab (change password)
// ---------------------------------------------------------------------------

/**
 * Returns a boolean map of which password policy rules the given password satisfies.
 */
function checkPasswordRequirements(password) {
  return {
    minLength:      password.length >= 8,
    hasNumber:      /[0-9]/.test(password),
    hasUppercase:   /[A-Z]/.test(password),
    hasSpecialChar: /[-*?!@#$/()\\{}=.,;%_^+]/.test(password),
  };
}

/**
 * Visual checklist shown below the "Nueva contraseña" field while the user types.
 */
function PasswordRequirements({ password }) {
  const req = checkPasswordRequirements(password);

  const items = [
    { key: 'minLength',      label: 'Mínimo 8 caracteres' },
    { key: 'hasNumber',      label: 'Al menos 1 número' },
    { key: 'hasUppercase',   label: 'Al menos 1 letra mayúscula' },
    { key: 'hasSpecialChar', label: 'Al menos 1 carácter especial (-*?!@#$/(){}=.,;%_^+)' },
  ];

  return (
    <div className="mt-2 p-3 bg-slate-700/50 rounded-lg border border-slate-600 space-y-1.5">
      {items.map(({ key, label }) => {
        const met = req[key];
        return (
          <div key={key} className="flex items-center gap-2">
            {met
              ? <CheckCircle size={14} className="text-green-400 shrink-0" />
              : <Circle size={14} className="text-slate-500 shrink-0" />
            }
            <span className={`text-xs transition-colors duration-150 ${met ? 'text-green-400' : 'text-slate-400'}`}>
              {label}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function usePasswordForm() {
  const [form, setForm] = useState({ current: '', next: '', confirm: '' });
  const [show, setShow] = useState({ current: false, next: false, confirm: false });
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const toggleShow = (field) => setShow((prev) => ({ ...prev, [field]: !prev[field] }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFeedback(null);
    if (!form.current || !form.next || !form.confirm) {
      setFeedback({ type: 'error', text: 'Todos los campos son obligatorios.' });
      return;
    }
    const reqs = checkPasswordRequirements(form.next);
    if (!reqs.minLength) {
      setFeedback({ type: 'error', text: 'La nueva contraseña debe tener al menos 8 caracteres.' });
      return;
    }
    if (!reqs.hasNumber) {
      setFeedback({ type: 'error', text: 'La nueva contraseña debe incluir al menos un número.' });
      return;
    }
    if (!reqs.hasUppercase) {
      setFeedback({ type: 'error', text: 'La nueva contraseña debe incluir al menos una letra mayúscula.' });
      return;
    }
    if (!reqs.hasSpecialChar) {
      setFeedback({ type: 'error', text: 'La nueva contraseña debe incluir al menos un carácter especial.' });
      return;
    }
    if (form.next !== form.confirm) {
      setFeedback({ type: 'error', text: 'La nueva contraseña y la confirmación no coinciden.' });
      return;
    }
    setSaving(true);
    try {
      await authService.changePassword(form.current, form.next);
      setForm({ current: '', next: '', confirm: '' });
      setFeedback({ type: 'success', text: 'Contraseña actualizada correctamente.' });
    } catch (err) {
      setFeedback({ type: 'error', text: err.response?.data?.error || 'Error al cambiar la contraseña.' });
    } finally {
      setSaving(false);
    }
  };

  return { form, show, saving, feedback, handleChange, toggleShow, handleSubmit };
}

function PasswordField({ label, name, value, onChange, show, onToggle, placeholder }) {
  return (
    <div>
      <label className="block text-sm text-slate-300 mb-1.5">{label}</label>
      <div className="relative">
        <input type={show ? 'text' : 'password'} name={name} value={value} onChange={onChange}
          placeholder={placeholder}
          className="w-full px-4 py-2.5 bg-slate-700 border border-slate-600 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 pr-10" />
        {onToggle && (
          <button type="button" onClick={onToggle} className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-200">
            {show ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        )}
      </div>
    </div>
  );
}

function SecurityTab() {
  const { form, show, saving, feedback, handleChange, toggleShow, handleSubmit } = usePasswordForm();

  return (
    <div className="bg-slate-800 rounded-xl p-6 border border-slate-700">
      <h2 className="text-xl font-bold text-white mb-6 flex items-center gap-2">
        <Lock size={20} className="text-indigo-400" />
        Cambiar Contraseña
      </h2>
      <FeedbackAlert feedback={feedback} />
      <form onSubmit={handleSubmit} className="space-y-4 mt-4">
        <PasswordField label="Contraseña actual" name="current" value={form.current}
          onChange={handleChange} show={show.current} onToggle={() => toggleShow('current')} placeholder="••••••••" />
        <div>
          <PasswordField label="Nueva contraseña" name="next" value={form.next}
            onChange={handleChange} show={show.next} onToggle={() => toggleShow('next')} placeholder="Mínimo 8 caracteres" />
          {form.next.length > 0 && (
            <PasswordRequirements password={form.next} />
          )}
        </div>
        <PasswordField label="Confirmar nueva contraseña" name="confirm" value={form.confirm}
          onChange={handleChange} show={show.confirm} onToggle={() => toggleShow('confirm')} placeholder="••••••••" />
        <div className="flex justify-end pt-2">
          <button type="submit" disabled={saving}
            className="flex items-center gap-2 px-6 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:bg-indigo-800 disabled:cursor-not-allowed rounded-lg text-white font-semibold text-sm transition">
            {saving ? <Loader size={16} className="animate-spin" /> : <Save size={16} />}
            {saving ? 'Guardando...' : 'Actualizar Contraseña'}
          </button>
        </div>
      </form>
    </div>
  );
}

// ---------------------------------------------------------------------------
// BYOK — Bring Your Own Key (Enterprise only)
// ---------------------------------------------------------------------------

/**
 * Fetches the current tenant billing plan once on mount.
 * Returns { currentPlan: string | null, planLoading: boolean }.
 */
function useBillingPlan() {
  const [currentPlan, setCurrentPlan] = useState(null);
  const [planLoading, setPlanLoading] = useState(true);
  const isMountedRef = useIsMountedRef();

  useEffect(() => {
    const load = async () => {
      try {
        const res = await getPlanDetails();
        const plan = res?.data?.currentPlan || null;
        if (isMountedRef.current) setCurrentPlan(plan);
      } catch (_err) {
        // Plan unavailable — BYOK section stays hidden (safe default)
      } finally {
        if (isMountedRef.current) setPlanLoading(false);
      }
    };
    load();
  }, [isMountedRef]);

  return { currentPlan, planLoading };
}

/**
 * Calls PUT /api/ai/config with the given customApiKey value.
 * Accepts a string to save, or null to delete the stored key.
 */
function saveByokKey(customApiKey) {
  return updateAiConfig({ customApiKey });
}

/**
 * Input row with password toggle for the BYOK key field.
 */
function ByokKeyInput({ value, onChange, visible, onToggle, hasExistingKey }) {
  return (
    <div className="relative">
      <input
        type={visible ? 'text' : 'password'}
        value={value}
        onChange={onChange}
        placeholder={hasExistingKey ? '••••••••••••••••' : 'sk-ant-...'}
        autoComplete="off"
        className="w-full px-4 py-2.5 bg-slate-700 border border-slate-600 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 pr-10 text-sm"
      />
      <button
        type="button"
        onClick={onToggle}
        className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-200"
        aria-label={visible ? 'Ocultar key' : 'Mostrar key'}
      >
        {visible ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
    </div>
  );
}

/**
 * Action buttons row for the BYOK panel.
 * "Guardar key" is disabled when the input is empty.
 * "Eliminar key" appears only when there is an active custom key.
 */
function ByokActions({ canSave, onSave, saving, hasExistingKey, onDelete }) {
  return (
    <div className="flex gap-3 flex-wrap">
      <button
        type="button"
        onClick={onSave}
        disabled={!canSave || saving}
        className="flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:bg-indigo-800 disabled:cursor-not-allowed rounded-lg text-white font-semibold text-sm transition"
      >
        {saving ? <Loader size={15} className="animate-spin" /> : <Save size={15} />}
        {saving ? 'Guardando...' : 'Guardar key'}
      </button>
      {hasExistingKey && (
        <button
          type="button"
          onClick={onDelete}
          disabled={saving}
          className="flex items-center gap-2 px-5 py-2.5 bg-red-900/40 hover:bg-red-900/70 border border-red-700/40 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg text-red-400 font-semibold text-sm transition"
        >
          <Trash2 size={15} />
          Eliminar key
        </button>
      )}
    </div>
  );
}

/**
 * Full BYOK panel rendered inside the AI section.
 * Visible only for enterprise tenants.
 * hasCustomKey and onKeyChange come from the parent AiConfigPanel.
 */
function ByokPanel({ hasCustomKey, onKeyChange }) {
  const [byokInput, setByokInput]     = useState('');
  const [byokVisible, setByokVisible] = useState(false);
  const [byokSaving, setByokSaving]   = useState(false);
  const [byokMessage, setByokMessage] = useState(null);

  const handleSave = async () => {
    const trimmedKey = byokInput.trim();
    if (!trimmedKey) return;
    setByokSaving(true);
    setByokMessage(null);
    try {
      await saveByokKey(trimmedKey);
      setByokInput('');
      setByokMessage({ type: 'success', text: 'API key guardada correctamente.' });
      onKeyChange(true);
    } catch (err) {
      const status = err?.response?.status;
      const text = status === 403
        ? 'Requiere plan Enterprise.'
        : (err?.response?.data?.error || 'No se pudo guardar la API key.');
      setByokMessage({ type: 'error', text });
    } finally {
      setByokSaving(false);
    }
  };

  const handleDelete = async () => {
    setByokSaving(true);
    setByokMessage(null);
    try {
      await saveByokKey(null);
      setByokMessage({ type: 'success', text: 'API key eliminada.' });
      onKeyChange(false);
    } catch (_err) {
      setByokMessage({ type: 'error', text: 'No se pudo eliminar la API key.' });
    } finally {
      setByokSaving(false);
    }
  };

  return (
    <div className="bg-slate-800 rounded-xl p-6 border border-slate-700 space-y-4">
      <h3 className="font-bold text-white flex items-center gap-2">
        <Key size={18} className="text-indigo-400" />
        Bring Your Own Key (BYOK)
      </h3>
      <p className="text-slate-400 text-sm">
        Usa tu propia API key de Anthropic en lugar de la key compartida de CONNEX.
      </p>

      <FeedbackAlert feedback={byokMessage} />

      <ByokKeyInput
        value={byokInput}
        onChange={(e) => setByokInput(e.target.value)}
        visible={byokVisible}
        onToggle={() => setByokVisible((prev) => !prev)}
        hasExistingKey={hasCustomKey}
      />

      <ByokActions
        canSave={byokInput.trim().length > 0}
        onSave={handleSave}
        saving={byokSaving}
        hasExistingKey={hasCustomKey}
        onDelete={handleDelete}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// AI Configuration Panel
// ---------------------------------------------------------------------------

function AiConfigPanel({ config, usage, loading, saving, saved, error, onSave }) {
  const [form, setForm] = useState(null);
  // hasCustomKey is derived from the config and updated locally after BYOK operations
  const [hasCustomKey, setHasCustomKey] = useState(false);
  const { currentPlan, planLoading } = useBillingPlan();
  const isEnterprise = currentPlan === 'enterprise';

  useEffect(() => {
    if (config) {
      setForm({ ...config, escalationKeywordsRaw: (config.escalationKeywords || []).join(', ') });
      setHasCustomKey(Boolean(config.hasCustomKey));
    }
  }, [config]);

  const handleToggle = (field) => setForm((prev) => ({ ...prev, [field]: !prev[field] }));

  const handleSave = (e) => {
    e.preventDefault();
    const keywords = form.escalationKeywordsRaw
      .split(',')
      .map((k) => k.trim())
      .filter(Boolean);
    onSave({ ...form, escalationKeywords: keywords });
  };

  if (loading || !form || planLoading) {
    return <div className="flex items-center gap-2 text-slate-400 py-8"><Spinner size="sm" variant="ring" />Cargando configuración de IA...</div>;
  }

  const usagePct = Math.min(100, Math.round((usage.tokensUsed / usage.limit) * 100)) || 0;
  const usageColor = usagePct > 80 ? 'bg-red-500' : usagePct > 60 ? 'bg-orange-500' : 'bg-indigo-500';

  return (
    <div className="space-y-5">
      {!config.apiKeyConfigured && (
        <div className="flex items-start gap-2 p-3 rounded-lg bg-yellow-900/30 border border-yellow-700 text-yellow-300 text-sm">
          <AlertTriangle size={15} className="mt-0.5 shrink-0" />
          ANTHROPIC_API_KEY no configurada en el servidor. La IA está en modo demo — no enviará respuestas reales.
        </div>
      )}

      {error && <FeedbackAlert feedback={{ type: 'error', text: error }} />}
      {saved && <FeedbackAlert feedback={{ type: 'success', text: 'Configuración de IA guardada.' }} />}

      <form onSubmit={handleSave} className="space-y-5">
        <div className="bg-slate-800 rounded-xl p-6 border border-slate-700 space-y-4">
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Brain size={20} className="text-indigo-400" />
            Asistente IA
          </h2>

          {/* Enable AI */}
          <div className="flex items-center justify-between p-4 bg-slate-700 rounded-lg">
            <div>
              <p className="text-white font-semibold text-sm">Activar IA</p>
              <p className="text-slate-400 text-xs mt-0.5">Habilita respuestas automáticas con inteligencia artificial</p>
            </div>
            <input type="checkbox" checked={!!form.isEnabled} onChange={() => handleToggle('isEnabled')}
              className="w-5 h-5 rounded accent-indigo-500 cursor-pointer" />
          </div>

          {/* Auto reply */}
          <div className="flex items-center justify-between p-4 bg-slate-700 rounded-lg">
            <div>
              <p className="text-white font-semibold text-sm">Respuesta automática</p>
              <p className="text-slate-400 text-xs mt-0.5">La IA responde cuando no hay agente disponible</p>
            </div>
            <input type="checkbox" checked={!!form.autoReplyEnabled} onChange={() => handleToggle('autoReplyEnabled')}
              className="w-5 h-5 rounded accent-indigo-500 cursor-pointer" />
          </div>

          {/* Allow general knowledge — COMP-03 */}
          <div className="flex items-center justify-between p-4 bg-slate-700 rounded-lg">
            <div>
              <p className="text-white font-semibold text-sm">Permitir conocimiento general</p>
              <p className="text-slate-400 text-xs mt-0.5">
                Si está desactivado, la IA solo responde con información de tu Base de Conocimiento —
                si no encuentra nada relevante, indica que no tiene información en vez de inventar una respuesta.
              </p>
            </div>
            <input type="checkbox" checked={!!form.allowGeneralKnowledge} onChange={() => handleToggle('allowGeneralKnowledge')}
              className="w-5 h-5 rounded accent-indigo-500 cursor-pointer shrink-0 ml-4" />
          </div>

          {/* Use Quick Replies as source — COMP-03 */}
          <div className="flex items-center justify-between p-4 bg-slate-700 rounded-lg">
            <div>
              <p className="text-white font-semibold text-sm">Usar Respuestas Rápidas como contexto</p>
              <p className="text-slate-400 text-xs mt-0.5">
                Incluye el contenido de tus Respuestas Rápidas guardadas como contexto adicional al generar sugerencias de respuesta.
              </p>
            </div>
            <input type="checkbox" checked={!!form.useQuickRepliesAsSource} onChange={() => handleToggle('useQuickRepliesAsSource')}
              className="w-5 h-5 rounded accent-indigo-500 cursor-pointer shrink-0 ml-4" />
          </div>

          {/* Brand persona — COMP-03 */}
          <div>
            <label className="block text-sm text-slate-300 mb-1.5">Identidad de marca (opcional)</label>
            <textarea rows={3} maxLength={MAX_AI_PERSONA_LENGTH} value={form.aiPersona || ''}
              onChange={(e) => setForm((p) => ({ ...p, aiPersona: e.target.value }))}
              placeholder="Somos una empresa cercana y directa, evitamos tecnicismos..."
              className="w-full px-4 py-2.5 bg-slate-700 border border-slate-600 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 text-sm resize-none" />
            <div className="flex justify-between items-start mt-1">
              <p className="text-xs text-slate-500">Se antepone al prompt del sistema para darle personalidad de marca a las respuestas de la IA.</p>
              <p className="text-xs text-slate-500 shrink-0 ml-3">{(form.aiPersona || '').length}/{MAX_AI_PERSONA_LENGTH}</p>
            </div>
          </div>

          {/* System prompt */}
          <div>
            <label className="block text-sm text-slate-300 mb-1.5">Prompt del sistema</label>
            <textarea rows={4} value={form.systemPrompt || ''} onChange={(e) => setForm((p) => ({ ...p, systemPrompt: e.target.value }))}
              placeholder="Eres un asistente amigable de atención al cliente de [empresa]..."
              className="w-full px-4 py-2.5 bg-slate-700 border border-slate-600 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 text-sm resize-none" />
            <p className="text-xs text-slate-500 mt-1">Define el comportamiento y tono de la IA para tu empresa.</p>
          </div>
        </div>

        <div className="bg-slate-800 rounded-xl p-6 border border-slate-700 space-y-4">
          <h3 className="font-bold text-white">Escalado automático</h3>

          <div className="flex items-center justify-between p-4 bg-slate-700 rounded-lg">
            <div>
              <p className="text-white font-semibold text-sm">Activar escalado</p>
              <p className="text-slate-400 text-xs mt-0.5">Deriva a un agente humano cuando detecta palabras clave o sentimiento negativo</p>
            </div>
            <input type="checkbox" checked={!!form.escalationEnabled} onChange={() => handleToggle('escalationEnabled')}
              className="w-5 h-5 rounded accent-indigo-500 cursor-pointer" />
          </div>

          <div>
            <label className="block text-sm text-slate-300 mb-1.5">Palabras clave de escalado</label>
            <input type="text" value={form.escalationKeywordsRaw || ''} onChange={(e) => setForm((p) => ({ ...p, escalationKeywordsRaw: e.target.value }))}
              placeholder="urgente, queja, cancelar, hablar con humano"
              className="w-full px-4 py-2.5 bg-slate-700 border border-slate-600 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 text-sm" />
            <p className="text-xs text-slate-500 mt-1">Separadas por coma. Si el mensaje contiene alguna, se escala inmediatamente.</p>
          </div>
        </div>

        <div className="bg-slate-800 rounded-xl p-6 border border-slate-700 space-y-3">
          <h3 className="font-bold text-white">Uso del mes</h3>
          <div className="flex justify-between text-sm text-slate-400 mb-1">
            <span>{usage.tokensUsed.toLocaleString()} tokens usados</span>
            <span>{usage.limit.toLocaleString()} límite</span>
          </div>
          <div className="w-full bg-slate-700 rounded-full h-2.5">
            <div className={`${usageColor} h-2.5 rounded-full transition-all`} style={{ width: `${usagePct}%` }} />
          </div>
          <p className="text-xs text-slate-500">{usagePct}% del límite mensual utilizado</p>
        </div>

        <div className="flex justify-end">
          <button type="submit" disabled={saving}
            className="flex items-center gap-2 px-6 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:bg-indigo-800 disabled:cursor-not-allowed rounded-lg text-white font-semibold text-sm transition">
            {saving ? <Loader size={16} className="animate-spin" /> : <Save size={16} />}
            {saving ? 'Guardando...' : 'Guardar configuración'}
          </button>
        </div>
      </form>

      {/* BYOK section — only rendered for enterprise tenants */}
      {isEnterprise && (
        <ByokPanel
          hasCustomKey={hasCustomKey}
          onKeyChange={setHasCustomKey}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Business Hours Tab
// ---------------------------------------------------------------------------

/**
 * A single row in the business-hours table.
 * Controls for open/close time are disabled when the day is toggled off.
 */
function BusinessHoursDayRow({ dayKey, dayConfig, onToggle, onTimeChange }) {
  const { enabled, open, close } = dayConfig;

  return (
    <tr className="border-b border-slate-700/50">
      <td className="py-3 pr-4 w-28">
        <span className={`text-sm font-medium ${enabled ? 'text-white' : 'text-slate-500'}`}>
          {DAY_LABELS[dayKey]}
        </span>
      </td>
      <td className="py-3 px-4 w-24">
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={enabled}
            onChange={() => onToggle(dayKey)}
            className="w-4 h-4 rounded accent-indigo-500 cursor-pointer"
            aria-label={`Habilitar ${DAY_LABELS[dayKey]}`}
          />
          <span className="text-xs text-slate-400">{enabled ? 'Abierto' : 'Cerrado'}</span>
        </label>
      </td>
      <td className="py-3 px-4">
        <input
          type="time"
          value={open}
          disabled={!enabled}
          onChange={(e) => onTimeChange(dayKey, 'open', e.target.value)}
          aria-label={`Hora apertura ${DAY_LABELS[dayKey]}`}
          className="w-full px-3 py-1.5 bg-slate-700 border border-slate-600 rounded-lg text-white text-sm focus:outline-none focus:border-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed"
        />
      </td>
      <td className="py-3 pl-4">
        <input
          type="time"
          value={close}
          disabled={!enabled}
          onChange={(e) => onTimeChange(dayKey, 'close', e.target.value)}
          aria-label={`Hora cierre ${DAY_LABELS[dayKey]}`}
          className="w-full px-3 py-1.5 bg-slate-700 border border-slate-600 rounded-lg text-white text-sm focus:outline-none focus:border-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed"
        />
      </td>
    </tr>
  );
}

function useBusinessHours(tenantId) {
  const [businessHours, setBusinessHours] = useState(null);
  const [timezone, setTimezone]           = useState('America/Bogota');
  const [afterHoursMessage, setAfterHoursMessage] = useState('');
  const [loading, setLoading]   = useState(true);
  const [saving, setSaving]     = useState(false);
  const [feedback, setFeedback] = useState(null);
  const isMountedRef = useIsMountedRef();

  useEffect(() => {
    if (!tenantId) { setLoading(false); return; }
    const load = async () => {
      try {
        const data = await businessHoursService.getBusinessHoursConfig(tenantId);
        if (isMountedRef.current) {
          setBusinessHours(data.businessHours);
          setTimezone(data.timezone);
          setAfterHoursMessage(data.afterHoursMessage);
        }
      } catch (_err) {
        if (isMountedRef.current) setFeedback({ type: 'error', text: 'No se pudo cargar el horario comercial.' });
      } finally {
        if (isMountedRef.current) setLoading(false);
      }
    };
    load();
  }, [tenantId, isMountedRef]);

  const handleDayToggle = (dayKey) => {
    setBusinessHours((prev) => ({
      ...prev,
      [dayKey]: { ...prev[dayKey], enabled: !prev[dayKey].enabled },
    }));
  };

  const handleTimeChange = (dayKey, field, value) => {
    setBusinessHours((prev) => ({
      ...prev,
      [dayKey]: { ...prev[dayKey], [field]: value },
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      await businessHoursService.saveBusinessHoursConfig(tenantId, {
        businessHours,
        timezone,
        afterHoursMessage,
      });
      setFeedback({ type: 'success', text: 'Horario comercial guardado correctamente.' });
    } catch (_err) {
      setFeedback({ type: 'error', text: 'No se pudo guardar el horario comercial.' });
    } finally {
      setSaving(false);
    }
  };

  return {
    businessHours, timezone, setTimezone,
    afterHoursMessage, setAfterHoursMessage,
    loading, saving, feedback,
    handleDayToggle, handleTimeChange, handleSave,
  };
}

function BusinessHoursTab() {
  const user = authService.getUser();
  const tenantId = user?.tenantId;

  const {
    businessHours, timezone, setTimezone,
    afterHoursMessage, setAfterHoursMessage,
    loading, saving, feedback,
    handleDayToggle, handleTimeChange, handleSave,
  } = useBusinessHours(tenantId);

  if (!tenantId) {
    return (
      <div className="bg-slate-800 rounded-xl p-6 border border-slate-700">
        <p className="text-slate-400 text-sm">No hay un tenant activo. Inicia sesión de nuevo.</p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-slate-400 py-8">
        <Spinner size="sm" variant="ring" /> Cargando horario comercial...
      </div>
    );
  }

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <FeedbackAlert feedback={feedback} />

      {/* Timezone selector */}
      <div className="bg-slate-800 rounded-xl p-6 border border-slate-700 space-y-4">
        <h2 className="text-xl font-bold text-white flex items-center gap-2">
          <Clock size={20} className="text-indigo-400" />
          Horario Comercial
        </h2>

        <div>
          <label className="block text-sm text-slate-300 mb-1.5">Zona horaria</label>
          <select
            value={timezone}
            onChange={(e) => setTimezone(e.target.value)}
            className="w-full px-4 py-2.5 bg-slate-700 border border-slate-600 rounded-lg text-white focus:outline-none focus:border-indigo-500 text-sm"
          >
            {TIMEZONE_GROUPS.map((group) => (
              <optgroup key={group.group} label={group.group}>
                {group.zones.map((z) => (
                  <option key={z.value} value={z.value}>{z.label}</option>
                ))}
              </optgroup>
            ))}
          </select>
          <p className="text-xs text-slate-500 mt-1">
            Zona activa: <span className="font-mono text-slate-400">{timezone}</span>
          </p>
        </div>
      </div>

      {/* Weekly schedule table */}
      <div className="bg-slate-800 rounded-xl p-6 border border-slate-700">
        <h3 className="font-bold text-white mb-4">Horario por día</h3>
        {businessHours && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-slate-400 border-b border-slate-700 text-left">
                  <th className="pb-3 pr-4 font-medium">Día</th>
                  <th className="pb-3 px-4 font-medium">Estado</th>
                  <th className="pb-3 px-4 font-medium">Apertura</th>
                  <th className="pb-3 pl-4 font-medium">Cierre</th>
                </tr>
              </thead>
              <tbody>
                {ORDERED_DAY_KEYS.map((dayKey) => (
                  <BusinessHoursDayRow
                    key={dayKey}
                    dayKey={dayKey}
                    dayConfig={businessHours[dayKey]}
                    onToggle={handleDayToggle}
                    onTimeChange={handleTimeChange}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* After-hours message */}
      <div className="bg-slate-800 rounded-xl p-6 border border-slate-700 space-y-3">
        <h3 className="font-bold text-white">Mensaje fuera de horario</h3>
        <textarea
          rows={4}
          value={afterHoursMessage}
          onChange={(e) => setAfterHoursMessage(e.target.value)}
          maxLength={MAX_AFTER_HOURS_MSG_LENGTH}
          placeholder="Ej: Gracias por contactarnos. Nuestro horario de atención es de lunes a viernes de 8:00 a 18:00. Te responderemos en cuanto estemos disponibles."
          className="w-full px-4 py-2.5 bg-slate-700 border border-slate-600 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 text-sm resize-none"
        />
        <p className="text-xs text-slate-500 text-right">
          {afterHoursMessage.length}/{MAX_AFTER_HOURS_MSG_LENGTH} caracteres
        </p>
      </div>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="flex items-center gap-2 px-6 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:bg-indigo-800 disabled:cursor-not-allowed rounded-lg text-white font-semibold text-sm transition"
        >
          {saving ? <Loader size={16} className="animate-spin" /> : <Save size={16} />}
          {saving ? 'Guardando...' : 'Guardar horario'}
        </button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Team Tab
// ---------------------------------------------------------------------------

const MEMBER_ROLES = ['owner', 'admin', 'agent', 'viewer'];

const ROLE_BADGE_COLORS = {
  owner:  'bg-purple-900/40 text-purple-300 border border-purple-700',
  admin:  'bg-indigo-900/40 text-indigo-300 border border-indigo-700',
  agent:  'bg-green-900/40 text-green-300 border border-green-700',
  viewer: 'bg-slate-700 text-slate-300 border border-slate-600',
};

function RoleBadge({ role }) {
  const classes = ROLE_BADGE_COLORS[role] || ROLE_BADGE_COLORS.viewer;
  return (
    <span className={`px-2 py-0.5 rounded-full text-xs font-medium capitalize ${classes}`}>{role}</span>
  );
}

function InvitationTokenModal({ token, expiresAt, onClose }) {
  const [copied, setCopied] = useState(false);
  const handleCopy = () => {
    navigator.clipboard.writeText(token).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };
  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="invitation-token-modal-title"
        className="bg-slate-800 border border-slate-700 rounded-xl p-6 max-w-md w-full shadow-2xl"
      >
        <h3 id="invitation-token-modal-title" className="text-white font-bold text-lg mb-2">Invitación generada</h3>
        <p className="text-slate-400 text-sm mb-4">
          Copia este token y envíalo al usuario invitado. Expira el{' '}
          <span className="text-slate-200">{new Date(expiresAt).toLocaleDateString('es-CO')}</span>.
        </p>
        <div className="bg-slate-900 border border-slate-700 rounded-lg p-3 mb-4 font-mono text-xs text-slate-300 break-all">
          {token}
        </div>
        <div className="flex gap-3 justify-end">
          <button onClick={handleCopy} className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-sm font-medium transition">
            {copied ? '¡Copiado!' : 'Copiar token'}
          </button>
          <button onClick={onClose} className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-slate-200 rounded-lg text-sm font-medium transition">
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}

function RoleSelector({ member, onRoleChange }) {
  const [saving, setSaving] = useState(false);
  const isOwner = member.role === 'owner';

  const handleChange = async (e) => {
    const newRole = e.target.value;
    if (newRole === member.role) return;
    setSaving(true);
    try {
      await onRoleChange(member.id, newRole);
    } finally {
      setSaving(false);
    }
  };

  if (isOwner) {
    // Owner role cannot be changed — show read-only badge instead of select
    return <RoleBadge role={member.role} />;
  }

  return (
    <div className="relative flex items-center">
      {saving && <Loader size={12} className="animate-spin text-slate-400 absolute -left-5" />}
      <select
        value={member.role}
        onChange={handleChange}
        disabled={saving}
        aria-label={`Rol de ${member.email}`}
        className="px-2 py-1 bg-slate-700 border border-slate-600 rounded-lg text-white text-xs focus:outline-none focus:border-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {MEMBER_ROLES.map((r) => (
          <option key={r} value={r} className="capitalize">{r}</option>
        ))}
      </select>
    </div>
  );
}

function MemberRow({ member, currentUserId, onRemove, canRemove, canChangeRole, onRoleChange }) {
  return (
    <li className="flex items-center gap-3 p-3 bg-slate-700 rounded-lg">
      <div className="w-9 h-9 rounded-full bg-indigo-600 flex items-center justify-center text-white text-xs font-bold shrink-0">
        {(member.name || member.email || '?').slice(0, 2).toUpperCase()}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-white text-sm font-medium truncate">
          {member.name || member.email}
          {member.userId === currentUserId && <span className="ml-2 text-xs text-slate-500">(tú)</span>}
        </p>
        {member.name && <p className="text-slate-400 text-xs truncate">{member.email}</p>}
      </div>
      {/* Role control: dropdown for managers, badge for read-only roles */}
      {canChangeRole
        ? <RoleSelector member={member} onRoleChange={onRoleChange} />
        : <RoleBadge role={member.role} />
      }
      {/* Remove button: only shown to owner/admin and only for other members (not self) */}
      {canRemove && member.userId !== currentUserId && (
        <button
          onClick={onRemove}
          className="p-1.5 text-slate-500 hover:text-red-400 hover:bg-red-900/20 rounded-lg transition"
          aria-label={`Remover a ${member.email}`}
        >
          <Trash2 size={15} />
        </button>
      )}
    </li>
  );
}

function TeamTab() {
  const user = authService.getUser();
  const tenantId = user?.tenantId;
  const tenantRole = user?.tenantRole || 'viewer';
  const isTeamManager = TEAM_MANAGE_ROLES.has(tenantRole);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState(null);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('agent');
  const [inviting, setInviting] = useState(false);
  const [inviteFeedback, setInviteFeedback] = useState(null);
  const [invitationResult, setInvitationResult] = useState(null);
  const [pendingRemove, setPendingRemove] = useState(null);
  const isMountedRef = useIsMountedRef();

  useEffect(() => {
    if (!tenantId) return;
    const load = async () => {
      setLoading(true);
      setListError(null);
      try {
        const data = await tenantMembersService.listMembers(tenantId);
        const list = Array.isArray(data) ? data : (data.members ?? []);
        if (isMountedRef.current) setMembers(list);
      } catch (err) {
        if (isMountedRef.current) setListError(err?.response?.data?.message || 'No se pudieron cargar los miembros.');
      } finally {
        if (isMountedRef.current) setLoading(false);
      }
    };
    load();
  }, [tenantId, isMountedRef]);

  const handleInvite = async (e) => {
    e.preventDefault();
    if (!inviteEmail.trim()) return;
    setInviting(true);
    setInviteFeedback(null);
    try {
      const result = await tenantMembersService.inviteMember(tenantId, inviteEmail.trim(), inviteRole);
      setInvitationResult(result);
      setInviteEmail('');
      setInviteRole('agent');
    } catch (err) {
      setInviteFeedback({ type: 'error', text: err?.response?.data?.message || 'No se pudo enviar la invitación.' });
    } finally {
      setInviting(false);
    }
  };

  const handleConfirmRemove = async () => {
    if (!pendingRemove) return;
    try {
      await tenantMembersService.removeMember(tenantId, pendingRemove.id);
      setMembers((prev) => prev.filter((m) => m.id !== pendingRemove.id));
    } catch (err) {
      setListError(err?.response?.data?.message || 'No se pudo remover el miembro.');
    } finally {
      setPendingRemove(null);
    }
  };

  // Updates a member's role locally after a successful PATCH
  const handleRoleChange = async (membId, newRole) => {
    setListError(null);
    try {
      await tenantMembersService.updateMemberRole(tenantId, membId, newRole);
      setMembers((prev) =>
        prev.map((m) => (m.id === membId ? { ...m, role: newRole } : m))
      );
    } catch (err) {
      setListError(err?.response?.data?.message || 'No se pudo actualizar el rol.');
    }
  };

  if (!tenantId) return (
    <div className="bg-slate-800 rounded-xl p-6 border border-slate-700">
      <p className="text-slate-400 text-sm">No hay un tenant activo. Inicia sesión de nuevo.</p>
    </div>
  );

  return (
    <>
      {!isTeamManager && <ViewerReadOnlyBanner role={tenantRole} />}

      {invitationResult && (
        <InvitationTokenModal
          token={invitationResult.token}
          expiresAt={invitationResult.expiresAt}
          onClose={() => setInvitationResult(null)}
        />
      )}

      {pendingRemove && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="remove-member-modal-title"
            className="bg-slate-800 border border-slate-700 rounded-xl p-6 max-w-sm w-full shadow-2xl"
          >
            <h3 id="remove-member-modal-title" className="text-white font-bold text-lg mb-2">Remover miembro</h3>
            <p className="text-slate-400 text-sm mb-6">
              ¿Estás seguro de que deseas remover a <span className="text-slate-200 font-semibold">{pendingRemove.email}</span>?
            </p>
            <div className="flex gap-3 justify-end">
              <button onClick={handleConfirmRemove} className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white rounded-lg text-sm font-medium transition">Remover</button>
              <button onClick={() => setPendingRemove(null)} className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-slate-200 rounded-lg text-sm font-medium transition">Cancelar</button>
            </div>
          </div>
        </div>
      )}

      {/* Invite panel — only owner/admin */}
      {isTeamManager && (
        <div className="bg-slate-800 rounded-xl p-6 border border-slate-700 space-y-4">
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <UserPlus size={20} className="text-indigo-400" /> Invitar miembro
          </h2>
          <FeedbackAlert feedback={inviteFeedback} />
          <form onSubmit={handleInvite} className="flex flex-col sm:flex-row gap-3">
            <input
              type="email"
              placeholder="correo@empresa.com"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              required
              className="flex-1 px-4 py-2.5 bg-slate-700 border border-slate-600 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 text-sm"
            />
            <select
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value)}
              className="px-4 py-2.5 bg-slate-700 border border-slate-600 rounded-lg text-white focus:outline-none focus:border-indigo-500 text-sm"
            >
              {MEMBER_ROLES.map((r) => <option key={r} value={r} className="capitalize">{r}</option>)}
            </select>
            <button
              type="submit"
              disabled={inviting || !inviteEmail.trim()}
              className="flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:bg-indigo-800 disabled:cursor-not-allowed rounded-lg text-white font-semibold text-sm transition"
            >
              {inviting ? <Loader size={15} className="animate-spin" /> : <UserPlus size={15} />}
              {inviting ? 'Invitando...' : 'Invitar'}
            </button>
          </form>
        </div>
      )}

      <div className="bg-slate-800 rounded-xl p-6 border border-slate-700">
        <h2 className="text-xl font-bold text-white mb-5 flex items-center gap-2">
          <Users size={20} className="text-indigo-400" /> Miembros activos
        </h2>
        {loading && <div className="flex items-center gap-2 text-slate-400 py-4"><Spinner size="sm" variant="dots" /> Cargando...</div>}
        {listError && <FeedbackAlert feedback={{ type: 'error', text: listError }} />}
        {!loading && !listError && members.length === 0 && (
          <p className="text-slate-500 text-sm py-4">No hay miembros registrados en este tenant.</p>
        )}
        {!loading && members.length > 0 && (
          <ul className="space-y-2">
            {members.map((m) => (
              <MemberRow
                key={m.id}
                member={m}
                currentUserId={user.id}
                canRemove={isTeamManager}
                onRemove={() => setPendingRemove(m)}
                canChangeRole={isTeamManager}
                onRoleChange={handleRoleChange}
              />
            ))}
          </ul>
        )}
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
// API Tokens Panel
// ---------------------------------------------------------------------------

/** Shows the raw token once — user must copy and confirm before dismissal. */
function RawTokenModal({ rawToken, onClose, t }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(rawToken);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (_err) {
      // Clipboard API unavailable — user must copy manually
    }
  };

  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="raw-token-modal-title"
        className="bg-slate-800 border border-yellow-600 rounded-xl p-6 max-w-lg w-full shadow-2xl space-y-4"
      >
        <div className="flex items-center gap-2 text-yellow-400">
          <Key size={20} />
          <h3 id="raw-token-modal-title" className="font-bold text-lg">{t('api.rawToken.title')}</h3>
        </div>
        <p className="text-slate-400 text-sm">{t('api.rawToken.desc')}</p>
        <div className="flex items-center gap-2 bg-slate-900 border border-slate-700 rounded-lg p-3">
          <code className="flex-1 text-green-400 text-sm font-mono break-all">{rawToken}</code>
          <button
            onClick={handleCopy}
            className="shrink-0 p-2 bg-slate-700 hover:bg-slate-600 rounded-lg text-slate-300 transition"
            title={t('api.copy')}
          >
            {copied ? <Check size={16} className="text-green-400" /> : <Copy size={16} />}
          </button>
        </div>
        <div className="flex justify-end">
          <button
            onClick={onClose}
            className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg font-semibold text-sm transition"
          >
            {t('api.close')}
          </button>
        </div>
      </div>
    </div>
  );
}

function ApiTokensPanel() {
  const { t } = useSettings();
  const [tokens, setTokens] = useState([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [newTokenName, setNewTokenName] = useState('');
  const [rawToken, setRawToken] = useState(null);
  const [error, setError] = useState(null);
  const [pendingRevoke, setPendingRevoke] = useState(null);
  const isMountedRef = useIsMountedRef();

  useEffect(() => {
    const load = async () => {
      try {
        const data = await apiTokensService.listTokens();
        if (isMountedRef.current) setTokens(data || []);
      } catch (err) {
        if (isMountedRef.current) setError(err?.response?.data?.message || 'Error al cargar tokens.');
      } finally {
        if (isMountedRef.current) setLoading(false);
      }
    };
    load();
  }, [isMountedRef]);

  const handleCreate = async (e) => {
    e.preventDefault();
    const trimmedName = newTokenName.trim();
    if (!trimmedName) return;
    setCreating(true);
    setError(null);
    try {
      const result = await apiTokensService.createToken(trimmedName);
      const newTokenEntry = {
        id:         result.tokenId,
        name:       result.name,
        expiresAt:  result.expiresAt || null,
        createdAt:  result.createdAt,
        lastUsedAt: null,
        isActive:   true,
      };
      setTokens((prev) => [newTokenEntry, ...prev]);
      setRawToken(result.rawToken);
      setNewTokenName('');
    } catch (err) {
      setError(err?.response?.data?.message || 'No se pudo crear el token.');
    } finally {
      setCreating(false);
    }
  };

  const handleRevoke = async (id) => {
    try {
      await apiTokensService.revokeToken(id);
      setTokens((prev) => prev.filter((tk) => tk.id !== id));
    } catch (err) {
      setError(err?.response?.data?.message || 'No se pudo revocar el token.');
    } finally {
      setPendingRevoke(null);
    }
  };

  const formatDate = (iso) => {
    if (!iso) return t('api.never');
    return new Date(iso).toLocaleDateString();
  };

  return (
    <div className="space-y-6">
      {rawToken && (
        <RawTokenModal rawToken={rawToken} onClose={() => setRawToken(null)} t={t} />
      )}

      {pendingRevoke && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="revoke-token-modal-title"
            className="bg-slate-800 border border-slate-700 rounded-xl p-6 max-w-sm w-full shadow-2xl space-y-4"
          >
            <h3 id="revoke-token-modal-title" className="text-white font-bold text-lg">Revocar token</h3>
            <p className="text-slate-400 text-sm">{t('api.revokeConfirm')}</p>
            <div className="flex gap-3 justify-end">
              <button
                onClick={() => handleRevoke(pendingRevoke)}
                className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white rounded-lg text-sm font-medium transition"
              >
                {t('api.revoke')}
              </button>
              <button
                onClick={() => setPendingRevoke(null)}
                className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-slate-200 rounded-lg text-sm font-medium transition"
              >
                {t('action.cancel')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create token form */}
      <div className="bg-slate-800 rounded-xl p-6 border border-slate-700 space-y-4">
        <div className="flex items-center gap-2 mb-1">
          <Key size={20} className="text-indigo-400" />
          <h2 className="text-xl font-bold text-white">{t('api.title')}</h2>
        </div>
        <p className="text-slate-400 text-sm">{t('api.desc')}</p>
        {error && <FeedbackAlert feedback={{ type: 'error', text: error }} />}
        <form onSubmit={handleCreate} className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            placeholder={t('api.name.placeholder')}
            value={newTokenName}
            onChange={(e) => setNewTokenName(e.target.value)}
            required
            className="flex-1 px-4 py-2.5 bg-slate-700 border border-slate-600 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 text-sm"
          />
          <button
            type="submit"
            disabled={creating || !newTokenName.trim()}
            className="flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:bg-indigo-800 disabled:cursor-not-allowed rounded-lg text-white font-semibold text-sm transition"
          >
            {creating ? <Loader size={15} className="animate-spin" /> : <Key size={15} />}
            {creating ? t('api.creating') : t('api.create')}
          </button>
        </form>
      </div>

      {/* Token list */}
      <div className="bg-slate-800 rounded-xl p-6 border border-slate-700">
        {loading ? (
          <div className="flex items-center gap-2 text-slate-400 py-4">
            <Spinner size="sm" variant="ring" /> Cargando...
          </div>
        ) : tokens.length === 0 ? (
          <p className="text-slate-400 text-sm text-center py-8">{t('api.empty')}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-slate-400 border-b border-slate-700">
                  <th className="text-left pb-3 pr-4">ID</th>
                  <th className="text-left pb-3 px-4">Nombre</th>
                  <th className="text-left pb-3 px-4">{t('api.created')}</th>
                  <th className="text-left pb-3 px-4">{t('api.lastUsed')}</th>
                  <th className="text-right pb-3 pl-4"></th>
                </tr>
              </thead>
              <tbody>
                {tokens.map((token) => (
                  <tr key={token.id} className="border-b border-slate-700/50 hover:bg-slate-700/30 transition">
                    <td className="py-3 pr-4">
                      <code className="text-xs text-slate-400 font-mono">
                        {token.id.slice(0, TOKEN_VISUAL_ID_LENGTH)}
                      </code>
                    </td>
                    <td className="py-3 px-4 text-white font-medium">{token.name}</td>
                    <td className="py-3 px-4 text-slate-400">{formatDate(token.createdAt)}</td>
                    <td className="py-3 px-4 text-slate-400">{formatDate(token.lastUsedAt)}</td>
                    <td className="py-3 pl-4 text-right">
                      <button
                        onClick={() => setPendingRevoke(token.id)}
                        className="flex items-center gap-1 ml-auto px-3 py-1.5 bg-red-900/30 hover:bg-red-900/60 border border-red-700/40 text-red-400 rounded-lg text-xs font-medium transition"
                      >
                        <Trash2 size={13} />
                        {t('api.revoke')}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Quick Replies Panel
// ---------------------------------------------------------------------------

function QuickRepliesPanel() {
  const [items, setItems]                 = useState([]);
  const [loading, setLoading]             = useState(true);
  const [showForm, setShowForm]           = useState(false);
  const [newShortcut, setNewShortcut]     = useState('');
  const [newContent, setNewContent]       = useState('');
  const [saving, setSaving]               = useState(false);
  const [feedback, setFeedback]           = useState(null);
  const [deleteConfirm, setDeleteConfirm] = useState({ show: false, item: null });
  const isMountedRef = useIsMountedRef();

  const loadItems = useCallback(async () => {
    setLoading(true);
    try {
      const data = await quickRepliesService.getAll();
      if (isMountedRef.current) setItems(Array.isArray(data) ? data : []);
    } catch (_err) {
      if (isMountedRef.current) setFeedback({ type: 'error', text: 'No se pudieron cargar las respuestas rápidas.' });
    } finally {
      if (isMountedRef.current) setLoading(false);
    }
  }, [isMountedRef]);

  useEffect(() => {
    loadItems();
  }, [loadItems]);

  const handleCreate = async (e) => {
    e.preventDefault();
    const trimmedShortcut = newShortcut.trim();
    const trimmedContent  = newContent.trim();
    if (!trimmedShortcut || !trimmedContent) {
      setFeedback({ type: 'error', text: 'El atajo y el contenido son obligatorios.' });
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      await quickRepliesService.create(trimmedShortcut, trimmedContent);
      setNewShortcut('');
      setNewContent('');
      setShowForm(false);
      await loadItems();
    } catch (err) {
      setFeedback({ type: 'error', text: err?.response?.data?.error || 'No se pudo guardar.' });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteConfirmed = async () => {
    if (!deleteConfirm.item) return;
    try {
      await quickRepliesService.remove(deleteConfirm.item.id);
      setItems((prev) => prev.filter((i) => i.id !== deleteConfirm.item.id));
      setDeleteConfirm({ show: false, item: null });
    } catch (_err) {
      setFeedback({ type: 'error', text: 'No se pudo eliminar la respuesta rápida.' });
      setDeleteConfirm({ show: false, item: null });
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-slate-800 rounded-xl p-6 border border-slate-700">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <MessageSquare size={20} className="text-indigo-400" />
            Respuestas Rápidas
          </h2>
          <button
            onClick={() => { setShowForm((prev) => !prev); setFeedback(null); }}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-sm font-medium transition"
          >
            {showForm ? <X size={15} /> : <Plus size={15} />}
            {showForm ? 'Cancelar' : 'Nueva respuesta'}
          </button>
        </div>

        <FeedbackAlert feedback={feedback} />

        {showForm && (
          <form onSubmit={handleCreate} className="mb-5 p-4 bg-slate-700/50 border border-slate-600 rounded-lg space-y-3">
            <div>
              <label className="block text-sm text-slate-300 mb-1.5">Atajo (sin la /)</label>
              <input
                type="text"
                value={newShortcut}
                onChange={(e) => setNewShortcut(e.target.value.replace(/\//g, ''))}
                placeholder="saludo"
                className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-sm text-slate-300 mb-1.5">Contenido</label>
              <textarea
                rows={3}
                value={newContent}
                onChange={(e) => setNewContent(e.target.value)}
                placeholder="Hola, ¿en qué puedo ayudarte hoy?"
                className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 text-sm resize-none"
              />
            </div>
            <div className="flex gap-2 justify-end">
              <button
                type="submit"
                disabled={saving}
                className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:bg-indigo-800 disabled:cursor-not-allowed text-white rounded-lg text-sm font-medium transition"
              >
                {saving ? <Loader size={14} className="animate-spin" /> : <Save size={14} />}
                {saving ? 'Guardando...' : 'Guardar'}
              </button>
            </div>
          </form>
        )}

        {loading ? (
          <div className="flex items-center gap-2 text-slate-400 py-4">
            <Spinner size="sm" variant="ring" /> Cargando...
          </div>
        ) : items.length === 0 ? (
          <p className="text-slate-400 text-sm py-4 text-center">
            No hay respuestas rápidas configuradas. Crea la primera con el botón de arriba.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-slate-400 border-b border-slate-700 text-left">
                  <th className="pb-3 pr-4 font-medium">Atajo</th>
                  <th className="pb-3 px-4 font-medium">Contenido</th>
                  <th className="pb-3 pl-4 text-right font-medium">Acción</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id} className="border-b border-slate-700/50 hover:bg-slate-700/30 transition">
                    <td className="py-3 pr-4">
                      <code className="text-indigo-400 font-mono text-sm">/{item.shortcut}</code>
                    </td>
                    <td className="py-3 px-4 text-slate-300">
                      {item.content.length > 80 ? `${item.content.slice(0, 80)}…` : item.content}
                    </td>
                    <td className="py-3 pl-4 text-right">
                      <button
                        onClick={() => setDeleteConfirm({ show: true, item })}
                        className="p-1.5 text-slate-500 hover:text-red-400 hover:bg-red-900/20 rounded-lg transition"
                        aria-label={`Eliminar /${item.shortcut}`}
                      >
                        <Trash2 size={15} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmModal
        isOpen={deleteConfirm.show}
        title="Eliminar respuesta rápida"
        message={
          <>
            La respuesta rápida{' '}
            <code className="text-indigo-400">/{deleteConfirm.item?.shortcut}</code>{' '}
            se eliminará permanentemente.
          </>
        }
        onConfirm={handleDeleteConfirmed}
        onCancel={() => setDeleteConfirm({ show: false, item: null })}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Conversation Statuses Panel
// ---------------------------------------------------------------------------

function ConversationStatusesPanel() {
  const [items, setItems]         = useState([]);
  const [loading, setLoading]     = useState(true);
  const [showForm, setShowForm]   = useState(false);
  const [newName, setNewName]     = useState('');
  const [newColor, setNewColor]   = useState(DEFAULT_NEW_STATUS_COLOR);
  const [saving, setSaving]       = useState(false);
  const [feedback, setFeedback]   = useState(null);
  const isMountedRef = useIsMountedRef();

  const loadItems = useCallback(async () => {
    setLoading(true);
    try {
      const data = await conversationStatusesService.getAll();
      if (isMountedRef.current) setItems(Array.isArray(data) ? data : []);
    } catch (_err) {
      if (isMountedRef.current) setFeedback({ type: 'error', text: 'No se pudieron cargar los estados.' });
    } finally {
      if (isMountedRef.current) setLoading(false);
    }
  }, [isMountedRef]);

  useEffect(() => {
    loadItems();
  }, [loadItems]);

  const handleCreate = async (e) => {
    e.preventDefault();
    const trimmedName = newName.trim();
    if (!trimmedName) {
      setFeedback({ type: 'error', text: 'El nombre del estado es obligatorio.' });
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      await conversationStatusesService.create(trimmedName, newColor);
      setNewName('');
      setNewColor(DEFAULT_NEW_STATUS_COLOR);
      setShowForm(false);
      await loadItems();
    } catch (err) {
      setFeedback({ type: 'error', text: err?.response?.data?.error || 'No se pudo guardar el estado.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-slate-800 rounded-xl p-6 border border-slate-700">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Activity size={20} className="text-indigo-400" />
            Estados de Conversación
          </h2>
          <button
            onClick={() => { setShowForm((prev) => !prev); setFeedback(null); }}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-sm font-medium transition"
          >
            {showForm ? <X size={15} /> : <Plus size={15} />}
            {showForm ? 'Cancelar' : 'Nuevo estado'}
          </button>
        </div>

        <FeedbackAlert feedback={feedback} />

        {showForm && (
          <form onSubmit={handleCreate} className="mb-5 p-4 bg-slate-700/50 border border-slate-600 rounded-lg space-y-3">
            <div className="flex gap-3 items-end">
              <div className="flex-1">
                <label className="block text-sm text-slate-300 mb-1.5">Nombre del estado</label>
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="En espera de cliente"
                  className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm text-slate-300 mb-1.5">Color</label>
                <input
                  type="color"
                  value={newColor}
                  onChange={(e) => setNewColor(e.target.value)}
                  className="w-10 h-9 rounded-lg cursor-pointer border border-slate-600 bg-slate-700 p-0.5"
                  title="Selecciona un color"
                />
              </div>
            </div>
            <div className="flex gap-2 justify-end">
              <button
                type="submit"
                disabled={saving}
                className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:bg-indigo-800 disabled:cursor-not-allowed text-white rounded-lg text-sm font-medium transition"
              >
                {saving ? <Loader size={14} className="animate-spin" /> : <Save size={14} />}
                {saving ? 'Guardando...' : 'Guardar'}
              </button>
            </div>
          </form>
        )}

        {loading ? (
          <div className="flex items-center gap-2 text-slate-400 py-4">
            <Spinner size="sm" variant="ring" /> Cargando...
          </div>
        ) : items.length === 0 ? (
          <p className="text-slate-400 text-sm py-4 text-center">
            No hay estados configurados. Los estados personalizados aparecen en el Inbox para etiquetar conversaciones.
          </p>
        ) : (
          <ul className="space-y-2">
            {items.map((item) => (
              <li key={item.id} className="flex items-center gap-3 p-3 bg-slate-700 rounded-lg">
                <span
                  className="w-3.5 h-3.5 rounded-full shrink-0"
                  style={{ backgroundColor: item.color }}
                />
                <span className="text-white text-sm font-medium flex-1 truncate">{item.name}</span>
                <code className="text-slate-500 text-xs font-mono">{item.color}</code>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Settings Nav — hierarchical sidebar per UX_SPEC_SETTINGS_CATEGORIES.md §3–6
// ---------------------------------------------------------------------------

/**
 * A single nav item button.
 *
 * Active state:   bg-indigo-600/10, text-indigo-400, border-l-2 border-indigo-500, pl-[10px].
 * Inactive state: text-slate-400 with hover bg-slate-700/50 and text-slate-200.
 * Tablet mode:    label hidden via `hidden lg:block`, button centered (`justify-center lg:justify-start`).
 * aria-label is always set — required for tablet mode where the label text is hidden.
 */
function SettingsNavItem({ item, isActive, onClick }) {
  const Icon = item.icon;

  const activeClasses = [
    'w-full flex items-center justify-center lg:justify-start gap-2.5',
    'pl-[10px] pr-3 py-2 rounded-lg text-sm',
    'text-indigo-400 bg-indigo-600/10 border-l-2 border-indigo-500 font-medium',
    'transition-colors duration-150',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500',
    'focus-visible:ring-offset-1 focus-visible:ring-offset-slate-800',
  ].join(' ');

  const inactiveClasses = [
    'w-full flex items-center justify-center lg:justify-start gap-2.5',
    'px-3 py-2.5 lg:py-2 rounded-lg text-sm',
    'text-slate-400 hover:text-slate-200 hover:bg-slate-700/50',
    'transition-colors duration-150',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500',
    'focus-visible:ring-offset-1 focus-visible:ring-offset-slate-800',
  ].join(' ');

  return (
    <button
      onClick={() => onClick(item.id)}
      className={isActive ? activeClasses : inactiveClasses}
      aria-label={item.label}
      aria-current={isActive ? 'page' : undefined}
      title={item.label}
    >
      <Icon size={16} className={`shrink-0 ${isActive ? 'text-indigo-400' : ''}`} />
      <span className="hidden lg:block">{item.label}</span>
    </button>
  );
}

/**
 * Sidebar navigation — desktop and tablet only (md+).
 *
 * Desktop (lg+):  w-56, group labels visible, items with icon + label.
 * Tablet (md–lg): w-14, group labels hidden, items icon-only, groups separated by divider.
 * Mobile (<md):   entirely hidden — replaced by <SettingsMobileNav>.
 */
function SettingsNav({ activeItem, onNavigate, visibleGroups }) {
  return (
    <nav
      className="hidden md:flex flex-col w-14 lg:w-56 shrink-0 bg-slate-800 border-r border-slate-700 overflow-y-auto transition-[width] duration-200"
      aria-label="Navegación de configuración"
    >
      <div className="p-3 pt-4 space-y-4">
        {visibleGroups.map((group, groupIndex) => (
          <div key={group.id}>
            {/* Tablet: thin divider between groups instead of text label */}
            {groupIndex > 0 && (
              <div className="border-t border-slate-700 my-2 mx-2 lg:hidden" />
            )}
            {/* Desktop: uppercase section label */}
            <p className="hidden lg:block px-3 mb-1 text-xs font-semibold text-slate-500 uppercase tracking-wide">
              {group.label}
            </p>
            <div className="space-y-0.5">
              {group.items.map((item) => (
                <SettingsNavItem
                  key={item.id}
                  item={item}
                  isActive={activeItem === item.id}
                  onClick={onNavigate}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    </nav>
  );
}

/**
 * Mobile navigation — native <select> with <optgroup> per visible group.
 * Shown only below md (768px); hidden on md+ where the sidebar takes over.
 */
function SettingsMobileNav({ activeItem, onNavigate, visibleGroups }) {
  return (
    <div className="md:hidden px-4 py-3 border-b border-slate-700 bg-slate-800">
      {/* Visually hidden but accessible label — the select itself is self-explanatory visually */}
      <label htmlFor="settings-mobile-nav-select" className="sr-only">
        Sección de configuración
      </label>
      <select
        id="settings-mobile-nav-select"
        value={activeItem}
        onChange={(e) => onNavigate(e.target.value)}
        className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
      >
        {visibleGroups.map((group) => (
          <optgroup key={group.id} label={group.label}>
            {group.items.map((item) => (
              <option key={item.id} value={item.id}>{item.label}</option>
            ))}
          </optgroup>
        ))}
      </select>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main Settings component
// ---------------------------------------------------------------------------

export default function Settings() {
  const { settings, saveSettings, t } = useSettings();

  const currentTenantRole = getCurrentTenantRole();
  const isAdminOrOwner = TEAM_MANAGE_ROLES.has(currentTenantRole);

  // Build the visible navigation groups filtered by the user's role
  const visibleGroups = buildVisibleGroups(isAdminOrOwner);

  // Default section: 'general' (Perfil in Cuenta group)
  const [activeSection, setActiveSection] = useState('general');
  const isMountedRef = useIsMountedRef();

  const {
    config: aiConfig, usage: aiUsage, loading: aiLoading,
    saving: aiSaving, saved: aiSaved, error: aiError, saveConfig: saveAiConfig,
  } = useAiConfig();

  // General (Perfil) form — initialized from persisted settings
  const [generalForm, setGeneralForm] = useState({
    companyName: settings.companyName || '',
    email: settings.email || '',
    timezone: settings.timezone,
    language: settings.language,
  });
  const [generalSaving, setGeneralSaving] = useState(false);
  const [generalFeedback, setGeneralFeedback] = useState(null);

  // Notifications form — synced from backend on section activation
  const [notifications, setNotifications] = useState(NOTIF_DEFAULTS);
  const [notifLoading, setNotifLoading] = useState(false);
  const [notifSaving, setNotifSaving] = useState(false);
  const [notifFeedback, setNotifFeedback] = useState(null);

  const loadNotifPrefs = useCallback(async () => {
    setNotifLoading(true);
    setNotifFeedback(null);
    try {
      const prefs = await notificationsService.getPrefs();
      if (isMountedRef.current) {
        setNotifications({
          emailAlerts:     prefs.emailAlerts     ?? NOTIF_DEFAULTS.emailAlerts,
          newConversation: prefs.newConversation ?? NOTIF_DEFAULTS.newConversation,
          messageReceived: prefs.messageReceived ?? NOTIF_DEFAULTS.messageReceived,
          agentAssigned:   prefs.agentAssigned   ?? NOTIF_DEFAULTS.agentAssigned,
        });
      }
    } catch (_err) {
      if (isMountedRef.current) {
        setNotifFeedback({ type: 'error', text: 'No se pudieron cargar las preferencias del servidor.' });
      }
    } finally {
      if (isMountedRef.current) setNotifLoading(false);
    }
  }, [isMountedRef]);

  useEffect(() => {
    if (activeSection === 'notifications') {
      loadNotifPrefs();
    }
  }, [activeSection, loadNotifPrefs]);

  const handleGeneralChange = (e) => {
    const { name, value } = e.target;
    setGeneralForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleGeneralSave = async (e) => {
    e.preventDefault();
    setGeneralSaving(true);
    setGeneralFeedback(null);

    // Persist timezone and language locally via context
    saveSettings({ timezone: generalForm.timezone, language: generalForm.language });

    const profilePayload = {};
    if (generalForm.companyName.trim()) profilePayload.username = generalForm.companyName.trim();
    if (generalForm.email.trim())       profilePayload.email    = generalForm.email.trim();

    try {
      if (Object.keys(profilePayload).length > 0) {
        const updated = await userProfileService.updateProfile(profilePayload);
        saveSettings({ companyName: updated.username, email: updated.email });
      }
      setGeneralFeedback({ type: 'success', text: t('general.saved') });
    } catch (_err) {
      saveSettings({ companyName: generalForm.companyName, email: generalForm.email });
      setGeneralFeedback({
        type: 'error',
        text: 'No se pudo guardar en el servidor. Los cambios se guardaron localmente.',
      });
    } finally {
      setGeneralSaving(false);
    }
  };

  const handleNotifChange = (e) => {
    const { name, checked } = e.target;
    setNotifications((prev) => ({ ...prev, [name]: checked }));
  };

  const handleNotifSave = async (e) => {
    e.preventDefault();
    setNotifSaving(true);
    setNotifFeedback(null);
    try {
      await notificationsService.savePrefs(notifications);
      saveSettings({ notifications });
      setNotifFeedback({ type: 'success', text: t('notif.saved') });
    } catch (err) {
      setNotifFeedback({
        type: 'error',
        text: err.response?.data?.message || 'No se pudieron guardar las preferencias.',
      });
    } finally {
      setNotifSaving(false);
    }
  };

  return (
    <div className="flex flex-col h-full bg-slate-900">

      {/* Settings header — full width above both nav and content */}
      <div className="h-14 flex items-center px-6 border-b border-slate-700 bg-slate-900 shrink-0">
        <h1 className="text-lg font-semibold text-slate-100">Configuración</h1>
      </div>

      {/* Mobile nav: <select> with optgroups — visible only below md */}
      <SettingsMobileNav
        activeItem={activeSection}
        onNavigate={setActiveSection}
        visibleGroups={visibleGroups}
      />

      {/* Two-column layout: nav sidebar + content area */}
      <div className="flex flex-1 min-h-0">

        {/* Sidebar — hidden on mobile, icon-only on tablet, full on desktop */}
        <SettingsNav
          activeItem={activeSection}
          onNavigate={setActiveSection}
          visibleGroups={visibleGroups}
        />

        {/* Content area */}
        <div className="flex-1 overflow-y-auto p-6 bg-slate-900">

          {/* PERFIL */}
          {activeSection === 'general' && (
            <div className="bg-slate-800 rounded-xl p-6 border border-slate-700">
              <h2 className="text-xl font-bold text-white mb-6 flex items-center gap-2">
                <User size={20} className="text-indigo-400" />
                {t('general.title')}
              </h2>
              <FeedbackAlert feedback={generalFeedback} />
              <form onSubmit={handleGeneralSave} className="space-y-4 mt-4">
                <div>
                  <label className="block text-sm text-slate-300 mb-1.5">{t('general.company')}</label>
                  <input type="text" name="companyName" value={generalForm.companyName}
                    onChange={handleGeneralChange}
                    className="w-full px-4 py-2.5 bg-slate-700 border border-slate-600 rounded-lg text-white focus:outline-none focus:border-indigo-500" />
                </div>
                <div>
                  <label className="block text-sm text-slate-300 mb-1.5">{t('general.email')}</label>
                  <input type="email" name="email" value={generalForm.email}
                    onChange={handleGeneralChange}
                    className="w-full px-4 py-2.5 bg-slate-700 border border-slate-600 rounded-lg text-white focus:outline-none focus:border-indigo-500" />
                </div>

                {/* Timezone */}
                <div>
                  <label className="block text-sm text-slate-300 mb-1.5">{t('general.timezone')}</label>
                  <select name="timezone" value={generalForm.timezone} onChange={handleGeneralChange}
                    className="w-full px-4 py-2.5 bg-slate-700 border border-slate-600 rounded-lg text-white focus:outline-none focus:border-indigo-500">
                    {TIMEZONE_GROUPS.map((group) => (
                      <optgroup key={group.group} label={group.group}>
                        {group.zones.map((z) => (
                          <option key={z.value} value={z.value}>{z.label}</option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                  <p className="text-xs text-slate-500 mt-1">
                    {t('general.timezone')}:{' '}
                    <span className="font-mono text-slate-400">{generalForm.timezone}</span>
                  </p>
                </div>

                {/* Language */}
                <div>
                  <label className="block text-sm text-slate-300 mb-1.5">{t('general.language')}</label>
                  <select name="language" value={generalForm.language} onChange={handleGeneralChange}
                    className="w-full px-4 py-2.5 bg-slate-700 border border-slate-600 rounded-lg text-white focus:outline-none focus:border-indigo-500">
                    <option value="es">{t('lang.es')}</option>
                    <option value="en">{t('lang.en')}</option>
                    <option value="pt">{t('lang.pt')}</option>
                  </select>
                  <p className="text-xs text-slate-500 mt-1">El idioma se aplica al guardar.</p>
                </div>

                <div className="flex justify-end pt-2">
                  <button type="submit" disabled={generalSaving}
                    className="flex items-center gap-2 px-6 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:bg-indigo-800 disabled:cursor-not-allowed rounded-lg text-white font-semibold text-sm transition">
                    {generalSaving ? <Loader size={16} className="animate-spin" /> : <Save size={16} />}
                    {generalSaving ? t('action.saving') : t('action.save')}
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* SEGURIDAD */}
          {activeSection === 'security' && <SecurityTab />}

          {/* NOTIFICACIONES */}
          {activeSection === 'notifications' && (
            <div className="bg-slate-800 rounded-xl p-6 border border-slate-700">
              <h2 className="text-xl font-bold text-white mb-6 flex items-center gap-2">
                <Bell size={20} className="text-indigo-400" />
                {t('notif.title')}
              </h2>
              <FeedbackAlert feedback={notifFeedback} />

              {notifLoading ? (
                <div className="flex items-center gap-2 text-slate-400 py-6">
                  <Loader size={16} className="animate-spin" />
                  {t('notif.loading')}
                </div>
              ) : (
                <form onSubmit={handleNotifSave} className="space-y-3 mt-4">
                  {NOTIF_FIELDS.map(({ name, labelKey, descKey }) => (
                    <div key={name} className="flex items-center justify-between p-4 bg-slate-700 rounded-lg">
                      <div>
                        <p className="text-white font-semibold text-sm">{t(labelKey)}</p>
                        <p className="text-slate-400 text-xs mt-0.5">{t(descKey)}</p>
                      </div>
                      <input
                        type="checkbox"
                        name={name}
                        checked={!!notifications[name]}
                        onChange={handleNotifChange}
                        className="w-5 h-5 rounded accent-indigo-500 cursor-pointer"
                      />
                    </div>
                  ))}
                  <div className="flex justify-end pt-2">
                    <button
                      type="submit"
                      disabled={notifSaving}
                      className="flex items-center gap-2 px-6 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:bg-indigo-800 disabled:cursor-not-allowed rounded-lg text-white font-semibold text-sm transition"
                    >
                      {notifSaving ? <Loader size={16} className="animate-spin" /> : <Save size={16} />}
                      {notifSaving ? t('action.saving') : t('notif.save')}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* CANALES — admin/owner only */}
          {activeSection === 'integrations' && isAdminOrOwner && (
            <ChannelCatalogPage />
          )}

          {/* HORARIO COMERCIAL — admin/owner only */}
          {activeSection === 'business-hours' && isAdminOrOwner && (
            <BusinessHoursTab />
          )}

          {/* ASIGNACIÓN — admin/owner only */}
          {activeSection === 'assignment' && isAdminOrOwner && (
            <AssignmentStrategyTab />
          )}

          {/* EQUIPO */}
          {activeSection === 'team' && <TeamTab />}

          {/* ASISTENTE IA — admin/owner only */}
          {activeSection === 'ai' && isAdminOrOwner && (
            <AiConfigPanel
              config={aiConfig}
              usage={aiUsage}
              loading={aiLoading}
              saving={aiSaving}
              saved={aiSaved}
              error={aiError}
              onSave={saveAiConfig}
            />
          )}

          {/* BASE DE CONOCIMIENTO IA — admin/owner only */}
          {activeSection === 'kb-training' && isAdminOrOwner && (
            <KnowledgeBaseTraining />
          )}

          {/* RESPUESTAS RAPIDAS */}
          {activeSection === 'quick-replies' && <QuickRepliesPanel />}

          {/* ESTADOS DE CONVERSACIÓN */}
          {activeSection === 'conv-statuses' && <ConversationStatusesPanel />}

          {/* API TOKENS — admin/owner only */}
          {activeSection === 'api' && isAdminOrOwner && <ApiTokensPanel />}

        </div>
      </div>
    </div>
  );
}
