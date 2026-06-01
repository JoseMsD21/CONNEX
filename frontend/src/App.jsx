import React, { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, useNavigate, useLocation } from 'react-router-dom';
import { SettingsProvider } from './context/SettingsContext';
import { ToastProvider } from './hooks/useToast';
import ToastContainer from './components/ui/ToastContainer';
import OnboardingWizard from './components/OnboardingWizard';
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

const ONBOARDING_KEY = 'connex_onboarding_completed';

// Returns true only if the stored JWT exists and has not expired.
// Decodes the payload without verifying the signature (signature is verified
// by the backend on every request). This prevents the UX glitch where the
// user appears logged in but every API call returns 401.
function readStoredToken() {
  try {
    const token = localStorage.getItem('connex_token');
    if (!token) return false;

    const payloadBase64 = token.split('.')[1];
    if (!payloadBase64) return false;

    const payload = JSON.parse(atob(payloadBase64));
    const nowInSeconds = Math.floor(Date.now() / 1000);
    const hasExpiry = typeof payload.exp === 'number';

    if (hasExpiry && payload.exp < nowInSeconds) {
      // Token is expired — clean up storage proactively
      localStorage.removeItem('connex_token');
      return false;
    }

    return true;
  } catch (_e) {
    // Malformed token — treat as unauthenticated
    localStorage.removeItem('connex_token');
    return false;
  }
}

// Inner component needs access to navigate, so it lives inside BrowserRouter
function AppRoutes() {
  const [currentView, setCurrentView] = useState('inbox');
  // Initialize from localStorage only if the stored token has not expired
  const [isAuthenticated, setIsAuthenticated] = useState(() => readStoredToken());
  // Show onboarding wizard when authenticated user has not completed it yet
  const [showOnboarding, setShowOnboarding] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  // Check onboarding state whenever authentication changes
  useEffect(() => {
    if (isAuthenticated) {
      const hasCompleted = localStorage.getItem(ONBOARDING_KEY) === 'true';
      setShowOnboarding(!hasCompleted);
    } else {
      setShowOnboarding(false);
    }
  }, [isAuthenticated]);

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

  const handleOnboardingComplete = () => {
    setShowOnboarding(false);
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
      <>
        <div className="flex h-screen bg-gray-900 text-white">
          <Sidebar setCurrentView={setCurrentView} currentView={currentView} onLogout={handleLogout} />
          <main className="flex-grow overflow-hidden">
            <Dashboard currentView={currentView} setCurrentView={setCurrentView} onLogout={handleLogout} />
          </main>
        </div>
        {showOnboarding && (
          <OnboardingWizard onComplete={handleOnboardingComplete} />
        )}
      </>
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
