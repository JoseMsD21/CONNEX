import React, { useEffect } from 'react';
import { ArrowLeft, MessageCircle } from 'lucide-react';

export default function PageLayout({ title, onBack, children }) {
  // Scroll to top when page opens
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, []);

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900">
      {/* Navigation */}
      <nav className="fixed w-full bg-slate-900/95 backdrop-blur border-b border-slate-700 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 sm:py-4 flex items-center justify-between">
          <div className="flex items-center gap-2 sm:gap-4 min-w-0">
            <button
              onClick={onBack}
              className="flex items-center gap-2 text-slate-400 hover:text-white transition group"
            >
              <ArrowLeft size={18} className="group-hover:-translate-x-1 transition-transform" />
              <span className="text-sm">Volver</span>
            </button>
            <div className="w-px h-5 bg-slate-700" />
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 bg-gradient-to-br from-indigo-500 to-indigo-600 rounded-lg flex items-center justify-center">
                <MessageCircle size={18} className="text-white" />
              </div>
              <span className="text-lg sm:text-xl font-bold bg-gradient-to-r from-indigo-400 to-indigo-600 bg-clip-text text-transparent">
                CONNEX
              </span>
            </div>
          </div>
          <span className="text-slate-400 text-sm hidden sm:block">{title}</span>
        </div>
      </nav>

      {/* Content */}
      <div className="pt-20 sm:pt-24 pb-12 sm:pb-16 md:pb-20 px-4 sm:px-6">
        <div className="max-w-4xl mx-auto">
          {children}
        </div>
      </div>

      {/* Footer mínimo */}
      <footer className="border-t border-slate-700 py-6 px-4 sm:px-6 text-center text-slate-400 text-sm">
        &copy; 2025 CONNEX. Todos los derechos reservados.
      </footer>
    </div>
  );
}
