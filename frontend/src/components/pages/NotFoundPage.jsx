import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Home } from 'lucide-react';
import ConnexLogo from '../ui/ConnexLogo';

// Standard HTTP status code shown as the page's visual centerpiece.
const HTTP_STATUS_NOT_FOUND = 404;

// Catch-all page for unknown public routes. Self-contained (no props required)
// since it is mounted directly on the router's "*" path — it navigates with
// its own useNavigate() instead of relying on a parent-supplied onBack handler.
export default function NotFoundPage() {
  const navigate = useNavigate();

  const handleGoHome = () => {
    navigate('/');
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 flex flex-col items-center justify-center px-6 text-center gap-6">
      <ConnexLogo variant="full" size={36} />
      <span className="text-7xl font-bold bg-gradient-to-r from-indigo-400 to-indigo-600 bg-clip-text text-transparent">
        {HTTP_STATUS_NOT_FOUND}
      </span>
      <div className="space-y-2">
        <h1 className="text-xl font-semibold text-white">Página no encontrada</h1>
        <p className="text-sm text-slate-400 max-w-sm leading-relaxed">
          La página que buscas no existe o fue movida. Verifica la dirección o vuelve al inicio.
        </p>
      </div>
      <button
        onClick={handleGoHome}
        className="inline-flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold rounded-lg transition"
      >
        <Home size={16} aria-hidden="true" />
        Volver al inicio
      </button>
    </div>
  );
}
