import React, { useState } from 'react';
import {
  MessageSquare, Send, ChevronRight, ChevronLeft, Check, X,
  Inbox, Users, BarChart2, Settings, ArrowRight,
} from 'lucide-react';
import whatsappService from '../services/whatsappService';
import telegramService from '../services/telegramService';
import chatService from '../services/chatService';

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
      <div className="flex items-center justify-center">
        <div className="w-24 h-24 bg-gray-700 border-2 border-dashed border-gray-600 rounded-xl flex flex-col items-center justify-center gap-1 text-gray-500 cursor-pointer hover:border-blue-500 transition">
          <Users size={24} />
          <span className="text-xs">Logo</span>
        </div>
      </div>
    </div>
  );
}

// ── Step 2: Channel selection + credentials ──────────────────────────────────

const CHANNEL_CARDS = [
  {
    id: 'whatsapp',
    label: 'WhatsApp',
    description: 'WhatsApp Business Cloud API',
    icon: Send,
    iconColor: 'text-green-400',
    activeBorder: 'border-green-500',
    activeBg: 'bg-green-900/20',
    fields: [
      { key: 'accessToken',   label: 'Access Token',     placeholder: 'EAAxxxxxxx...' },
      { key: 'phoneNumberId', label: 'Phone Number ID',  placeholder: '12345678901234' },
    ],
  },
  {
    id: 'telegram',
    label: 'Telegram',
    description: 'Bot de Telegram',
    icon: MessageSquare,
    iconColor: 'text-blue-400',
    activeBorder: 'border-blue-500',
    activeBg: 'bg-blue-900/20',
    fields: [
      { key: 'botToken', label: 'Bot Token', placeholder: '123456789:AAH...' },
    ],
  },
];

function ChannelCard({ channel, isSelected, onSelect }) {
  const Icon = channel.icon;
  return (
    <button
      type="button"
      onClick={() => onSelect(channel.id)}
      className={`
        relative flex flex-col items-center gap-2 p-4 rounded-xl border-2 transition w-full
        ${isSelected
          ? `${channel.activeBorder} ${channel.activeBg}`
          : 'border-gray-700 bg-gray-900/40 hover:border-gray-600'
        }
      `}
    >
      {isSelected && (
        <span className="absolute top-2 right-2 w-4 h-4 bg-blue-600 rounded-full flex items-center justify-center">
          <Check size={10} className="text-white" />
        </span>
      )}
      <Icon size={28} className={isSelected ? channel.iconColor : 'text-gray-500'} />
      <span className={`text-sm font-semibold ${isSelected ? 'text-white' : 'text-gray-400'}`}>
        {channel.label}
      </span>
      <span className="text-[11px] text-gray-500 text-center leading-tight">
        {channel.description}
      </span>
    </button>
  );
}

function StepChannel({ selectedChannel, onSelectChannel, credentials, onCredentialChange, saveStatus }) {
  const activeCard = CHANNEL_CARDS.find((c) => c.id === selectedChannel);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-white">Selecciona un canal</h2>
        <p className="text-gray-400 text-sm mt-1">
          Elige el primer canal por el que recibirás mensajes.
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {CHANNEL_CARDS.map((ch) => (
          <ChannelCard
            key={ch.id}
            channel={ch}
            isSelected={selectedChannel === ch.id}
            onSelect={onSelectChannel}
          />
        ))}
      </div>

      {activeCard && (
        <div className="space-y-3 pt-1">
          <p className="text-xs text-gray-500">
            Ingresa las credenciales de {activeCard.label}. Puedes cambiarlas después en Configuración.
          </p>
          {activeCard.fields.map((field) => (
            <div key={field.key}>
              <label className="block text-sm font-medium text-gray-300 mb-1">
                {field.label}
              </label>
              <input
                type="text"
                value={credentials[field.key] || ''}
                onChange={(e) => onCredentialChange(field.key, e.target.value)}
                placeholder={field.placeholder}
                className="w-full bg-gray-900 border border-gray-700 rounded-lg px-4 py-2.5 text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 transition text-sm font-mono"
              />
            </div>
          ))}
          {saveStatus === 'saving' && (
            <p className="text-blue-400 text-xs">Guardando configuración...</p>
          )}
          {saveStatus === 'saved' && (
            <p className="text-green-400 text-xs flex items-center gap-1">
              <Check size={12} /> Configuración guardada
            </p>
          )}
          {saveStatus === 'error' && (
            <p className="text-red-400 text-xs">Error al guardar. Puedes continuar y configurar después.</p>
          )}
        </div>
      )}
    </div>
  );
}

// ── Step 3: Test message ──────────────────────────────────────────────────────

function StepTestMessage({ selectedChannel, credentials, testText, onTestTextChange, testStatus, onSendTest }) {
  const hasCredentials = selectedChannel === 'whatsapp'
    ? (credentials.accessToken && credentials.phoneNumberId)
    : selectedChannel === 'telegram'
      ? Boolean(credentials.botToken)
      : false;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-white">Envía un mensaje de prueba</h2>
        <p className="text-gray-400 text-sm mt-1">
          Verifica que la integración funcione correctamente.
        </p>
      </div>

      {!selectedChannel ? (
        <div className="bg-gray-900/60 rounded-xl p-4 text-sm text-gray-400 text-center">
          No seleccionaste un canal en el paso anterior. Puedes omitir este paso.
        </div>
      ) : !hasCredentials ? (
        <div className="bg-yellow-900/20 border border-yellow-700/40 rounded-xl p-4 text-sm text-yellow-400">
          Las credenciales de {selectedChannel} no están completas. Configúralas en Configuración para habilitar el envío de prueba.
        </div>
      ) : (
        <div className="space-y-3">
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-1.5">
              Mensaje de prueba
            </label>
            <input
              type="text"
              value={testText}
              onChange={(e) => onTestTextChange(e.target.value)}
              placeholder="Hola, este es un mensaje de prueba de CONNEX"
              className="w-full bg-gray-900 border border-gray-700 rounded-lg px-4 py-2.5 text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 transition text-sm"
            />
          </div>
          <button
            type="button"
            onClick={onSendTest}
            disabled={!testText.trim() || testStatus === 'sending'}
            className="flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-500 disabled:bg-gray-700 disabled:text-gray-500 text-white rounded-lg transition text-sm font-medium"
          >
            <Send size={14} />
            {testStatus === 'sending' ? 'Enviando...' : 'Enviar prueba'}
          </button>
          {testStatus === 'success' && (
            <p className="text-green-400 text-sm flex items-center gap-1">
              <Check size={14} /> Mensaje enviado correctamente
            </p>
          )}
          {testStatus === 'error' && (
            <p className="text-red-400 text-sm">Error al enviar. Verifica las credenciales.</p>
          )}
        </div>
      )}
    </div>
  );
}

// ── Step 4: Tour ─────────────────────────────────────────────────────────────

const TOUR_SECTIONS = [
  {
    view: 'inbox',
    label: 'Inbox',
    description: 'Responde conversaciones de todos tus canales en un solo lugar.',
    icon: Inbox,
    iconColor: 'text-blue-400',
    iconBg: 'bg-blue-900/30',
  },
  {
    view: 'contacts',
    label: 'Contactos',
    description: 'Gestiona tu base de clientes con historial completo.',
    icon: Users,
    iconColor: 'text-purple-400',
    iconBg: 'bg-purple-900/30',
  },
  {
    view: 'reports',
    label: 'Reportes',
    description: 'Métricas de conversaciones, canales y rendimiento del equipo.',
    icon: BarChart2,
    iconColor: 'text-green-400',
    iconBg: 'bg-green-900/30',
  },
  {
    view: 'settings',
    label: 'Configuración',
    description: 'Integra canales, gestiona el equipo y personaliza CONNEX.',
    icon: Settings,
    iconColor: 'text-orange-400',
    iconBg: 'bg-orange-900/30',
  },
];

function StepTour({ onNavigateTo }) {
  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-white">Explora CONNEX</h2>
        <p className="text-gray-400 text-sm mt-1">
          Conoce las 4 secciones principales de la plataforma.
        </p>
      </div>
      <div className="space-y-2">
        {TOUR_SECTIONS.map((section) => {
          const Icon = section.icon;
          return (
            <div
              key={section.view}
              className="flex items-center gap-3 p-3 bg-gray-900/60 rounded-xl border border-gray-700/50"
            >
              <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${section.iconBg}`}>
                <Icon size={18} className={section.iconColor} />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-white text-sm font-semibold">{section.label}</p>
                <p className="text-gray-400 text-xs truncate">{section.description}</p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTo(section.view)}
                className="shrink-0 flex items-center gap-1 text-xs text-blue-400 hover:text-blue-300 transition font-medium"
              >
                Ir
                <ArrowRight size={12} />
              </button>
            </div>
          );
        })}
      </div>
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

export default function OnboardingWizard({ onComplete, onNavigateTo }) {
  const [step, setStep]                     = useState(1);
  const [companyName, setCompanyName]       = useState('');
  const [selectedChannel, setSelectedChannel] = useState('');
  const [credentials, setCredentials]       = useState({});
  const [saveStatus, setSaveStatus]         = useState(null);
  const [testText, setTestText]             = useState('');
  const [testStatus, setTestStatus]         = useState(null);

  const handleCredentialChange = (key, value) => {
    setCredentials((prev) => ({ ...prev, [key]: value }));
  };

  const handleSelectChannel = (channelId) => {
    setSelectedChannel(channelId);
    setCredentials({});
    setSaveStatus(null);
  };

  const saveChannelConfig = async () => {
    if (!selectedChannel) return;
    setSaveStatus('saving');
    try {
      if (selectedChannel === 'whatsapp') {
        await whatsappService.saveConfig({
          accessToken:   credentials.accessToken,
          phoneNumberId: credentials.phoneNumberId,
        });
      } else if (selectedChannel === 'telegram') {
        await telegramService.saveConfig({ botToken: credentials.botToken });
      }
      setSaveStatus('saved');
    } catch (_err) {
      setSaveStatus('error');
    }
  };

  const handleSendTest = async () => {
    if (!testText.trim()) return;
    setTestStatus('sending');
    try {
      // Create a demo conversation and send the test message through it
      const conv = await chatService.createConversation({
        name: 'Test desde Onboarding',
        channel: selectedChannel || 'web',
        participantId: 'onboarding-test',
      });
      const convId = conv?.data?.id || conv?.id;
      if (convId) {
        await chatService.sendMessage(convId, { content: testText, senderId: 'agent' });
      }
      setTestStatus('success');
    } catch (_err) {
      setTestStatus('error');
    }
  };

  const handleNext = async () => {
    // When leaving step 2, try to persist the channel config before advancing
    if (step === 2 && selectedChannel && Object.keys(credentials).length > 0) {
      await saveChannelConfig();
    }
    setStep((s) => s + 1);
  };

  const handleFinish = () => {
    localStorage.setItem(ONBOARDING_KEY, 'true');
    onComplete();
  };

  const handleSkip = () => {
    localStorage.setItem(ONBOARDING_KEY, 'true');
    onComplete();
  };

  const handleTourNavigate = (view) => {
    localStorage.setItem(ONBOARDING_KEY, 'true');
    if (onNavigateTo) onNavigateTo(view);
    onComplete();
  };

  const canAdvance = step === 1 ? companyName.trim().length > 0 : true;
  const isLastStep = step === TOTAL_STEPS;

  return (
    <div className="fixed inset-0 bg-black/60 z-[9998] flex items-center justify-center p-4">
      <div className="bg-gray-800 rounded-2xl shadow-2xl w-full max-w-lg p-8 relative">
        {/* Skip button — available on all steps except the last */}
        {!isLastStep && (
          <button
            type="button"
            onClick={handleSkip}
            className="absolute top-4 right-4 text-gray-500 hover:text-gray-300 transition"
            aria-label="Saltar configuración inicial"
          >
            <X size={20} />
          </button>
        )}

        <ProgressBar currentStep={step} />

        {step === 1 && (
          <StepWelcome companyName={companyName} onChange={setCompanyName} />
        )}
        {step === 2 && (
          <StepChannel
            selectedChannel={selectedChannel}
            onSelectChannel={handleSelectChannel}
            credentials={credentials}
            onCredentialChange={handleCredentialChange}
            saveStatus={saveStatus}
          />
        )}
        {step === 3 && (
          <StepTestMessage
            selectedChannel={selectedChannel}
            credentials={credentials}
            testText={testText}
            onTestTextChange={setTestText}
            testStatus={testStatus}
            onSendTest={handleSendTest}
          />
        )}
        {step === 4 && (
          <StepTour onNavigateTo={handleTourNavigate} />
        )}

        {/* Navigation */}
        <div className="flex items-center justify-between mt-8 gap-3">
          <div>
            {step > 1 && (
              <button
                type="button"
                onClick={() => setStep((s) => s - 1)}
                className="flex items-center gap-1.5 px-4 py-2.5 bg-gray-700 hover:bg-gray-600 text-white rounded-lg transition text-sm font-medium"
              >
                <ChevronLeft size={16} />
                Anterior
              </button>
            )}
          </div>

          <div>
            {isLastStep ? (
              <button
                type="button"
                onClick={handleFinish}
                className="flex items-center gap-1.5 px-5 py-2.5 bg-green-600 hover:bg-green-500 text-white rounded-lg transition text-sm font-medium"
              >
                <Check size={16} />
                Empezar a usar CONNEX
              </button>
            ) : (
              <button
                type="button"
                onClick={handleNext}
                disabled={!canAdvance}
                className="flex items-center gap-1.5 px-5 py-2.5 bg-blue-600 hover:bg-blue-500 disabled:bg-gray-700 disabled:text-gray-500 text-white rounded-lg transition text-sm font-medium"
              >
                Siguiente
                <ChevronRight size={16} />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
