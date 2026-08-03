import React from 'react';
import { AlertTriangle } from 'lucide-react';

// React only exposes componentDidCatch/getDerivedStateFromError on class
// components — there is no hook equivalent yet, so this is the single
// sanctioned exception to the project's "functional components only" rule.
class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, errorInfo) {
    // Log full details for developers only — the rendered UI below never
    // exposes error.message or the stack trace to end users (info leak).
    console.error('ErrorBoundary caught a render error:', error, errorInfo);
  }

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen bg-slate-900 flex flex-col items-center justify-center px-6 text-center gap-4">
        <AlertTriangle size={48} className="text-red-500" strokeWidth={1.5} aria-hidden="true" />
        <h1 className="text-xl font-semibold text-white">Algo salió mal</h1>
        <p className="text-sm text-slate-400 max-w-sm leading-relaxed">
          Ocurrió un error inesperado en la aplicación. Recarga la página para continuar;
          si el problema persiste, contacta a soporte.
        </p>
        <button
          onClick={this.handleReload}
          className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold rounded-lg transition"
        >
          Recargar página
        </button>
      </div>
    );
  }
}

export default ErrorBoundary;
