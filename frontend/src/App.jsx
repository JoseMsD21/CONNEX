import React, { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, useNavigate, useLocation } from 'react-router-dom';
import { SettingsProvider } from './context/SettingsContext';
import { ToastProvider } from './hooks/useToast';
import ToastContainer from './components/ui/ToastContainer';
import Sidebar from './components/Sidebar';
import Dashboard from './components/Dashboard';
import Landing from './components/Landing';
import Login from './components/Login';
import CaracteristicasPage from './components/pages/CaracteristicasPage';
import PreciosPage from './components/pages/PreciosPage';
import SeguridadPage from './components/pages/SeguridadPage';
import AcercaDePage from './components/pages/AcercaDePage';
import BlogPage from './components/pages/BlogPage';
import ContactoPage from './components/pages/ContactoPage';
import TerminosPage from './components/pages/TerminosPage';
import PrivacidadPage from './components/pages/PrivacidadPage';

// Inner component needs access to navigate, so it lives inside BrowserRouter
function AppRoutes() {
  const [currentView, setCurrentView] = useState('inbox');
  // Initialize from localStorage so a page reload preserves the session
  const [isAuthenticated, setIsAuthenticated] = useState(() => !!localStorage.getItem('connex_token'));
  const navigate = useNavigate();
  const location = useLocation();

  const handleEnterLogin = () => {
    navigate('/login');
  };

  const handleBackToLanding = () => {
    navigate('/');
  };

  const handleLoginSuccess = () => {
    setIsAuthenticated(true);
    navigate('/');
  };

  const handleLogout = () => {
    localStorage.removeItem('connex_token');
    setIsAuthenticated(false);
    setCurrentView('inbox');
    navigate('/');
  };

  // Keep page title in sync with route
  useEffect(() => {
    const titleMap = {
      '/': 'CONNEX — Plataforma Omnichannel',
      '/login': 'Iniciar Sesión — CONNEX',
      '/caracteristicas': 'Características — CONNEX',
      '/precios': 'Precios — CONNEX',
      '/seguridad': 'Seguridad — CONNEX',
      '/acerca': 'Acerca de — CONNEX',
      '/blog': 'Blog — CONNEX',
      '/contacto': 'Contacto — CONNEX',
      '/terminos': 'Términos y Condiciones — CONNEX',
      '/privacidad': 'Política de Privacidad — CONNEX',
    };
    document.title = titleMap[location.pathname] || 'CONNEX';
  }, [location.pathname]);

  // Authenticated dashboard has its own layout, outside the routes below
  if (isAuthenticated) {
    return (
      <div className="flex h-screen bg-gray-900 text-white">
        <Sidebar setCurrentView={setCurrentView} currentView={currentView} onLogout={handleLogout} />
        <main className="flex-grow overflow-hidden">
          <Dashboard currentView={currentView} setCurrentView={setCurrentView} onLogout={handleLogout} />
        </main>
      </div>
    );
  }

  return (
    <Routes>
      <Route path="/" element={<Landing onEnter={handleEnterLogin} />} />
      <Route
        path="/login"
        element={
          <Login
            setIsAuthenticated={handleLoginSuccess}
            onBack={handleBackToLanding}
          />
        }
      />
      <Route path="/caracteristicas" element={<CaracteristicasPage onBack={handleBackToLanding} />} />
      <Route path="/precios" element={<PreciosPage onBack={handleBackToLanding} />} />
      <Route path="/seguridad" element={<SeguridadPage onBack={handleBackToLanding} />} />
      <Route path="/acerca" element={<AcercaDePage onBack={handleBackToLanding} />} />
      <Route path="/blog" element={<BlogPage onBack={handleBackToLanding} />} />
      <Route path="/contacto" element={<ContactoPage onBack={handleBackToLanding} />} />
      <Route path="/terminos" element={<TerminosPage onBack={handleBackToLanding} />} />
      <Route path="/privacidad" element={<PrivacidadPage onBack={handleBackToLanding} />} />
      {/* Fallback: redirect unknown routes to landing */}
      <Route path="*" element={<Landing onEnter={handleEnterLogin} />} />
    </Routes>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <SettingsProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </SettingsProvider>
      <ToastContainer />
    </ToastProvider>
  );
}
