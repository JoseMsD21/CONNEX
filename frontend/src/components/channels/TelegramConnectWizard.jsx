import { useState, useEffect } from 'react';
import { SiTelegram } from 'react-icons/si';
import telegramService from '../../services/telegramService';

// ─── Flow selection card (Step 1) ────────────────────────────────────────────

function FlowCard({ title, description, isActive, onClick }) {
  const borderClass = isActive
    ? 'border-indigo-500 bg-indigo-600/10'
    : 'border-slate-600 hover:border-slate-500 cursor-pointer';

  return (
    <div
      onClick={onClick}
      className={`flex items-start gap-4 p-4 rounded-xl border transition-colors ${borderClass}`}
    >
      <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-[#26A5E426] shrink-0">
        <SiTelegram size={22} color="#26A5E4" />
      </div>
      <div>
        <p className="text-slate-100 font-medium text-sm">{title}</p>
        <p className="text-slate-400 text-xs mt-0.5 leading-relaxed">{description}</p>
      </div>
    </div>
  );
}

// ─── Step 1: choose flow ──────────────────────────────────────────────────────

function StepChooseFlow({ flowType, onSelectFlow, onNext, onClose }) {
  return (
    <>
      <div className="mb-6">
        <h2 className="text-slate-100 font-semibold text-lg">Conectar Bot de Telegram</h2>
        <p className="text-slate-400 text-sm mt-1">
          ¿Quieres crear un bot nuevo o conectar uno existente?
        </p>
      </div>

      <div className="flex flex-col gap-3 mb-6">
        <FlowCard
          title="Crear un bot nuevo"
          description="Te guiamos paso a paso para crear tu bot en BotFather"
          isActive={flowType === 'new'}
          onClick={() => onSelectFlow('new')}
        />
        <FlowCard
          title="Conectar un bot existente"
          description="Ya tienes un bot de Telegram y quieres conectarlo aquí"
          isActive={flowType === 'existing'}
          onClick={() => onSelectFlow('existing')}
        />
      </div>

      <div className="flex justify-end gap-3">
        <button
          onClick={onClose}
          className="px-4 py-2 text-slate-400 hover:text-slate-200 text-sm font-medium transition-colors"
        >
          Cancelar
        </button>
        <button
          onClick={onNext}
          disabled={flowType === null}
          className="bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors"
        >
          Siguiente
        </button>
      </div>
    </>
  );
}

// ─── Step 2: token input + instructions ──────────────────────────────────────

const INSTRUCTIONS = {
  new: [
    'Abre Telegram y busca @BotFather',
    'Envía el comando /newbot y sigue las instrucciones',
    'BotFather te dará un token. Cópialo y pégalo aquí:',
  ],
  existing: [
    'Abre Telegram y busca @BotFather',
    'Envía /mybots, elige tu bot → API Token',
    'Copia el token y pégalo aquí:',
  ],
};

const TITLES = {
  new: 'Crear un bot nuevo',
  existing: 'Conectar bot existente',
};

function StepTokenInput({ flowType, botToken, onTokenChange, saving, error, onConnect, onBack }) {
  const instructions = INSTRUCTIONS[flowType];
  const title = TITLES[flowType];

  return (
    <>
      <div className="mb-6">
        <h2 className="text-slate-100 font-semibold text-lg">{title}</h2>
      </div>

      <ol className="flex flex-col gap-2 mb-5 list-decimal list-inside">
        {instructions.map((step, index) => (
          <li key={index} className="text-slate-400 text-sm leading-relaxed">
            {step}
          </li>
        ))}
      </ol>

      <div className="mb-5">
        <input
          type="password"
          value={botToken}
          onChange={(e) => onTokenChange(e.target.value)}
          placeholder="123456789:AABBcc..."
          className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
        />
        {error && <p className="text-red-400 text-sm mt-1">{error}</p>}
      </div>

      <div className="flex justify-end gap-3">
        <button
          onClick={onBack}
          className="px-4 py-2 text-slate-400 hover:text-slate-200 text-sm font-medium transition-colors"
        >
          Atrás
        </button>
        <button
          onClick={onConnect}
          disabled={saving || !botToken.trim()}
          className="bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors"
        >
          {saving ? 'Conectando...' : 'Conectar'}
        </button>
      </div>
    </>
  );
}

// ─── Root component ───────────────────────────────────────────────────────────

export default function TelegramConnectWizard({ isOpen, onClose, onSuccess }) {
  const [step, setStep] = useState(1);
  const [flowType, setFlowType] = useState(null);
  const [botToken, setBotToken] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  // Reset all state whenever the modal is closed
  useEffect(() => {
    if (!isOpen) {
      setStep(1);
      setFlowType(null);
      setBotToken('');
      setError(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleConnect = async () => {
    setSaving(true);
    setError(null);
    try {
      await telegramService.saveConfig({ botToken });
      onSuccess();
      onClose();
    } catch (err) {
      setError(err.response?.data?.error || 'No se pudo conectar el bot');
    } finally {
      setSaving(false);
    }
  };

  const handleBack = () => {
    setStep(1);
    setFlowType(null);
    setError(null);
  };

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Conectar bot de Telegram"
        className="bg-slate-800 border border-slate-700 rounded-2xl p-6 w-full max-w-lg mx-4"
      >
        {step === 1 ? (
          <StepChooseFlow
            flowType={flowType}
            onSelectFlow={setFlowType}
            onNext={() => setStep(2)}
            onClose={onClose}
          />
        ) : (
          <StepTokenInput
            flowType={flowType}
            botToken={botToken}
            onTokenChange={setBotToken}
            saving={saving}
            error={error}
            onConnect={handleConnect}
            onBack={handleBack}
          />
        )}
      </div>
    </div>
  );
}
