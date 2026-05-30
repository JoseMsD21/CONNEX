import React, { useState, useEffect } from 'react';
import Sidebar from './components/Sidebar';
import Dashboard from './components/Dashboard';
import Landing from './components/Landing';
import Login from './components/Login';

export default function App() {
  const [currentView, setCurrentView] = useState('inbox');
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [showLanding, setShowLanding] = useState(true);

  const handleEnterLogin = () => {
    // Push an entry so the browser back button can return to Landing
    window.history.pushState({ view: 'login' }, '', '/login');
    setShowLanding(false);
  };

  const handleBackToLanding = () => {
    setShowLanding(true);
  };

  const handleLoginSuccess = () => {
    // Replace the /login history entry so back button doesn't return to Login after auth
    window.history.replaceState({ view: 'app' }, '', '/');
    setIsAuthenticated(true);
  };

  useEffect(() => {
    const onPopState = () => {
      // Only intercept navigation while the user is not yet authenticated
      if (!isAuthenticated) {
        setShowLanding(true);
      }
    };

    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [isAuthenticated]);

  if (showLanding) {
    return <Landing onEnter={handleEnterLogin} />;
  }

  if (!isAuthenticated) {
    return <Login setIsAuthenticated={handleLoginSuccess} onBack={handleBackToLanding} />;
  }

  return (
    <div className="flex h-screen bg-gray-900 text-white">
      <Sidebar setCurrentView={setCurrentView} currentView={currentView} />
      <main className="flex-grow overflow-hidden">
        <Dashboard currentView={currentView} />
      </main>
    </div>
  );
}
