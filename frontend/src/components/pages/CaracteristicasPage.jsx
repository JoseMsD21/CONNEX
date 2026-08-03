import React from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Inbox, Smartphone, Zap, Users, GitBranch, Bell,
  Sparkles, BookOpen, Workflow, BarChart3, Clock, IdCard,
  KeyRound, ScanSearch, Building2, Check, X,
  Bot, ClipboardList, Link2, Globe, FileSpreadsheet,
} from 'lucide-react';
import PageLayout from './PageLayout';
import CtaBanner from '../landing/CtaBanner';
import useSEO from '../../hooks/useSEO';

const CARD_STAGGER_DELAY_S = 0.1;
const VIEWPORT_ONCE = { once: true, margin: '-80px' };

// UX-APP-03: corrects 2 stale content findings — RAG and multi-step
// automations are no longer "Próximamente", they've shipped since Fase 3/6B.
const FEATURE_CATEGORIES = [
  {
    category: 'Comunicación Omnichannel',
    color: 'indigo',
    items: [
      { icon: Inbox, title: 'Bandeja unificada de 5 canales', desc: 'WhatsApp Business, Telegram, Instagram DM, Facebook Messenger y Email en una sola vista. Un agente responde sin cambiar de aplicación.' },
      { icon: Smartphone, title: 'WhatsApp Business Cloud API oficial', desc: 'Integración directa con la API de Meta — sin número adicional ni proveedor intermediario. Webhooks firmados con HMAC-SHA256.' },
      { icon: Zap, title: 'Chat en tiempo real vía Socket.IO', desc: 'Mensajes nuevos, cambios de estado y notificaciones llegan al instante a todos los agentes conectados, sin recargar la página.' },
    ],
  },
  {
    category: 'Gestión de Equipo',
    color: 'emerald',
    items: [
      { icon: Users, title: 'Roles granulares por tenant', desc: '4 roles (owner, admin, agente, viewer) con permisos distintos, definidos por cuenta — no hay un único "admin" global.' },
      { icon: GitBranch, title: 'Asignación inteligente por carga', desc: 'Las conversaciones nuevas se asignan automáticamente al agente disponible con menos conversaciones abiertas.' },
      { icon: Bell, title: 'Notificaciones en tiempo real', desc: 'Alertas al instante cuando llega un mensaje nuevo o una conversación queda sin responder.' },
    ],
  },
  {
    category: 'Inteligencia Artificial',
    color: 'violet',
    items: [
      { icon: Sparkles, title: 'Sugerencias de respuesta con IA', desc: 'Claude AI (o el proveedor configurado) sugiere hasta 3 respuestas por mensaje, usando el historial de la conversación y la base de conocimiento como contexto. El agente decide si las envía tal cual, las edita o escribe desde cero.' },
      { icon: BookOpen, title: 'Base de conocimiento (RAG)', desc: 'Sube documentos y artículos — la IA los usa como contexto real para responder con precisión, con búsqueda semántica por embeddings.' },
      { icon: Workflow, title: 'Automatizaciones configurables', desc: 'Definí un disparador (palabra clave, canal) y una acción (respuesta automática, asignación, etiqueta) — hasta 20 automatizaciones activas por cuenta.' },
    ],
  },
  {
    category: 'Analytics y CRM',
    color: 'amber',
    items: [
      { icon: BarChart3, title: 'Dashboard en tiempo real', desc: 'Conversaciones activas, tiempo promedio de primera respuesta y tasa de resolución, actualizados al instante.' },
      { icon: Clock, title: 'Reportes de tiempos y SLA', desc: 'Métricas de tiempo de respuesta y resolución por agente y por canal, con alertas cuando se acerca el vencimiento del SLA.' },
      { icon: IdCard, title: 'CRM 360° integrado', desc: 'Perfil completo de cada contacto: historial de conversaciones en todos los canales, etiquetas, notas internas y campos personalizados.' },
    ],
  },
  {
    category: 'Seguridad y Cumplimiento',
    color: 'red',
    items: [
      { icon: KeyRound, title: 'Autenticación JWT + bcrypt', desc: 'Contraseñas con hash bcrypt (10 rounds), sesiones con tokens de 15 minutos renovados automáticamente vía cookies HttpOnly.' },
      { icon: ScanSearch, title: 'Protección contra contraseñas filtradas', desc: 'Verificación opcional contra la base de datos de HaveIBeenPwned (k-anonimato — nunca se envía la contraseña completa) al registrarse o cambiar de clave.' },
      { icon: Building2, title: 'Aislamiento multi-tenant', desc: 'Cada cuenta opera en su propio espacio de datos — ninguna consulta cruza entre tenants, verificado en cada capa del backend.' },
    ],
  },
];

const COLOR_MAP = {
  indigo: 'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-500/10',
  emerald: 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/10',
  violet: 'text-violet-600 dark:text-violet-400 bg-violet-50 dark:bg-violet-500/10',
  amber: 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-500/10',
  red: 'text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-500/10',
};

const COMPARISON_ROWS = [
  { feature: 'WhatsApp Business API nativo', connex: true, zendesk: true, intercom: true, respond: true },
  { feature: 'IA con sugerencias editables (no auto-envío)', connex: true, zendesk: 'Parcial', intercom: true, respond: true },
  { feature: 'Automatizaciones sin código', connex: true, zendesk: true, intercom: true, respond: 'true-multistep' },
  { feature: 'CRM 360° incluido sin costo extra', connex: true, zendesk: 'Add-on', intercom: 'Add-on', respond: true },
  { feature: 'Multi-tenant con roles granulares', connex: true, zendesk: true, intercom: true, respond: true },
  { feature: 'Soporte y UI en español nativo', connex: true, zendesk: 'Parcial', intercom: 'Parcial', respond: 'Parcial' },
  { feature: 'Precio de entrada', connex: 'Desde $19 USD/mes', zendesk: 'Desde $25 USD/agente/mes', intercom: 'Desde $74 USD/mes', respond: 'Consultar' },
  { feature: 'Sin tarjeta para el trial', connex: true, zendesk: false, intercom: false, respond: true },
];

// Respond.io's automation cell needs a nuance ("workflows multi-paso") rather
// than a plain checkmark — CONNEX supports 1 trigger + 1 action today
// (see COMP-15 in docs/PENDING.md), this is a real, documented limitation.
const RESPOND_AUTOMATION_NOTE = 'workflows multi-paso';

const ROADMAP_ITEMS = [
  { icon: Smartphone, text: 'App móvil para iOS y Android' },
  { icon: Bot, text: 'Bot constructor visual drag & drop' },
  { icon: ClipboardList, text: 'Módulo de PQR (Peticiones, Quejas y Reclamos) — Colombia' },
  { icon: Link2, text: 'Integración con Salesforce, HubSpot y Pipedrive' },
  { icon: Globe, text: 'Soporte para más canales: TikTok, SMS, llamadas VoIP' },
  { icon: FileSpreadsheet, text: 'Exportación de reportes en Excel y PDF' },
];

function Hero() {
  return (
    <div className="text-center mb-14">
      <h1 className="text-3xl sm:text-4xl md:text-4xl font-bold text-slate-900 dark:text-white mb-4 text-center">
        Todo lo que necesita tu equipo de atención
      </h1>
      <p className="text-base sm:text-lg text-slate-500 dark:text-slate-400 max-w-2xl mx-auto text-center mb-14">
        CONNEX centraliza WhatsApp, Telegram, Instagram, Facebook Messenger y Email en una sola bandeja,
        con IA que sugiere respuestas y automatizaciones que ejecutan tareas repetitivas por tu equipo.
      </p>
    </div>
  );
}

function FeatureCard({ item, index }) {
  const Icon = item.icon;
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={VIEWPORT_ONCE}
      transition={{ duration: 0.3, delay: index * CARD_STAGGER_DELAY_S }}
      className="p-5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:border-slate-300 dark:hover:border-slate-500 transition-colors"
    >
      <div className={`w-10 h-10 rounded-lg flex items-center justify-center mb-4 ${COLOR_MAP[item.colorGroup]}`}>
        <Icon size={20} aria-hidden="true" />
      </div>
      <h3 className="text-slate-900 dark:text-white font-semibold mb-2 text-sm">{item.title}</h3>
      <p className="text-slate-500 dark:text-slate-400 text-sm leading-relaxed">{item.desc}</p>
    </motion.div>
  );
}

function FeatureCategorySection({ section, isLast }) {
  return (
    <div className={isLast ? 'mb-0' : 'mb-14'}>
      <h2 className={`text-xl font-bold mb-6 ${COLOR_MAP[section.color].split(' ')[0]}`}>{section.category}</h2>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
        {section.items.map((item, index) => (
          <FeatureCard key={item.title} item={{ ...item, colorGroup: section.color }} index={index} />
        ))}
      </div>
    </div>
  );
}

function ComparisonCell({ value }) {
  if (value === true) {
    return <Check size={16} className="text-emerald-500" aria-label="Sí" />;
  }
  if (value === 'true-multistep') {
    return (
      <span className="flex items-center gap-1.5">
        <Check size={16} className="text-emerald-500" aria-label="Sí" />
        <span className="text-slate-500 dark:text-slate-400 text-xs">({RESPOND_AUTOMATION_NOTE})</span>
      </span>
    );
  }
  if (value === false) {
    return <X size={16} className="text-slate-300 dark:text-slate-600" aria-label="No" />;
  }
  return <span>{value}</span>;
}

function ComparisonTable() {
  return (
    <div className="mt-16 mb-14">
      <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-6 text-center">Cómo se compara CONNEX</h2>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 text-left">
              <th scope="col" className="pb-3 pr-4">Feature</th>
              <th scope="col" className="pb-3 pr-4 text-indigo-600 dark:text-indigo-400 font-bold">CONNEX</th>
              <th scope="col" className="pb-3 pr-4">Zendesk</th>
              <th scope="col" className="pb-3 pr-4">Intercom</th>
              <th scope="col" className="pb-3">Respond.io</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {COMPARISON_ROWS.map((row) => (
              <tr key={row.feature}>
                <td className="py-3 pr-4 text-slate-900 dark:text-white font-medium">{row.feature}</td>
                <td className="py-3 pr-4"><ComparisonCell value={row.connex} /></td>
                <td className="py-3 pr-4"><ComparisonCell value={row.zendesk} /></td>
                <td className="py-3 pr-4"><ComparisonCell value={row.intercom} /></td>
                <td className="py-3"><ComparisonCell value={row.respond} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function RoadmapSection() {
  return (
    <div className="mt-14 p-6 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-2xl">
      <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-4">En desarrollo</h2>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {ROADMAP_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.text} className="flex items-center gap-2 text-slate-500 dark:text-slate-400 text-sm">
              <Icon size={15} className="shrink-0 text-slate-400 dark:text-slate-500" aria-hidden="true" />
              <span>{item.text}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function CaracteristicasPage({ onBack }) {
  const navigate = useNavigate();
  const seoTags = useSEO({
    title: 'Características',
    description:
      'Bandeja unificada de 5 canales, sugerencias de respuesta con Claude IA, base de conocimiento con búsqueda semántica (RAG), automatizaciones configurables, CRM 360° y reportes de SLA. Todas las funcionalidades de CONNEX en un solo lugar.',
    url: '/caracteristicas',
  });

  return (
    <PageLayout title="Características" onBack={onBack} wide>
      {seoTags}
      <Hero />
      <div className="space-y-14">
        {FEATURE_CATEGORIES.map((section, index) => (
          <FeatureCategorySection key={section.category} section={section} isLast={index === FEATURE_CATEGORIES.length - 1} />
        ))}
      </div>
      <ComparisonTable />
      <RoadmapSection />
      <div className="mt-14 rounded-2xl overflow-hidden">
        <CtaBanner onEnter={() => navigate('/login')} />
      </div>
    </PageLayout>
  );
}
