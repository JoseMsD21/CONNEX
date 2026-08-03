import { Zap, Building2, Rocket, Star } from 'lucide-react';

// Single source of truth for pricing plans.
// Import this file in both Landing.jsx and PreciosPage.jsx so they always stay in sync.
// Updated 2026-06-25: AI included in all paid plans (BILLING-IA-09).
// AI provider per plan is managed server-side in ai_configs — see docs/BILLING.md.
// Updated 2026-07-13 (UX-APP-09): added annualUsd, the pre-computed total-year
// price for the 20% annual discount (Math.round(usd * 12 * 0.8)). Stored here
// as an explicit field rather than derived inline in PreciosPage.jsx so any
// future consumer of PLANS (Landing, a checkout flow) shows the same number
// without re-deriving the formula.

export const USD_TO_COP = 4100;

export const PLANS = [
  {
    id: 'basico',
    name: 'Básico',
    icon: Rocket,
    usd: 19,
    annualUsd: 182,
    period: 'mes',
    badge: null,
    description: 'Ideal para emprendedores y microempresas que están comenzando.',
    features: [
      '3 agentes incluidos',
      '2 canales (WhatsApp + Telegram)',
      '2,000 conversaciones/mes',
      'Bandeja de entrada unificada',
      'IA básica: sugerencias de respuesta',
      'Análisis de sentimiento automático',
      'Historial de 3 meses',
      'Soporte por email (48 h)',
    ],
    notIncluded: ['Respuestas automáticas IA', 'RAG con Knowledge Base', 'API pública', 'Reportes avanzados'],
    cta: 'Empezar ahora',
    highlighted: false,
    aiProvider: 'Groq (Llama 3.1 70B)',
    aiTokensPerMonth: 100000,
  },
  {
    id: 'profesional',
    name: 'Profesional',
    icon: Zap,
    usd: 69,
    annualUsd: 662,
    period: 'mes',
    badge: 'Más popular',
    description: 'Para equipos en crecimiento que necesitan IA avanzada y múltiples canales.',
    features: [
      '10 agentes incluidos',
      '5 canales (WhatsApp, Telegram, Web, Email, Facebook)',
      '10,000 conversaciones/mes',
      'IA avanzada: respuestas automáticas',
      'RAG con Knowledge Base (100 artículos)',
      'Workflows de automatización',
      'Asignación automática de conversaciones',
      'Reportes y métricas básicas',
      'Historial ilimitado',
      'Soporte prioritario (8 h)',
    ],
    notIncluded: ['Integración personalizada', 'SLA garantizado'],
    cta: 'Empezar ahora',
    highlighted: true,
    aiProvider: 'Gemini Flash',
    aiTokensPerMonth: 500000,
  },
  {
    id: 'business',
    name: 'Business',
    icon: Building2,
    usd: 149,
    annualUsd: 1430,
    period: 'mes',
    badge: null,
    description: 'Para empresas que requieren automatización avanzada y escala.',
    features: [
      '25 agentes incluidos',
      'Todos los canales disponibles',
      '25,000 conversaciones/mes',
      'IA premium: GPT-4o con respuestas de alta calidad',
      'RAG con Knowledge Base ilimitada',
      'Workflows avanzados con IA',
      'Reportes avanzados y exportación',
      'CRM integrado básico',
      'Módulo de PQR (Colombia)',
      'Pipeline de ventas Kanban',
      'API pública',
      'Soporte prioritario (4 h)',
    ],
    notIncluded: [],
    cta: 'Empezar ahora',
    highlighted: false,
    aiProvider: 'GPT-4o-mini',
    aiTokensPerMonth: 2000000,
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    icon: Star,
    usd: null,
    annualUsd: null,
    period: null,
    badge: 'A medida',
    description: 'Solución completamente personalizada para grandes corporaciones.',
    features: [
      'Agentes ilimitados',
      'Conversaciones ilimitadas',
      'Multi-tenant y multi-empresa',
      'IA máxima: Claude Sonnet (calidad superior)',
      'Opción de modelo propio (fine-tuning)',
      'Opción BYOK: usa tu propia clave de IA',
      'SLA garantizado (99.9%)',
      'Integraciones a medida',
      'Onboarding dedicado',
      'Gerente de cuenta asignado',
      'Soporte 24/7',
      'Facturación en COP con NIT',
    ],
    notIncluded: [],
    cta: 'Hablar con un asesor',
    highlighted: false,
    aiProvider: 'Claude Sonnet',
    aiTokensPerMonth: 10000000,
  },
];

// Trial plan constants — not shown in pricing page but used by the app.
// A new user registration sets plan='trial' with trialEndsAt = NOW + TRIAL_DAYS.
export const TRIAL_DAYS = 7;
export const TRIAL_PLAN_FEATURES = {
  maxAgents: 1,
  maxMessagesPerMonth: 500,
  maxKnowledgeBaseItems: 5,
  aiProvider: 'Groq (Llama 3.1 8B)',
  aiTokensPerMonth: 50000,
};
