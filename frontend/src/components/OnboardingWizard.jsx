import React, { useState } from 'react';
import { MessageSquare, Send, Mail, ChevronRight, ChevronLeft, Check, X } from 'lucide-react';

const ONBOARDING_KEY = 'connex_onboarding_completed';
const TOTAL_STEPS = 4;

// ── Step 1: Welcome + company name ───────────────────────────────────────────

function StepWelcome({ companyName, onChange }) {
  return (
    <div className="space-y-6">
      <div className="text-center space-y-2">
        <div className="w-16 h-16 bg-blue-600 rounded-2xl flex items-center justify-center mx-auto">
          <MessageSquare size={32} className="text-white" />
        </div>
        <h2 className="text-2xl font-bold text-white">Bienvenido a CONNEX</h2>
        <p className="text-gray-400 text-sm">
          Configura tu espacio en menos de 2 minutos. Empieza por el nombre de tu empresa.
        </p>
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-300 mb-1.5">
          Nombre de la empresa
        </label>
        <input
          type="text"
          value={companyName}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Ej: Distribuidora García S.A.S."
          className="w-full bg-gray-900 border border-gray-700 rounded-lg px-4 py-2.5 text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 transition"
        />
      </div>
    </div>
  );
}

// ── Step 2: Channel selection ────────────────────────────────────────────────

const AVAILABLE_CHANNELS = [
  {
    id: 'whatsapp',
    label: 'WhatsApp',
    description: 'WhatsApp Business Cloud API',
    icon: Send,
    iconColor: 'text-green-400',
    borderColor: 'border-green-500',
    bg: 'bg-green-900/20',
  },
  {
    id: 'telegram',
    label: 'Telegram',
    description: 'Bot de Telegram',
    icon: MessageSquare,
    iconColor: 'text-blue-400',
    borderColor: 'border-blue-500',
    bg: 'bg-blue-900/20',
  },
  {
    id: 'email',
    label: 'Email',
    description: 'Soporte por correo electrónico',
    icon: Mail,
    iconColor: 'text-yellow-400',
    borderColor: 'border-yellow-500',
    bg: 'bg-yellow-900/20',
  },
];

function StepChannels({ selectedChannels, onToggle }) {
  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-white">Selecciona tus canales</h2>
        <p className="text-gray-400 text-sm mt-1">
          ¿Por dónde recibirás mensajes de tus clientes? Puedes cambiar esto después en Configuración.
        </p>
      </div>
      <div className="grid grid-cols-3 gap-3">
        {AVAILABLE_CHANNELS.map((channel) => {
          const Icon = channel.icon;
          const isSelected = selectedChannels.includes(channel.id);
          return (
            <button
              key={channel.id}
              onClick={() => onToggle(channel.id)}
              className={`
                relative flex flex-col items-center gap-2 p-4 rounded-xl border-2 transition
                ${isSelected
                  ? `${channel.borderColor} ${channel.bg}`
                  : 'border-gray-700 bg-gray-900/40 hover:border-gray-600'
                }
              `}
            >
              {isSelected && (
                <span className="absolute top-2 right-2 w-4 h-4 bg-blue-600 rounded-full flex items-center justify-center">
                  <Check size={10} className="text-white" />
                </span>
              )}
              <Icon size={24} className={isSelected ? channel.iconColor : 'text-gray-500'} />
              <span className={`text-xs font-semibold ${isSelected ? 'text-white' : 'text-gray-400'}`}>
                {channel.label}
              </span>
              <span className="text-[10px] text-gray-500 text-center leading-tight">
                {channel.description}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ── Step 3: Invite team members ──────────────────────────────────────────────

function StepInviteTeam({ emails, onEmailChange, onAddEmail }) {
  const handleKeyDown = (e) => {
    if (e.key === 'Enter') onAddEmail();
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-white">Invita a tu equipo</h2>
        <p className="text-gray-400 text-sm mt-1">
          Agrega los correos de tus agentes. Recibirán una invitación para unirse a tu espacio.
        </p>
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-300 mb-1.5">
          Correo electrónico del agente
        </label>
        <div className="flex gap-2">
          <input
            type="email"
            value={emails.draft}
            onChange={(e) => onEmailChange(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="agente@empresa.com"
            className="flex-1 bg-gray-900 border border-gray-700 rounded-lg px-4 py-2.5 text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 transition"
          />
          <button
            onClick={onAddEmail}
            className="bg-blue-600 hover:bg-blue-500 text-white px-4 py-2.5 rounded-lg transition text-sm font-medium"
          >
            Agregar
          </button>
        </div>
      </div>
      {emails.list.length > 0 && (
        <ul className="space-y-1.5">
          {emails.list.map((email) => (
            <li key={email} className="flex items-center gap-2 bg-gray-900/60 rounded-lg px-3 py-2 text-sm text-gray-300">
              <Check size={14} className="text-green-400 shrink-0" />
              {email}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ── Step 4: Summary ──────────────────────────────────────────────────────────

function StepSummary({ companyName, selectedChannels, invitedEmails }) {
  return (
    <div className="space-y-5">
      <div className="text-center space-y-2">
        <div className="w-16 h-16 bg-green-600 rounded-2xl flex items-center justify-center mx-auto">
          <Check size={32} className="text-white" />
        </div>
        <h2 className="text-2xl font-bold text-white">Todo listo</h2>
        <p className="text-gray-400 text-sm">Revisa tu configuración antes de comenzar.</p>
      </div>
      <div className="bg-gray-900/60 rounded-xl p-4 space-y-3">
        <SummaryRow label="Empresa" value={companyName || '(sin nombre)'} />
        <SummaryRow
          label="Canales"
          value={selectedChannels.length > 0 ? selectedChannels.join(', ') : 'Ninguno seleccionado'}
        />
        <SummaryRow
          label="Invitaciones"
          value={invitedEmails.length > 0 ? `${invitedEmails.length} agente(s)` : 'Ninguna'}
        />
      </div>
      <p className="text-xs text-gray-500 text-center">
        Puedes cambiar todo esto en Configuración en cualquier momento.
      </p>
    </div>
  );
}

function SummaryRow({ label, value }) {
  return (
    <div className="flex justify-between items-start gap-4">
      <span className="text-gray-400 text-sm shrink-0">{label}</span>
      <span className="text-white text-sm text-right capitalize">{value}</span>
    </div>
  );
}

// ── Progress bar ──────────────────────────────────────────────────────────────

function ProgressBar({ currentStep }) {
  const progressPercent = (currentStep / TOTAL_STEPS) * 100;
  return (
    <div className="mb-6">
      <div className="flex justify-between text-xs text-gray-500 mb-1.5">
        <span>Paso {currentStep} de {TOTAL_STEPS}</span>
        <span>{Math.round(progressPercent)}%</span>
      </div>
      <div className="h-1 bg-gray-700 rounded-full overflow-hidden">
        <div
          className="h-1 bg-blue-500 rounded-full transition-all duration-300"
          style={{ width: `${progressPercent}%` }}
        />
      </div>
    </div>
  );
}

// ── Main wizard component ─────────────────────────────────────────────────────

export default function OnboardingWizard({ onComplete }) {
  const [step, setStep] = useState(1);
  const [companyName, setCompanyName] = useState('');
  const [selectedChannels, setSelectedChannels] = useState([]);
  const [emails, setEmails] = useState({ draft: '', list: [] });

  const toggleChannel = (channelId) => {
    setSelectedChannels((prev) =>
      prev.includes(channelId) ? prev.filter((c) => c !== channelId) : [...prev, channelId]
    );
  };

  const handleAddEmail = () => {
    const trimmed = emails.draft.trim();
    if (!trimmed || emails.list.includes(trimmed)) return;
    setEmails({ draft: '', list: [...emails.list, trimmed] });
  };

  const handleFinish = () => {
    localStorage.setItem(ONBOARDING_KEY, 'true');
    onComplete();
  };

  const handleSkip = () => {
    localStorage.setItem(ONBOARDING_KEY, 'true');
    onComplete();
  };

  const canAdvance = step === 1 ? companyName.trim().length > 0 : true;

  return (
    <div className="fixed inset-0 bg-black/60 z-[9998] flex items-center justify-center p-4">
      <div className="bg-gray-800 rounded-2xl shadow-2xl w-full max-w-lg p-8 relative">
        {/* Skip button — available on all steps except summary */}
        {step < TOTAL_STEPS && (
          <button
            onClick={handleSkip}
            className="absolute top-4 right-4 text-gray-500 hover:text-gray-300 transition"
            aria-label="Saltar configuración inicial"
          >
            <X size={20} />
          </button>
        )}

        <ProgressBar currentStep={step} />

        {/* Step content */}
        {step === 1 && <StepWelcome companyName={companyName} onChange={setCompanyName} />}
        {step === 2 && <StepChannels selectedChannels={selectedChannels} onToggle={toggleChannel} />}
        {step === 3 && (
          <StepInviteTeam
            emails={emails}
            onEmailChange={(v) => setEmails((prev) => ({ ...prev, draft: v }))}
            onAddEmail={handleAddEmail}
          />
        )}
        {step === 4 && (
          <StepSummary
            companyName={companyName}
            selectedChannels={selectedChannels}
            invitedEmails={emails.list}
          />
        )}

        {/* Navigation */}
        <div className="flex items-center justify-between mt-8 gap-3">
          {/* Previous */}
          <div>
            {step > 1 && (
              <button
                onClick={() => setStep((s) => s - 1)}
                className="flex items-center gap-1.5 px-4 py-2.5 bg-gray-700 hover:bg-gray-600 text-white rounded-lg transition text-sm font-medium"
              >
                <ChevronLeft size={16} />
                Anterior
              </button>
            )}
          </div>

          {/* Center: skip step 3 invitation */}
          <div>
            {step === 3 && (
              <button
                onClick={() => setStep(4)}
                className="px-4 py-2.5 text-gray-400 hover:text-white transition text-sm"
              >
                Saltar este paso
              </button>
            )}
          </div>

          {/* Next / Finish */}
          <div>
            {step < TOTAL_STEPS ? (
              <button
                onClick={() => setStep((s) => s + 1)}
                disabled={!canAdvance}
                className="flex items-center gap-1.5 px-5 py-2.5 bg-blue-600 hover:bg-blue-500 disabled:bg-gray-700 disabled:text-gray-500 text-white rounded-lg transition text-sm font-medium"
              >
                Siguiente
                <ChevronRight size={16} />
              </button>
            ) : (
              <button
                onClick={handleFinish}
                className="flex items-center gap-1.5 px-5 py-2.5 bg-green-600 hover:bg-green-500 text-white rounded-lg transition text-sm font-medium"
              >
                <Check size={16} />
                Empezar a usar CONNEX
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
