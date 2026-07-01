import React, { useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import authService from '../../services/authService';
import tenantMembersService from '../../services/tenantMembersService';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const ROLE_OPTIONS = [
  { value: 'agent', label: 'Agente — atiende conversaciones' },
  { value: 'admin', label: 'Administrador — acceso completo' },
];

// ── Sub-components ────────────────────────────────────────────────────────────

function StepHeader() {
  return (
    <div>
      <h2 className="text-xl font-bold text-white">Invita a un agente</h2>
      <p className="text-slate-400 text-sm mt-1">
        Agrega al primer miembro de tu equipo para atender conversaciones juntos.
      </p>
    </div>
  );
}

function AlreadyDoneBanner({ message }) {
  return (
    <div className="flex items-center gap-3 bg-emerald-900/20 border border-emerald-700/40 rounded-xl p-4">
      <Check size={18} className="text-emerald-400 shrink-0" />
      <p className="text-sm text-emerald-300 font-medium">{message}</p>
    </div>
  );
}

// ── Main step component ───────────────────────────────────────────────────────

export default function StepInviteAgent({ alreadyInvited, onInvited, onSkip }) {
  const [email, setEmail]     = useState('');
  const [role, setRole]       = useState('agent');
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState('');

  const handleInvite = async () => {
    if (!email.trim()) {
      setError('Ingresa un email para enviar la invitación.');
      return;
    }
    if (!EMAIL_REGEX.test(email.trim())) {
      setError('El email no tiene un formato válido.');
      return;
    }

    const user = authService.getUser();
    const tenantId = user?.tenantId;
    if (!tenantId) {
      setError('No se pudo identificar el tenant. Recarga la página.');
      return;
    }

    setLoading(true);
    setError('');
    try {
      await tenantMembersService.inviteMember(tenantId, email.trim(), role);
      onInvited();
    } catch (err) {
      setError(
        err?.response?.data?.error ||
        'No se pudo enviar la invitación. Puedes intentarlo después desde Configuración > Equipo.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleEmailChange = (e) => {
    setEmail(e.target.value);
    if (error) setError('');
  };

  if (alreadyInvited) {
    return (
      <div className="space-y-5">
        <StepHeader />
        <AlreadyDoneBanner message="Ya tienes miembros de equipo invitados." />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <StepHeader />

      <div className="space-y-3">
        <div>
          <label className="block text-sm font-medium text-slate-300 mb-1">
            Email del agente
          </label>
          <input
            type="email"
            value={email}
            onChange={handleEmailChange}
            placeholder="agente@empresa.com"
            className="w-full bg-slate-900 border border-slate-700 rounded-lg px-4 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition text-sm"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-300 mb-1">
            Rol
          </label>
          <select
            value={role}
            onChange={(e) => setRole(e.target.value)}
            className="w-full bg-slate-900 border border-slate-700 rounded-lg px-4 py-2.5 text-white focus:outline-none focus:border-indigo-500 transition text-sm"
          >
            {ROLE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
        </div>
      </div>

      {error && <p className="text-red-400 text-xs">{error}</p>}

      <div className="flex flex-col gap-2">
        <button
          type="button"
          onClick={handleInvite}
          disabled={loading}
          className="w-full flex items-center justify-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:bg-slate-700 disabled:text-slate-500 text-white rounded-lg transition text-sm font-medium"
        >
          {loading && <Loader2 size={14} className="animate-spin" />}
          {loading ? 'Enviando…' : 'Enviar invitación'}
        </button>

        <button
          type="button"
          onClick={onSkip}
          className="text-center text-xs text-slate-500 hover:text-slate-300 transition py-1"
        >
          Saltar este paso
        </button>
      </div>
    </div>
  );
}
