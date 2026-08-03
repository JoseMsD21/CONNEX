import React from 'react';
import {
  Lock, Shield, KeyRound, Server, ShieldAlert, RefreshCw, ScanSearch, Building2, ShieldCheck,
} from 'lucide-react';
import PageLayout from './PageLayout';
import Accordion from '../ui/Accordion';
import useSEO from '../../hooks/useSEO';

// Only what CONNEX has actually implemented and can verify today — no formal
// certifications (SOC 2, ISO 27001) it hasn't obtained. Inventing one here
// would be the single costliest mistake on this page.
const SECURITY_BADGES = [
  { icon: Lock, label: 'Cifrado en tránsito (TLS)', tone: 'emerald' },
  { icon: KeyRound, label: 'Autenticación JWT + bcrypt', tone: 'emerald' },
  { icon: ShieldCheck, label: 'Aislamiento multi-tenant', tone: 'emerald' },
  { icon: Building2, label: 'Cumple Ley 1581/2012 (Colombia)', tone: 'neutral' },
];

// Only 'green' and 'indigo' are actually used by SECURITY_MEASURES below —
// no 'yellow'/'blue' entries kept around unused. 'indigo' (not 'blue') marks
// the one config-gated measure, per the project's slate/indigo-only palette rule.
const BADGE_COLORS = {
  green: 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-700',
  indigo: 'bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-400 border-indigo-200 dark:border-indigo-700',
};

// Content corrected and expanded from docs/security/SECURITY.md — every card
// below reflects a real, verifiable measure. The OWASP Top 10 table that used
// to live here was removed: that detail belongs to a technical audience
// (auditor, pentester), which docs/security/SECURITY.md already covers.
const SECURITY_MEASURES = [
  { icon: KeyRound, title: 'Autenticación con JWT + bcrypt', desc: 'Contraseñas con hash bcrypt (10 rounds, irreversible). Sesiones con token de acceso de 15 minutos en cookie HttpOnly, renovado automáticamente; token de refresco de 7 días. El servidor rechaza arrancar en producción si el secreto de firma no está configurado correctamente.', badge: 'Implementado', badgeColor: 'green' },
  { icon: Lock, title: 'Cifrado en tránsito (TLS)', desc: 'Toda comunicación entre el navegador y los servidores de CONNEX viaja cifrada. No hay comunicaciones en texto plano en producción.', badge: 'Implementado', badgeColor: 'green' },
  { icon: Shield, title: 'Consultas parametrizadas (anti-inyección SQL)', desc: 'Todas las consultas a SQL Server usan parámetros nombrados — ninguna se arma por concatenación de strings.', badge: 'Implementado', badgeColor: 'green' },
  { icon: Server, title: 'CORS restringido por origen', desc: 'La API solo acepta peticiones del origen configurado del frontend; nunca origin: \'*\' en producción, verificado al arrancar el servidor.', badge: 'Implementado', badgeColor: 'green' },
  { icon: ShieldAlert, title: 'Encabezados de seguridad HTTP (Helmet + HSTS)', desc: 'Content-Security-Policy, HSTS explícito y Permissions-Policy configurados en todas las respuestas de producción.', badge: 'Implementado', badgeColor: 'green' },
  { icon: RefreshCw, title: 'Límite de intentos en autenticación', desc: 'Login y registro limitados a 5 intentos por IP cada 15 minutos; el resto de la API autenticada, 100 solicitudes por IP cada minuto.', badge: 'Implementado', badgeColor: 'green' },
  { icon: ScanSearch, title: 'Verificación de contraseñas filtradas', desc: 'Chequeo opcional contra la base de HaveIBeenPwned usando k-anonimato (solo viaja un fragmento del hash, nunca la contraseña) — se activa por configuración.', badge: 'Disponible bajo configuración', badgeColor: 'indigo' },
  { icon: Building2, title: 'Aislamiento multi-tenant', desc: 'Cada cuenta opera en su propio espacio lógico de datos — las consultas del backend siempre filtran por cuenta, sin excepciones.', badge: 'Implementado', badgeColor: 'green' },
];

// Grounded in docs/security/SECURITY.md — none of these promise something not
// implemented. FAQ #1 is honest about the lack of formal certification; FAQ #5
// is explicit that conversation content is sent to the configured AI provider.
const SECURITY_FAQS = [
  {
    question: '¿CONNEX está certificado con SOC 2 o ISO 27001?',
    answer: 'No todavía. CONNEX implementa las prácticas de seguridad técnica descritas en esta página (cifrado, autenticación, aislamiento multi-tenant, rate limiting) pero no ha pasado por una auditoría formal de certificación. Si tu empresa requiere una certificación específica para contratar, contáctanos para conversarlo.',
  },
  {
    question: '¿Dónde se almacenan mis datos?',
    answer: 'En infraestructura de base de datos SQL Server. La ubicación específica de los servidores depende del proveedor de hosting contratado para tu cuenta — contáctanos si necesitas confirmar la región exacta para cumplimiento normativo de tu industria.',
  },
  {
    question: '¿Las contraseñas de mi equipo están seguras?',
    answer: 'Sí. Nunca se almacenan en texto plano — se guardan como hash bcrypt (10 rounds), que es matemáticamente imposible de revertir. Opcionalmente, verificamos contra bases de contraseñas filtradas conocidas antes de aceptarlas.',
  },
  {
    question: '¿Qué pasa si hay una filtración de datos?',
    answer: 'Notificamos a los clientes afectados en un máximo de 72 horas, alineado con buenas prácticas de GDPR y el Decreto 1377 de 2013 de Colombia. Puedes reportar una vulnerabilidad o incidente a seguridad@connex.io.',
  },
  {
    question: '¿Los agentes de IA (Claude/OpenAI) tienen acceso a mis conversaciones?',
    answer: 'Sí, cuando activás las sugerencias de IA — el contenido de la conversación se envía al proveedor de IA configurado (Claude de Anthropic por default) para generar la sugerencia de respuesta. No se usa para entrenar modelos de terceros; es una llamada de API estándar, no un fine-tuning.',
  },
  {
    question: '¿Puedo pedir que se elimine toda la información de mi cuenta?',
    answer: 'Sí. Podés solicitar exportación o eliminación de tus datos en cualquier momento, sujeto a las obligaciones legales de retención aplicables (5 años según normativa colombiana para ciertos registros).',
  },
];

function Hero() {
  return (
    <div className="text-center mb-12">
      <h1 className="text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white mb-4">Seguridad en cada capa</h1>
      <p className="text-slate-500 dark:text-slate-400 text-lg max-w-2xl mx-auto">
        La seguridad no es un add-on en CONNEX — es parte del diseño desde el primer día.
        Aquí explicamos qué hacemos para proteger tus datos y los de tus clientes.
      </p>
    </div>
  );
}

const BADGE_TONE_CLASSES = {
  emerald: 'text-emerald-500',
  neutral: 'text-slate-500',
};

function SecurityBadges() {
  return (
    <div className="flex flex-wrap items-center justify-center gap-3 mb-12">
      {SECURITY_BADGES.map((badge) => {
        const Icon = badge.icon;
        return (
          <span
            key={badge.label}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
          >
            <Icon size={14} className={BADGE_TONE_CLASSES[badge.tone]} aria-hidden="true" />
            {badge.label}
          </span>
        );
      })}
    </div>
  );
}

function SecurityMeasureCard({ measure }) {
  const Icon = measure.icon;
  return (
    <div className="p-5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl">
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 bg-indigo-50 dark:bg-indigo-500/10 rounded-lg flex items-center justify-center">
            <Icon size={18} className="text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
          </div>
          <h3 className="text-slate-900 dark:text-white font-semibold text-sm">{measure.title}</h3>
        </div>
        <span className={`text-xs px-2 py-0.5 rounded-full border shrink-0 ${BADGE_COLORS[measure.badgeColor]}`}>
          {measure.badge}
        </span>
      </div>
      <p className="text-slate-500 dark:text-slate-400 text-sm leading-relaxed">{measure.desc}</p>
    </div>
  );
}

function SecurityMeasuresGrid() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-14">
      {SECURITY_MEASURES.map((measure) => (
        <SecurityMeasureCard key={measure.title} measure={measure} />
      ))}
    </div>
  );
}

function SecurityFaqs() {
  return (
    <div className="mb-14">
      <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-6">Preguntas frecuentes de seguridad</h2>
      <Accordion items={SECURITY_FAQS} idPrefix="security-faq" />
    </div>
  );
}

function ComplianceCard() {
  return (
    <div className="p-6 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl">
      <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-3">Datos y cumplimiento normativo</h2>
      <ul className="space-y-3 text-slate-500 dark:text-slate-400 text-sm">
        <li className="flex items-start gap-2">
          <span className="text-indigo-500 shrink-0">▸</span>
          <span><strong className="text-slate-900 dark:text-white">Ley 1581 de 2012 (Colombia)</strong> — Protección de datos personales. CONNEX actúa como encargado del tratamiento de datos de los clientes finales de su empresa.</span>
        </li>
        <li className="flex items-start gap-2">
          <span className="text-indigo-500 shrink-0">▸</span>
          <span><strong className="text-slate-900 dark:text-white">Retención de datos</strong> — Los datos se conservan durante la vigencia del contrato + 5 años según las obligaciones legales colombianas. Puedes solicitar exportación o eliminación en cualquier momento.</span>
        </li>
        <li className="flex items-start gap-2">
          <span className="text-indigo-500 shrink-0">▸</span>
          <span><strong className="text-slate-900 dark:text-white">Reporte de incidentes</strong> — En caso de una brecha de seguridad que afecte datos personales, notificamos a los clientes afectados en un máximo de 72 horas (alineado con buenas prácticas GDPR y Decreto 1377/2013).</span>
        </li>
        <li className="flex items-start gap-2">
          <span className="text-indigo-500 shrink-0">▸</span>
          <span><strong className="text-slate-900 dark:text-white">Contacto de seguridad</strong> — Para reportar vulnerabilidades o incidentes: <span className="text-indigo-600 dark:text-indigo-400">seguridad@connex.io</span></span>
        </li>
      </ul>
    </div>
  );
}

export default function SeguridadPage({ onBack }) {
  const seoTags = useSEO({
    title: 'Seguridad',
    description:
      'Cifrado en tránsito, autenticación JWT + bcrypt, aislamiento multi-tenant y protección contra contraseñas filtradas. Conoce las medidas de seguridad que CONNEX implementa hoy — sin certificaciones inventadas.',
    url: '/seguridad',
  });

  return (
    <PageLayout title="Seguridad" onBack={onBack}>
      {seoTags}
      <Hero />
      <SecurityBadges />
      <SecurityMeasuresGrid />
      <SecurityFaqs />
      <ComplianceCard />
    </PageLayout>
  );
}
