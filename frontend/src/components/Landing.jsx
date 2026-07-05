import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, MessageCircle, Users, BarChart3, Zap, Globe, Lock, Check, Menu, X } from 'lucide-react';
import { PLANS } from '../data/plans';

// AUDIT-MEDIO-03(a) — scrolls smoothly to the Features section ("Ver Demo"
// has no dedicated demo route yet, so it previews the product features
// instead). Defined at module scope since it doesn't depend on component state.
const scrollToFeaturesSection = () => {
  document.getElementById('features')?.scrollIntoView({ behavior: 'smooth' });
};

export default function Landing({ onEnter = () => {} }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const closeMobileMenu = () => setMobileMenuOpen(false);

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900">
      {/* Navigation */}
      <nav className="fixed w-full bg-slate-900/95 backdrop-blur border-b border-slate-700 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 sm:py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 sm:w-10 sm:h-10 bg-gradient-to-br from-indigo-500 to-indigo-600 rounded-lg flex items-center justify-center shrink-0">
              <MessageCircle size={22} className="text-white" />
            </div>
            <span className="text-lg sm:text-2xl font-bold bg-gradient-to-r from-indigo-400 to-indigo-600 bg-clip-text text-transparent">CONNEX</span>
          </div>
          <div className="flex items-center gap-3 sm:gap-6">
            <div className="hidden md:flex items-center gap-6">
              <Link to="/caracteristicas" className="text-slate-300 hover:text-white transition">Características</Link>
              <Link to="/precios" className="text-slate-300 hover:text-white transition">Precios</Link>
            </div>
            <button
              onClick={onEnter}
              className="px-3 py-1.5 text-xs sm:px-4 sm:py-2 sm:text-sm md:px-6 md:py-2 md:text-base bg-indigo-600 hover:bg-indigo-700 rounded-lg text-white font-semibold transition whitespace-nowrap"
            >
              Iniciar Sesión
            </button>
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="md:hidden p-2.5 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white transition"
              aria-label={mobileMenuOpen ? 'Cerrar menú' : 'Abrir menú'}
              aria-expanded={mobileMenuOpen}
              aria-controls="landing-mobile-menu"
            >
              {mobileMenuOpen ? <X size={22} /> : <Menu size={22} />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div id="landing-mobile-menu" className="md:hidden border-t border-slate-700 bg-slate-900/98 backdrop-blur px-4 py-3 flex flex-col gap-1">
            <Link to="/caracteristicas" onClick={closeMobileMenu} className="px-3 py-3 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white transition text-sm font-medium">
              Características
            </Link>
            <Link to="/precios" onClick={closeMobileMenu} className="px-3 py-3 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white transition text-sm font-medium">
              Precios
            </Link>
          </div>
        )}
      </nav>

      {/* Hero Section */}
      <section className="pt-24 sm:pt-28 md:pt-32 pb-12 sm:pb-16 md:pb-20 px-4 sm:px-6">
        <div className="max-w-4xl mx-auto text-center">
          <h1 className="text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-bold text-white mb-4 sm:mb-6 leading-tight">
            Plataforma Omnichannel para Atención al Cliente
          </h1>
          <p className="text-base sm:text-lg md:text-xl text-slate-400 mb-6 sm:mb-8">
            Conecta con tus clientes en WhatsApp, Telegram, Facebook y más. Gestiona todas tus conversaciones desde una única plataforma impulsada por IA.
          </p>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 sm:gap-4">
            <button
              onClick={onEnter}
              className="w-full sm:w-auto justify-center px-6 sm:px-8 py-3 bg-indigo-600 hover:bg-indigo-700 rounded-lg text-white font-semibold text-base sm:text-lg transition flex items-center gap-2"
            >
              Iniciar Sesion
              <ArrowRight size={20} />
            </button>
            <button
              onClick={scrollToFeaturesSection}
              className="w-full sm:w-auto px-6 sm:px-8 py-3 border border-slate-700 hover:border-slate-600 rounded-lg text-white font-semibold text-base sm:text-lg transition text-center"
            >
              Ver Demo
            </button>
          </div>

          {/* Hero Image Placeholder */}
          <div className="mt-10 sm:mt-12 md:mt-16 p-4 sm:p-6 md:p-8 bg-gradient-to-b from-slate-800 to-slate-900 rounded-2xl border border-slate-700">
            <div className="aspect-video bg-slate-900 rounded-lg flex items-center justify-center text-slate-600">
              <MessageCircle size={64} />
            </div>
          </div>
        </div>
      </section>

      {/* Stats */}
      <section className="py-10 sm:py-12 md:py-16 bg-slate-800/50 border-y border-slate-700">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 grid grid-cols-1 sm:grid-cols-3 gap-6 sm:gap-8 text-center">
          <div>
            <p className="text-3xl sm:text-4xl font-bold text-indigo-400">50+</p>
            <p className="text-slate-400 mt-2">Empresas Confían</p>
          </div>
          <div>
            <p className="text-3xl sm:text-4xl font-bold text-indigo-400">100K+</p>
            <p className="text-slate-400 mt-2">Conversaciones Mensuales</p>
          </div>
          <div>
            <p className="text-3xl sm:text-4xl font-bold text-indigo-400">99.9%</p>
            <p className="text-slate-400 mt-2">Disponibilidad</p>
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="py-12 sm:py-16 md:py-20 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto">
          <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold text-white mb-3 sm:mb-4 text-center">Características Principales</h2>
          <p className="text-slate-400 text-center mb-16">Todo lo que necesitas para gestionar tus clientes</p>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6 md:gap-8">
            {[
              { icon: Globe, title: 'Omnichannel', desc: 'WhatsApp, Telegram, Facebook, Email y más' },
              { icon: Users, title: 'Gestión de Contactos', desc: 'Base de datos completa de tus clientes' },
              { icon: BarChart3, title: 'Analytics Avanzado', desc: 'Reportes y métricas en tiempo real' },
              { icon: Zap, title: 'IA Integrada', desc: 'Respuestas automáticas inteligentes' },
              { icon: Lock, title: 'Seguridad Enterprise', desc: 'Encriptación end-to-end' },
              { icon: MessageCircle, title: 'Chat Bot IA', desc: 'Atención automática 24/7' }
            ].map((feature, idx) => {
              const Icon = feature.icon;
              return (
                <div key={idx} className="p-6 bg-slate-800 border border-slate-700 rounded-lg hover:border-indigo-500 transition">
                  <Icon size={32} className="text-indigo-400 mb-4" />
                  <h3 className="text-xl font-semibold text-white mb-2">{feature.title}</h3>
                  <p className="text-slate-400">{feature.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="py-12 sm:py-16 md:py-20 px-4 sm:px-6 bg-slate-800/50 border-y border-slate-700">
        <div className="max-w-6xl mx-auto">
          <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold text-white mb-3 sm:mb-4 text-center">Planes Simples y Transparentes</h2>
          <p className="text-slate-400 text-center mb-12">
            Sin costos ocultos. Diseñados para el mercado colombiano y latinoamericano.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
            {PLANS.map((plan) => {
              const Icon = plan.icon;
              const previewFeatures = plan.features.slice(0, 3);
              const extraCount = plan.features.length - 3;
              return (
                <div
                  key={plan.id}
                  className={`relative flex flex-col p-6 rounded-xl border transition ${
                    plan.highlighted
                      ? 'bg-indigo-600/10 border-indigo-500 ring-2 ring-indigo-500/20'
                      : 'bg-slate-800 border-slate-700 hover:border-slate-500'
                  }`}
                >
                  {plan.badge && (
                    <span className={`absolute -top-3 left-5 px-3 py-0.5 rounded-full text-xs font-bold ${
                      plan.highlighted ? 'bg-indigo-500 text-white' : 'bg-slate-600 text-slate-200'
                    }`}>
                      {plan.badge}
                    </span>
                  )}

                  <div className="flex items-center gap-2 mb-3">
                    <Icon size={18} className={plan.highlighted ? 'text-indigo-400' : 'text-slate-400'} />
                    <h3 className="text-lg font-bold text-white">{plan.name}</h3>
                  </div>

                  <div className="mb-4">
                    <span className="text-2xl font-bold text-white">
                      {plan.usd ? `$${plan.usd} USD` : 'A medida'}
                    </span>
                    {plan.usd && <span className="text-slate-500 text-xs ml-1">/{plan.period} · +IVA</span>}
                  </div>

                  <ul className="space-y-1.5 mb-4 flex-grow">
                    {previewFeatures.map((feature, i) => (
                      <li key={i} className="flex items-start gap-2 text-sm text-slate-300">
                        <Check size={13} className="text-green-400 mt-0.5 shrink-0" />
                        {feature}
                      </li>
                    ))}
                    {extraCount > 0 && (
                      <li className="text-xs text-slate-500 pl-5">+{extraCount} beneficios más</li>
                    )}
                  </ul>

                  <Link
                    to="/precios"
                    className={`block text-center w-full py-2.5 rounded-lg font-semibold text-sm transition mt-auto ${
                      plan.highlighted
                        ? 'bg-indigo-600 hover:bg-indigo-500 text-white'
                        : 'bg-slate-700 hover:bg-slate-600 text-white'
                    }`}
                  >
                    Ver más información
                  </Link>
                </div>
              );
            })}
          </div>

          <div className="mt-10 text-center">
            <p className="text-slate-500 text-sm mb-4">
              14 días gratis en todos los planes · Sin tarjeta de crédito · Cancela cuando quieras
            </p>
            <Link
              to="/precios"
              className="inline-flex items-center gap-2 text-indigo-400 hover:text-indigo-300 font-semibold transition"
            >
              Ver todos los planes y comparar
              <ArrowRight size={16} />
            </Link>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-12 sm:py-16 md:py-20 px-4 sm:px-6">
        <div className="max-w-4xl mx-auto text-center">
          <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold text-white mb-4 sm:mb-6">¿Listo para transformar tu atención al cliente?</h2>
          <p className="text-slate-400 text-lg mb-8">Únete a los equipos que ya confían en CONNEX</p>
          <button
            onClick={onEnter}
            className="w-full sm:w-auto px-6 sm:px-8 py-3.5 sm:py-4 bg-indigo-600 hover:bg-indigo-700 rounded-lg text-white font-semibold text-base sm:text-lg transition"
          >
            Iniciar Sesion
          </button>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-700 bg-slate-900 py-8 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto grid grid-cols-2 md:grid-cols-4 gap-6 sm:gap-8 mb-8">
          <div>
            <h4 className="text-white font-semibold mb-4">Producto</h4>
            <ul className="space-y-2 text-slate-400 text-sm">
              <li><Link to="/caracteristicas" className="hover:text-white transition">Características</Link></li>
              <li><Link to="/precios" className="hover:text-white transition">Precios</Link></li>
              <li><Link to="/seguridad" className="hover:text-white transition">Seguridad</Link></li>
            </ul>
          </div>
          <div>
            <h4 className="text-white font-semibold mb-4">Empresa</h4>
            <ul className="space-y-2 text-slate-400 text-sm">
              <li><Link to="/acerca" className="hover:text-white transition">Acerca de</Link></li>
              <li><Link to="/blog" className="hover:text-white transition">Blog</Link></li>
              <li><Link to="/contacto" className="hover:text-white transition">Contacto</Link></li>
            </ul>
          </div>
          <div>
            <h4 className="text-white font-semibold mb-4">Legal</h4>
            <ul className="space-y-2 text-slate-400 text-sm">
              <li><Link to="/terminos" className="hover:text-white transition">Términos</Link></li>
              <li><Link to="/privacidad" className="hover:text-white transition">Privacidad</Link></li>
            </ul>
          </div>
          <div>
            <h4 className="text-white font-semibold mb-4">Conecta</h4>
            <ul className="space-y-2 text-slate-400 text-sm">
              {/* AUDIT-MEDIO-03(b) — Real company social URLs are not defined yet
                  (see docs/PENDING.md § Cambios Temporales, mismo tipo de placeholder
                  temporal que companyInfo.js). Los enlaces se muestran deshabilitados
                  en vez de apuntar a un href ficticio hasta que existan cuentas reales. */}
              <li>
                <a
                  href="#"
                  aria-disabled="true"
                  onClick={(e) => e.preventDefault()}
                  className="opacity-50 cursor-not-allowed pointer-events-none"
                >
                  Twitter
                </a>
              </li>
              <li>
                <a
                  href="#"
                  aria-disabled="true"
                  onClick={(e) => e.preventDefault()}
                  className="opacity-50 cursor-not-allowed pointer-events-none"
                >
                  LinkedIn
                </a>
              </li>
              <li>
                <a
                  href="#"
                  aria-disabled="true"
                  onClick={(e) => e.preventDefault()}
                  className="opacity-50 cursor-not-allowed pointer-events-none"
                >
                  GitHub
                </a>
              </li>
            </ul>
          </div>
        </div>
        <div className="text-center text-slate-400 text-sm border-t border-slate-700 pt-8">
          <p>&copy; {new Date().getFullYear()} CONNEX. Todos los derechos reservados. Conecta, Atiende, Crece.</p>
        </div>
      </footer>
    </div>
  );
}
