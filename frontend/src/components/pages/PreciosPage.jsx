import React, { useState } from 'react';
import { Check, HelpCircle } from 'lucide-react';
import PageLayout from './PageLayout';
import { PLANS, USD_TO_COP } from '../../data/plans';

const formatCOP = (usd) =>
  '$' + new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 }).format(usd * USD_TO_COP);

const FAQ = [
  {
    q: '¿Los precios incluyen IVA?',
    a: 'Los precios en USD no incluyen IVA. Para facturación en Colombia (COP), se aplica el IVA del 19% según la normativa colombiana.',
  },
  {
    q: '¿Puedo pagar en pesos colombianos?',
    a: 'Sí. En los planes Básico y Profesional puedes pagar en COP mediante PSE, tarjeta de crédito nacional o transferencia bancaria. El valor en COP se actualiza mensualmente según la TRM.',
  },
  {
    q: '¿Qué pasa si supero el límite de conversaciones?',
    a: 'Se te notificará al llegar al 80% de tu límite. Si lo superas, las conversaciones adicionales tienen un costo de $0.005 USD cada una, o puedes actualizar tu plan en cualquier momento.',
  },
  {
    q: '¿Puedo cancelar en cualquier momento?',
    a: 'Sí, sin penalidades. Si cancelas antes del próximo ciclo de facturación, conservas acceso hasta el fin del período pagado.',
  },
  {
    q: '¿Hay descuento por pago anual?',
    a: 'Sí. Al pagar de forma anual obtienes 2 meses gratis (equivalente a un 16% de descuento).',
  },
];

export default function PreciosPage({ onBack }) {
  const [showCOP, setShowCOP] = useState(true);
  const [openFaq, setOpenFaq] = useState(null);

  return (
    <PageLayout title="Precios" onBack={onBack}>
      {/* Header */}
      <div className="text-center mb-12">
        <h1 className="text-4xl font-bold text-white mb-4">Planes simples y transparentes</h1>
        <p className="text-gray-400 text-lg max-w-2xl mx-auto">
          Sin costos ocultos. Precios diseñados para el mercado colombiano y latinoamericano.
          Hasta 30% más económico que las herramientas internacionales equivalentes.
        </p>

        {/* Currency toggle */}
        <div className="flex items-center justify-center gap-3 mt-6">
          <span className={`text-sm font-medium ${!showCOP ? 'text-white' : 'text-gray-500'}`}>USD</span>
          <button
            onClick={() => setShowCOP(!showCOP)}
            className={`relative w-12 h-6 rounded-full transition-colors overflow-hidden ${showCOP ? 'bg-blue-600' : 'bg-gray-600'}`}
          >
            <span className={`absolute top-1 left-1 w-4 h-4 bg-white rounded-full transition-transform ${showCOP ? 'translate-x-6' : 'translate-x-0'}`} />
          </button>
          <span className={`text-sm font-medium ${showCOP ? 'text-white' : 'text-gray-500'}`}>COP</span>
          {showCOP && <span className="text-xs text-gray-500">(aprox. TRM ~$4,100)</span>}
        </div>
      </div>

      {/* Comparison banner */}
      <div className="mb-8 p-4 bg-blue-900/20 border border-blue-700/40 rounded-xl text-center">
        <p className="text-blue-300 text-sm">
          💡 Zendesk cobra desde $25 USD/agente/mes · Intercom desde $74 USD/mes · Freshdesk desde $18 USD/agente/mes.
          <span className="font-semibold text-blue-200"> CONNEX: hasta 3 agentes desde $19 USD/mes total.</span>
        </p>
      </div>

      {/* Plans grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-16">
        {PLANS.map((plan) => {
          const Icon = plan.icon;
          return (
            <div
              key={plan.id}
              className={`relative flex flex-col p-7 rounded-2xl border transition-all ${
                plan.highlighted
                  ? 'bg-blue-600/10 border-blue-500 ring-2 ring-blue-500/20'
                  : 'bg-gray-800 border-gray-700 hover:border-gray-500'
              }`}
            >
              {plan.badge && (
                <span className={`absolute -top-3 left-6 px-3 py-1 rounded-full text-xs font-bold ${
                  plan.highlighted ? 'bg-blue-500 text-white' : 'bg-gray-600 text-gray-200'
                }`}>
                  {plan.badge}
                </span>
              )}

              <div className="flex items-center gap-3 mb-3">
                <Icon size={22} className={plan.highlighted ? 'text-blue-400' : 'text-gray-400'} />
                <h3 className="text-xl font-bold text-white">{plan.name}</h3>
              </div>

              <p className="text-gray-400 text-sm mb-5">{plan.description}</p>

              {plan.usd ? (
                <div className="mb-6">
                  <span className="text-4xl font-bold text-white">
                    {showCOP ? formatCOP(plan.usd) : `$${plan.usd} USD`}
                  </span>
                  <span className="text-gray-400 text-sm ml-2">/{plan.period}</span>
                  {showCOP && (
                    <p className="text-gray-500 text-xs mt-1">≈ ${plan.usd} USD/mes · +IVA 19%</p>
                  )}
                </div>
              ) : (
                <div className="mb-6">
                  <span className="text-3xl font-bold text-white">Cotización a medida</span>
                </div>
              )}

              <ul className="space-y-2 mb-6 flex-grow">
                {plan.features.map((f, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm text-gray-300">
                    <Check size={15} className="text-green-400 mt-0.5 shrink-0" />
                    {f}
                  </li>
                ))}
                {plan.notIncluded.map((f, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm text-gray-600 line-through">
                    <span className="w-3.5 shrink-0" />
                    {f}
                  </li>
                ))}
              </ul>

              <button className={`w-full py-3 rounded-xl font-semibold text-sm transition mt-auto ${
                plan.highlighted
                  ? 'bg-blue-600 hover:bg-blue-500 text-white'
                  : 'bg-gray-700 hover:bg-gray-600 text-white'
              }`}>
                {plan.cta}
              </button>
            </div>
          );
        })}
      </div>

      {/* Free trial banner */}
      <div className="mb-16 p-6 bg-gray-800 border border-gray-700 rounded-2xl text-center">
        <h3 className="text-xl font-bold text-white mb-2">Todos los planes incluyen 14 días gratis</h3>
        <p className="text-gray-400 text-sm">Sin tarjeta de crédito. Sin compromisos. Cancela cuando quieras.</p>
      </div>

      {/* FAQ */}
      <div>
        <h2 className="text-2xl font-bold text-white mb-6 flex items-center gap-2">
          <HelpCircle size={22} className="text-blue-400" />
          Preguntas frecuentes sobre precios
        </h2>
        <div className="space-y-3">
          {FAQ.map((item, i) => (
            <div key={i} className="bg-gray-800 border border-gray-700 rounded-xl overflow-hidden">
              <button
                onClick={() => setOpenFaq(openFaq === i ? null : i)}
                className="w-full px-5 py-4 text-left flex items-center justify-between text-white hover:text-blue-300 transition"
              >
                <span className="font-medium text-sm">{item.q}</span>
                <span className="text-gray-500 text-lg">{openFaq === i ? '−' : '+'}</span>
              </button>
              {openFaq === i && (
                <div className="px-5 pb-4 text-gray-400 text-sm border-t border-gray-700 pt-3">
                  {item.a}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </PageLayout>
  );
}
