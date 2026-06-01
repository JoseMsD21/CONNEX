import React, { useState, useEffect } from 'react';
import { MessageCircle, Mail, Lock, Eye, EyeOff, ArrowLeft } from 'lucide-react';
import authService from '../services/authService';
import { useToast } from '../hooks/useToast';

export default function Login({ setIsAuthenticated, onBack }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSignup, setIsSignup] = useState(false);
  const [companyName, setCompanyName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const { toast } = useToast();

  useEffect(() => {
    const flash = sessionStorage.getItem('connex_flash');
    if (flash) {
      sessionStorage.removeItem('connex_flash');
      toast.warning(flash);
    }
  }, []);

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

    if (!validateInputs()) {
      return;
    }

    setLoading(true);
    try {
      if (isSignup) {
        await authService.register(companyName, email, password);
      } else {
        await authService.login(email, password);
      }

      const token = localStorage.getItem('connex_token');
      if (!token) {
        setError('Error al guardar la sesión. Intenta de nuevo.');
        return;
      }

      setIsAuthenticated(true);
    } catch (err) {
      console.error('Auth error:', err);
      const message = err.response?.data?.message || 'Credenciales inválidas. Intenta de nuevo.';
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900 flex items-center justify-center px-4">
      <div className="w-full max-w-md">

        {/* Back link */}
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

        {/* Logo */}
        <div className="flex items-center justify-center gap-3 mb-8">
          <div className="w-12 h-12 bg-gradient-to-br from-blue-500 to-blue-600 rounded-lg flex items-center justify-center">
            <MessageCircle size={28} className="text-white" />
          </div>
          <span className="text-3xl font-bold bg-gradient-to-r from-blue-400 to-blue-600 bg-clip-text text-transparent">CONNEX</span>
        </div>

        {/* Card */}
        <div className="bg-gray-800 border border-gray-700 rounded-2xl p-8 shadow-2xl">
          <h1 className="text-2xl font-bold text-white mb-2 text-center">
            {isSignup ? 'Crear Cuenta' : 'Bienvenido'}
          </h1>
          <p className="text-gray-400 text-center mb-8">
            {isSignup ? 'Únete a CONNEX hoy' : 'Inicia sesión en tu cuenta'}
          </p>

          {error && (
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
                  className="w-full pl-10 pr-4 py-3 bg-gray-700 border border-gray-600 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:border-blue-500 transition"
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
                  className="w-full pl-10 pr-10 py-3 bg-gray-700 border border-gray-600 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:border-blue-500 transition"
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
                <label className="flex items-center gap-2 text-gray-300">
                  <input type="checkbox" className="w-4 h-4 rounded" />
                  Recuérdame
                </label>
                <a href="#" className="text-blue-400 hover:text-blue-300 transition">
                  ¿Olvidaste tu contraseña?
                </a>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-800 disabled:cursor-not-allowed rounded-lg text-white font-semibold transition mt-6"
            >
              {loading
                ? (isSignup ? 'Creando cuenta...' : 'Iniciando sesión...')
                : (isSignup ? 'Crear Cuenta' : 'Inicia Sesión')}
            </button>
          </form>

          {/* Divider */}
          <div className="relative my-6">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-gray-700"></div>
            </div>
            <div className="relative flex justify-center text-sm">
              <span className="px-2 bg-gray-800 text-gray-400">O continúa con</span>
            </div>
          </div>

          {/* Social Buttons */}
          <div className="flex gap-3 mb-6">
            <button type="button" className="flex-1 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg text-white text-sm font-semibold transition">
              Google
            </button>
            <button type="button" className="flex-1 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg text-white text-sm font-semibold transition">
              GitHub
            </button>
          </div>

          {/* Toggle login/signup */}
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

        {/* Footer */}
        <p className="text-center text-gray-500 text-xs mt-6">
          Al continuar, aceptas nuestros{' '}
          <a href="#" className="text-blue-400 hover:text-blue-300">
            Términos de Servicio
          </a>{' '}
          y{' '}
          <a href="#" className="text-blue-400 hover:text-blue-300">
            Política de Privacidad
          </a>
        </p>
      </div>
    </div>
  );
}
