import React, { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, useNavigate, useLocation } from 'react-router-dom';
import { SettingsProvider } from './context/SettingsContext';
import { ToastProvider } from './hooks/useToast';
import ToastContainer from './components/ui/ToastContainer';
import ErrorBoundary from './components/ui/ErrorBoundary';
import NetworkErrorBanner from './components/ui/NetworkErrorBanner';
import SkipToContent from './components/ui/SkipToContent';
import ShortcutsHelpModal from './components/ui/ShortcutsHelpModal';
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
import NotFoundPage from './components/pages/NotFoundPage';
import AcceptInvitation from './components/views/AcceptInvitation';
import authService from './services/authService';
import onboardingService from './services/onboardingService';
import { useToast } from './hooks/useToast';
import useKeyboardShortcut from './hooks/useKeyboardShortcut';
import useKeySequence from './hooks/useKeySequence';
import { isFocusInsideDialog } from './utils/domFocus';

const ONBOARDING_KEY = 'connex_onboarding_completed';

// Returns true if user metadata is stored locally.
// The HttpOnly cookie (actual auth credential) is validated by the backend on
// every request — this check only drives the initial UI state to avoid a
// blank dashboard flash on page load.
function readStoredUser() {
  return !!authService.getUser();
}

// UX-APP-07: global "G then X" navigation shortcuts + the "?" shortcuts-help
// trigger. Lives alongside AuthenticatedLayout (not inside Dashboard, which
// already owns Ctrl+K/Command Palette) because Sidebar and Dashboard are
// siblings here — Sidebar needs `openShortcutsHelp` for its footer button,
// and navigation needs `setCurrentView`, which only this shared ancestor has.
function useGlobalShortcuts(setCurrentView, openShortcutsHelp) {
  // Skips navigation while a modal (e.g. ShortcutsHelpModal itself) has
  // trapped focus — these keys belong to that dialog, not to the page
  // underneath it.
  const navigateUnlessDialogOpen = (view) => {
    if (isFocusInsideDialog()) return;
    setCurrentView(view);
  };

  useKeySequence('g', {
    i: () => navigateUnlessDialogOpen('inbox'),
    c: () => navigateUnlessDialogOpen('contacts'),
    r: () => navigateUnlessDialogOpen('reports'),
    s: () => navigateUnlessDialogOpen('settings'),
    p: () => navigateUnlessDialogOpen('pipeline'),
  });

  useKeyboardShortcut({ key: '?' }, () => {
    if (isFocusInsideDialog()) return;
    openShortcutsHelp();
  });
}

// Separate component so sidebar open state is co-located with the layout that uses it.
// On md+ screens the sidebar is always visible. On smaller screens it starts hidden
// and slides in when the hamburger button is tapped.
function AuthenticatedLayout({ currentView, setCurrentView, onLogout, showOnboarding, onOnboardingComplete, onboardingStatus }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isShortcutsHelpOpen, setIsShortcutsHelpOpen] = useState(false);

  const handleSidebarClose = () => setSidebarOpen(false);
  const handleMenuToggle = () => setSidebarOpen((prev) => !prev);
  const openShortcutsHelp = () => setIsShortcutsHelpOpen(true);
  const closeShortcutsHelp = () => setIsShortcutsHelpOpen(false);

  // Close sidebar automatically when the active view changes (mobile UX)
  const handleSetCurrentView = (view) => {
    setCurrentView(view);
    setSidebarOpen(false);
  };

  useGlobalShortcuts(handleSetCurrentView, openShortcutsHelp);

  return (
    <>
      <SkipToContent />
      <div className="flex h-screen bg-slate-900 text-white overflow-hidden">
        <Sidebar
          setCurrentView={handleSetCurrentView}
          currentView={currentView}
          onLogout={onLogout}
          isOpen={sidebarOpen}
          onClose={handleSidebarClose}
          onOpenShortcutsHelp={openShortcutsHelp}
        />
        {/* tabIndex={-1}: a <main> isn't natively focusable, so without it the
            browser would scroll here on skip-link activation but leave keyboard
            focus behind on the link — screen reader users would hear no change. */}
        <main id="main-content" tabIndex={-1} className="flex-1 min-w-0 overflow-hidden outline-none">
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
      <ShortcutsHelpModal isOpen={isShortcutsHelpOpen} onClose={closeShortcutsHelp} />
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
  const { toast } = useToast();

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

  // Fallback page title sync for routes that don't manage their own <title>
  // yet. UX-APP-04: Landing, CaracteristicasPage, PreciosPage, SeguridadPage,
  // AcercaDePage and BlogPage now render <Helmet><title> via useSEO() (see
  // hooks/useSEO.jsx) — they were removed from this map on purpose. Keeping
  // both mechanisms for the same route would race two independent writers of
  // document.title. Routes below still lack a useSEO() call, so this
  // useEffect remains their only title source.
  useEffect(() => {
    const titleMap = {
      '/login': 'Iniciar Sesión — CONNEX',
      '/contacto': 'Contacto — CONNEX',
      '/terminos': 'Términos y Condiciones — CONNEX',
      '/privacidad': 'Política de Privacidad — CONNEX',
      '/accept-invitation': 'Aceptar Invitación — CONNEX',
    };
    if (titleMap[location.pathname]) {
      document.title = titleMap[location.pathname];
    }
  }, [location.pathname]);

  // Unknown-route guard for authenticated users. The dashboard is entirely
  // state-driven (AuthenticatedLayout/Sidebar swap "views" via
  // setCurrentView, not nested <Route>s — see AuthenticatedLayout above), so
  // '/' is the only real authenticated URL. Without this guard, a stale
  // bookmark or typo just renders the dashboard as if the URL were valid,
  // with no indication the route doesn't exist (this is a deliberate,
  // minimal fix — a full authenticated route tree is a larger architectural
  // change left for a separate ticket).
  useEffect(() => {
    if (!isAuthenticated) return;
    if (location.pathname === '/' || location.pathname === '/accept-invitation') return;
    toast.info('La página que buscas no existe. Te llevamos al inicio.');
    navigate('/', { replace: true });
    // `toast` is intentionally omitted from deps: ToastProvider recreates
    // that object on every render, and depending on it would re-fire this
    // effect (and re-show the toast) every time a toast is added/removed.
  }, [isAuthenticated, location.pathname, navigate]);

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
      {/* Fallback: any unknown public route gets a dedicated 404 page instead of silently redirecting to landing */}
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <SettingsProvider>
          <BrowserRouter>
            {/* Mounted once at the root so connectivity issues are visible from any view */}
            <NetworkErrorBanner />
            <AppRoutes />
          </BrowserRouter>
        </SettingsProvider>
        <ToastContainer />
      </ToastProvider>
    </ErrorBoundary>
  );
}
