import React, { useState } from 'react';
import {
  MessageSquare, Send, ChevronRight, ChevronLeft, Check, X,
  Users, Mail, Plus, Inbox,
} from 'lucide-react';
import whatsappService from '../services/whatsappService';
import telegramService from '../services/telegramService';
import authService from '../services/authService';
import tenantMembersService from '../services/tenantMembersService';

const ONBOARDING_KEY = 'connex_onboarding_completed';
const TOTAL_STEPS = 4;

// ── Step 1: Company name + description ────────────────────────────────────────

function StepCompany({ companyName, onChange }) {
  return (
    <div className="space-y-6">
      <div className="text-center space-y-2">
        <div className="w-16 h-16 bg-indigo-600 rounded-2xl flex items-center justify-center mx-auto">
          <MessageSquare size={32} className="text-white" />
        </div>
        <h2 className="text-2xl font-bold text-white">Bienvenido a CONNEX</h2>
        <p className="text-slate-400 text-sm">
          Configura tu espacio de atención al cliente en menos de 2 minutos.
        </p>
      </div>
      <div className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-slate-300 mb-1.5">
            Nombre de la empresa
          </label>
          <input
            type="text"
            value={companyName}
            onChange={(e) => onChange(e.target.value)}
            placeholder="Ej: Distribuidora García S.A.S."
            className="w-full bg-slate-900 border border-slate-700 rounded-lg px-4 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition"
          />
        </div>
        <p className="text-xs text-slate-500">
          Puedes cambiar el nombre de tu empresa después en Configuración.
        </p>
      </div>
    </div>
  );
}

// ── Step 2: Invite agents ─────────────────────────────────────────────────────
//
// TODO (MT-06): When POST /api/tenants/:id/invitations is implemented, call it
// here with each email in `invites` on handleNext from step 2.
// Table `tenant_invitations` already exists in DB — only the endpoint is missing.
// Until then, collected emails are NOT sent anywhere. The UI makes this explicit.

function InviteRow({ email, onRemove }) {
  return (
    <div className="flex items-center gap-2 bg-slate-900/60 rounded-lg px-3 py-2">
      <Mail size={14} className="text-slate-400 shrink-0" />
      <span className="flex-1 text-sm text-slate-200 truncate">{email}</span>
      <button
        type="button"
        onClick={onRemove}
        className="text-slate-500 hover:text-slate-300 transition"
        aria-label="Eliminar invitación"
      >
        <X size={14} />
      </button>
    </div>
  );
}

function StepInviteAgents({ invites, onAdd, onRemove }) {
  const [inputEmail, setInputEmail] = useState('');
  const [emailError, setEmailError]  = useState('');

  const isValidEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

  const handleAdd = () => {
    if (!inputEmail.trim()) return;
    if (!isValidEmail(inputEmail.trim())) {
      setEmailError('Ingresa un email válido');
      return;
    }
    onAdd(inputEmail.trim());
    setInputEmail('');
    setEmailError('');
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') { e.preventDefault(); handleAdd(); }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-white">Invita a tu equipo</h2>
        <p className="text-slate-400 text-sm mt-1">
          Agrega los emails de los agentes que atenderán conversaciones contigo.
        </p>
      </div>

      <div className="flex gap-2">
        <input
          type="email"
          value={inputEmail}
          onChange={(e) => { setInputEmail(e.target.value); setEmailError(''); }}
          onKeyDown={handleKeyDown}
          placeholder="agente@empresa.com"
          className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-4 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition text-sm"
        />
        <button
          type="button"
          onClick={handleAdd}
          className="flex items-center gap-1.5 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg transition text-sm font-medium shrink-0"
        >
          <Plus size={14} />
          Agregar
        </button>
      </div>
      {emailError && <p className="text-red-400 text-xs">{emailError}</p>}

      {invites.length > 0 && (
        <div className="space-y-2">
          {invites.map((email) => (
            <InviteRow key={email} email={email} onRemove={() => onRemove(email)} />
          ))}
        </div>
      )}

      {/* Invitations are sent when clicking Next — failures are silently swallowed and can be retried from Settings > Team */}
      <div className="flex items-start gap-2 bg-indigo-900/20 border border-indigo-700/30 rounded-xl p-3">
        <Users size={14} className="text-indigo-400 shrink-0 mt-0.5" />
        <p className="text-xs text-indigo-300">
          Las invitaciones se enviarán al continuar. Si alguna falla, puedes reenviarlas desde{' '}
          <strong>Configuración &rsaquo; Equipo</strong>.
        </p>
      </div>
    </div>
  );
}

// ── Step 3: Configure first channel ──────────────────────────────────────────

const CHANNEL_OPTIONS = [
  {
    id: 'whatsapp',
    label: 'WhatsApp',
    description: 'WhatsApp Business Cloud API de Meta',
    icon: Send,
    iconColor: 'text-green-400',
    activeBorder: 'border-green-500',
    activeBg: 'bg-green-900/20',
    instructions: 'Ve a Meta for Developers, crea una app, activa WhatsApp Business y copia el Access Token y Phone Number ID.',
    fields: [
      { key: 'accessToken',   label: 'Access Token',      placeholder: 'EAAxxxxxxx...' },
      { key: 'phoneNumberId', label: 'Phone Number ID',   placeholder: '12345678901234' },
      { key: 'verifyToken',   label: 'Token de verificación', placeholder: 'token-secreto-webhook' },
    ],
  },
  {
    id: 'telegram',
    label: 'Telegram',
    description: 'Bot de Telegram via BotFather',
    icon: MessageSquare,
    iconColor: 'text-indigo-400',
    activeBorder: 'border-indigo-500',
    activeBg: 'bg-indigo-900/20',
    instructions: 'Habla con @BotFather en Telegram, usa /newbot y copia el token que te entrega.',
    fields: [
      { key: 'botToken', label: 'Bot Token', placeholder: '123456789:AAH...' },
    ],
  },
];

function ChannelOption({ channel, isSelected, onSelect }) {
  const Icon = channel.icon;
  return (
    <button
      type="button"
      onClick={() => onSelect(channel.id)}
      className={`
        relative flex flex-col items-center gap-2 p-4 rounded-xl border-2 transition w-full
        ${isSelected
          ? `${channel.activeBorder} ${channel.activeBg}`
          : 'border-slate-700 bg-slate-900/40 hover:border-slate-600'}
      `}
    >
      {isSelected && (
        <span className="absolute top-2 right-2 w-4 h-4 bg-indigo-600 rounded-full flex items-center justify-center">
          <Check size={10} className="text-white" />
        </span>
      )}
      <Icon size={28} className={isSelected ? channel.iconColor : 'text-slate-500'} />
      <span className={`text-sm font-semibold ${isSelected ? 'text-white' : 'text-slate-400'}`}>
        {channel.label}
      </span>
      <span className="text-[11px] text-slate-500 text-center leading-tight">
        {channel.description}
      </span>
    </button>
  );
}

function StepConfigureChannel({ selectedChannel, onSelectChannel, credentials, onCredentialChange, saveStatus }) {
  const activeChannel = CHANNEL_OPTIONS.find((c) => c.id === selectedChannel);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-white">Configura tu primer canal</h2>
        <p className="text-slate-400 text-sm mt-1">
          Elige el canal por el que empezarás a recibir mensajes.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        {CHANNEL_OPTIONS.map((ch) => (
          <ChannelOption
            key={ch.id}
            channel={ch}
            isSelected={selectedChannel === ch.id}
            onSelect={onSelectChannel}
          />
        ))}
      </div>

      {activeChannel && (
        <div className="space-y-3 pt-1">
          <p className="text-xs text-slate-400 bg-slate-900/60 rounded-lg px-3 py-2 leading-relaxed">
            {activeChannel.instructions}
          </p>
          {activeChannel.fields.map((field) => (
            <div key={field.key}>
              <label className="block text-sm font-medium text-slate-300 mb-1">
                {field.label}
              </label>
              <input
                type="text"
                value={credentials[field.key] || ''}
                onChange={(e) => onCredentialChange(field.key, e.target.value)}
                placeholder={field.placeholder}
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-4 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition text-sm font-mono"
              />
            </div>
          ))}

          {saveStatus === 'saving' && (
            <p className="text-indigo-400 text-xs">Guardando configuración...</p>
          )}
          {saveStatus === 'saved' && (
            <p className="text-green-400 text-xs flex items-center gap-1">
              <Check size={12} /> Configuración guardada
            </p>
          )}
          {saveStatus === 'error' && (
            <p className="text-red-400 text-xs">
              Error al guardar. Puedes continuar y configurar después en Ajustes.
            </p>
          )}
        </div>
      )}

      {!selectedChannel && (
        <p className="text-xs text-slate-500 text-center">
          Puedes omitir este paso y configurar un canal después en Configuración.
        </p>
      )}
    </div>
  );
}

// ── Step 4: Done — summary + go to Inbox ─────────────────────────────────────

function SummaryItem({ label, value }) {
  if (!value) return null;
  return (
    <div className="flex justify-between text-sm">
      <span className="text-slate-400">{label}</span>
      <span className="text-white font-medium truncate max-w-[180px]">{value}</span>
    </div>
  );
}

function StepDone({ companyName, selectedChannel, invites, onGoToInbox }) {
  const channelLabel = CHANNEL_OPTIONS.find((c) => c.id === selectedChannel)?.label;

  return (
    <div className="space-y-6">
      <div className="text-center space-y-2">
        <div className="w-16 h-16 bg-green-600 rounded-2xl flex items-center justify-center mx-auto">
          <Check size={32} className="text-white" />
        </div>
        <h2 className="text-2xl font-bold text-white">Todo listo</h2>
        <p className="text-slate-400 text-sm">
          Tu espacio CONNEX está configurado. Aquí está el resumen:
        </p>
      </div>

      <div className="bg-slate-900/60 rounded-xl p-4 space-y-3 border border-slate-700/50">
        <SummaryItem label="Empresa"        value={companyName || '(sin nombre)'} />
        <SummaryItem label="Canal configurado" value={channelLabel || 'Ninguno — configura después'} />
        <SummaryItem
          label="Emails anotados"
          value={
            invites.length > 0
              ? `${invites.length} email${invites.length > 1 ? 's' : ''} (invitaciones aún no enviadas)`
              : null
          }
        />
      </div>

      <button
        type="button"
        onClick={onGoToInbox}
        className="w-full flex items-center justify-center gap-2 px-5 py-3 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl transition font-semibold"
      >
        <Inbox size={18} />
        Ir al Inbox
      </button>
    </div>
  );
}

// ── Progress bar ──────────────────────────────────────────────────────────────

function ProgressBar({ currentStep }) {
  const progressPercent = (currentStep / TOTAL_STEPS) * 100;
  return (
    <div className="mb-6">
      <div className="flex justify-between text-xs text-slate-500 mb-1.5">
        <span>Paso {currentStep} de {TOTAL_STEPS}</span>
        <span>{Math.round(progressPercent)}%</span>
      </div>
      <div className="h-1 bg-slate-700 rounded-full overflow-hidden">
        <div
          className="h-1 bg-indigo-500 rounded-full transition-all duration-300"
          style={{ width: `${progressPercent}%` }}
        />
      </div>
    </div>
  );
}

// ── Main wizard component ─────────────────────────────────────────────────────

export default function OnboardingWizard({ onComplete, onNavigateTo }) {
  const [step, setStep]                       = useState(1);
  const [companyName, setCompanyName]         = useState('');
  const [invites, setInvites]                 = useState([]);
  const [selectedChannel, setSelectedChannel] = useState('');
  const [credentials, setCredentials]         = useState({});
  const [saveStatus, setSaveStatus]           = useState(null);

  const handleCredentialChange = (key, value) => {
    setCredentials((prev) => ({ ...prev, [key]: value }));
  };

  const handleSelectChannel = (channelId) => {
    setSelectedChannel(channelId);
    setCredentials({});
    setSaveStatus(null);
  };

  const handleAddInvite = (email) => {
    setInvites((prev) => (prev.includes(email) ? prev : [...prev, email]));
  };

  const handleRemoveInvite = (email) => {
    setInvites((prev) => prev.filter((e) => e !== email));
  };

  const saveChannelConfig = async () => {
    if (!selectedChannel) return;
    setSaveStatus('saving');
    try {
      if (selectedChannel === 'whatsapp') {
        await whatsappService.saveConfig({
          accessToken:   credentials.accessToken,
          phoneNumberId: credentials.phoneNumberId,
          verifyToken:   credentials.verifyToken,
        });
      } else if (selectedChannel === 'telegram') {
        await telegramService.saveConfig({ botToken: credentials.botToken });
      }
      setSaveStatus('saved');
    } catch (_err) {
      setSaveStatus('error');
    }
  };

  const handleNext = async () => {
    if (step === 2 && invites.length > 0) {
      // Fire-and-forget: send invitations without blocking the wizard flow.
      // Failures are logged in dev only — the user can always invite later from Settings.
      const user = authService.getUser();
      const tenantId = user?.tenantId || 'default';
      for (const email of invites) {
        try {
          await tenantMembersService.inviteMember(tenantId, email, 'agent');
        } catch (_err) {
          if (import.meta.env.DEV) {
            console.warn('OnboardingWizard: failed to invite', email, _err);
          }
        }
      }
    }
    // When leaving step 3 (channel config), persist credentials before advancing
    if (step === 3 && selectedChannel && Object.keys(credentials).length > 0) {
      await saveChannelConfig();
    }
    setStep((s) => s + 1);
  };

  const persistCompanyName = () => {
    if (companyName.trim()) authService.setCompanyName(companyName.trim());
  };

  const completeOnboarding = () => {
    persistCompanyName();
    localStorage.setItem(ONBOARDING_KEY, 'true');
    onComplete();
  };

  const handleGoToInbox = () => {
    persistCompanyName();
    localStorage.setItem(ONBOARDING_KEY, 'true');
    if (onNavigateTo) onNavigateTo('inbox');
    onComplete();
  };

  const handleSkip = () => {
    persistCompanyName();
    localStorage.setItem(ONBOARDING_KEY, 'true');
    onComplete();
  };

  // Step 1 requires a company name to advance; all other steps are optional
  const canAdvance = step === 1 ? companyName.trim().length > 0 : true;
  const isLastStep = step === TOTAL_STEPS;

  return (
    <div className="fixed inset-0 bg-black/60 z-[9998] flex items-center justify-center p-4">
      <div className="bg-slate-800 rounded-2xl shadow-2xl w-full max-w-lg p-8 relative">
        {/* Skip button — available on all steps except the last */}
        {!isLastStep && (
          <button
            type="button"
            onClick={handleSkip}
            className="absolute top-4 right-4 text-slate-500 hover:text-slate-300 transition"
            aria-label="Saltar configuración inicial"
          >
            <X size={20} />
          </button>
        )}

        <ProgressBar currentStep={step} />

        {step === 1 && (
          <StepCompany companyName={companyName} onChange={setCompanyName} />
        )}
        {step === 2 && (
          <StepInviteAgents
            invites={invites}
            onAdd={handleAddInvite}
            onRemove={handleRemoveInvite}
          />
        )}
        {step === 3 && (
          <StepConfigureChannel
            selectedChannel={selectedChannel}
            onSelectChannel={handleSelectChannel}
            credentials={credentials}
            onCredentialChange={handleCredentialChange}
            saveStatus={saveStatus}
          />
        )}
        {step === 4 && (
          <StepDone
            companyName={companyName}
            selectedChannel={selectedChannel}
            invites={invites}
            onGoToInbox={handleGoToInbox}
          />
        )}

        {/* Navigation — hidden on last step (step 4 has its own CTA) */}
        {!isLastStep && (
          <div className="flex items-center justify-between mt-8 gap-3">
            <div>
              {step > 1 && (
                <button
                  type="button"
                  onClick={() => setStep((s) => s - 1)}
                  className="flex items-center gap-1.5 px-4 py-2.5 bg-slate-700 hover:bg-slate-600 text-white rounded-lg transition text-sm font-medium"
                >
                  <ChevronLeft size={16} />
                  Anterior
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={handleNext}
              disabled={!canAdvance}
              className="flex items-center gap-1.5 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:bg-slate-700 disabled:text-slate-500 text-white rounded-lg transition text-sm font-medium"
            >
              Siguiente
              <ChevronRight size={16} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
