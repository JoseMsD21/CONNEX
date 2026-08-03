import React, { useState } from 'react';
import { Check, X, HelpCircle, Clock, CreditCard, Ban, XCircle } from 'lucide-react';
import { SiStripe } from 'react-icons/si';
import PageLayout from './PageLayout';
import Accordion from '../ui/Accordion';
import { PLANS, USD_TO_COP } from '../../data/plans';
import useSEO from '../../hooks/useSEO';

// Purchase functionality is disabled during the testing period.
// Buttons show "Disponible próximamente" and cannot be clicked.
// UX-APP-09 (docs/ux-specs/UX_SPEC_PRICING_PREMIUM.md): fills in the business
// content deferred by UX-APP-03 — billing period toggle, comparison table,
// Enterprise section, trust badges, payment logos, FAQ migrated to Accordion.
const PURCHASES_ENABLED = false;

// Curated attribute list for the comparison table — deliberately not derived
// from plan.features (those strings differ in wording/length per plan and
// would produce duplicate or empty rows if cross-matched automatically).
const CHECK_CELL = { kind: 'check' };
const CROSS_CELL = { kind: 'cross' };
const textCell = (value) => ({ kind: 'text', value });
const checkNoteCell = (note) => ({ kind: 'checkNote', note });

const COMPARISON_ROWS = [
  { attribute: 'Agentes incluidos', basico: textCell('3'), profesional: textCell('10'), business: textCell('25') },
  { attribute: 'Canales', basico: textCell('2 (WhatsApp + Telegram)'), profesional: textCell('5'), business: textCell('Todos los disponibles') },
  { attribute: 'Conversaciones / mes', basico: textCell('2,000'), profesional: textCell('10,000'), business: textCell('25,000') },
  { attribute: 'Sugerencias de respuesta con IA', basico: CHECK_CELL, profesional: CHECK_CELL, business: CHECK_CELL },
  { attribute: 'Respuestas automáticas con IA', basico: CROSS_CELL, profesional: CHECK_CELL, business: checkNoteCell('calidad premium') },
  { attribute: 'RAG con Knowledge Base', basico: CROSS_CELL, profesional: checkNoteCell('100 artículos'), business: checkNoteCell('ilimitada') },
  { attribute: 'Workflows de automatización', basico: CROSS_CELL, profesional: CHECK_CELL, business: checkNoteCell('avanzados') },
  { attribute: 'Reportes y analítica', basico: CROSS_CELL, profesional: textCell('Básicos'), business: textCell('Avanzados + exportación') },
  { attribute: 'API pública', basico: CROSS_CELL, profesional: CROSS_CELL, business: CHECK_CELL },
  { attribute: 'Soporte', basico: textCell('Email (48 h)'), profesional: textCell('Prioritario (8 h)'), business: textCell('Prioritario (4 h)') },
];

const TRUST_BADGES = [
  { icon: CreditCard, label: 'Sin tarjeta de crédito' },
  { icon: Ban, label: 'Sin compromisos' },
  { icon: XCircle, label: 'Cancela cuando quieras' },
];

// FAQ #5 corrected: the old copy claimed "2 meses gratis (~16% de descuento)",
// which contradicts the -20% badge this sprint introduces on the annual
// toggle. Only one discount framing can be true on the page — 20% is it.
const PRICING_FAQS = [
  {
    question: '¿Los precios incluyen IVA?',
    answer: 'Los precios en USD no incluyen IVA. Para facturación en Colombia (COP), se aplica el IVA del 19% según la normativa colombiana.',
  },
  {
    question: '¿Puedo pagar en pesos colombianos?',
    answer: 'Sí. En los planes Básico y Profesional puedes pagar en COP mediante PSE, tarjeta de crédito nacional o transferencia bancaria. El valor en COP se actualiza mensualmente según la TRM.',
  },
  {
    question: '¿Qué pasa si supero el límite de conversaciones?',
    answer: 'Se te notificará al llegar al 80% de tu límite. Si lo superas, las conversaciones adicionales tienen un costo de $0.005 USD cada una, o puedes actualizar tu plan en cualquier momento.',
  },
  {
    question: '¿Puedo cancelar en cualquier momento?',
    answer: 'Sí, sin penalidades. Si cancelas antes del próximo ciclo de facturación, conservas acceso hasta el fin del período pagado.',
  },
  {
    question: '¿Hay descuento por pago anual?',
    answer: 'Sí. Al pagar de forma anual obtienes un 20% de descuento sobre el total del año, equivalente a pagar 12 meses por el precio de poco más de 9.',
  },
];

const GRID_PLANS = PLANS.filter((plan) => plan.id !== 'enterprise');
const ENTERPRISE_FEATURES_SHOWN = 6;

const formatCOP = (usd) =>
  '$' + new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 }).format(usd * USD_TO_COP);

// Returns null for plans without a fixed price (Enterprise — custom quote,
// no monthly/annual period applies). Otherwise returns the amount+period to
// display for the active billingPeriod, precomputed once per render.
function getPlanPricing(plan, billingPeriod) {
  if (!plan.usd) return null;
  if (billingPeriod === 'monthly') {
    return { amountUsd: plan.usd, period: 'mes', monthlyEquivalentUsd: null };
  }
  return {
    amountUsd: plan.annualUsd,
    period: 'año',
    monthlyEquivalentUsd: Math.round((plan.annualUsd / 12) * 10) / 10,
  };
}

function BillingPeriodToggle({ billingPeriod, onChange }) {
  const isAnnual = billingPeriod === 'annual';
  return (
    <div className="flex items-center justify-center gap-3 mt-6">
      <span className={`text-sm font-medium ${!isAnnual ? 'text-slate-900 dark:text-white' : 'text-slate-400 dark:text-slate-500'}`}>Mensual</span>
      <button
        onClick={() => onChange(isAnnual ? 'monthly' : 'annual')}
        aria-pressed={isAnnual}
        className={`relative w-12 h-6 rounded-full transition-colors overflow-hidden ${isAnnual ? 'bg-indigo-600' : 'bg-slate-300 dark:bg-slate-600'}`}
      >
        <span className={`absolute top-1 left-1 w-4 h-4 bg-white rounded-full transition-transform ${isAnnual ? 'translate-x-6' : 'translate-x-0'}`} />
      </button>
      <span className={`text-sm font-medium flex items-center ${isAnnual ? 'text-slate-900 dark:text-white' : 'text-slate-400 dark:text-slate-500'}`}>
        Anual
        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 ml-1.5">
          -20%
        </span>
      </span>
    </div>
  );
}

function CurrencyToggle({ showCOP, onChange }) {
  return (
    <div className="flex items-center justify-center gap-3 mt-4">
      <span className={`text-sm font-medium ${!showCOP ? 'text-slate-900 dark:text-white' : 'text-slate-400 dark:text-slate-500'}`}>USD</span>
      <button
        onClick={() => onChange(!showCOP)}
        aria-pressed={showCOP}
        className={`relative w-12 h-6 rounded-full transition-colors overflow-hidden ${showCOP ? 'bg-indigo-600' : 'bg-slate-300 dark:bg-slate-600'}`}
      >
        <span className={`absolute top-1 left-1 w-4 h-4 bg-white rounded-full transition-transform ${showCOP ? 'translate-x-6' : 'translate-x-0'}`} />
      </button>
      <span className={`text-sm font-medium ${showCOP ? 'text-slate-900 dark:text-white' : 'text-slate-400 dark:text-slate-500'}`}>COP</span>
      {showCOP && <span className="text-xs text-slate-400 dark:text-slate-500">(aprox. TRM ~$4,100)</span>}
    </div>
  );
}

function PricingHeader({ billingPeriod, onBillingPeriodChange, showCOP, onShowCOPChange }) {
  return (
    <div className="text-center mb-12">
      <h1 className="text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white mb-4">Planes simples y transparentes</h1>
      <p className="text-slate-500 dark:text-slate-400 text-lg max-w-2xl mx-auto">
        Sin costos ocultos. Precios diseñados para el mercado colombiano y latinoamericano.
        Hasta 30% más económico que las herramientas internacionales equivalentes.
      </p>
      <BillingPeriodToggle billingPeriod={billingPeriod} onChange={onBillingPeriodChange} />
      <CurrencyToggle showCOP={showCOP} onChange={onShowCOPChange} />
    </div>
  );
}

function ComparisonBanner() {
  return (
    <div className="mb-8 p-4 bg-indigo-50 dark:bg-indigo-900/20 border border-indigo-200 dark:border-indigo-700/40 rounded-xl text-center">
      <p className="text-indigo-600 dark:text-indigo-300 text-sm">
        💡 Zendesk cobra desde $25 USD/agente/mes · Intercom desde $74 USD/mes · Freshdesk desde $18 USD/agente/mes.
        <span className="font-semibold text-indigo-700 dark:text-indigo-200"> CONNEX: hasta 3 agentes desde $19 USD/mes total.</span>
      </p>
    </div>
  );
}

// Disabled state is identical for all 4 CTA buttons on this page (3 plan
// cards + Enterprise) — always "Disponible próximamente", regardless of the
// original plan.cta label, matching the pattern already shipped elsewhere.
function DisabledCtaButton() {
  return (
    <button
      disabled
      className="w-full py-3 rounded-xl font-semibold text-sm mt-auto bg-slate-100 dark:bg-slate-700/50 text-slate-400 dark:text-slate-500 cursor-not-allowed flex items-center justify-center gap-2"
    >
      <Clock size={14} />
      Disponible próximamente
    </button>
  );
}

function PlanCtaButton({ plan }) {
  if (!PURCHASES_ENABLED) {
    return <DisabledCtaButton />;
  }
  return (
    <button className={`w-full py-3 rounded-xl font-semibold text-sm transition mt-auto ${
      plan.highlighted
        ? 'bg-indigo-600 hover:bg-indigo-500 text-white'
        : 'bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-900 dark:text-white'
    }`}>
      {plan.cta}
    </button>
  );
}

function PlanBadge({ plan }) {
  if (!plan.badge) return null;
  return (
    <span className={`absolute -top-3 left-6 px-3 py-1 rounded-full text-xs font-bold ${
      plan.highlighted ? 'bg-indigo-500 text-white' : 'bg-slate-200 dark:bg-slate-600 text-slate-700 dark:text-slate-200'
    }`}>
      {plan.badge}
    </span>
  );
}

function PlanFeaturesList({ plan }) {
  return (
    <ul className="space-y-2 mb-6 flex-grow">
      {plan.features.map((feature, i) => (
        <li key={i} className="flex items-start gap-2 text-sm text-slate-700 dark:text-slate-300">
          <Check size={15} className="text-emerald-500 mt-0.5 shrink-0" />
          {feature}
        </li>
      ))}
      {plan.notIncluded.map((feature, i) => (
        <li key={i} className="flex items-start gap-2 text-sm text-slate-400 dark:text-slate-600 line-through">
          <span className="w-3.5 shrink-0" />
          {feature}
        </li>
      ))}
    </ul>
  );
}

// The -20% badge on the toggle already communicates the annual discount at
// page level — the monthly-equivalent line here is informational, not a
// second discount callout, so no badge is repeated inside the card.
function PlanPriceFootnote({ plan, pricing, billingPeriod, showCOP }) {
  if (billingPeriod === 'annual') {
    const monthlyEquivalentLabel = showCOP
      ? formatCOP(pricing.monthlyEquivalentUsd)
      : `$${pricing.monthlyEquivalentUsd.toFixed(1)} USD`;
    return <p className="text-slate-400 dark:text-slate-500 text-xs mt-1">equivale a {monthlyEquivalentLabel}/mes</p>;
  }
  if (showCOP) {
    return <p className="text-slate-400 dark:text-slate-500 text-xs mt-1">≈ ${plan.usd} USD/mes · +IVA 19%</p>;
  }
  return null;
}

function PlanPrice({ plan, billingPeriod, showCOP }) {
  const pricing = getPlanPricing(plan, billingPeriod);
  if (!pricing) {
    return (
      <div className="mb-6">
        <span className="text-3xl font-bold text-slate-900 dark:text-white">Cotización a medida</span>
      </div>
    );
  }
  const amountLabel = showCOP ? formatCOP(pricing.amountUsd) : `$${pricing.amountUsd} USD`;
  return (
    <div className="mb-6">
      <span className="text-4xl font-bold text-slate-900 dark:text-white">{amountLabel}</span>
      <span className="text-slate-500 dark:text-slate-400 text-sm ml-2">/{pricing.period}</span>
      <PlanPriceFootnote plan={plan} pricing={pricing} billingPeriod={billingPeriod} showCOP={showCOP} />
    </div>
  );
}

function PlanCard({ plan, billingPeriod, showCOP }) {
  const Icon = plan.icon;
  return (
    <div className={`relative flex flex-col p-7 rounded-2xl border transition-all ${
      plan.highlighted
        ? 'bg-indigo-50 dark:bg-indigo-600/10 border-indigo-500 ring-2 ring-indigo-500/20'
        : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-500'
    }`}>
      <PlanBadge plan={plan} />
      <div className="flex items-center gap-3 mb-3">
        <Icon size={22} className={plan.highlighted ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-400'} />
        <h3 className="text-xl font-bold text-slate-900 dark:text-white">{plan.name}</h3>
      </div>
      <p className="text-slate-500 dark:text-slate-400 text-sm mb-5">{plan.description}</p>
      <PlanPrice plan={plan} billingPeriod={billingPeriod} showCOP={showCOP} />
      <PlanFeaturesList plan={plan} />
      <PlanCtaButton plan={plan} />
    </div>
  );
}

function ComparisonCell({ cell, highlighted }) {
  const baseClass = `py-3 px-4 text-center ${highlighted ? 'bg-indigo-50 dark:bg-indigo-500/10' : ''}`;
  if (cell.kind === 'check') {
    return <td className={baseClass}><Check size={16} className="text-emerald-500 mx-auto" aria-label="Incluido" /></td>;
  }
  if (cell.kind === 'cross') {
    return <td className={baseClass}><X size={16} className="text-slate-300 dark:text-slate-600 mx-auto" aria-label="No incluido" /></td>;
  }
  if (cell.kind === 'checkNote') {
    return (
      <td className={baseClass}>
        <div className="flex flex-col items-center gap-0.5">
          <Check size={16} className="text-emerald-500" aria-label="Incluido" />
          <span className="text-xs text-slate-500 dark:text-slate-400">{cell.note}</span>
        </div>
      </td>
    );
  }
  return <td className={`${baseClass} text-sm text-slate-700 dark:text-slate-300`}>{cell.value}</td>;
}

function ComparisonTableHeader() {
  return (
    <thead>
      <tr className="border-b border-slate-200 dark:border-slate-700 text-left">
        <th scope="col" className="py-3 px-4 text-slate-500 dark:text-slate-400 font-medium">Atributo</th>
        <th scope="col" className="py-3 px-4 text-center text-slate-500 dark:text-slate-400 font-medium">Básico</th>
        <th scope="col" className="py-3 px-4 text-center bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-bold">Profesional</th>
        <th scope="col" className="py-3 px-4 text-center text-slate-500 dark:text-slate-400 font-medium">Business</th>
      </tr>
    </thead>
  );
}

function ComparisonTable() {
  return (
    <div className="mb-16">
      <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-6">Comparativa completa de planes</h2>
      <div className="overflow-x-auto">
        <table className="w-full text-sm border-collapse">
          <ComparisonTableHeader />
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {COMPARISON_ROWS.map((row) => (
              <tr key={row.attribute}>
                <td className="py-3 px-4 text-slate-900 dark:text-white font-medium">{row.attribute}</td>
                <ComparisonCell cell={row.basico} />
                <ComparisonCell cell={row.profesional} highlighted />
                <ComparisonCell cell={row.business} />
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function EnterpriseSection() {
  const plan = PLANS.find((p) => p.id === 'enterprise');
  const Icon = plan.icon;
  const shownFeatures = plan.features.slice(0, ENTERPRISE_FEATURES_SHOWN);
  const remainingCount = plan.features.length - ENTERPRISE_FEATURES_SHOWN;
  return (
    <div className="p-8 bg-gradient-to-br from-slate-50 to-white dark:from-slate-800 dark:to-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-2xl mt-16 mb-16 flex flex-col md:flex-row items-center gap-8">
      <div className="flex-1">
        <div className="flex items-center gap-3 mb-3">
          <Icon size={22} className="text-indigo-600 dark:text-indigo-400" />
          <h3 className="text-2xl font-bold text-slate-900 dark:text-white">Enterprise</h3>
        </div>
        <p className="text-slate-500 dark:text-slate-400 text-sm mb-5">{plan.description}</p>
        <ul className="space-y-2">
          {shownFeatures.map((feature, i) => (
            <li key={i} className="flex items-start gap-2 text-sm text-slate-700 dark:text-slate-300">
              <Check size={15} className="text-emerald-500 mt-0.5 shrink-0" />
              {feature}
            </li>
          ))}
        </ul>
        {remainingCount > 0 && (
          <p className="text-slate-400 dark:text-slate-500 text-xs mt-2">+{remainingCount} más</p>
        )}
      </div>
      <div className="w-full md:w-56 shrink-0">
        <PlanCtaButton plan={plan} />
      </div>
    </div>
  );
}

function TrustBadges() {
  return (
    <div className="flex flex-wrap items-center justify-center gap-3 mt-4">
      {TRUST_BADGES.map((badge) => {
        const Icon = badge.icon;
        return (
          <span
            key={badge.label}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
          >
            <Icon size={14} aria-hidden="true" />
            {badge.label}
          </span>
        );
      })}
    </div>
  );
}

function TrialBanner() {
  return (
    <div className="mb-16 p-6 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl text-center">
      <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-2">Todos los planes incluyen 14 días gratis</h3>
      <TrustBadges />
    </div>
  );
}

// Wompi has no brand icon in react-icons/si (verified) — a styled text
// wordmark is used instead of a generic credit-card icon, which would look
// like a fabricated logo. text-base font-bold keeps #00C1B4-on-white in the
// WCAG "large text" bracket (3:1 minimum) since the raw ratio (~2.1:1) fails
// the small-text threshold — do not shrink this below text-base.
function PaymentLogos() {
  return (
    <div className="mt-10 mb-4">
      <p className="text-xs text-slate-400 dark:text-slate-500 uppercase tracking-wide text-center mb-3">
        Métodos de pago aceptados
      </p>
      <div className="flex items-center justify-center gap-6">
        <span className="h-9 px-3 flex items-center gap-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg">
          <SiStripe size={22} className="text-[#635BFF]" aria-hidden="true" />
          <span className="text-sm font-medium text-slate-600 dark:text-slate-300">Stripe</span>
        </span>
        <span className="h-9 px-3 flex items-center bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg">
          <span className="font-bold text-base tracking-tight text-[#00C1B4]">Wompi</span>
        </span>
      </div>
    </div>
  );
}

function PricingFaqSection() {
  return (
    <div>
      <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-6 flex items-center gap-2">
        <HelpCircle size={22} className="text-indigo-600 dark:text-indigo-400" />
        Preguntas frecuentes sobre precios
      </h2>
      <Accordion items={PRICING_FAQS} idPrefix="pricing-faq" />
    </div>
  );
}

export default function PreciosPage({ onBack }) {
  const [showCOP, setShowCOP] = useState(true);
  const [billingPeriod, setBillingPeriod] = useState('monthly');
  const seoTags = useSEO({
    title: 'Precios',
    description:
      'Planes simples y transparentes en USD y COP, sin costos ocultos y hasta 30% más económicos que las herramientas internacionales equivalentes. Hasta 20% de descuento al pagar de forma anual.',
    url: '/precios',
  });

  return (
    <PageLayout title="Precios" onBack={onBack} wide={false}>
      {seoTags}
      <PricingHeader
        billingPeriod={billingPeriod}
        onBillingPeriodChange={setBillingPeriod}
        showCOP={showCOP}
        onShowCOPChange={setShowCOP}
      />
      <ComparisonBanner />
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-16">
        {GRID_PLANS.map((plan) => (
          <PlanCard key={plan.id} plan={plan} billingPeriod={billingPeriod} showCOP={showCOP} />
        ))}
      </div>
      <ComparisonTable />
      <EnterpriseSection />
      <TrialBanner />
      <PaymentLogos />
      <PricingFaqSection />
    </PageLayout>
  );
}
