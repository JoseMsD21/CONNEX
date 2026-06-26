import React, { useState } from 'react';
import { Calendar, Clock, Tag, ArrowRight } from 'lucide-react';
import PageLayout from './PageLayout';

const POSTS = [
  {
    id: 1,
    title: 'Por qué el 67% de los clientes colombianos abandona una marca después de una mala atención',
    summary: 'Un estudio de Salesforce en Latinoamérica revela que la experiencia de atención es el segundo factor más importante en la decisión de compra, después del precio. Analizamos qué significa esto para las pymes colombianas y cómo la atención omnichannel cambia el juego.',
    content: `
La atención al cliente ya no es solo un departamento de soporte — es un diferenciador competitivo real. En mercados donde los productos y precios son similares, la experiencia del cliente decide quién se queda y quién se va.

**El problema de los canales desconectados**

La mayoría de las pequeñas y medianas empresas en Colombia atienden a sus clientes en 3 o más canales: WhatsApp personal, Instagram DM, correo electrónico, y a veces Facebook Messenger. El problema es que cada canal vive en una aplicación diferente, cada agente tiene su propio WhatsApp, y el historial del cliente desaparece cuando cambia de canal.

El resultado: el cliente tiene que repetir su problema cada vez que habla con alguien diferente.

**Lo que dicen los datos**

Según un estudio de Zendesk (2023), el 73% de los consumidores latinoamericanos espera poder contactar a una empresa a través de cualquier canal y obtener una respuesta coherente. Sin embargo, solo el 34% de las empresas tiene sus canales integrados.

**La solución omnichannel**

Una plataforma que unifique todos los canales en una sola bandeja de entrada resuelve el problema de raíz. El agente ve el historial completo del cliente sin importar desde dónde llegó el mensaje. El cliente puede empezar una conversación por WhatsApp y continuarla por email sin repetirse.

Esto no solo mejora la experiencia del cliente — reduce el tiempo promedio de resolución en un 35% y mejora la satisfacción en un 40%.
    `,
    category: 'Tendencias',
    date: '15 Mayo 2025',
    readTime: '5 min',
    author: 'Equipo CONNEX',
    featured: true,
  },
  {
    id: 2,
    title: 'Cómo configurar WhatsApp Business API para tu empresa en Colombia: guía paso a paso',
    summary: 'La API oficial de WhatsApp de Meta permite enviar y recibir mensajes de forma programática, sin límites de dispositivos y con soporte para múltiples agentes. Te explicamos el proceso de verificación y configuración desde Colombia.',
    content: `
**¿Qué es WhatsApp Business API?**

A diferencia de la app de WhatsApp Business (gratuita, para 1 dispositivo), la API de WhatsApp Business Cloud de Meta permite conectar tu número a plataformas como CONNEX y gestionar miles de conversaciones con múltiples agentes al mismo tiempo.

**Requisitos para empresas colombianas**

Para obtener acceso a la API necesitas:
1. Una cuenta de Meta Business Manager verificada
2. Un número de teléfono colombiano (puede ser fijo o móvil) que no esté registrado en WhatsApp actualmente
3. RUT o NIT de tu empresa
4. Un sitio web activo con tu número de teléfono visible

**El proceso de verificación**

Meta verifica que tu empresa sea legítima. El proceso toma entre 3 y 10 días hábiles. Una vez aprobado, recibes acceso al número de teléfono a través de la API.

**Integración con CONNEX**

Una vez tengas tus credenciales de Meta (App ID, App Secret, Access Token, Phone Number ID), puedes conectarlas en la sección de canales de CONNEX con un par de clics. Todas las conversaciones de WhatsApp aparecerán en tu bandeja unificada junto a los demás canales.
    `,
    category: 'Tutorial',
    date: '8 Mayo 2025',
    readTime: '8 min',
    author: 'Equipo CONNEX',
    featured: false,
  },
  {
    id: 3,
    title: 'IA en atención al cliente: ¿automatizar o humanizar? El equilibrio que funciona',
    summary: 'Las respuestas automáticas con inteligencia artificial pueden reducir el tiempo de primera respuesta de horas a segundos. Pero hay conversaciones que un bot no debería manejar. Te mostramos cómo encontrar el balance correcto para tu equipo.',
    content: `
**El problema del bot agresivo**

Muchas empresas implementan chatbots y los configuran para responder todo, siempre. El resultado: clientes frustrados que sienten que nadie los escucha, que terminan por llamar por teléfono o simplemente se van.

**El enfoque híbrido que funciona**

La IA es excelente para:
- Responder preguntas frecuentes (horarios, precios, estado de pedido)
- Clasificar y enrutar conversaciones al agente correcto
- Responder fuera del horario laboral con información útil
- Reducir la carga repetitiva del equipo

Los humanos son irreemplazables en:
- Quejas emocionales o situaciones de crisis
- Negociaciones y ventas consultivas
- Resolución de problemas complejos que requieren criterio
- Conversaciones donde el cliente explícitamente pide hablar con una persona

**El modelo de CONNEX**

En CONNEX implementamos lo que llamamos "IA de apoyo": la IA sugiere respuestas al agente (no las envía automáticamente), el agente las revisa y decide si enviarlas tal cual, modificarlas o escribir desde cero. Esto reduce el tiempo de respuesta sin eliminar el criterio humano.

Para conversaciones fuera de horario, la IA puede responder automáticamente con información básica y agendar un callback para cuando el equipo esté disponible.
    `,
    category: 'IA & Automatización',
    date: '28 Abril 2025',
    readTime: '6 min',
    author: 'Equipo CONNEX',
    featured: false,
  },
  {
    id: 4,
    title: 'Módulo PQR en Colombia: qué es, por qué es obligatorio y cómo automatizarlo',
    summary: 'Las Peticiones, Quejas y Reclamos (PQR) son un derecho de los consumidores colombianos establecido en la Ley 1480 de 2011. Las empresas tienen plazos legales para responder. Te explicamos cómo CONNEX ayudará a gestionar este proceso.',
    content: `
**¿Qué es una PQR?**

Una PQR (Petición, Queja o Reclamo) es un mecanismo legal que protege a los consumidores colombianos frente a empresas que prestan servicios o venden productos. Está regulada principalmente por el Estatuto del Consumidor (Ley 1480 de 2011) y la normativa de la SIC (Superintendencia de Industria y Comercio).

**Plazos legales**

- **Peticiones**: La empresa tiene hasta 15 días hábiles para responder
- **Quejas y Reclamos**: Dependen del sector; en servicios financieros son 15 días hábiles, en telecomunicaciones 15 días hábiles
- El incumplimiento puede generar sanciones ante la SIC

**El problema actual**

La mayoría de las pymes colombianas gestionan sus PQR manualmente: un formulario en papel o un correo que alguien debe revisar, clasificar y responder. Es fácil perder el rastro de los plazos.

**Lo que vendrá en CONNEX**

Estamos construyendo un módulo de PQR que:
1. Detecta automáticamente cuando una conversación es una PQR (por palabras clave o por el canal)
2. Registra la fecha de radicación y calcula el vencimiento del plazo legal
3. Envía alertas al supervisor cuando un plazo está próximo a vencer
4. Genera el acuse de recibo automático al cliente
5. Exporta el log completo para reportes ante entes de control

Disponible en plan Business — Q4 2025.
    `,
    category: 'Legal & Cumplimiento',
    date: '20 Abril 2025',
    readTime: '7 min',
    author: 'Equipo CONNEX',
    featured: false,
  },
];

const categoryColors = {
  'Tendencias': 'bg-indigo-900/30 text-indigo-400 border-indigo-700/40',
  'Tutorial': 'bg-green-900/30 text-green-400 border-green-700/40',
  'IA & Automatización': 'bg-purple-900/30 text-purple-400 border-purple-700/40',
  'Legal & Cumplimiento': 'bg-orange-900/30 text-orange-400 border-orange-700/40',
};

export default function BlogPage({ onBack }) {
  const [selectedPost, setSelectedPost] = useState(null);

  if (selectedPost) {
    const post = POSTS.find(p => p.id === selectedPost);
    return (
      <PageLayout title={post.category} onBack={() => setSelectedPost(null)}>
        <div className="mb-6">
          <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs border ${categoryColors[post.category]}`}>
            <Tag size={11} />
            {post.category}
          </span>
        </div>
        <h1 className="text-3xl font-bold text-white mb-4 leading-snug">{post.title}</h1>
        <div className="flex items-center gap-4 text-slate-500 text-sm mb-8">
          <span className="flex items-center gap-1.5"><Calendar size={13} />{post.date}</span>
          <span className="flex items-center gap-1.5"><Clock size={13} />{post.readTime} lectura</span>
          <span>{post.author}</span>
        </div>
        <div className="prose-custom text-slate-300 text-sm leading-loose space-y-4">
          {post.content.trim().split('\n').map((line, i) => {
            if (line.startsWith('**') && line.endsWith('**')) {
              return <h3 key={i} className="text-white font-bold text-base mt-6 mb-2">{line.replace(/\*\*/g, '')}</h3>;
            }
            if (line.startsWith('- ')) {
              return <li key={i} className="ml-4 list-disc text-slate-400">{line.slice(2)}</li>;
            }
            if (line.match(/^\d+\./)) {
              return <li key={i} className="ml-4 list-decimal text-slate-400">{line.replace(/^\d+\.\s/, '')}</li>;
            }
            if (!line.trim()) return null;
            return <p key={i}>{line}</p>;
          })}
        </div>
      </PageLayout>
    );
  }

  return (
    <PageLayout title="Blog" onBack={onBack}>
      <div className="text-center mb-12">
        <h1 className="text-4xl font-bold text-white mb-4">Blog CONNEX</h1>
        <p className="text-slate-400 text-lg">
          Recursos, tutoriales y tendencias sobre atención al cliente omnichannel en Colombia y Latinoamérica.
        </p>
      </div>

      {/* Featured post */}
      {POSTS.filter(p => p.featured).map(post => (
        <div
          key={post.id}
          onClick={() => setSelectedPost(post.id)}
          className="mb-8 p-6 bg-gradient-to-br from-indigo-600/10 to-slate-800 border border-indigo-500/30 rounded-2xl cursor-pointer hover:border-indigo-400/50 transition group"
        >
          <div className="flex items-center gap-2 mb-3">
            <span className="text-xs text-indigo-400 font-semibold uppercase tracking-wide">Destacado</span>
            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs border ${categoryColors[post.category]}`}>
              {post.category}
            </span>
          </div>
          <h2 className="text-xl font-bold text-white mb-3 leading-snug group-hover:text-indigo-300 transition">{post.title}</h2>
          <p className="text-slate-400 text-sm leading-relaxed mb-4">{post.summary}</p>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4 text-slate-500 text-xs">
              <span className="flex items-center gap-1"><Calendar size={11} />{post.date}</span>
              <span className="flex items-center gap-1"><Clock size={11} />{post.readTime} lectura</span>
            </div>
            <span className="flex items-center gap-1 text-indigo-400 text-xs group-hover:gap-2 transition-all">
              Leer artículo <ArrowRight size={13} />
            </span>
          </div>
        </div>
      ))}

      {/* Other posts */}
      <div className="space-y-4">
        {POSTS.filter(p => !p.featured).map(post => (
          <div
            key={post.id}
            onClick={() => setSelectedPost(post.id)}
            className="p-5 bg-slate-800 border border-slate-700 rounded-xl cursor-pointer hover:border-slate-500 transition group"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex-1">
                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs border mb-2 ${categoryColors[post.category]}`}>
                  {post.category}
                </span>
                <h3 className="text-white font-semibold text-sm mb-2 leading-snug group-hover:text-indigo-300 transition">
                  {post.title}
                </h3>
                <p className="text-slate-500 text-xs leading-relaxed line-clamp-2">{post.summary}</p>
              </div>
              <ArrowRight size={16} className="text-slate-600 group-hover:text-indigo-400 transition shrink-0 mt-1" />
            </div>
            <div className="flex items-center gap-3 text-slate-600 text-xs mt-3">
              <span className="flex items-center gap-1"><Calendar size={11} />{post.date}</span>
              <span className="flex items-center gap-1"><Clock size={11} />{post.readTime} lectura</span>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-10 text-center">
        <p className="text-slate-600 text-sm">Próximamente: suscripción al newsletter y más artículos semanales.</p>
      </div>
    </PageLayout>
  );
}
