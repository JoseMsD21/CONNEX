import React, { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, useNavigate, useLocation } from 'react-router-dom';
import { SettingsProvider } from './context/SettingsContext';
import { ToastProvider } from './hooks/useToast';
import ToastContainer from './components/ui/ToastContainer';
import OnboardingWizard from './components/views/OnboardingWizard';
import Sidebar from './components/views/Sidebar';
import Dashboard from './components/views/Dashboard';
import Landing from './components/views/Landing';
import Login from './components/views/Login';
import CaracteristicasPage from './components/pages/CaracteristicasPage';
import PreciosPage from './components/pages/PreciosPage';
import SeguridadPage from './components/pages/SeguridadPage';
import AcercaDePage from './components/pages/AcercaDePage';
import BlogPage from './components/pages/BlogPage';
import ContactoPage from './components/pages/ContactoPage';
import TerminosPage from './components/pages/TerminosPage';
import PrivacidadPage from './components/pages/PrivacidadPage';
import AcceptInvitation from './components/views/AcceptInvitation';
import authService from './services/authService';
import onboardingService from './services/onboardingService';

const ONBOARDING_KEY = 'connex_onboarding_completed';

// Returns true if user metadata is stored locally.
// The HttpOnly cookie (actual auth credential) is validated by the backend on
// every request — this check only drives the initial UI state to avoid a
// blank dashboard flash on page load.
function readStoredUser() {
  return !!authService.getUser();
}

// Separate component so sidebar open state is co-located with the layout that uses it.
// On md+ screens the sidebar is always visible. On smaller screens it starts hidden
// and slides in when the hamburger button is tapped.
function AuthenticatedLayout({ currentView, setCurrentView, onLogout, showOnboarding, onOnboardingComplete, onboardingStatus }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const handleSidebarClose = () => setSidebarOpen(false);
  const handleMenuToggle = () => setSidebarOpen((prev) => !prev);

  // Close sidebar automatically when the active view changes (mobile UX)
  const handleSetCurrentView = (view) => {
    setCurrentView(view);
    setSidebarOpen(false);
  };

  return (
    <>
      <div className="flex h-screen bg-slate-900 text-white overflow-hidden">
        <Sidebar
          setCurrentView={handleSetCurrentView}
          currentView={currentView}
          onLogout={onLogout}
          isOpen={sidebarOpen}
          onClose={handleSidebarClose}
        />
        <main className="flex-1 min-w-0 overflow-hidden">
          <Dashboard
            currentView={currentView}
            setCurrentView={handleSetCurrentView}
            onLogout={onLogout}
            onMenuToggle={handleMenuToggle}
          />
        </main>
      </div>
      {showOnboarding && (
        <OnboardingWizard
          onComplete={onOnboardingComplete}
          onNavigateTo={(view) => handleSetCurrentView(view)}
          initialStatus={onboardingStatus}
        />
      )}
    </>
  );
}

// Inner component needs access to navigate, so it lives inside BrowserRouter
function AppRoutes() {
  const [currentView, setCurrentView] = useState('inbox');
  // Start unverified; useEffect below confirms the cookie is still valid.
  // Using null as "pending" avoids showing Dashboard before the check resolves.
  const [isAuthenticated, setIsAuthenticated] = useState(null);
  const [showOnboarding, setShowOnboarding] = useState(false);
  // Cached backend status passed to the wizard so it can pre-skip completed steps.
  const [onboardingStatus, setOnboardingStatus] = useState(null);
  const navigate = useNavigate();
  const location = useLocation();

  // On mount: if localStorage has a user, try to refresh the access token silently.
  // This confirms the session cookie is still valid without exposing a blank flash.
  // If refresh fails (no cookie, expired session) the user sees Login immediately.
  useEffect(() => {
    if (!readStoredUser()) {
      setIsAuthenticated(false);
      return;
    }
    authService.refresh()
      .then(() => setIsAuthenticated(true))
      .catch(() => {
        authService.clearLocalUser();
        setIsAuthenticated(false);
      });
  }, []);

  // Check onboarding state whenever authentication changes.
  // Two sources must BOTH say "not done" before showing the wizard:
  //   1. localStorage flag (set when user completes or skips the wizard)
  //   2. Backend status (avoids showing the wizard to tenants that already set up)
  useEffect(() => {
    if (!isAuthenticated) {
      setShowOnboarding(false);
      return;
    }

    const locallyCompleted = localStorage.getItem(ONBOARDING_KEY) === 'true';
    if (locallyCompleted) {
      setShowOnboarding(false);
      return;
    }

    let cancelled = false;
    const loadStatus = async () => {
      try {
        const status = await onboardingService.getOnboardingStatus();
        if (cancelled) return;
        setOnboardingStatus(status);
        // Show wizard only when the backend confirms setup is incomplete.
        setShowOnboarding(!status.isComplete);
      } catch (_err) {
        if (cancelled) return;
        // On error, fall back to local-only check (localStorage already passed).
        setShowOnboarding(true);
      }
    };
    loadStatus();
    return () => { cancelled = true; };
  }, [isAuthenticated]);

  const handleEnterLogin = () => {
    navigate('/login');
  };

  const handleBackToLanding = () => {
    navigate('/');
  };

  const handleLoginSuccess = () => {
    setIsAuthenticated(true);
    // Honor a return URL stored by AcceptInvitation when the user was redirected to login.
    const returnTo = sessionStorage.getItem('connex_return_to');
    if (returnTo) {
      sessionStorage.removeItem('connex_return_to');
      navigate(returnTo);
    } else {
      navigate('/');
    }
  };

  const handleLogout = async () => {
    await authService.logout();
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
      '/accept-invitation': 'Aceptar Invitación — CONNEX',
    };
    document.title = titleMap[location.pathname] || 'CONNEX';
  }, [location.pathname]);

  // Pending session check — avoid flash of wrong content
  if (isAuthenticated === null) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  // Invitation acceptance is a standalone page available in both auth states.
  // Must be intercepted before AuthenticatedLayout to avoid the dashboard wrapping it.
  if (location.pathname === '/accept-invitation') {
    return <AcceptInvitation isAuthenticated={isAuthenticated} />;
  }

  // Authenticated dashboard has its own layout, outside the routes below
  if (isAuthenticated) {
    return (
      <AuthenticatedLayout
        currentView={currentView}
        setCurrentView={setCurrentView}
        onLogout={handleLogout}
        showOnboarding={showOnboarding}
        onOnboardingComplete={handleOnboardingComplete}
        onboardingStatus={onboardingStatus}
      />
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
