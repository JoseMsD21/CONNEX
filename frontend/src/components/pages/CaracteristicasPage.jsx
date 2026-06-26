import React from 'react';
import {
  Globe, Users, BarChart3, Zap, Lock, MessageCircle,
  Bell, GitBranch, RefreshCw, FileText, Smartphone, Headphones
} from 'lucide-react';
import PageLayout from './PageLayout';

const FEATURES = [
  {
    category: 'Comunicación Omnichannel',
    color: 'blue',
    items: [
      {
        icon: Globe,
        title: 'Todos tus canales en un solo lugar',
        desc: 'Gestiona conversaciones de WhatsApp Business, Telegram, Facebook Messenger, Instagram DM, Email y Web Chat desde una única bandeja de entrada. Sin cambiar entre aplicaciones.',
      },
      {
        icon: Smartphone,
        title: 'WhatsApp Business API',
        desc: 'Integración oficial con la API de WhatsApp Business Cloud de Meta. Envía y recibe mensajes, imágenes, documentos y plantillas aprobadas directamente desde CONNEX.',
      },
      {
        icon: MessageCircle,
        title: 'Chat Web en tiempo real',
        desc: 'Widget de chat para tu sitio web con Socket.IO. Conexión instantánea, sin recarga de página. Compatible con cualquier sitio web con una línea de código.',
      },
    ],
  },
  {
    category: 'Gestión de Equipo',
    color: 'green',
    items: [
      {
        icon: Users,
        title: 'Gestión de agentes',
        desc: 'Crea perfiles de agentes, define roles (agente, supervisor, admin) y monitorea su estado en tiempo real: disponible, ocupado, ausente.',
      },
      {
        icon: GitBranch,
        title: 'Asignación inteligente',
        desc: 'Asigna conversaciones automáticamente por carga de trabajo, habilidades del agente o canal de origen. Reduce tiempos de respuesta y mejora la experiencia del cliente.',
      },
      {
        icon: Bell,
        title: 'Notificaciones en tiempo real',
        desc: 'Alertas instantáneas cuando llega un mensaje nuevo, cuando una conversación lleva sin respuesta más de X minutos, o cuando un cliente escala una queja.',
      },
    ],
  },
  {
    category: 'Inteligencia Artificial',
    color: 'purple',
    items: [
      {
        icon: Zap,
        title: 'Respuestas automáticas con IA',
        desc: 'Integración con la API de Claude/OpenAI para responder automáticamente consultas frecuentes. El sistema aprende de tus respuestas anteriores y mejora con el tiempo.',
      },
      {
        icon: RefreshCw,
        title: 'Base de conocimiento (RAG)',
        desc: 'Sube tus documentos, manuales y FAQ. La IA los usa como contexto para responder con precisión. Próximamente disponible en plan Business.',
      },
      {
        icon: FileText,
        title: 'Workflows de automatización',
        desc: 'Crea flujos visuales: "si el cliente pregunta X, responde Y; si lleva 2 horas sin respuesta, asigna a supervisor". Sin código. Próximamente.',
      },
    ],
  },
  {
    category: 'Analytics y Reportes',
    color: 'orange',
    items: [
      {
        icon: BarChart3,
        title: 'Dashboard en tiempo real',
        desc: 'Métricas clave actualizadas al instante: conversaciones activas, tiempo promedio de respuesta, tasa de resolución, satisfacción del cliente.',
      },
      {
        icon: Headphones,
        title: 'SLA y tiempos de respuesta',
        desc: 'Define acuerdos de nivel de servicio por canal o tipo de cliente. Recibe alertas cuando un agente está a punto de incumplir el SLA.',
      },
      {
        icon: Lock,
        title: 'CRM básico integrado',
        desc: 'Perfil completo de cada cliente: historial de conversaciones, canal preferido, etiquetas personalizadas, notas internas del equipo.',
      },
    ],
  },
];

const colorMap = {
  blue: 'text-indigo-400 bg-indigo-400/10',
  green: 'text-green-400 bg-green-400/10',
  purple: 'text-purple-400 bg-purple-400/10',
  orange: 'text-orange-400 bg-orange-400/10',
};

export default function CaracteristicasPage({ onBack }) {
  return (
    <PageLayout title="Características" onBack={onBack}>
      <div className="text-center mb-14">
        <h1 className="text-4xl font-bold text-white mb-4">Todo lo que necesita tu equipo de atención</h1>
        <p className="text-slate-400 text-lg max-w-2xl mx-auto">
          CONNEX centraliza todos tus canales de comunicación, automatiza tareas repetitivas
          y da a tu equipo las herramientas para atender mejor y más rápido.
        </p>
      </div>

      <div className="space-y-14">
        {FEATURES.map((section) => (
          <div key={section.category}>
            <h2 className={`text-xl font-bold mb-6 ${colorMap[section.color].split(' ')[0]}`}>
              {section.category}
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {section.items.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="p-5 bg-slate-800 border border-slate-700 rounded-xl hover:border-slate-500 transition"
                  >
                    <div className={`w-10 h-10 rounded-lg flex items-center justify-center mb-4 ${colorMap[section.color]}`}>
                      <Icon size={20} />
                    </div>
                    <h3 className="text-white font-semibold mb-2 text-sm leading-snug">{item.title}</h3>
                    <p className="text-slate-400 text-sm leading-relaxed">{item.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Roadmap section */}
      <div className="mt-14 p-6 bg-slate-800 border border-slate-700 rounded-2xl">
        <h2 className="text-xl font-bold text-white mb-4">En desarrollo</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {[
            '📱 App móvil para iOS y Android',
            '🤖 Bot constructor visual drag & drop',
            '📋 Módulo de PQR (Peticiones, Quejas y Reclamos) — Colombia',
            '🔗 Integración con Salesforce, HubSpot y Pipedrive',
            '🌐 Soporte para más canales: TikTok, SMS, llamadas VoIP',
            '📊 Exportación de reportes en Excel y PDF',
          ].map((item, i) => (
            <div key={i} className="flex items-center gap-2 text-slate-400 text-sm">
              <span>{item}</span>
            </div>
          ))}
        </div>
      </div>
    </PageLayout>
  );
}
