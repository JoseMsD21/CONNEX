import React, { useState, useEffect } from 'react';
import { Mail, Lock, Eye, EyeOff, ArrowLeft, AlertTriangle, Clock, CheckCircle2, Circle } from 'lucide-react';
import authService from '../../services/authService';
import { useToast } from '../../hooks/useToast';
import { useTurnstile } from '../../hooks/useTurnstile';
import ConnexLogo from '../ui/ConnexLogo';
import { checkPasswordRequirements, PASSWORD_REQUIREMENT_ITEMS, getFirstPasswordPolicyError } from '../../utils/passwordPolicy';

const BRANDING_LOGO_SIZE = 48;
const MOBILE_LOGO_SIZE = 34;

const MAX_LOGIN_ATTEMPTS = 5;
const RATE_LIMIT_WINDOW_MINUTES = 15;

// Public registration is disabled during the testing period.
// Only the administrator can create new accounts from the admin panel.
const PUBLIC_REGISTRATION_ENABLED = false;

const BRANDING_BENEFITS = [
  'Atiende WhatsApp, Telegram y web desde un solo lugar',
  'IA que sugiere respuestas y escala conversaciones urgentes',
  'Reportes en tiempo real para tu equipo',
];

// ─── Left branding panel ────────────────────────────────────────────────────

function BrandingPanel() {
  return (
    <div className="hidden sm:flex w-2/5 bg-indigo-700 flex-col items-center justify-center relative overflow-hidden px-10 py-12">
      {/* Decorative pulse rings behind the logo */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
        <span className="pulse-ring absolute w-48 h-48 rounded-full border border-indigo-300" style={{ animationDelay: '0s' }} />
        <span className="pulse-ring absolute w-64 h-64 rounded-full border border-indigo-300" style={{ animationDelay: '0.6s' }} />
        <span className="pulse-ring absolute w-80 h-80 rounded-full border border-indigo-300" style={{ animationDelay: '1.2s' }} />
      </div>

      {/* Logo area */}
      <div className="relative z-10 flex flex-col items-center mb-10">
        <div className="w-16 h-16 bg-white/15 rounded-2xl flex items-center justify-center mb-5">
          <ConnexLogo variant="symbol" size={BRANDING_LOGO_SIZE} animated />
        </div>
        <span className="text-4xl font-bold text-white tracking-tight">CONNEX</span>
        <span className="mt-2 text-indigo-200 text-sm font-medium tracking-wide">Plataforma omnichannel</span>
      </div>

      {/* Benefit bullets */}
      <ul className="relative z-10 space-y-4 w-full max-w-xs">
        {BRANDING_BENEFITS.map((benefit) => (
          <li key={benefit} className="flex items-start gap-3">
            <CheckCircle2 size={16} className="text-indigo-300 flex-shrink-0 mt-0.5" />
            <span className="text-slate-200 text-sm leading-snug">{benefit}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// Visual checklist shown below the signup password field while the user types.
// Mirrors the PasswordRequirements pattern used in Settings.jsx (change-password flow)
// so both entry points to account creation communicate the same real backend policy.
function PasswordRequirements({ password }) {
  const req = checkPasswordRequirements(password);

  return (
    <div className="mt-2 p-3 bg-slate-700/50 rounded-lg border border-slate-600 space-y-1.5">
      {PASSWORD_REQUIREMENT_ITEMS.map(({ key, label }) => {
        const met = req[key];
        return (
          <div key={key} className="flex items-center gap-2">
            {met
              ? <CheckCircle2 size={14} className="text-green-400 shrink-0" />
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

// ─── Main component ──────────────────────────────────────────────────────────

export default function Login({ setIsAuthenticated, onBack }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSignup, setIsSignup] = useState(false);
  const [companyName, setCompanyName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [rememberMe, setRememberMe] = useState(false);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [blockedUntil, setBlockedUntil] = useState(null);
  const [secondsRemaining, setSecondsRemaining] = useState(0);
  const { toast } = useToast();
  // No-op until VITE_TURNSTILE_SITE_KEY is set — see hooks/useTurnstile.js
  const { containerRef: turnstileRef, token: turnstileToken, reset: resetTurnstile, isEnabled: turnstileEnabled } = useTurnstile();

  useEffect(() => {
    const flash = sessionStorage.getItem('connex_flash');
    if (flash) {
      sessionStorage.removeItem('connex_flash');
      toast.warning(flash);
    }
  }, []);

  // Countdown timer when blocked
  useEffect(() => {
    if (!blockedUntil) return;
    const tick = () => {
      const diff = Math.max(0, Math.ceil((blockedUntil - Date.now()) / 1000));
      setSecondsRemaining(diff);
      if (diff === 0) setBlockedUntil(null);
    };
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [blockedUntil]);

  const formatWaitTime = (secs) => {
    const mins = Math.floor(secs / 60);
    const s = secs % 60;
    return mins > 0 ? `${mins} min ${s} seg` : `${secs} seg`;
  };

  const isValidEmail = (emailStr) => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(emailStr);
  };

  const validateInputs = () => {
    if (!email.trim() || !password.trim()) {
      setError('El email y la contraseña son obligatorios');
      return false;
    }
    if (!isValidEmail(email)) {
      setError('Por favor ingresa un email válido');
      return false;
    }
    // AUDIT-SEC-06: the length-only check here used to say "6 caracteres" while the
    // backend actually requires 8+ chars, 1 digit, 1 uppercase and 1 special char
    // (see backend/src/services/authService.js validatePasswordPolicy). That check
    // only applies to account creation — login passwords are validated by bcrypt.compare
    // against whatever policy was in effect when the account was created, so we must
    // not reject a valid existing login here just because it predates the current policy.
    if (isSignup) {
      const passwordError = getFirstPasswordPolicyError(password);
      if (passwordError) {
        setError(passwordError);
        return false;
      }
    }
    if (isSignup && !companyName.trim()) {
      setError('El nombre de la empresa es obligatorio');
      return false;
    }
    return true;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (blockedUntil) return;
    if (!validateInputs()) return;

    setLoading(true);
    try {
      if (isSignup) {
        await authService.register(companyName, email, password, turnstileToken);
      } else {
        await authService.login(email, password, rememberMe, turnstileToken);
      }
      // Auth is now cookie-based — success is determined by the request not throwing
      setIsAuthenticated(true);
    } catch (err) {
      // Turnstile tokens are single-use — reset the widget so the user can retry
      if (turnstileEnabled) resetTurnstile();
      if (err.isRateLimited) {
        const until = Date.now() + err.waitSeconds * 1000;
        setBlockedUntil(until);
        setFailedAttempts(MAX_LOGIN_ATTEMPTS);
        return;
      }
      const newAttempts = failedAttempts + 1;
      setFailedAttempts(newAttempts);
      const message = err.response?.data?.error || err.response?.data?.message || 'Credenciales inválidas. Intenta de nuevo.';
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const isBlocked = !!blockedUntil;
  const attemptsLeft = MAX_LOGIN_ATTEMPTS - failedAttempts;

  return (
    <>
      {/* Pulse-ring keyframes — scoped to this component via a style tag */}
      <style>{`
        @keyframes pulse-ring {
          0%   { opacity: 0.35; transform: scale(0.85); }
          50%  { opacity: 0.12; transform: scale(1.35); }
          100% { opacity: 0;    transform: scale(1.9);  }
        }
        .pulse-ring {
          animation: pulse-ring 2.4s ease-out infinite;
        }
      `}</style>

      {/* Full-screen flex container */}
      <div className="min-h-screen flex">

        {/* ── Left panel (branding) — hidden on mobile ── */}
        <BrandingPanel />

        {/* ── Right panel (form) — 60% on sm+, full-width on mobile ── */}
        <div className="flex-1 bg-slate-900 flex flex-col items-center justify-center px-6 py-10 overflow-y-auto">
          <div className="w-full max-w-md">

            {/* Back button — only shown when onBack prop is provided */}
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="flex items-center gap-2 text-slate-400 hover:text-white transition mb-6 group"
              >
                <ArrowLeft size={16} className="group-hover:-translate-x-1 transition-transform" />
                <span className="text-sm">Volver al inicio</span>
              </button>
            )}

            {/* Mobile-only logo (hidden on sm+ because BrandingPanel covers it) */}
            <div className="flex sm:hidden items-center justify-center mb-8">
              <ConnexLogo variant="full" size={MOBILE_LOGO_SIZE} />
            </div>

            {/* Form header */}
            <h1 className="text-2xl font-bold text-slate-100 mb-1">
              {isSignup ? 'Crear Cuenta' : 'Inicia sesión en tu cuenta'}
            </h1>
            <p className="text-slate-400 text-sm mb-8">
              {isSignup ? 'Únete a CONNEX hoy' : 'Bienvenido de vuelta'}
            </p>

            {/* Blocked state — shown when rate limit is hit */}
            {isBlocked && (
              <div className="mb-5 p-4 bg-red-900/30 border border-red-700 rounded-lg">
                <div className="flex items-center gap-2 mb-2">
                  <Clock size={16} className="text-red-400 flex-shrink-0" />
                  <p className="text-red-400 text-sm font-semibold">Acceso temporalmente bloqueado</p>
                </div>
                <p className="text-red-300 text-sm">
                  Demasiados intentos fallidos. Podrás volver a intentarlo en{' '}
                  <span className="font-bold text-red-200">{formatWaitTime(secondsRemaining)}</span>.
                </p>
                <div className="mt-3 pt-3 border-t border-red-800">
                  <p className="text-slate-400 text-sm">
                    ¿No recuerdas tu contraseña?{' '}
                    <button
                      type="button"
                      onClick={() => toast.info('Recuperación de contraseña próximamente')}
                      className="text-indigo-400 hover:text-indigo-300 font-semibold transition"
                    >
                      Haz clic aquí para restablecerla
                    </button>
                  </p>
                </div>
              </div>
            )}

            {/* Remaining attempts warning */}
            {!isSignup && !isBlocked && failedAttempts > 0 && attemptsLeft > 0 && (
              <div className="mb-4 p-3 bg-amber-900/30 border border-amber-700 rounded-lg flex items-start gap-2">
                <AlertTriangle size={16} className="text-amber-400 flex-shrink-0 mt-0.5" />
                <p className="text-amber-300 text-sm">
                  Intento <span className="font-semibold">{failedAttempts}</span> de <span className="font-semibold">{MAX_LOGIN_ATTEMPTS}</span>.
                  {' '}Tras {MAX_LOGIN_ATTEMPTS} intentos fallidos tu acceso se bloqueará por {RATE_LIMIT_WINDOW_MINUTES} minutos.
                </p>
              </div>
            )}

            {/* Regular error */}
            {error && !isBlocked && (
              <div className="mb-4 p-3 bg-red-900/30 border border-red-700 rounded-lg">
                <p className="text-red-400 text-sm">{error}</p>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {isSignup && (
                <div>
                  <label className="block text-sm text-slate-300 mb-2">Nombre de la Empresa</label>
                  <input
                    type="text"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="Tu empresa"
                    className="w-full px-4 py-3 bg-slate-700 border border-slate-600 rounded-lg text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition"
                    required
                  />
                </div>
              )}

              <div>
                <label className="block text-sm text-slate-300 mb-2">Correo Electrónico</label>
                <div className="relative">
                  <Mail size={18} className="absolute left-3 top-3 text-slate-500" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="tu@correo.com"
                    disabled={isBlocked}
                    className="w-full pl-10 pr-4 py-3 bg-slate-700 border border-slate-600 rounded-lg text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition disabled:opacity-50 disabled:cursor-not-allowed"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm text-slate-300 mb-2">Contraseña</label>
                <div className="relative">
                  <Lock size={18} className="absolute left-3 top-3 text-slate-500" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    disabled={isBlocked}
                    className="w-full pl-10 pr-10 py-3 bg-slate-700 border border-slate-600 rounded-lg text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition disabled:opacity-50 disabled:cursor-not-allowed"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-3 text-slate-500 hover:text-slate-300"
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
                {isSignup && <PasswordRequirements password={password} />}
              </div>

              {!isSignup && (
                <div className="flex items-center justify-between text-sm">
                  <label className="flex items-center gap-2 text-slate-300 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="w-4 h-4 rounded accent-indigo-500"
                    />
                    Recuérdame
                  </label>
                  <button
                    type="button"
                    onClick={() => toast.info('Recuperación de contraseña próximamente')}
                    className="text-indigo-400 hover:text-indigo-300 transition text-sm"
                  >
                    ¿Olvidaste tu contraseña?
                  </button>
                </div>
              )}

              {/* Cloudflare Turnstile — only rendered when VITE_TURNSTILE_SITE_KEY is set.
                  Shared by both login and signup modes since the widget mounts once
                  in this form regardless of isSignup. */}
              {turnstileEnabled && (
                <div ref={turnstileRef} className="flex justify-center" />
              )}

              <button
                type="submit"
                disabled={loading || isBlocked}
                className="w-full py-3 bg-indigo-600 hover:bg-indigo-500 disabled:bg-slate-700 disabled:cursor-not-allowed rounded-lg text-white font-semibold transition mt-6"
              >
                {isBlocked
                  ? `Bloqueado — espera ${formatWaitTime(secondsRemaining)}`
                  : loading
                    ? (isSignup ? 'Creando cuenta...' : 'Iniciando sesión...')
                    : (isSignup ? 'Crear Cuenta' : 'Iniciar Sesión')}
              </button>
            </form>

            <div className="relative my-6">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-slate-700" />
              </div>
              <div className="relative flex justify-center text-sm">
                <span className="px-2 bg-slate-900 text-slate-500">O continúa con</span>
              </div>
            </div>

            <div className="flex gap-3 mb-6">
              <button
                type="button"
                onClick={() => toast.info('Login con Google próximamente')}
                className="flex-1 py-2 bg-slate-700 hover:bg-slate-600 rounded-lg text-white text-sm font-semibold transition"
              >
                Google
              </button>
              <button
                type="button"
                onClick={() => toast.info('Login con GitHub próximamente')}
                className="flex-1 py-2 bg-slate-700 hover:bg-slate-600 rounded-lg text-white text-sm font-semibold transition"
              >
                GitHub
              </button>
            </div>

            {PUBLIC_REGISTRATION_ENABLED ? (
              <div className="text-center text-slate-400 text-sm">
                {isSignup ? '¿Ya tienes cuenta?' : '¿No tienes cuenta?'}{' '}
                <button
                  type="button"
                  onClick={() => {
                    setIsSignup(!isSignup);
                    setError(null);
                  }}
                  className="text-indigo-400 hover:text-indigo-300 font-semibold transition"
                >
                  {isSignup ? 'Inicia sesión' : 'Regístrate'}
                </button>
              </div>
            ) : (
              <div className="text-center text-slate-500 text-sm p-3 bg-slate-800/60 border border-slate-700 rounded-lg">
                El registro esta cerrado. Contacta al administrador para obtener acceso.
              </div>
            )}

            <p className="text-center text-slate-500 text-xs mt-6">
              Al continuar, aceptas nuestros{' '}
              <button
                type="button"
                onClick={() => toast.info('Términos de Servicio próximamente')}
                className="text-indigo-400 hover:text-indigo-300"
              >
                Términos de Servicio
              </button>{' '}
              y{' '}
              <button
                type="button"
                onClick={() => toast.info('Política de Privacidad próximamente')}
                className="text-indigo-400 hover:text-indigo-300"
              >
                Política de Privacidad
              </button>
            </p>
          </div>
        </div>

      </div>
    </>
  );
}
