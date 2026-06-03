import React, { useState, useEffect } from 'react';
import { MessageCircle, Mail, Lock, Eye, EyeOff, ArrowLeft, AlertTriangle, Clock } from 'lucide-react';
import authService from '../services/authService';
import { useToast } from '../hooks/useToast';

const MAX_LOGIN_ATTEMPTS = 5;
const RATE_LIMIT_WINDOW_MINUTES = 15;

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
    if (password.length < 6) {
      setError('La contraseña debe tener al menos 6 caracteres');
      return false;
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
        await authService.register(companyName, email, password);
      } else {
        await authService.login(email, password, rememberMe);
      }
      // Auth is now cookie-based — success is determined by the request not throwing
      setIsAuthenticated(true);
    } catch (err) {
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
    <div className="min-h-screen bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900 flex items-center justify-center px-4">
      <div className="w-full max-w-md">

        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="flex items-center gap-2 text-gray-400 hover:text-white transition mb-6 group"
          >
            <ArrowLeft size={16} className="group-hover:-translate-x-1 transition-transform" />
            <span className="text-sm">Volver al inicio</span>
          </button>
        )}

        <div className="flex items-center justify-center gap-3 mb-8">
          <div className="w-12 h-12 bg-gradient-to-br from-blue-500 to-blue-600 rounded-lg flex items-center justify-center">
            <MessageCircle size={28} className="text-white" />
          </div>
          <span className="text-3xl font-bold bg-gradient-to-r from-blue-400 to-blue-600 bg-clip-text text-transparent">CONNEX</span>
        </div>

        <div className="bg-gray-800 border border-gray-700 rounded-2xl p-8 shadow-2xl">
          <h1 className="text-2xl font-bold text-white mb-2 text-center">
            {isSignup ? 'Crear Cuenta' : 'Bienvenido'}
          </h1>
          <p className="text-gray-400 text-center mb-8">
            {isSignup ? 'Únete a CONNEX hoy' : 'Inicia sesión en tu cuenta'}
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
                <p className="text-gray-400 text-sm">
                  ¿No recuerdas tu contraseña?{' '}
                  <button
                    type="button"
                    onClick={() => toast.info('Recuperación de contraseña próximamente')}
                    className="text-blue-400 hover:text-blue-300 font-semibold transition"
                  >
                    Haz clic aquí para restablecerla
                  </button>
                </p>
              </div>
            </div>
          )}

          {/* Remaining attempts warning */}
          {!isSignup && !isBlocked && failedAttempts > 0 && attemptsLeft > 0 && (
            <div className="mb-4 p-3 bg-yellow-900/30 border border-yellow-700 rounded-lg flex items-start gap-2">
              <AlertTriangle size={16} className="text-yellow-400 flex-shrink-0 mt-0.5" />
              <p className="text-yellow-300 text-sm">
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
                <label className="block text-sm text-gray-300 mb-2">Nombre de la Empresa</label>
                <input
                  type="text"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="Tu empresa"
                  className="w-full px-4 py-3 bg-gray-700 border border-gray-600 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:border-blue-500 transition"
                  required
                />
              </div>
            )}

            <div>
              <label className="block text-sm text-gray-300 mb-2">Correo Electrónico</label>
              <div className="relative">
                <Mail size={18} className="absolute left-3 top-3 text-gray-500" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="tu@correo.com"
                  disabled={isBlocked}
                  className="w-full pl-10 pr-4 py-3 bg-gray-700 border border-gray-600 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:border-blue-500 transition disabled:opacity-50 disabled:cursor-not-allowed"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-sm text-gray-300 mb-2">Contraseña</label>
              <div className="relative">
                <Lock size={18} className="absolute left-3 top-3 text-gray-500" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  disabled={isBlocked}
                  className="w-full pl-10 pr-10 py-3 bg-gray-700 border border-gray-600 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:border-blue-500 transition disabled:opacity-50 disabled:cursor-not-allowed"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-3 text-gray-500 hover:text-gray-300"
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            {!isSignup && (
              <div className="flex items-center justify-between text-sm">
                <label className="flex items-center gap-2 text-gray-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="w-4 h-4 rounded accent-blue-500"
                  />
                  Recuérdame
                </label>
                <button
                  type="button"
                  onClick={() => toast.info('Recuperación de contraseña próximamente')}
                  className="text-blue-400 hover:text-blue-300 transition text-sm"
                >
                  ¿Olvidaste tu contraseña?
                </button>
              </div>
            )}

            <button
              type="submit"
              disabled={loading || isBlocked}
              className="w-full py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-700 disabled:cursor-not-allowed rounded-lg text-white font-semibold transition mt-6"
            >
              {isBlocked
                ? `Bloqueado — espera ${formatWaitTime(secondsRemaining)}`
                : loading
                  ? (isSignup ? 'Creando cuenta...' : 'Iniciando sesión...')
                  : (isSignup ? 'Crear Cuenta' : 'Inicia Sesión')}
            </button>
          </form>

          <div className="relative my-6">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-gray-700"></div>
            </div>
            <div className="relative flex justify-center text-sm">
              <span className="px-2 bg-gray-800 text-gray-400">O continúa con</span>
            </div>
          </div>

          <div className="flex gap-3 mb-6">
            <button
              type="button"
              onClick={() => toast.info('Login con Google próximamente')}
              className="flex-1 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg text-white text-sm font-semibold transition"
            >
              Google
            </button>
            <button
              type="button"
              onClick={() => toast.info('Login con GitHub próximamente')}
              className="flex-1 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg text-white text-sm font-semibold transition"
            >
              GitHub
            </button>
          </div>

          <div className="text-center text-gray-400 text-sm">
            {isSignup ? '¿Ya tienes cuenta?' : '¿No tienes cuenta?'}{' '}
            <button
              type="button"
              onClick={() => {
                setIsSignup(!isSignup);
                setError(null);
              }}
              className="text-blue-400 hover:text-blue-300 font-semibold transition"
            >
              {isSignup ? 'Inicia sesión' : 'Regístrate'}
            </button>
          </div>
        </div>

        <p className="text-center text-gray-500 text-xs mt-6">
          Al continuar, aceptas nuestros{' '}
          <button
            type="button"
            onClick={() => toast.info('Términos de Servicio próximamente')}
            className="text-blue-400 hover:text-blue-300"
          >
            Términos de Servicio
          </button>{' '}
          y{' '}
          <button
            type="button"
            onClick={() => toast.info('Política de Privacidad próximamente')}
            className="text-blue-400 hover:text-blue-300"
          >
            Política de Privacidad
          </button>
        </p>
      </div>
    </div>
  );
}
