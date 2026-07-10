import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle, XCircle, Loader2, Users } from 'lucide-react';
import tenantMembersService from '../../services/tenantMembersService';

function PageShell({ children }) {
  return (
    <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4">
      <div className="bg-slate-800 border border-slate-700 rounded-xl p-8 w-full max-w-md text-center">
        {children}
      </div>
    </div>
  );
}

function LoadingView() {
  return (
    <PageShell>
      <Loader2 className="w-12 h-12 text-indigo-500 animate-spin mx-auto mb-4" />
      <h2 className="text-white text-xl font-semibold">Procesando invitación...</h2>
      <p className="text-slate-400 mt-2">Un momento, estamos verificando tu invitación.</p>
    </PageShell>
  );
}

function SuccessView({ membership, onDashboard }) {
  const role = membership?.role ?? 'miembro';
  return (
    <PageShell>
      <CheckCircle className="w-12 h-12 text-green-500 mx-auto mb-4" />
      <h2 className="text-white text-xl font-semibold mb-2">¡Invitación aceptada!</h2>
      <p className="text-slate-400 mb-6">
        Ahora eres parte del equipo como <span className="text-white font-medium">{role}</span>.
      </p>
      <button
        onClick={onDashboard}
        className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-medium py-2.5 rounded-lg transition-colors"
      >
        Ir al Dashboard
      </button>
    </PageShell>
  );
}

function ErrorView({ message, onDashboard, onRetry }) {
  return (
    <PageShell>
      <XCircle className="w-12 h-12 text-red-500 mx-auto mb-4" />
      <h2 className="text-white text-xl font-semibold mb-2">No se pudo aceptar</h2>
      <p className="text-slate-400 mb-6">{message}</p>
      <div className="flex flex-col gap-2">
        {onRetry && (
          <button
            onClick={onRetry}
            className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-medium py-2.5 rounded-lg transition-colors"
          >
            Intentar de nuevo
          </button>
        )}
        <button
          onClick={onDashboard}
          className="w-full bg-slate-700 hover:bg-slate-600 text-white font-medium py-2.5 rounded-lg transition-colors"
        >
          Volver al inicio
        </button>
      </div>
    </PageShell>
  );
}

function NotAuthView({ onLogin }) {
  return (
    <PageShell>
      <Users className="w-12 h-12 text-indigo-500 mx-auto mb-4" />
      <h2 className="text-white text-xl font-semibold mb-2">Invitación de equipo</h2>
      <p className="text-slate-400 mb-6">
        Para aceptar esta invitación, primero debes iniciar sesión en CONNEX.
        El enlace seguirá siendo válido.
      </p>
      <button
        onClick={onLogin}
        className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-medium py-2.5 rounded-lg transition-colors"
      >
        Iniciar sesión para aceptar
      </button>
    </PageShell>
  );
}

// Encapsulates async acceptance logic to keep the main component under 30 lines.
function useInvitationAcceptance(token, isAuthenticated) {
  const [status, setStatus] = useState('idle');
  const [errorMessage, setErrorMessage] = useState('');
  const [membership, setMembership] = useState(null);

  useEffect(() => {
    if (!isAuthenticated || !token || status !== 'idle') return;
    let cancelled = false;
    const accept = async () => {
      setStatus('loading');
      try {
        const data = await tenantMembersService.acceptInvitation(token);
        if (!cancelled) { setMembership(data.membership ?? data); setStatus('success'); }
      } catch (err) {
        if (!cancelled) {
          setErrorMessage(err?.response?.data?.message || 'Invitación inválida, expirada o ya aceptada.');
          setStatus('error');
        }
      }
    };
    accept();
    return () => { cancelled = true; };
  }, [isAuthenticated, token, status]);

  return { status, errorMessage, membership, retry: () => setStatus('idle') };
}

export default function AcceptInvitation({ isAuthenticated }) {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = searchParams.get('token');
  const { status, errorMessage, membership, retry } = useInvitationAcceptance(token, isAuthenticated);

  const handleGoToLogin = () => {
    // Preserve the full URL so the user returns here automatically after login.
    sessionStorage.setItem('connex_return_to', window.location.pathname + window.location.search);
    navigate('/login');
  };

  if (!token) return <ErrorView message="Enlace de invitación inválido. Solicita una nueva invitación." onDashboard={() => navigate('/')} />;
  if (!isAuthenticated) return <NotAuthView onLogin={handleGoToLogin} />;
  if (status === 'loading' || status === 'idle') return <LoadingView />;
  if (status === 'success') return <SuccessView membership={membership} onDashboard={() => navigate('/')} />;
  return <ErrorView message={errorMessage} onDashboard={() => navigate('/')} onRetry={retry} />;
}
