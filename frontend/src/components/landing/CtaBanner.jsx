import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';

// Radial-dot mesh background — a one-off pattern not reused elsewhere, so
// it's kept as an inline style instead of a global CSS utility.
const DOT_MESH_BACKGROUND = {
  backgroundImage: 'radial-gradient(circle, rgba(255,255,255,0.15) 1px, transparent 1px)',
  backgroundSize: '24px 24px',
};

// Final wide CTA banner. onEnter must keep the same handler as the hero's
// "Comenzar gratis" button — see HeroCtas.jsx for the PUBLIC_REGISTRATION
// note, the rule is identical here.
export default function CtaBanner({ onEnter }) {
  return (
    <section className="relative overflow-hidden bg-gradient-to-br from-indigo-600 to-indigo-800 py-16 md:py-20 px-4 sm:px-6">
      <div className="absolute inset-0" style={DOT_MESH_BACKGROUND} aria-hidden="true" />
      <div className="relative max-w-3xl mx-auto text-center">
        <h2 className="text-3xl md:text-4xl font-bold text-white">¿Listo para transformar tu atención al cliente?</h2>
        <p className="mt-4 text-indigo-100">Únete a más de 50 empresas que ya confían en CONNEX</p>
        <div className="mt-8 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3">
          <button
            onClick={onEnter}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-white text-indigo-700 font-semibold hover:bg-indigo-50 transition-colors"
          >
            Comenzar gratis
            <ArrowRight size={18} />
          </button>
          <Link
            to="/contacto"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg border border-white/40 text-white font-semibold hover:bg-white/10 transition-colors"
          >
            Hablar con ventas
          </Link>
        </div>
      </div>
    </section>
  );
}
