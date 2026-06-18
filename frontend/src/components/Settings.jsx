import React, { useState, useEffect, useCallback } from 'react';
import {
  Save, User, Lock, Bell, Zap,
  CheckCircle, XCircle, Circle, Loader, ExternalLink, Eye, EyeOff,
  AlertTriangle, Brain, Users, UserPlus, Trash2, ShieldOff, Key, Copy, Check,
  MessageSquare, Activity, Plus, X,
} from 'lucide-react';
import telegramService from '../services/telegramService';
import whatsappService from '../services/whatsappService';
import authService from '../services/authService';
import notificationsService from '../services/notificationsService';
import userProfileService from '../services/userProfileService';
import tenantMembersService from '../services/tenantMembersService';
import apiTokensService from '../services/apiTokensService';
import quickRepliesService from '../services/quickRepliesService';
import conversationStatusesService from '../services/conversationStatusesService';
import { useSettings } from '../context/SettingsContext';
import { TIMEZONE_GROUPS } from '../data/timezones';
import { useAiConfig } from '../hooks/useAiConfig';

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

// labelKey maps to i18n.js for translation
const TABS = [
  { id: 'general',        icon: User,           labelKey: 'tab.general' },
  { id: 'security',       icon: Lock,           labelKey: 'tab.security' },
  { id: 'notifications',  icon: Bell,           labelKey: 'tab.notifications' },
  { id: 'integrations',   icon: Zap,            labelKey: 'tab.integrations' },
  { id: 'ai',             icon: Brain,          labelKey: 'tab.ai' },
  { id: 'quick-replies',  icon: MessageSquare,  label: 'Respuestas Rápidas' },
  { id: 'conv-statuses',  icon: Activity,       label: 'Estados' },
  { id: 'team',           icon: Users,          labelKey: 'tab.team' },
  { id: 'api',            icon: Key,            labelKey: 'tab.api' },
];

// Tabs that require owner or admin to be visible (per ROLES_AND_PERMISSIONS.md §3.4, 3.5, 3.8)
const ADMIN_ONLY_TABS = new Set(['integrations', 'ai', 'api']);

// Tabs that require at least owner/admin to manage team members (§3.13)
const TEAM_MANAGE_ROLES = new Set(['owner', 'admin']);

/**
 * Returns the current user's tenant role from the auth context.
 * Falls back to 'viewer' (most restrictive) if tenantRole is unavailable —
 * this is the safe default: show less rather than more.
 */
const getCurrentTenantRole = () => authService.getUser()?.tenantRole || 'viewer';

// ---------------------------------------------------------------------------
// Shared sub-components
// ---------------------------------------------------------------------------

/**
 * Shown at the top of restricted sections when the user's role is read-only.
 * Communicates clearly why controls are absent without breaking the layout.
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

function StatusBanner({ isConnected, primaryText, secondaryText, colorConnected, colorDisconnected }) {
  const connected = isConnected;
  return (
    <div className={`flex items-center gap-3 p-4 rounded-xl border ${
      connected ? colorConnected : colorDisconnected
    }`}>
      {connected
        ? <CheckCircle size={20} className="text-green-400 shrink-0" />
        : <XCircle size={20} className="text-gray-500 shrink-0" />}
      <div>
        <p className={`font-semibold text-sm ${connected ? 'text-green-300' : 'text-gray-400'}`}>
          {primaryText}
        </p>
        {secondaryText && <p className="text-xs text-gray-500 truncate max-w-sm">{secondaryText}</p>}
      </div>
    </div>
  );
}

function FeedbackAlert({ feedback }) {
  if (!feedback) return null;
  const isSuccess = feedback.type === 'success';
  return (
    <div className={`flex items-start gap-2 p-3 rounded-lg text-sm ${
      isSuccess
        ? 'bg-green-900/30 border border-green-700 text-green-300'
        : 'bg-red-900/30 border border-red-700 text-red-400'
    }`}>
      {isSuccess
        ? <CheckCircle size={15} className="mt-0.5 shrink-0" />
        : <XCircle size={15} className="mt-0.5 shrink-0" />}
      {feedback.text}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Telegram Panel
// ---------------------------------------------------------------------------

function TelegramPanel() {
  const [botToken, setBotToken] = useState('');
  const [webhookUrl, setWebhookUrl] = useState('');
  const [secretToken, setSecretToken] = useState('');
  const [config, setConfig] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const data = await telegramService.getConfig();
        if (!cancelled) { setConfig(data); setWebhookUrl(data.webhookUrl || ''); }
      } catch (_err) {
        if (!cancelled) setFeedback({ type: 'error', text: 'No se pudo cargar la configuración de Telegram.' });
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!botToken.trim()) { setFeedback({ type: 'error', text: 'El Bot Token es obligatorio.' }); return; }
    setSaving(true);
    setFeedback(null);
    try {
      const result = await telegramService.saveConfig({ botToken, webhookUrl, secretToken });
      setConfig(result.config);
      setBotToken('');
      const botName = result.botInfo?.username ? `@${result.botInfo.username}` : '';
      setFeedback({ type: 'success', text: `Bot ${botName} conectado.${webhookUrl ? ' Webhook registrado.' : ''}` });
    } catch (err) {
      setFeedback({ type: 'error', text: err.response?.data?.error || err.message || 'Error al guardar.' });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="flex items-center gap-2 text-gray-400 py-4"><Loader size={16} className="animate-spin" />Cargando...</div>;
  }

  return (
    <div className="space-y-5">
      <StatusBanner
        isConnected={config?.isConnected}
        primaryText={config?.isConnected ? `Conectado${config.botUsername ? ` — @${config.botUsername}` : ''}` : 'No configurado'}
        secondaryText={config?.webhookUrl}
        colorConnected="bg-green-900/20 border-green-700/50"
        colorDisconnected="bg-gray-700/40 border-gray-600"
      />
      <FeedbackAlert feedback={feedback} />
      <div className="p-4 bg-blue-900/20 border border-blue-700/40 rounded-xl text-sm text-blue-300 space-y-2">
        <p className="font-semibold">Pasos para conectar</p>
        <ol className="list-decimal list-inside space-y-1 text-blue-400 text-xs">
          <li>Habla con <span className="font-mono bg-blue-900/40 px-1 rounded">@BotFather</span> → <span className="font-mono bg-blue-900/40 px-1 rounded">/newbot</span></li>
          <li>Copia el Bot Token que te entrega BotFather</li>
          <li>Expón el backend con <a href="https://ngrok.com" target="_blank" rel="noreferrer" className="underline inline-flex items-center gap-0.5">ngrok <ExternalLink size={10} /></a>: <span className="font-mono bg-blue-900/40 px-1 rounded">ngrok http 4000</span></li>
          <li>URL del webhook: <span className="font-mono bg-blue-900/40 px-1 rounded">https://TU_NGROK/api/telegram/webhook</span></li>
        </ol>
      </div>
      <form onSubmit={handleSave} className="space-y-4">
        <div>
          <label className="block text-sm text-gray-300 mb-1.5">Bot Token <span className="text-red-400">*</span></label>
          <input type="password" value={botToken} onChange={(e) => setBotToken(e.target.value)}
            placeholder={config?.isConnected ? '(deja en blanco para conservar)' : '123456789:AABBcc...'}
            className="w-full px-4 py-2.5 bg-gray-700 border border-gray-600 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 font-mono text-sm" />
        </div>
        <div>
          <label className="block text-sm text-gray-300 mb-1.5">URL del Webhook</label>
          <input type="url" value={webhookUrl} onChange={(e) => setWebhookUrl(e.target.value)}
            placeholder="https://TU_DOMINIO/api/telegram/webhook"
            className="w-full px-4 py-2.5 bg-gray-700 border border-gray-600 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 text-sm" />
          <p className="text-xs text-gray-500 mt-1">Debe ser HTTPS. En desarrollo usa ngrok.</p>
        </div>
        <div>
          <label className="block text-sm text-gray-300 mb-1.5">Token Secreto (recomendado)</label>
          <input type="text" value={secretToken} onChange={(e) => setSecretToken(e.target.value)}
            placeholder="clave_secreta_aleatoria"
            className="w-full px-4 py-2.5 bg-gray-700 border border-gray-600 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 text-sm" />
        </div>
        <button type="submit" disabled={saving}
          className="flex items-center gap-2 px-6 py-2.5 bg-blue-600 hover:bg-blue-500 disabled:bg-blue-800 disabled:cursor-not-allowed rounded-lg text-white font-semibold text-sm transition">
          {saving ? <Loader size={16} className="animate-spin" /> : <Save size={16} />}
          {saving ? 'Guardando...' : 'Guardar y activar webhook'}
        </button>
      </form>
    </div>
  );
}

// ---------------------------------------------------------------------------
// WhatsApp Panel
// ---------------------------------------------------------------------------

function WhatsAppSetupGuide() {
  return (
    <div className="p-4 bg-green-900/20 border border-green-700/40 rounded-xl text-sm text-green-300 space-y-2">
      <p className="font-semibold">Pasos para conectar</p>
      <ol className="list-decimal list-inside space-y-1 text-green-400 text-xs">
        <li>Entra a <a href="https://developers.facebook.com" target="_blank" rel="noreferrer" className="underline inline-flex items-center gap-0.5">Meta for Developers <ExternalLink size={10} /></a> y crea una App de tipo Business</li>
        <li>Agrega el producto <strong>WhatsApp</strong> y obtén el Phone Number ID y Access Token</li>
        <li>Expón el backend: <span className="font-mono bg-green-900/40 px-1 rounded">ngrok http 4000</span></li>
        <li>URL del webhook: <span className="font-mono bg-green-900/40 px-1 rounded">https://TU_NGROK/api/whatsapp/webhook</span></li>
        <li>Usa el Verify Token que definas abajo al configurar el webhook en Meta</li>
      </ol>
    </div>
  );
}

function WhatsAppFormFields({ form, onChange, isConnected }) {
  return (
    <div className="space-y-4">
      <div>
        <label className="block text-sm text-gray-300 mb-1.5">Phone Number ID <span className="text-red-400">*</span></label>
        <input type="text" name="phoneNumberId" value={form.phoneNumberId} onChange={onChange}
          placeholder="123456789012345"
          className="w-full px-4 py-2.5 bg-gray-700 border border-gray-600 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 font-mono text-sm" />
        <p className="text-xs text-gray-500 mt-1">Lo encuentras en Meta → WhatsApp → API Setup</p>
      </div>
      <div>
        <label className="block text-sm text-gray-300 mb-1.5">Business Account ID</label>
        <input type="text" name="businessAccountId" value={form.businessAccountId} onChange={onChange}
          placeholder="987654321098765 (opcional)"
          className="w-full px-4 py-2.5 bg-gray-700 border border-gray-600 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 font-mono text-sm" />
      </div>
      <div>
        <label className="block text-sm text-gray-300 mb-1.5">Access Token <span className="text-red-400">*</span></label>
        <input type="password" name="accessToken" value={form.accessToken} onChange={onChange}
          placeholder={isConnected ? '(deja en blanco para conservar)' : 'EAAx...'}
          className="w-full px-4 py-2.5 bg-gray-700 border border-gray-600 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 font-mono text-sm" />
      </div>
      <div>
        <label className="block text-sm text-gray-300 mb-1.5">App Secret</label>
        <input type="password" name="appSecret" value={form.appSecret} onChange={onChange}
          placeholder={isConnected ? '(deja en blanco para conservar)' : 'Clave secreta de tu app de Meta'}
          className="w-full px-4 py-2.5 bg-gray-700 border border-gray-600 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 font-mono text-sm" />
        <p className="text-xs text-gray-500 mt-1">
          Requerido para verificar la firma HMAC-SHA256 de los webhooks de Meta. Lo encuentras en Meta → App → Configuración → Básica.
        </p>
      </div>
      <div>
        <label className="block text-sm text-gray-300 mb-1.5">Verify Token <span className="text-red-400">*</span></label>
        <input type="text" name="verifyToken" value={form.verifyToken} onChange={onChange}
          placeholder="mi_token_secreto_para_meta"
          className="w-full px-4 py-2.5 bg-gray-700 border border-gray-600 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 text-sm" />
        <p className="text-xs text-gray-500 mt-1">Tú lo defines. Meta lo usará para verificar el webhook.</p>
      </div>
    </div>
  );
}

function WhatsAppPanel() {
  // appSecret is included so the backend receives it and can update HMAC-SHA256 verification.
  // Leaving it blank on save preserves the previously stored value (backend merges with existing).
  const EMPTY_FORM = { phoneNumberId: '', businessAccountId: '', accessToken: '', appSecret: '', verifyToken: '' };
  const [form, setForm] = useState(EMPTY_FORM);
  const [config, setConfig] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const data = await whatsappService.getConfig();
        if (!cancelled) {
          setConfig(data);
          setForm((prev) => ({ ...prev, phoneNumberId: data.phoneNumberId || '', businessAccountId: data.businessAccountId || '' }));
        }
      } catch (_err) {
        if (!cancelled) setFeedback({ type: 'error', text: 'No se pudo cargar la configuración de WhatsApp.' });
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, []);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.phoneNumberId.trim() || !form.verifyToken.trim()) {
      setFeedback({ type: 'error', text: 'Phone Number ID y Verify Token son obligatorios.' });
      return;
    }
    if (!config?.isConnected && !form.accessToken.trim()) {
      setFeedback({ type: 'error', text: 'El Access Token es obligatorio para la primera conexión.' });
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      const saved = await whatsappService.saveConfig(form);
      setConfig(saved);
      // Clear sensitive fields from state after a successful save — they should
      // not linger in the DOM longer than necessary.
      setForm((prev) => ({ ...prev, accessToken: '', appSecret: '' }));
      setFeedback({ type: 'success', text: `Canal de WhatsApp configurado. Número: ${saved.phoneNumberId}` });
    } catch (err) {
      setFeedback({ type: 'error', text: err.response?.data?.error || err.message || 'Error al guardar.' });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="flex items-center gap-2 text-gray-400 py-4"><Loader size={16} className="animate-spin" />Cargando...</div>;
  }

  return (
    <div className="space-y-5">
      <StatusBanner
        isConnected={config?.isConnected}
        primaryText={config?.isConnected ? `Conectado — Número: ${config.phoneNumberId}` : 'No configurado'}
        secondaryText={config?.isConnected ? 'Webhook activo' : null}
        colorConnected="bg-green-900/20 border-green-700/50"
        colorDisconnected="bg-gray-700/40 border-gray-600"
      />
      <FeedbackAlert feedback={feedback} />
      <WhatsAppSetupGuide />
      <form onSubmit={handleSave} className="space-y-4">
        <WhatsAppFormFields form={form} onChange={handleChange} isConnected={config?.isConnected} />
        <button type="submit" disabled={saving}
          className="flex items-center gap-2 px-6 py-2.5 bg-green-600 hover:bg-green-500 disabled:bg-green-800 disabled:cursor-not-allowed rounded-lg text-white font-semibold text-sm transition">
          {saving ? <Loader size={16} className="animate-spin" /> : <Save size={16} />}
          {saving ? 'Guardando...' : 'Guardar configuración'}
        </button>
      </form>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Security Tab (change password)
// ---------------------------------------------------------------------------

/**
 * Returns a boolean map of which password policy rules the given password satisfies.
 * Used both for client-side validation in handleSubmit and for the visual checklist.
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
 * Each rule turns green once satisfied; disappears entirely when the field is empty.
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
    <div className="mt-2 p-3 bg-gray-700/50 rounded-lg border border-gray-600 space-y-1.5">
      {items.map(({ key, label }) => {
        const met = req[key];
        return (
          <div key={key} className="flex items-center gap-2">
            {met
              ? <CheckCircle size={14} className="text-green-400 shrink-0" />
              : <Circle size={14} className="text-gray-500 shrink-0" />
            }
            <span className={`text-xs transition-colors duration-150 ${met ? 'text-green-400' : 'text-gray-400'}`}>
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
      <label className="block text-sm text-gray-300 mb-1.5">{label}</label>
      <div className="relative">
        <input type={show ? 'text' : 'password'} name={name} value={value} onChange={onChange}
          placeholder={placeholder}
          className="w-full px-4 py-2.5 bg-gray-700 border border-gray-600 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 pr-10" />
        {onToggle && (
          <button type="button" onClick={onToggle} className="absolute right-3 top-2.5 text-gray-400 hover:text-gray-200">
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
    <div className="bg-gray-800 rounded-xl p-6 border border-gray-700">
      <h2 className="text-xl font-bold text-white mb-6 flex items-center gap-2">
        <Lock size={20} className="text-blue-400" />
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
            className="flex items-center gap-2 px-6 py-2.5 bg-blue-600 hover:bg-blue-500 disabled:bg-blue-800 disabled:cursor-not-allowed rounded-lg text-white font-semibold text-sm transition">
            {saving ? <Loader size={16} className="animate-spin" /> : <Save size={16} />}
            {saving ? 'Guardando...' : 'Actualizar Contraseña'}
          </button>
        </div>
      </form>
    </div>
  );
}

// ---------------------------------------------------------------------------
// AI Configuration Panel
// ---------------------------------------------------------------------------

function AiConfigPanel({ config, usage, loading, saving, saved, error, onSave }) {
  const [form, setForm] = useState(null);

  useEffect(() => {
    if (config) setForm({ ...config, escalationKeywordsRaw: (config.escalationKeywords || []).join(', ') });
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

  if (loading || !form) {
    return <div className="flex items-center gap-2 text-gray-400 py-8"><Loader size={16} className="animate-spin" />Cargando configuración de IA...</div>;
  }

  const usagePct = Math.min(100, Math.round((usage.tokensUsed / usage.limit) * 100)) || 0;
  const usageColor = usagePct > 80 ? 'bg-red-500' : usagePct > 60 ? 'bg-orange-500' : 'bg-blue-500';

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
        <div className="bg-gray-800 rounded-xl p-6 border border-gray-700 space-y-4">
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Brain size={20} className="text-blue-400" />
            Asistente IA
          </h2>

          {/* Enable AI */}
          <div className="flex items-center justify-between p-4 bg-gray-700 rounded-lg">
            <div>
              <p className="text-white font-semibold text-sm">Activar IA</p>
              <p className="text-gray-400 text-xs mt-0.5">Habilita respuestas automáticas con inteligencia artificial</p>
            </div>
            <input type="checkbox" checked={!!form.isEnabled} onChange={() => handleToggle('isEnabled')}
              className="w-5 h-5 rounded accent-blue-500 cursor-pointer" />
          </div>

          {/* Auto reply */}
          <div className="flex items-center justify-between p-4 bg-gray-700 rounded-lg">
            <div>
              <p className="text-white font-semibold text-sm">Respuesta automática</p>
              <p className="text-gray-400 text-xs mt-0.5">La IA responde cuando no hay agente disponible</p>
            </div>
            <input type="checkbox" checked={!!form.autoReplyEnabled} onChange={() => handleToggle('autoReplyEnabled')}
              className="w-5 h-5 rounded accent-blue-500 cursor-pointer" />
          </div>

          {/* System prompt */}
          <div>
            <label className="block text-sm text-gray-300 mb-1.5">Prompt del sistema</label>
            <textarea rows={4} value={form.systemPrompt || ''} onChange={(e) => setForm((p) => ({ ...p, systemPrompt: e.target.value }))}
              placeholder="Eres un asistente amigable de atención al cliente de [empresa]..."
              className="w-full px-4 py-2.5 bg-gray-700 border border-gray-600 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 text-sm resize-none" />
            <p className="text-xs text-gray-500 mt-1">Define el comportamiento y tono de la IA para tu empresa.</p>
          </div>
        </div>

        <div className="bg-gray-800 rounded-xl p-6 border border-gray-700 space-y-4">
          <h3 className="font-bold text-white">Escalado automático</h3>

          <div className="flex items-center justify-between p-4 bg-gray-700 rounded-lg">
            <div>
              <p className="text-white font-semibold text-sm">Activar escalado</p>
              <p className="text-gray-400 text-xs mt-0.5">Deriva a un agente humano cuando detecta palabras clave o sentimiento negativo</p>
            </div>
            <input type="checkbox" checked={!!form.escalationEnabled} onChange={() => handleToggle('escalationEnabled')}
              className="w-5 h-5 rounded accent-blue-500 cursor-pointer" />
          </div>

          <div>
            <label className="block text-sm text-gray-300 mb-1.5">Palabras clave de escalado</label>
            <input type="text" value={form.escalationKeywordsRaw || ''} onChange={(e) => setForm((p) => ({ ...p, escalationKeywordsRaw: e.target.value }))}
              placeholder="urgente, queja, cancelar, hablar con humano"
              className="w-full px-4 py-2.5 bg-gray-700 border border-gray-600 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 text-sm" />
            <p className="text-xs text-gray-500 mt-1">Separadas por coma. Si el mensaje contiene alguna, se escala inmediatamente.</p>
          </div>
        </div>

        <div className="bg-gray-800 rounded-xl p-6 border border-gray-700 space-y-3">
          <h3 className="font-bold text-white">Uso del mes</h3>
          <div className="flex justify-between text-sm text-gray-400 mb-1">
            <span>{usage.tokensUsed.toLocaleString()} tokens usados</span>
            <span>{usage.limit.toLocaleString()} límite</span>
          </div>
          <div className="w-full bg-gray-700 rounded-full h-2.5">
            <div className={`${usageColor} h-2.5 rounded-full transition-all`} style={{ width: `${usagePct}%` }} />
          </div>
          <p className="text-xs text-gray-500">{usagePct}% del límite mensual utilizado</p>
        </div>

        <div className="flex justify-end">
          <button type="submit" disabled={saving}
            className="flex items-center gap-2 px-6 py-2.5 bg-blue-600 hover:bg-blue-500 disabled:bg-blue-800 disabled:cursor-not-allowed rounded-lg text-white font-semibold text-sm transition">
            {saving ? <Loader size={16} className="animate-spin" /> : <Save size={16} />}
            {saving ? 'Guardando...' : 'Guardar configuración'}
          </button>
        </div>
      </form>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main Settings component
// ---------------------------------------------------------------------------
// Team Tab — gestión de miembros del tenant (MT-07)
// ---------------------------------------------------------------------------

const MEMBER_ROLES = ['owner', 'admin', 'agent', 'viewer'];

const ROLE_BADGE_COLORS = {
  owner:  'bg-purple-900/40 text-purple-300 border border-purple-700',
  admin:  'bg-blue-900/40 text-blue-300 border border-blue-700',
  agent:  'bg-green-900/40 text-green-300 border border-green-700',
  viewer: 'bg-gray-700 text-gray-300 border border-gray-600',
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
      <div className="bg-gray-800 border border-gray-700 rounded-xl p-6 max-w-md w-full shadow-2xl">
        <h3 className="text-white font-bold text-lg mb-2">Invitación generada</h3>
        <p className="text-gray-400 text-sm mb-4">
          Copia este token y envíalo al usuario invitado. Expira el{' '}
          <span className="text-gray-200">{new Date(expiresAt).toLocaleDateString('es-CO')}</span>.
        </p>
        <div className="bg-gray-900 border border-gray-700 rounded-lg p-3 mb-4 font-mono text-xs text-gray-300 break-all">
          {token}
        </div>
        <div className="flex gap-3 justify-end">
          <button onClick={handleCopy} className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-sm font-medium transition">
            {copied ? '¡Copiado!' : 'Copiar token'}
          </button>
          <button onClick={onClose} className="px-4 py-2 bg-gray-700 hover:bg-gray-600 text-gray-200 rounded-lg text-sm font-medium transition">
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
      {saving && <Loader size={12} className="animate-spin text-gray-400 absolute -left-5" />}
      <select
        value={member.role}
        onChange={handleChange}
        disabled={saving}
        aria-label={`Rol de ${member.email}`}
        className="px-2 py-1 bg-gray-700 border border-gray-600 rounded-lg text-white text-xs focus:outline-none focus:border-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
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
    <li className="flex items-center gap-3 p-3 bg-gray-700 rounded-lg">
      <div className="w-9 h-9 rounded-full bg-blue-600 flex items-center justify-center text-white text-xs font-bold shrink-0">
        {(member.name || member.email || '?').slice(0, 2).toUpperCase()}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-white text-sm font-medium truncate">
          {member.name || member.email}
          {member.userId === currentUserId && <span className="ml-2 text-xs text-gray-500">(tú)</span>}
        </p>
        {member.name && <p className="text-gray-400 text-xs truncate">{member.email}</p>}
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
          className="p-1.5 text-gray-500 hover:text-red-400 hover:bg-red-900/20 rounded-lg transition"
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
  // Read tenantRole to gate admin-only controls (invite, remove)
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

  useEffect(() => {
    if (!tenantId) return;
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setListError(null);
      try {
        const data = await tenantMembersService.listMembers(tenantId);
        const list = Array.isArray(data) ? data : (data.members ?? []);
        if (!cancelled) setMembers(list);
      } catch (err) {
        if (!cancelled) setListError(err?.response?.data?.message || 'No se pudieron cargar los miembros.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [tenantId]);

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

  // Updates a member's role locally after a successful PATCH — no full reload needed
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
    <div className="bg-gray-800 rounded-xl p-6 border border-gray-700">
      <p className="text-gray-400 text-sm">No hay un tenant activo. Inicia sesión de nuevo.</p>
    </div>
  );

  return (
    <>
      {/* R-03: Inform read-only roles why controls are absent */}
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
          <div className="bg-gray-800 border border-gray-700 rounded-xl p-6 max-w-sm w-full shadow-2xl">
            <h3 className="text-white font-bold text-lg mb-2">Remover miembro</h3>
            <p className="text-gray-400 text-sm mb-6">
              ¿Estás seguro de que deseas remover a <span className="text-gray-200 font-semibold">{pendingRemove.email}</span>?
            </p>
            <div className="flex gap-3 justify-end">
              <button onClick={handleConfirmRemove} className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white rounded-lg text-sm font-medium transition">Remover</button>
              <button onClick={() => setPendingRemove(null)} className="px-4 py-2 bg-gray-700 hover:bg-gray-600 text-gray-200 rounded-lg text-sm font-medium transition">Cancelar</button>
            </div>
          </div>
        </div>
      )}

      {/* R-03: Invite panel — only owner/admin can invite new members (§3.13) */}
      {isTeamManager && (
        <div className="bg-gray-800 rounded-xl p-6 border border-gray-700 space-y-4">
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <UserPlus size={20} className="text-blue-400" /> Invitar miembro
          </h2>
          <FeedbackAlert feedback={inviteFeedback} />
          <form onSubmit={handleInvite} className="flex flex-col sm:flex-row gap-3">
            <input
              type="email"
              placeholder="correo@empresa.com"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              required
              className="flex-1 px-4 py-2.5 bg-gray-700 border border-gray-600 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 text-sm"
            />
            <select
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value)}
              className="px-4 py-2.5 bg-gray-700 border border-gray-600 rounded-lg text-white focus:outline-none focus:border-blue-500 text-sm"
            >
              {MEMBER_ROLES.map((r) => <option key={r} value={r} className="capitalize">{r}</option>)}
            </select>
            <button
              type="submit"
              disabled={inviting || !inviteEmail.trim()}
              className="flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-500 disabled:bg-blue-800 disabled:cursor-not-allowed rounded-lg text-white font-semibold text-sm transition"
            >
              {inviting ? <Loader size={15} className="animate-spin" /> : <UserPlus size={15} />}
              {inviting ? 'Invitando...' : 'Invitar'}
            </button>
          </form>
        </div>
      )}

      <div className="bg-gray-800 rounded-xl p-6 border border-gray-700">
        <h2 className="text-xl font-bold text-white mb-5 flex items-center gap-2">
          <Users size={20} className="text-blue-400" /> Miembros activos
        </h2>
        {loading && <div className="flex items-center gap-2 text-gray-400 py-4"><Loader size={16} className="animate-spin" /> Cargando...</div>}
        {listError && <FeedbackAlert feedback={{ type: 'error', text: listError }} />}
        {!loading && !listError && members.length === 0 && (
          <p className="text-gray-500 text-sm py-4">No hay miembros registrados en este tenant.</p>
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

const TOKEN_VISUAL_ID_LENGTH = 8;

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
      <div className="bg-gray-800 border border-yellow-600 rounded-xl p-6 max-w-lg w-full shadow-2xl space-y-4">
        <div className="flex items-center gap-2 text-yellow-400">
          <Key size={20} />
          <h3 className="font-bold text-lg">{t('api.rawToken.title')}</h3>
        </div>
        <p className="text-gray-400 text-sm">{t('api.rawToken.desc')}</p>
        <div className="flex items-center gap-2 bg-gray-900 border border-gray-700 rounded-lg p-3">
          <code className="flex-1 text-green-400 text-sm font-mono break-all">{rawToken}</code>
          <button
            onClick={handleCopy}
            className="shrink-0 p-2 bg-gray-700 hover:bg-gray-600 rounded-lg text-gray-300 transition"
            title={t('api.copy')}
          >
            {copied ? <Check size={16} className="text-green-400" /> : <Copy size={16} />}
          </button>
        </div>
        <div className="flex justify-end">
          <button
            onClick={onClose}
            className="px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg font-semibold text-sm transition"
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

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const data = await apiTokensService.listTokens();
        if (!cancelled) setTokens(data || []);
      } catch (err) {
        if (!cancelled) setError(err?.response?.data?.message || 'Error al cargar tokens.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    const trimmedName = newTokenName.trim();
    if (!trimmedName) return;
    setCreating(true);
    setError(null);
    try {
      const result = await apiTokensService.createToken(trimmedName);
      // Build a display record from the creation response — backend only returns
      // rawToken/tokenId/name/expiresAt/createdAt (not the full token object).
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
          <div className="bg-gray-800 border border-gray-700 rounded-xl p-6 max-w-sm w-full shadow-2xl space-y-4">
            <h3 className="text-white font-bold text-lg">Revocar token</h3>
            <p className="text-gray-400 text-sm">{t('api.revokeConfirm')}</p>
            <div className="flex gap-3 justify-end">
              <button
                onClick={() => handleRevoke(pendingRevoke)}
                className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white rounded-lg text-sm font-medium transition"
              >
                {t('api.revoke')}
              </button>
              <button
                onClick={() => setPendingRevoke(null)}
                className="px-4 py-2 bg-gray-700 hover:bg-gray-600 text-gray-200 rounded-lg text-sm font-medium transition"
              >
                {t('action.cancel')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create token form */}
      <div className="bg-gray-800 rounded-xl p-6 border border-gray-700 space-y-4">
        <div className="flex items-center gap-2 mb-1">
          <Key size={20} className="text-blue-400" />
          <h2 className="text-xl font-bold text-white">{t('api.title')}</h2>
        </div>
        <p className="text-gray-400 text-sm">{t('api.desc')}</p>
        {error && <FeedbackAlert feedback={{ type: 'error', text: error }} />}
        <form onSubmit={handleCreate} className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            placeholder={t('api.name.placeholder')}
            value={newTokenName}
            onChange={(e) => setNewTokenName(e.target.value)}
            required
            className="flex-1 px-4 py-2.5 bg-gray-700 border border-gray-600 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 text-sm"
          />
          <button
            type="submit"
            disabled={creating || !newTokenName.trim()}
            className="flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-500 disabled:bg-blue-800 disabled:cursor-not-allowed rounded-lg text-white font-semibold text-sm transition"
          >
            {creating ? <Loader size={15} className="animate-spin" /> : <Key size={15} />}
            {creating ? t('api.creating') : t('api.create')}
          </button>
        </form>
      </div>

      {/* Token list */}
      <div className="bg-gray-800 rounded-xl p-6 border border-gray-700">
        {loading ? (
          <div className="flex items-center gap-2 text-gray-400 py-4">
            <Loader size={16} className="animate-spin" /> Cargando...
          </div>
        ) : tokens.length === 0 ? (
          <p className="text-gray-400 text-sm text-center py-8">{t('api.empty')}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-gray-400 border-b border-gray-700">
                  <th className="text-left pb-3 pr-4">ID</th>
                  <th className="text-left pb-3 px-4">Nombre</th>
                  <th className="text-left pb-3 px-4">{t('api.created')}</th>
                  <th className="text-left pb-3 px-4">{t('api.lastUsed')}</th>
                  <th className="text-right pb-3 pl-4"></th>
                </tr>
              </thead>
              <tbody>
                {tokens.map((token) => (
                  <tr key={token.id} className="border-b border-gray-700/50 hover:bg-gray-700/30 transition">
                    <td className="py-3 pr-4">
                      <code className="text-xs text-gray-400 font-mono">
                        {token.id.slice(0, TOKEN_VISUAL_ID_LENGTH)}
                      </code>
                    </td>
                    <td className="py-3 px-4 text-white font-medium">{token.name}</td>
                    <td className="py-3 px-4 text-gray-400">{formatDate(token.createdAt)}</td>
                    <td className="py-3 px-4 text-gray-400">{formatDate(token.lastUsedAt)}</td>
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
// Quick Replies Panel — Feature 3.3 Parte B
// ---------------------------------------------------------------------------

function QuickRepliesPanel() {
  const [items, setItems]             = useState([]);
  const [loading, setLoading]         = useState(true);
  const [showForm, setShowForm]       = useState(false);
  const [newShortcut, setNewShortcut] = useState('');
  const [newContent, setNewContent]   = useState('');
  const [saving, setSaving]           = useState(false);
  const [feedback, setFeedback]       = useState(null);

  const loadItems = useCallback(async () => {
    let cancelled = false;
    setLoading(true);
    try {
      const data = await quickRepliesService.getAll();
      if (!cancelled) setItems(Array.isArray(data) ? data : []);
    } catch (_err) {
      if (!cancelled) setFeedback({ type: 'error', text: 'No se pudieron cargar las respuestas rápidas.' });
    } finally {
      if (!cancelled) setLoading(false);
    }
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    const cleanup = loadItems();
    return () => { cleanup?.then?.(fn => fn?.()); };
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

  const handleDelete = async (id) => {
    try {
      await quickRepliesService.remove(id);
      setItems((prev) => prev.filter((item) => item.id !== id));
    } catch (_err) {
      setFeedback({ type: 'error', text: 'No se pudo eliminar la respuesta rápida.' });
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-gray-800 rounded-xl p-6 border border-gray-700">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <MessageSquare size={20} className="text-blue-400" />
            Respuestas Rápidas
          </h2>
          <button
            onClick={() => { setShowForm((prev) => !prev); setFeedback(null); }}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-sm font-medium transition"
          >
            {showForm ? <X size={15} /> : <Plus size={15} />}
            {showForm ? 'Cancelar' : 'Nueva respuesta'}
          </button>
        </div>

        <FeedbackAlert feedback={feedback} />

        {showForm && (
          <form onSubmit={handleCreate} className="mb-5 p-4 bg-gray-700/50 border border-gray-600 rounded-lg space-y-3">
            <div>
              <label className="block text-sm text-gray-300 mb-1.5">Atajo (sin la /)</label>
              <input
                type="text"
                value={newShortcut}
                onChange={(e) => setNewShortcut(e.target.value.replace(/\//g, ''))}
                placeholder="saludo"
                className="w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-sm text-gray-300 mb-1.5">Contenido</label>
              <textarea
                rows={3}
                value={newContent}
                onChange={(e) => setNewContent(e.target.value)}
                placeholder="Hola, ¿en qué puedo ayudarte hoy?"
                className="w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 text-sm resize-none"
              />
            </div>
            <div className="flex gap-2 justify-end">
              <button
                type="submit"
                disabled={saving}
                className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:bg-blue-800 disabled:cursor-not-allowed text-white rounded-lg text-sm font-medium transition"
              >
                {saving ? <Loader size={14} className="animate-spin" /> : <Save size={14} />}
                {saving ? 'Guardando...' : 'Guardar'}
              </button>
            </div>
          </form>
        )}

        {loading ? (
          <div className="flex items-center gap-2 text-gray-400 py-4">
            <Loader size={16} className="animate-spin" /> Cargando...
          </div>
        ) : items.length === 0 ? (
          <p className="text-gray-400 text-sm py-4 text-center">
            No hay respuestas rápidas configuradas. Crea la primera con el botón de arriba.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-gray-400 border-b border-gray-700 text-left">
                  <th className="pb-3 pr-4 font-medium">Atajo</th>
                  <th className="pb-3 px-4 font-medium">Contenido</th>
                  <th className="pb-3 pl-4 text-right font-medium">Acción</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id} className="border-b border-gray-700/50 hover:bg-gray-700/30 transition">
                    <td className="py-3 pr-4">
                      <code className="text-indigo-400 font-mono text-sm">/{item.shortcut}</code>
                    </td>
                    <td className="py-3 px-4 text-gray-300">
                      {item.content.length > 80 ? `${item.content.slice(0, 80)}…` : item.content}
                    </td>
                    <td className="py-3 pl-4 text-right">
                      <button
                        onClick={() => handleDelete(item.id)}
                        className="p-1.5 text-gray-500 hover:text-red-400 hover:bg-red-900/20 rounded-lg transition"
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
    </div>
  );
}

// ---------------------------------------------------------------------------
// Conversation Statuses Panel — Feature 3.4 Parte C
// ---------------------------------------------------------------------------

const DEFAULT_NEW_STATUS_COLOR = '#6366F1';

function ConversationStatusesPanel() {
  const [items, setItems]         = useState([]);
  const [loading, setLoading]     = useState(true);
  const [showForm, setShowForm]   = useState(false);
  const [newName, setNewName]     = useState('');
  const [newColor, setNewColor]   = useState(DEFAULT_NEW_STATUS_COLOR);
  const [saving, setSaving]       = useState(false);
  const [feedback, setFeedback]   = useState(null);

  const loadItems = useCallback(async () => {
    let cancelled = false;
    setLoading(true);
    try {
      const data = await conversationStatusesService.getAll();
      if (!cancelled) setItems(Array.isArray(data) ? data : []);
    } catch (_err) {
      if (!cancelled) setFeedback({ type: 'error', text: 'No se pudieron cargar los estados.' });
    } finally {
      if (!cancelled) setLoading(false);
    }
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    const cleanup = loadItems();
    return () => { cleanup?.then?.(fn => fn?.()); };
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
      <div className="bg-gray-800 rounded-xl p-6 border border-gray-700">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Activity size={20} className="text-blue-400" />
            Estados de Conversación
          </h2>
          <button
            onClick={() => { setShowForm((prev) => !prev); setFeedback(null); }}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-sm font-medium transition"
          >
            {showForm ? <X size={15} /> : <Plus size={15} />}
            {showForm ? 'Cancelar' : 'Nuevo estado'}
          </button>
        </div>

        <FeedbackAlert feedback={feedback} />

        {showForm && (
          <form onSubmit={handleCreate} className="mb-5 p-4 bg-gray-700/50 border border-gray-600 rounded-lg space-y-3">
            <div className="flex gap-3 items-end">
              <div className="flex-1">
                <label className="block text-sm text-gray-300 mb-1.5">Nombre del estado</label>
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="En espera de cliente"
                  className="w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm text-gray-300 mb-1.5">Color</label>
                <input
                  type="color"
                  value={newColor}
                  onChange={(e) => setNewColor(e.target.value)}
                  className="w-10 h-9 rounded-lg cursor-pointer border border-gray-600 bg-gray-700 p-0.5"
                  title="Selecciona un color"
                />
              </div>
            </div>
            <div className="flex gap-2 justify-end">
              <button
                type="submit"
                disabled={saving}
                className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:bg-blue-800 disabled:cursor-not-allowed text-white rounded-lg text-sm font-medium transition"
              >
                {saving ? <Loader size={14} className="animate-spin" /> : <Save size={14} />}
                {saving ? 'Guardando...' : 'Guardar'}
              </button>
            </div>
          </form>
        )}

        {loading ? (
          <div className="flex items-center gap-2 text-gray-400 py-4">
            <Loader size={16} className="animate-spin" /> Cargando...
          </div>
        ) : items.length === 0 ? (
          <p className="text-gray-400 text-sm py-4 text-center">
            No hay estados configurados. Los estados personalizados aparecen en el Inbox para etiquetar conversaciones.
          </p>
        ) : (
          <ul className="space-y-2">
            {items.map((item) => (
              <li key={item.id} className="flex items-center gap-3 p-3 bg-gray-700 rounded-lg">
                <span
                  className="w-3.5 h-3.5 rounded-full shrink-0"
                  style={{ backgroundColor: item.color }}
                />
                <span className="text-white text-sm font-medium flex-1 truncate">{item.name}</span>
                <code className="text-gray-500 text-xs font-mono">{item.color}</code>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------

export default function Settings() {
  const { settings, saveSettings, t } = useSettings();

  // R-03: derive role once so all tab/content guards share the same value
  const currentTenantRole = getCurrentTenantRole();
  const isAdminOrOwner = TEAM_MANAGE_ROLES.has(currentTenantRole);

  // R-03: filter tabs — agent and viewer cannot see channel config or AI config (§3.4, 3.5, 3.8)
  const visibleTabs = TABS.filter(
    (tab) => isAdminOrOwner || !ADMIN_ONLY_TABS.has(tab.id)
  );

  const [activeTab, setActiveTab] = useState('general');
  const { config: aiConfig, usage: aiUsage, loading: aiLoading, saving: aiSaving, saved: aiSaved, error: aiError, saveConfig: saveAiConfig } = useAiConfig();

  // General form — initialized from persisted settings (no backend endpoint yet)
  const [generalForm, setGeneralForm] = useState({
    companyName: settings.companyName || '',
    email: settings.email || '',
    timezone: settings.timezone,
    language: settings.language,
  });
  const [generalSaving, setGeneralSaving] = useState(false);
  const [generalFeedback, setGeneralFeedback] = useState(null);

  // Notifications form — synced from backend (GET /api/notifications/prefs)
  const [notifications, setNotifications] = useState(NOTIF_DEFAULTS);
  const [notifLoading, setNotifLoading] = useState(false);
  const [notifSaving, setNotifSaving] = useState(false);
  const [notifFeedback, setNotifFeedback] = useState(null);

  // Load notification prefs from backend when the tab is first visited
  const loadNotifPrefs = useCallback(async () => {
    let cancelled = false;
    setNotifLoading(true);
    setNotifFeedback(null);
    try {
      const prefs = await notificationsService.getPrefs();
      if (!cancelled) {
        setNotifications({
          emailAlerts:     prefs.emailAlerts     ?? NOTIF_DEFAULTS.emailAlerts,
          newConversation: prefs.newConversation ?? NOTIF_DEFAULTS.newConversation,
          messageReceived: prefs.messageReceived ?? NOTIF_DEFAULTS.messageReceived,
          agentAssigned:   prefs.agentAssigned   ?? NOTIF_DEFAULTS.agentAssigned,
        });
      }
    } catch (_err) {
      if (!cancelled) {
        setNotifFeedback({ type: 'error', text: 'No se pudieron cargar las preferencias del servidor.' });
      }
    } finally {
      if (!cancelled) setNotifLoading(false);
    }
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (activeTab === 'notifications') {
      const cleanup = loadNotifPrefs();
      return () => { cleanup?.then?.(fn => fn?.()); };
    }
  }, [activeTab, loadNotifPrefs]);

  const handleGeneralChange = (e) => {
    const { name, value } = e.target;
    setGeneralForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleGeneralSave = async (e) => {
    e.preventDefault();
    setGeneralSaving(true);
    setGeneralFeedback(null);

    // Persist timezone and language locally — no backend column for these yet
    saveSettings({ timezone: generalForm.timezone, language: generalForm.language });

    // Persist username (companyName field) and email to the backend
    const profilePayload = {};
    if (generalForm.companyName.trim()) profilePayload.username = generalForm.companyName.trim();
    if (generalForm.email.trim())       profilePayload.email    = generalForm.email.trim();

    try {
      if (Object.keys(profilePayload).length > 0) {
        const updated = await userProfileService.updateProfile(profilePayload);
        // Keep localStorage context in sync with the server response
        saveSettings({ companyName: updated.username, email: updated.email });
      }
      setGeneralFeedback({ type: 'success', text: t('general.saved') });
    } catch (_err) {
      // Backend unreachable — settings were already saved locally; inform the user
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
      // Persist to backend via PUT /api/notifications/prefs
      await notificationsService.savePrefs(notifications);
      // Also keep local settings context in sync for other consumers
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
    <div className="max-w-4xl mx-auto">
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">

        {/* Tab navigation */}
        <div className="md:col-span-1">
          <div className="space-y-1 sticky top-20">
            {visibleTabs.map(({ id, labelKey, label, icon: Icon }) => (
              <button key={id} onClick={() => setActiveTab(id)}
                className={`w-full flex items-center gap-2 px-4 py-2.5 rounded-lg font-semibold text-sm transition ${
                  activeTab === id ? 'bg-blue-600 text-white' : 'hover:bg-gray-700 text-gray-300'
                }`}>
                <Icon size={17} />
                {labelKey ? t(labelKey) : label}
              </button>
            ))}
          </div>
        </div>

        {/* Tab content */}
        <div className="md:col-span-3 space-y-6">

          {/* GENERAL */}
          {activeTab === 'general' && (
            <div className="bg-gray-800 rounded-xl p-6 border border-gray-700">
              <h2 className="text-xl font-bold text-white mb-6 flex items-center gap-2">
                <User size={20} className="text-blue-400" />
                {t('general.title')}
              </h2>
              <FeedbackAlert feedback={generalFeedback} />
              <form onSubmit={handleGeneralSave} className="space-y-4 mt-4">
                <div>
                  <label className="block text-sm text-gray-300 mb-1.5">{t('general.company')}</label>
                  <input type="text" name="companyName" value={generalForm.companyName}
                    onChange={handleGeneralChange}
                    className="w-full px-4 py-2.5 bg-gray-700 border border-gray-600 rounded-lg text-white focus:outline-none focus:border-blue-500" />
                </div>
                <div>
                  <label className="block text-sm text-gray-300 mb-1.5">{t('general.email')}</label>
                  <input type="email" name="email" value={generalForm.email}
                    onChange={handleGeneralChange}
                    className="w-full px-4 py-2.5 bg-gray-700 border border-gray-600 rounded-lg text-white focus:outline-none focus:border-blue-500" />
                </div>

                {/* Timezone — full grouped list */}
                <div>
                  <label className="block text-sm text-gray-300 mb-1.5">{t('general.timezone')}</label>
                  <select name="timezone" value={generalForm.timezone} onChange={handleGeneralChange}
                    className="w-full px-4 py-2.5 bg-gray-700 border border-gray-600 rounded-lg text-white focus:outline-none focus:border-blue-500">
                    {TIMEZONE_GROUPS.map((group) => (
                      <optgroup key={group.group} label={group.group}>
                        {group.zones.map((z) => (
                          <option key={z.value} value={z.value}>{z.label}</option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                  <p className="text-xs text-gray-500 mt-1">
                    {t('general.timezone')}:{' '}
                    <span className="font-mono text-gray-400">{generalForm.timezone}</span>
                  </p>
                </div>

                {/* Language */}
                <div>
                  <label className="block text-sm text-gray-300 mb-1.5">{t('general.language')}</label>
                  <select name="language" value={generalForm.language} onChange={handleGeneralChange}
                    className="w-full px-4 py-2.5 bg-gray-700 border border-gray-600 rounded-lg text-white focus:outline-none focus:border-blue-500">
                    <option value="es">{t('lang.es')}</option>
                    <option value="en">{t('lang.en')}</option>
                    <option value="pt">{t('lang.pt')}</option>
                  </select>
                  <p className="text-xs text-gray-500 mt-1">El idioma se aplica al guardar.</p>
                </div>

                <div className="flex justify-end pt-2">
                  <button type="submit" disabled={generalSaving}
                    className="flex items-center gap-2 px-6 py-2.5 bg-blue-600 hover:bg-blue-500 disabled:bg-blue-800 disabled:cursor-not-allowed rounded-lg text-white font-semibold text-sm transition">
                    {generalSaving ? <Loader size={16} className="animate-spin" /> : <Save size={16} />}
                    {generalSaving ? t('action.saving') : t('action.save')}
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* SECURITY */}
          {activeTab === 'security' && <SecurityTab />}

          {/* NOTIFICATIONS */}
          {activeTab === 'notifications' && (
            <div className="bg-gray-800 rounded-xl p-6 border border-gray-700">
              <h2 className="text-xl font-bold text-white mb-6 flex items-center gap-2">
                <Bell size={20} className="text-blue-400" />
                {t('notif.title')}
              </h2>
              <FeedbackAlert feedback={notifFeedback} />

              {notifLoading ? (
                <div className="flex items-center gap-2 text-gray-400 py-6">
                  <Loader size={16} className="animate-spin" />
                  {t('notif.loading')}
                </div>
              ) : (
                <form onSubmit={handleNotifSave} className="space-y-3 mt-4">
                  {NOTIF_FIELDS.map(({ name, labelKey, descKey }) => (
                    <div key={name} className="flex items-center justify-between p-4 bg-gray-700 rounded-lg">
                      <div>
                        <p className="text-white font-semibold text-sm">{t(labelKey)}</p>
                        <p className="text-gray-400 text-xs mt-0.5">{t(descKey)}</p>
                      </div>
                      <input
                        type="checkbox"
                        name={name}
                        checked={!!notifications[name]}
                        onChange={handleNotifChange}
                        className="w-5 h-5 rounded accent-blue-500 cursor-pointer"
                      />
                    </div>
                  ))}
                  <div className="flex justify-end pt-2">
                    <button
                      type="submit"
                      disabled={notifSaving}
                      className="flex items-center gap-2 px-6 py-2.5 bg-blue-600 hover:bg-blue-500 disabled:bg-blue-800 disabled:cursor-not-allowed rounded-lg text-white font-semibold text-sm transition"
                    >
                      {notifSaving ? <Loader size={16} className="animate-spin" /> : <Save size={16} />}
                      {notifSaving ? t('action.saving') : t('notif.save')}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* INTEGRATIONS — R-03: only owner/admin can configure channels (§3.4, 3.5) */}
          {activeTab === 'integrations' && isAdminOrOwner && (
            <div className="space-y-6">
              <div className="bg-gray-800 rounded-xl p-6 border border-gray-700">
                <div className="flex items-center gap-3 mb-1">
                  <div className="w-9 h-9 bg-green-500/20 rounded-lg flex items-center justify-center">
                    <span className="text-green-400 font-bold text-sm">WA</span>
                  </div>
                  <h2 className="text-xl font-bold text-white">WhatsApp Business</h2>
                </div>
                <p className="text-gray-400 text-sm mb-6">
                  Recibe y responde mensajes de WhatsApp directamente desde CONNEX.
                </p>
                <WhatsAppPanel />
              </div>

              <div className="bg-gray-800 rounded-xl p-6 border border-gray-700">
                <div className="flex items-center gap-3 mb-1">
                  <div className="w-9 h-9 bg-blue-500/20 rounded-lg flex items-center justify-center">
                    <span className="text-blue-400 font-bold text-sm">TG</span>
                  </div>
                  <h2 className="text-xl font-bold text-white">Telegram</h2>
                </div>
                <p className="text-gray-400 text-sm mb-6">
                  Recibe y responde mensajes de Telegram directamente desde CONNEX.
                </p>
                <TelegramPanel />
              </div>
            </div>
          )}

          {/* AI — R-03: only owner/admin can access AI config (§3.8) */}
          {activeTab === 'ai' && isAdminOrOwner && (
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

          {/* QUICK REPLIES — Feature 3.3 Parte B */}
          {activeTab === 'quick-replies' && <QuickRepliesPanel />}

          {/* CONVERSATION STATUSES — Feature 3.4 Parte C */}
          {activeTab === 'conv-statuses' && <ConversationStatusesPanel />}

          {/* TEAM */}
          {activeTab === 'team' && <TeamTab />}

          {/* API TOKENS — R-03: only owner/admin can manage API tokens */}
          {activeTab === 'api' && isAdminOrOwner && <ApiTokensPanel />}

        </div>
      </div>
    </div>
  );
}
