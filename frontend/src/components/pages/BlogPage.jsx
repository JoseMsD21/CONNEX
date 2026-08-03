import React, { useState } from 'react';
import { Calendar, Clock, Tag, ArrowRight, TrendingUp, BookOpen, Sparkles, Scale } from 'lucide-react';
import PageLayout from './PageLayout';
import useSEO from '../../hooks/useSEO';

const CATEGORY_ALL = 'Todas';
const BLOG_LIST_SEO_DESCRIPTION =
  'Artículos sobre atención al cliente omnichannel, WhatsApp Business API, inteligencia artificial aplicada al soporte y cumplimiento normativo (PQR) para empresas colombianas y latinoamericanas.';
// ArticleView has no dedicated route — selecting a post is client-side state,
// not a URL change — so its canonical/og:url still points at /blog (the
// actual browsable address) even though title/description reflect the post.
const BLOG_URL_PATH = '/blog';

// NOTE: BlogPage has no backend — POSTS is a hardcoded array of 4 real,
// researched articles (not lorem ipsum). The 4 categories below are the
// real taxonomy already used by those posts, not invented placeholders.
// If a CMS/blog backend is added later, that's a new backlog item — out of
// scope for UX-APP-03 (see docs/ux-specs/UX_SPEC_PUBLIC_PAGES.md §C).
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
    summary: 'Las Peticiones, Quejas y Reclamos (PQR) son un derecho de los consumidores colombianos establecido en la Ley 1480 de 2011. Las empresas tienen plazos legales para responder. Te explicamos cómo CONNEX ayuda a gestionar este proceso.',
    content: `
**¿Qué es una PQR?**

Una PQR (Petición, Queja o Reclamo) es un mecanismo legal que protege a los consumidores colombianos frente a empresas que prestan servicios o venden productos. Está regulada principalmente por el Estatuto del Consumidor (Ley 1480 de 2011) y la normativa de la SIC (Superintendencia de Industria y Comercio).

**Plazos legales**

- **Peticiones**: La empresa tiene hasta 15 días hábiles para responder
- **Quejas y Reclamos**: Dependen del sector; en servicios financieros son 15 días hábiles, en telecomunicaciones 15 días hábiles
- El incumplimiento puede generar sanciones ante la SIC

**El problema actual**

La mayoría de las pymes colombianas gestionan sus PQR manualmente: un formulario en papel o un correo que alguien debe revisar, clasificar y responder. Es fácil perder el rastro de los plazos.

**El módulo de PQR en CONNEX**

CONNEX incluye un módulo de PQR que registra la fecha de radicación, calcula el vencimiento del plazo legal, permite agregar notas internas de seguimiento y mantiene el historial completo del ticket para reportes ante entes de control.
    `,
    category: 'Legal & Cumplimiento',
    date: '20 Abril 2025',
    readTime: '7 min',
    author: 'Equipo CONNEX',
    featured: false,
  },
];

const CATEGORIES = [
  { label: 'Tendencias', icon: TrendingUp, colors: 'bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 border-indigo-200 dark:border-indigo-700/40' },
  { label: 'Tutorial', icon: BookOpen, colors: 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-700/40' },
  { label: 'IA & Automatización', icon: Sparkles, colors: 'bg-violet-50 dark:bg-violet-900/30 text-violet-600 dark:text-violet-400 border-violet-200 dark:border-violet-700/40' },
  { label: 'Legal & Cumplimiento', icon: Scale, colors: 'bg-amber-50 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400 border-amber-200 dark:border-amber-700/40' },
];

function categoryMeta(label) {
  return CATEGORIES.find((c) => c.label === label);
}

function categoryCount(label) {
  if (label === CATEGORY_ALL) return POSTS.length;
  return POSTS.filter((p) => p.category === label).length;
}

function sidebarItemClassName(isActive) {
  const base = 'w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm transition-colors';
  return isActive
    ? `${base} bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-semibold`
    : `${base} text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800`;
}

function chipClassName(isActive) {
  const base = 'px-3 py-1.5 rounded-full text-xs whitespace-nowrap transition-colors';
  return isActive
    ? `${base} bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-semibold`
    : `${base} bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700`;
}

function CategorySidebarDesktop({ selected, onSelect }) {
  const items = [{ label: CATEGORY_ALL }, ...CATEGORIES];
  return (
    <nav className="hidden lg:block w-56 shrink-0" aria-label="Filtrar por categoría">
      <div className="space-y-1">
        {items.map((item) => (
          <button
            key={item.label}
            type="button"
            aria-pressed={selected === item.label}
            onClick={() => onSelect(item.label)}
            className={sidebarItemClassName(selected === item.label)}
          >
            <span>{item.label}</span>
            <span className="text-xs text-slate-400 dark:text-slate-500">{categoryCount(item.label)}</span>
          </button>
        ))}
      </div>
    </nav>
  );
}

function CategoryChipsMobile({ selected, onSelect }) {
  const items = [{ label: CATEGORY_ALL }, ...CATEGORIES];
  return (
    <div className="lg:hidden flex gap-2 overflow-x-auto pb-2 mb-6" aria-label="Filtrar por categoría">
      {items.map((item) => (
        <button
          key={item.label}
          type="button"
          aria-pressed={selected === item.label}
          onClick={() => onSelect(item.label)}
          className={chipClassName(selected === item.label)}
        >
          {item.label} · {categoryCount(item.label)}
        </button>
      ))}
    </div>
  );
}

// Cards are fully clickable and keyboard-operable (role="button" + onKeyDown)
// — the previous implementation only had onClick on a <div>, unreachable by
// keyboard. Fixed here per UX_SPEC_PUBLIC_PAGES.md §C accessibility notes.
function useCardKeyboardActivation(onActivate) {
  return (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onActivate();
    }
  };
}

function PostThumbnail({ category }) {
  const meta = categoryMeta(category);
  const Icon = meta.icon;
  return (
    <div className="h-32 rounded-t-xl bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center">
      <Icon size={32} className="text-white/90" aria-hidden="true" />
    </div>
  );
}

function FeaturedPostCard({ post, onOpen }) {
  const meta = categoryMeta(post.category);
  const handleKeyDown = useCardKeyboardActivation(() => onOpen(post.id));
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onOpen(post.id)}
      onKeyDown={handleKeyDown}
      className="mb-8 p-6 bg-gradient-to-br from-indigo-50 to-white dark:from-indigo-600/10 dark:to-slate-800 border border-indigo-200 dark:border-indigo-500/30 rounded-2xl cursor-pointer hover:border-indigo-400/50 transition-colors group"
    >
      <div className="flex items-center gap-2 mb-3">
        <span className="text-xs text-indigo-600 dark:text-indigo-400 font-semibold uppercase tracking-wide">Destacado</span>
        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs border ${meta.colors}`}>{post.category}</span>
      </div>
      <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-3 leading-snug group-hover:text-indigo-600 dark:group-hover:text-indigo-300 transition-colors">
        {post.title}
      </h2>
      <p className="text-slate-500 dark:text-slate-400 text-sm leading-relaxed mb-4">{post.summary}</p>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4 text-slate-500 dark:text-slate-500 text-xs">
          <span className="flex items-center gap-1"><Calendar size={11} />{post.date}</span>
          <span className="flex items-center gap-1"><Clock size={11} />{post.readTime} lectura</span>
        </div>
        <span className="flex items-center gap-1 text-indigo-600 dark:text-indigo-400 text-xs">
          Leer artículo <ArrowRight size={13} className="group-hover:translate-x-0.5 transition-transform" />
        </span>
      </div>
    </div>
  );
}

function PostCard({ post, onOpen }) {
  const meta = categoryMeta(post.category);
  const handleKeyDown = useCardKeyboardActivation(() => onOpen(post.id));
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onOpen(post.id)}
      onKeyDown={handleKeyDown}
      className="cursor-pointer group rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-500 transition-colors"
    >
      <PostThumbnail category={post.category} />
      <div className="p-5 rounded-b-xl">
        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs border mb-2 ${meta.colors}`}>{post.category}</span>
        <h3 className="text-slate-900 dark:text-white font-semibold text-sm mb-2 leading-snug line-clamp-2 group-hover:text-indigo-600 dark:group-hover:text-indigo-300 transition-colors">
          {post.title}
        </h3>
        <p className="text-slate-500 dark:text-slate-400 text-xs leading-relaxed line-clamp-2 mb-3">{post.summary}</p>
        <div className="flex items-center gap-3 text-slate-400 dark:text-slate-500 text-xs">
          <span className="flex items-center gap-1"><Calendar size={11} />{post.date}</span>
          <span className="flex items-center gap-1"><Clock size={11} />{post.readTime} lectura</span>
          <ArrowRight size={13} className="ml-auto group-hover:translate-x-0.5 transition-transform" aria-hidden="true" />
        </div>
      </div>
    </div>
  );
}

function ArticleBody({ content }) {
  return (
    <div className="prose-custom text-slate-700 dark:text-slate-300 text-sm leading-loose space-y-4">
      {content.trim().split('\n').map((line, i) => {
        if (line.startsWith('**') && line.endsWith('**')) {
          return <h3 key={i} className="text-slate-900 dark:text-white font-bold text-base mt-6 mb-2">{line.replace(/\*\*/g, '')}</h3>;
        }
        if (line.startsWith('- ')) {
          return <li key={i} className="ml-4 list-disc text-slate-500 dark:text-slate-400">{line.slice(2)}</li>;
        }
        if (line.match(/^\d+\./)) {
          return <li key={i} className="ml-4 list-decimal text-slate-500 dark:text-slate-400">{line.replace(/^\d+\.\s/, '')}</li>;
        }
        if (!line.trim()) return null;
        return <p key={i}>{line}</p>;
      })}
    </div>
  );
}

function ArticleView({ post, onBackToList, onBack }) {
  const meta = categoryMeta(post.category);
  const seoTags = useSEO({
    title: post.title,
    description: post.summary,
    url: BLOG_URL_PATH,
  });

  return (
    <PageLayout title={post.category} onBack={onBack} wide>
      {seoTags}
      <button onClick={onBackToList} className="text-indigo-600 dark:text-indigo-400 text-sm mb-6 hover:underline">
        ← Volver al blog
      </button>
      <div className="mb-6">
        <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs border ${meta.colors}`}>
          <Tag size={11} />
          {post.category}
        </span>
      </div>
      <h1 className="text-3xl font-bold text-slate-900 dark:text-white mb-4 leading-snug">{post.title}</h1>
      <div className="flex items-center gap-4 text-slate-500 dark:text-slate-500 text-sm mb-8">
        <span className="flex items-center gap-1.5"><Calendar size={13} />{post.date}</span>
        <span className="flex items-center gap-1.5"><Clock size={13} />{post.readTime} lectura</span>
        <span>{post.author}</span>
      </div>
      <ArticleBody content={post.content} />
    </PageLayout>
  );
}

function BlogListView({ selectedCategory, onSelectCategory, onOpenPost, onBack }) {
  const showFeatured = POSTS.some((p) => p.featured && (selectedCategory === CATEGORY_ALL || p.category === selectedCategory));
  const featuredPost = POSTS.find((p) => p.featured);
  const gridPosts = POSTS.filter((p) => {
    const matchesCategory = selectedCategory === CATEGORY_ALL || p.category === selectedCategory;
    const isShownAsFeatured = showFeatured && p.featured;
    return matchesCategory && !isShownAsFeatured;
  });
  const seoTags = useSEO({
    title: 'Blog',
    description: BLOG_LIST_SEO_DESCRIPTION,
    url: BLOG_URL_PATH,
  });

  return (
    <PageLayout title="Blog" onBack={onBack} wide>
      {seoTags}
      <div className="text-center mb-12">
        <h1 className="text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white mb-4">Blog CONNEX</h1>
        <p className="text-slate-500 dark:text-slate-400 text-lg">
          Recursos, tutoriales y tendencias sobre atención al cliente omnichannel en Colombia y Latinoamérica.
        </p>
      </div>

      <CategoryChipsMobile selected={selectedCategory} onSelect={onSelectCategory} />

      <div className="flex flex-col lg:flex-row gap-8">
        <CategorySidebarDesktop selected={selectedCategory} onSelect={onSelectCategory} />
        <div className="flex-1 min-w-0">
          {showFeatured && <FeaturedPostCard post={featuredPost} onOpen={onOpenPost} />}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            {gridPosts.map((post) => (
              <PostCard key={post.id} post={post} onOpen={onOpenPost} />
            ))}
          </div>
          <div className="mt-10 text-center">
            <p className="text-slate-400 dark:text-slate-600 text-sm">Próximamente: suscripción al newsletter y más artículos semanales.</p>
          </div>
        </div>
      </div>
    </PageLayout>
  );
}

export default function BlogPage({ onBack }) {
  const [selectedPostId, setSelectedPostId] = useState(null);
  const [selectedCategory, setSelectedCategory] = useState(CATEGORY_ALL);

  if (selectedPostId) {
    const post = POSTS.find((p) => p.id === selectedPostId);
    return <ArticleView post={post} onBackToList={() => setSelectedPostId(null)} onBack={onBack} />;
  }

  return (
    <BlogListView
      selectedCategory={selectedCategory}
      onSelectCategory={setSelectedCategory}
      onOpenPost={setSelectedPostId}
      onBack={onBack}
    />
  );
}
