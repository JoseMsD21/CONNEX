# UX Spec — VISUAL-06: respond.io Feature Parity (Landing avanzada)

> ✅ **Implementado** — ver `docs/COMPLETED.md`.

**Versión:** 1.0
**Fecha:** 2026-07-09
**Autor:** Senior Product Designer, CONNEX
**Destino:** `frontend--dev--connex`
**Contexto:** Expande `docs/ux-specs/UX_SPEC_VISUAL_IDENTITY.md` §7, que solo tenía una primera pasada de la idea. Este documento es la versión ejecutable — clases Tailwind exactas, mecánica de interacción, datos placeholder y decisiones de arquitectura de props. VISUAL-01 a VISUAL-05 están cerrados; este es el último sprint de la serie de identidad visual.

**Regla de lectura obligatoria antes de implementar:** este documento asume que ya leíste `frontend/src/components/landing/*.jsx` actual (HeroSection, HeroCopy, HeroCtas, ChannelPills, ClientLogosBar, StatsSection, FeaturesSection, FaqSection, CtaBanner, LandingFooter, LandingNav) y `frontend/src/index.css`. Todas las decisiones de abajo reutilizan patrones ya establecidos ahí — se referencian explícitamente en cada sección.

---

## 0. Resumen de decisiones de flujo (léelo antes de todo lo demás)

### 0.1 Orden final de secciones en `Landing.jsx`

```
[AnnouncementBar]  ← fixed, fuera del flujo de secciones, encima de todo
LandingNav
HeroSection
ClientLogosBar
StatsSection
FeaturesSection
HowItWorksSection
IntegrationsSection
TestimonialsSection   ← NUEVO
CaseStudiesSection    ← NUEVO
FaqSection
CtaBanner
LandingFooter
[DemoVideoModal]   ← overlay, fuera del flujo de secciones, renderizado al final del árbol
```

**Justificación de la posición de `CaseStudiesSection`:** va inmediatamente después de Testimonios y antes de FAQ. La progresión narrativa de la página ya es "confianza amplia → prueba cuantificada → producto → confianza profunda → objeciones → conversión": Logos (amplio) → Stats (cuantificado) → Features/HowItWorks/Integrations (producto) → Testimonios (muchas voces, prueba rápida) → **Casos de éxito (pocas cuentas, prueba profunda con métrica)** → FAQ (resuelve objeciones residuales) → CTA final (convierte). Casos de éxito es un escalón de profundidad justo antes de que el visitante decida objetar (FAQ) o convertir (CTA) — no tiene sentido antes de Testimonios (rompería el ritmo "amplio→profundo") ni después de FAQ (diluiría el cierre hacia el CTA).

### 0.2 Cambios de arquitectura de props en `Landing.jsx`

`Landing.jsx` pasa a manejar 2 piezas de estado nuevas, ninguna de las cuales tenían los subcomponentes hasta ahora (todos eran estáticos sin estado propio):

```
const [isAnnouncementBarVisible, setIsAnnouncementBarVisible] = useState(
  () => sessionStorage.getItem('connex_bar_closed') !== 'true'
);
const [isDemoVideoOpen, setIsDemoVideoOpen] = useState(false);
```

- `scrollToFeaturesSection` (ya existe en `Landing.jsx`, module-level) **se reasigna**: deja de pasarse a `HeroSection` y pasa a usarse como el `onCtaClick` de `AnnouncementBar`. Motivo en §1.
- `HeroSection` dejará de recibir `onScrollToFeatures` y en su lugar recibe `onOpenDemoVideo={() => setIsDemoVideoOpen(true)}`. Este cambio se propaga por la cadena `HeroSection → HeroCopy → HeroCtas` reemplazando la prop en las 3 firmas.
- El comentario existente en `HeroCtas.jsx` ("onEnter must stay wired exactly...") protege únicamente `onEnter` — **no** protege `onScrollToFeatures`, así que cambiar el handler del botón "Ver demo en vivo" no viola esa regla. Vale la pena dejar un comentario nuevo en su lugar explicando que ahora abre el modal.

---

## 1. AnnouncementBar.jsx (NUEVO)

### Objetivo UX
Anunciar una novedad de producto sin robarle protagonismo al Hero, y desaparecer permanentemente para esa sesión del navegador en cuanto el usuario la cierra.

### Layout y Estructura

```
┌──────────────────────────────────────────────────────────┐
│ h-10 (40px) · bg-indigo-600 · fixed top-0 inset-x-0 · z-[60]│
│      ✨ CONNEX v2 ya disponible — Ver novedades      [X]   │
└──────────────────────────────────────────────────────────┘
┌──────────────────────────────────────────────────────────┐
│ LandingNav · fixed inset-x-0 · z-50 · top: 40px o 0px      │ ← se desplaza, no lo empuja el flujo
├──────────────────────────────────────────────────────────┤
│ HeroSection · pt-28 md:pt-36 (sin cambios)                 │
```

### Cómo afecta al Nav (decisión de arquitectura)

`LandingNav` hoy es `fixed w-full z-50` sin `top` explícito (su posición estática al ser el primer hijo del árbol coincide visualmente con `top: 0`, pero no está declarado). Con la barra, **el Nav se desplaza hacia abajo** (no "la barra empuja el contenido" en el sentido de ocupar espacio de flujo) — decisión tomada por ser la que menos archivos toca:

- `AnnouncementBar` es `fixed top-0 inset-x-0 z-[60]` (siempre pegada al borde real del viewport, por encima del Nav).
- `LandingNav` cambia su className de `fixed w-full z-50 ...` a `fixed w-full z-50 top-0 transition-[top] duration-300 ease-out ...` (agrega `top-0` explícito + la transición), y recibe una nueva prop `announcementBarVisible` que controla un `style={{ top: announcementBarVisible ? ANNOUNCEMENT_BAR_HEIGHT_PX : 0 }}` inline (el offset en píxeles no se puede expresar con una clase Tailwind estática porque depende de estado).
- **No se toca el padding de `HeroSection`** (`pt-28 md:pt-36`). Verificación numérica: nav (`h-16`=64px) + barra (`h-10`=40px) = 104px de elementos fijos apilados en el caso más ajustado (mobile). `pt-28` = 112px, deja 8px de margen. En `md:` el padding sube a 144px con más margen aún. Si en QA visual a 320-375px de ancho se ve apretado, ajustar `pt-28` a `pt-32` (128px) — pero como spec de partida, no cambiar `HeroSection.jsx`.
- `MobileNavDrawer` no requiere cambios: es hijo de `<nav>`, hereda el desplazamiento automáticamente.

### Especificación de componentes

**Constantes (definidas y exportadas en `AnnouncementBar.jsx`, importadas por `LandingNav.jsx` — evita duplicar el número mágico, regla DRY del proyecto):**
```
export const ANNOUNCEMENT_BAR_HEIGHT_PX = 40;
const ANNOUNCEMENT_BAR_STORAGE_KEY = 'connex_bar_closed';
```

**Contenedor:**
- Clases: `fixed top-0 inset-x-0 z-[60] h-10 bg-indigo-600 flex items-center justify-center px-4 sm:px-6`
- Sin variantes `dark:` — igual que `CtaBanner.jsx`, es una franja de marca sólida, no una superficie que respete tema.
- Contenido interno: `relative w-full max-w-7xl mx-auto flex items-center justify-center` (el `relative` es para poder anclar el botón de cierre con `absolute`).

**Copy + CTA (botón, no Link — reutiliza `scrollToFeaturesSection` que Landing.jsx le pasa como `onCtaClick`, ver §0.2):**
- Ícono: `Sparkles` de `lucide-react`, `size={14}`, `className="shrink-0 text-white"`.
- Texto desktop (`sm:` en adelante, visible con `hidden sm:inline`): `"CONNEX v2 ya disponible — Ver novedades"`
- Texto mobile (visible con `sm:hidden`): `"CONNEX v2 ya disponible"` (se omite el "— Ver novedades" para no wrappear en pantallas de 320px; el botón entero sigue siendo clickeable).
- Clases del botón: `flex items-center gap-2 text-xs sm:text-sm font-medium text-white hover:underline underline-offset-2 truncate max-w-[calc(100%-2.5rem)]`
- **Justificación de destino:** no existe una página `/novedades` real. Siguiendo el mismo precedente honesto que el botón "Ver demo en vivo" tenía antes de este sprint (comentario `AUDIT-MEDIO-03(a)` en `Landing.jsx`: sin ruta dedicada, apunta a algo real en vez de inventar una URL), el CTA de la barra reutiliza `scrollToFeaturesSection` — no inventa una ruta de changelog inexistente.

**Botón de cierre:**
- Ícono `X` de `lucide-react`, `size={16}`.
- Clases: `absolute right-0 sm:right-2 p-1.5 rounded-md text-white/80 hover:text-white hover:bg-white/10 transition-colors`
- `aria-label="Cerrar anuncio"`
- `onClick`: `sessionStorage.setItem(ANNOUNCEMENT_BAR_STORAGE_KEY, 'true')` + `onClose()` (prop que Landing.jsx usa para `setIsAnnouncementBarVisible(false)`).

**Estado vacío / no aplica** (no tiene fetch ni datos remotos).

**Animación de entrada/salida:**
- Envolver en `<AnimatePresence>` (import de `framer-motion`, mismo patrón que `FaqSection.jsx`).
- `motion.div` del contenedor: `initial={{ y: -40, opacity: 0 }}` `animate={{ y: 0, opacity: 1 }}` `exit={{ y: -40, opacity: 0 }}` `transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}`.
- Como el estado inicial de `isAnnouncementBarVisible` se calcula de forma síncrona vía lazy initializer de `useState` leyendo `sessionStorage`, no hay flash de la barra en el primer render (la app es CSR pura, sin SSR).

### Flujo de interacción
1. Primera visita en la sesión (sin `connex_bar_closed` en `sessionStorage`) → barra visible desde el primer render, Nav con `top: 40px`.
2. Usuario hace clic en el copy → scroll suave a `#features` (mismo comportamiento que tenía el botón de demo).
3. Usuario hace clic en `X` → `sessionStorage` se escribe inmediatamente (optimistic, sin llamada a red) → barra sale con `exit` animation → Nav anima su `top` de 40px a 0px en 300ms.
4. Recarga de página en la misma sesión de navegador → barra no vuelve a aparecer (persistida vía `sessionStorage`, se limpia sola al cerrar la pestaña/navegador, por diseño — es un anuncio, no una preferencia permanente).

### Accesibilidad
- El botón de cierre necesita `aria-label="Cerrar anuncio"` (no tiene texto visible, solo el ícono `X`).
- Contraste texto blanco sobre `indigo-600` (#4F46E5): ratio ≈ 6.3:1, cumple AA para texto normal.
- El botón de CTA es un `<button>` real (no un `<div onClick>`), navegable por teclado con `Tab` + `Enter`.

---

## 2. TestimonialsSection.jsx (NUEVO)

### Objetivo UX
Convencer con voces reales (ficticias por ahora, ver §7) en el menor espacio posible, con una mecánica de carrusel que funciona igual de bien con mouse, touch y teclado.

### Layout y Estructura

```
Desktop (lg: 1024px+):
┌─────────────────────────────────────────────────────────┐
│              Lo que dicen nuestros clientes               │
│              Equipos reales, resultados reales             │
│                                                             │
│  (‹)   ┌──────────┐  ┌──────────┐  ┌──────────┐   (›)     │
│        │  Card 1  │  │  Card 2  │  │  Card 3  │            │
│        └──────────┘  └──────────┘  └──────────┘            │
│                                                             │
│              ● ○ ○ ○ ○ ○  (6 dots)                          │
└─────────────────────────────────────────────────────────┘

Mobile (<1024px): 1 card visible, mismos dots, sin flechas.
```

### Mecánica del carrusel (ventana deslizante sobre 6 testimonios fijos)

Evita la trampa de un track continuo con matemática de fracciones de ancho dependiente de breakpoint (frágil). En su lugar: **ventana deslizante** — se renderizan solo las cards visibles en cada momento, calculadas a partir de un índice único.

- `TESTIMONIALS` = array de 6 objetos (ver §7).
- Hook `useIsDesktopViewport()`: usa `window.matchMedia('(min-width: 1024px)')` — el proyecto ya soporta testear esto (`window.matchMedia` está stubbeado en el setup de tests desde VISUAL-04, ver `162dc79`), así que es un patrón ya validado en este codebase, no uno nuevo y riesgoso.
- `visibleCount = isDesktop ? 3 : 1`.
- `[activeIndex, direction]` como par de estado (patrón estándar de Framer Motion para carruseles con dirección — necesario para que la animación de entrada sepa de qué lado deslizar la card nueva).
- Cards visibles = ventana de `visibleCount` testimonios empezando en `activeIndex`, con wraparound: `visible[i] = TESTIMONIALS[(activeIndex + i) % 6]`.
- **Avance por dot:** clic en el dot `i` → `setActiveIndex(i)`, `direction` se calcula comparando `i` con el índice previo.
- **Auto-advance:** `setInterval` cada `5000` ms → `activeIndex = (activeIndex + 1) % 6`, `direction = 1`. Se limpia y reinicia el intervalo cuando cambia `isPaused`.
- **Pausa en hover:** `onMouseEnter` del contenedor de cards → `setIsPaused(true)`; `onMouseLeave` → `setIsPaused(false)`. El efecto que arma el `setInterval` depende de `isPaused` en su array de dependencias.
- **Drag:** el contenedor de cards visibles es un `motion.div` con `drag="x"` `dragElastic={0.2}` `dragConstraints={{ left: 0, right: 0 }}` (rebota, no se desplaza permanentemente con el drag — el cambio de índice ocurre solo al soltar). `onDragEnd={(e, info) => { if (info.offset.x < -80) goToNext(); else if (info.offset.x > 80) goToPrev(); }}` — umbral de **80px**.
- **Flechas prev/next (desktop, `hidden lg:flex`):** necesarias por accesibilidad — el gesto de drag no es operable por teclado ni por lectores de pantalla, así que las flechas son el mecanismo accesible equivalente, no un extra decorativo.
  - Clases: `absolute top-1/2 -translate-y-1/2 -left-5 (o -right-5) w-9 h-9 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-sm flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:border-indigo-300 dark:hover:border-indigo-500 transition-colors`
  - Íconos: `ChevronLeft` / `ChevronRight` de `lucide-react`, `size={18}`.
  - `aria-label="Testimonio anterior"` / `aria-label="Testimonio siguiente"`.
- **Animación de transición entre índices:** envolver el grupo de cards visibles en `<AnimatePresence mode="popLayout" custom={direction}>` con `key={activeIndex}`. Variants:
  ```
  hidden: (dir) => ({ opacity: 0, x: dir > 0 ? 40 : -40 }),
  visible: { opacity: 1, x: 0 },
  exit: (dir) => ({ opacity: 0, x: dir > 0 ? -40 : 40 }),
  ```
  `transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}` — mismo `ease` que el resto de la landing (`FeaturesSection`, `IntegrationsSection`).

### Especificación de componentes

**Contenedor de sección:**
- Clases: `py-16 md:py-20 px-4 sm:px-6 bg-white dark:bg-slate-900`
- `<h2 className="text-3xl md:text-4xl font-bold text-center text-slate-900 dark:text-white">Lo que dicen nuestros clientes</h2>`
- `<p className="mt-3 text-center text-slate-500 dark:text-slate-400">Equipos reales, resultados reales</p>`
- Carrusel envuelto en `max-w-5xl mx-auto mt-12 relative` (el `relative` ancla las flechas).

**Card individual:**
- Clases: `bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-6 flex flex-col h-full`
- Contenedor padre de las cards visibles en desktop: `flex gap-6 items-stretch` (cada card `flex-1` para altura pareja); en mobile: card única `w-full`.
- Ícono de comilla: `<Quote size={28} className="text-indigo-200 dark:text-indigo-900/50 mb-3" aria-hidden="true" />` (lucide-react, decorativo — reemplaza comillas literales).
- Quote: `<p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed flex-1">{quote}</p>` — **sin cursiva** (se prefiere legibilidad de párrafo corto a la convención tipográfica original de la spec base).
- Separador: `<div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-700/60">` envolviendo la fila de avatar.
- Fila de avatar: `flex items-center gap-3`.
  - Avatar: `w-11 h-11 rounded-full flex items-center justify-center text-white font-semibold text-sm shrink-0 bg-gradient-to-br {gradientClass}` con iniciales (primera letra del nombre + primera letra del apellido). `gradientClass` rota entre 6 combinaciones fijas dentro de la paleta indigo/violet ya aprobada por el sistema de diseño (no introduce colores nuevos):
    ```
    from-indigo-500 to-indigo-700
    from-violet-500 to-indigo-600
    from-indigo-400 to-violet-600
    from-indigo-600 to-violet-500
    from-violet-400 to-indigo-500
    from-indigo-500 to-violet-400
    ```
  - Nombre: `text-sm font-semibold text-slate-900 dark:text-white`
  - Rol · Empresa: `text-xs text-slate-500 dark:text-slate-400` (formato `"{rol} · {empresa}"`)

**Dots:**
- Contenedor: `flex items-center justify-center gap-2 mt-8`
- Dot inactivo: `w-2 h-2 rounded-full bg-slate-300 dark:bg-slate-600 transition-all duration-200`
- Dot activo: `w-6 h-2 rounded-full bg-indigo-600 transition-all duration-200` (se alarga en vez de solo cambiar de color — más legible el estado activo).
- Cada dot es `<button aria-label={`Ir al testimonio ${i + 1}`} onClick={() => goTo(i)} />`.

**Sin estado de carga/error** — datos estáticos, no hay fetch.

### Flujo de interacción
1. Al entrar en viewport (`whileInView`, mismo patrón `SCROLL_VIEWPORT = { once: true, margin: '-50px' }` que el resto de secciones), el carrusel hace fade-in una sola vez; el auto-advance empieza a correr desde el montaje del componente, independientemente de si ya se vio o no (evita que el usuario nunca vea el auto-advance si hace scroll lento).
2. Auto-advance cada 5000ms mientras el mouse no esté sobre el carrusel.
3. Hover → pausa. Mouse leave → reanuda desde cero (no retoma el tiempo restante, reinicia el conteo completo de 5000ms).
4. Drag, flechas o dots → cambian `activeIndex` inmediatamente (sin esperar animación previa a terminar; si el usuario interactúa a mitad de una transición, Framer Motion interrumpe limpiamente gracias a `AnimatePresence`).

### Accesibilidad
- Las flechas y los dots son elementos `<button>` reales con `aria-label` — el carrusel es completamente operable sin mouse.
- El drag es un extra táctil/mouse, nunca el único mecanismo.
- Contraste de quote (`text-slate-600` sobre `bg-white`): cumple AA. En dark, `text-slate-300` sobre `bg-slate-800`: cumple AA.

---

## 3. CaseStudiesSection.jsx (NUEVO)

### Objetivo UX
Dar prueba cuantificada y profunda (una métrica grande + una voz de liderazgo) para las 2 cuentas ficticias más "flagship", justo antes de que el visitante llegue a FAQ.

### Layout y Estructura

```
Desktop:
┌───────────────────────────┐  ┌───────────────────────────┐
│ [Tile] Nortex               │  │ [Tile] Aurora Retail        │
│  Tecnología                 │  │  Retail / E-commerce        │
│                              │  │                              │
│        3.2x                 │  │        -68%                 │
│  más conversaciones/agente  │  │  en tiempo de 1ra respuesta │
│                              │  │                              │
│  " Quote del CTO... "       │  │  " Quote del CTO... "       │
│  — Nombre, Cargo             │  │  — Nombre, Cargo             │
│                              │  │                              │
│  Ver caso completo → (inact)│  │  Ver caso completo → (inact)│
└───────────────────────────┘  └───────────────────────────┘
```

Grid: `grid grid-cols-1 lg:grid-cols-2 gap-6` (1 columna en mobile/tablet, 2 en desktop — 2 cards totales = exactamente 1 fila en desktop, cumpliendo "2 cards horizontales").

### Especificación de componentes

**Contenedor de sección:**
- Clases: `py-16 md:py-20 px-4 sm:px-6 bg-slate-50 dark:bg-slate-800/50` (fondo tintado, igual recurso que `ClientLogosBar` para crear ritmo alternado entre secciones blancas).
- `<h2 className="text-3xl md:text-4xl font-bold text-center text-slate-900 dark:text-white">Casos de éxito</h2>`
- `<p className="mt-3 text-center text-slate-500 dark:text-slate-400">Resultados reales de equipos que ya confían en CONNEX</p>`
- Grid envuelto en `max-w-5xl mx-auto mt-12`.

**Card individual:**
- Clases: `bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-6 sm:p-8 flex flex-col sm:flex-row gap-6 items-start`
- **Columna logo/empresa** (`shrink-0 sm:w-32`):
  - Tile: `w-14 h-14 rounded-xl bg-indigo-50 dark:bg-indigo-900/20 flex items-center justify-center` con `<Building2 size={26} className="text-indigo-600 dark:text-indigo-400" />` (lucide-react — mismo lenguaje visual que los ícono-tile de `FeaturesSection`; no hay logo real, así que se usa un ícono genérico en vez de inventar un logotipo).
  - Nombre empresa: `text-sm font-bold text-slate-900 dark:text-white mt-2`
  - Industria: `text-xs text-slate-400 dark:text-slate-500 mt-0.5`
- **Columna contenido** (`flex-1`):
  - Métrica: `text-4xl sm:text-5xl font-bold bg-gradient-to-r from-indigo-600 to-indigo-400 bg-clip-text text-transparent` (idéntico tratamiento al número grande de `StatsSection.jsx` — reutiliza el mismo "lenguaje de métrica" ya establecido).
  - Label de la métrica: `text-sm font-medium text-slate-500 dark:text-slate-400 mt-1`
  - Quote: `<Quote size={20} className="text-indigo-200 dark:text-indigo-900/50 mt-4 mb-1" aria-hidden="true" />` + `<p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{quote}</p>`
  - Atribución: `<p className="mt-3 text-xs font-medium text-slate-500 dark:text-slate-400">— {nombre}, {cargo}</p>`
  - Link "Ver caso completo →": **inactivo** (ver justificación abajo). Clases idénticas al patrón `DisabledLink` ya existente en `LandingFooter.jsx`: `mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-600 dark:text-indigo-400 opacity-50 cursor-not-allowed pointer-events-none` + `aria-disabled="true"`, ícono `ArrowRight size={16}`.

**Justificación del link inactivo:** no existen páginas de detalle de caso de éxito (serían URLs inventadas describiendo empresas ficticias con lujo de detalle — cruza la línea de honestidad que el proyecto ya trazó en `LandingFooter.jsx` para "Documentación", "Carreras", "GDPR"). Se mantiene visible pero deshabilitado (mismo patrón exacto que esos 3 links) en vez de ocultarlo, para señalar "esto viene después" sin fingir que ya existe.

### Flujo de interacción
1. `whileInView` con stagger entre las 2 cards (mismo patrón `fadeUpVariants` + `SCROLL_VIEWPORT` que `FeaturesSection`/`IntegrationsSection`), `stagger` de 150ms.
2. El link "Ver caso completo" no responde a clics (pointer-events-none) — no hay flujo de error que manejar porque no hay acción real.

### Accesibilidad
- El link deshabilitado usa `aria-disabled="true"` en vez de quitarlo del DOM — un lector de pantalla lo anuncia como no interactivo en vez de simplemente omitirlo, igual que el patrón ya usado en el footer.
- Contraste de la métrica (gradiente indigo-600→indigo-400 sobre blanco): el punto más claro del gradiente (indigo-400, #818CF8) sobre blanco da ~3.1:1 — insuficiente para texto normal AA, pero **aceptable aquí** porque el mismo tratamiento ya está aprobado y en producción en `StatsSection.jsx` (§4.6 de la spec base) a un tamaño igual de grande (text-4xl+, calificando como "texto grande" bajo WCAG, cuyo umbral AA es 3:1, no 4.5:1). No introduce una regresión nueva de accesibilidad, replica una decisión ya tomada.

---

## 4. Trust badges en el Hero — `TrustBadges.jsx` (NUEVO componente)

### Objetivo UX
Reforzar confianza inmediatamente después de los CTAs sin agregar ruido visual ni prometer nada no verificable.

### Decisión: componente nuevo, no parte de `HeroCtas.jsx`
`HeroCtas.jsx` tiene una sola responsabilidad (los 2 botones de acción) y ya está cerca del límite de 30 líneas por función que exige el proyecto. Los badges son una unidad conceptual distinta (señales de confianza, no acciones), así que van en `frontend/src/components/landing/TrustBadges.jsx`, renderizado desde `HeroCopy.jsx` como el último elemento de la columna izquierda, después de `ChannelPills`:

```
HeroBadge → HeroHeadline → HeroSubtitle → HeroCtas → TrialNote(p) → ChannelPills → TrustBadges (NUEVO)
```

Este componente sigue **el mismo patrón autocontenido** que `ChannelPills.jsx` y `HeroCtas.jsx` ya usan: define sus propias constantes locales (`fadeUpVariants`, `HERO_EASE`, `MS_PER_SECOND`, `HERO_ENTRANCE_DURATION_S`) en vez de importarlas de un archivo compartido — es la convención existente en esta carpeta, no una omisión.

### Especificación de componentes

**Contenedor:**
- Clases: `flex flex-wrap items-center gap-2 mt-6` (idéntico al contenedor de `ChannelPills.jsx` para continuidad visual).
- Nueva constante local: `const HERO_TRUST_BADGES_DELAY_MS = 750;` (entre Pills=650ms y Mockup=800ms en la coreografía de entrada de §4.4 de la spec base).
- `motion.div` con `variants={fadeUpVariants}` `transition={{ delay: 0.75, duration: 0.5, ease: HERO_EASE }}`.

**Badge individual (2 badges, ambos con la misma clase base — reutiliza literalmente el recipe de pill de `ChannelPills.jsx`):**
- Clases: `inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300`

1. **Meta Business Partner:**
   - Ícono: `SiMeta` de `react-icons/si` — **confirmado disponible** en la versión instalada (`react-icons@^5.6.0` exporta `SiMeta`, verificado directamente contra el paquete en `node_modules`). No hace falta fallback.
   - `<SiMeta size={14} className="shrink-0 text-slate-500 dark:text-slate-400" />` (monocromo, no en azul de marca — un badge de confianza se lee mejor muted que a todo color, mismo criterio que los logos grayscale de `ClientLogosBar`/`IntegrationsSection` en reposo).
   - Texto: `"Meta Business Partner"`

2. **Seguridad SSL:**
   - Ícono: `Lock` de `lucide-react`, `size={14}`, misma clase de color.
   - Texto: `"Conexión segura SSL"`

**No hay tercer badge de rating aquí** — ver decisión en §5.

### Flujo de interacción
Puramente decorativo/informativo, sin interacción — no son links ni botones, son afirmaciones de estado.

### Accesibilidad
- Los íconos son decorativos junto a texto que ya transmite la información — no necesitan `aria-label` propio (el texto adyacente ya lo cubre), pero si el frontend dev usa un `<span>` envolvente por badge, no debe marcar el ícono con `aria-hidden` obligatoriamente ya que no es puramente redundante con un `alt` — al llevar texto visible al lado, es opcional; se recomienda `aria-hidden="true"` en el ícono por limpieza, dejando que el lector de pantalla lea solo el texto.

---

## 5. Sistema de ratings placeholder

### Decisión
**No se muestra ningún widget de estrellas en el Hero.** Un grupo de 5 estrellas grises se lee, a primera vista, como "esta empresa tiene mala calificación" o "el widget está roto" — es peor para la confianza que no mostrar nada. Fabricar un número (ej. "4.8/5") sin reviews reales detrás viola directamente el requerimiento del usuario y el patrón de honestidad que el proyecto ya sostiene en `ClientLogosBar.jsx` y `LandingFooter.jsx`.

**En su lugar:** un badge textual, discreto, **solo en el footer** (nunca en el Hero — el Hero es zona de conversión de alto valor, no el lugar para un elemento que declara explícitamente "todavía no tenemos esto").

### Especificación de componentes

**`RatingBadge` — pequeño bloque nuevo dentro de `LandingFooter.jsx`, en la fila inferior junto a `SocialLinks`:**
- Clases: `inline-flex items-center gap-1.5 text-xs text-slate-400 dark:text-slate-500`
- Ícono: `Star` de `lucide-react` (outline, no relleno), `size={14}`, `className="opacity-40"`.
- Texto: `"Calificación de clientes — Próximamente"`
- Posición: en la fila `flex flex-col sm:flex-row items-center justify-between` que ya contiene el copyright y `SocialLinks` — se agrega como un tercer elemento entre ambos, o debajo en mobile (`flex-col` ya apila en mobile, este bloque se agrega al final de esa columna).

### Justificación
Cumple el requerimiento explícito del usuario ("documentado claramente como pendiente de datos reales") sin fabricar un número ni ensuciar el Hero. Cuando existan reviews reales, este es el único punto de reemplazo — el nombre del componente y el comentario que debe acompañarlo en el código (`// Placeholder — reemplazar cuando haya reviews reales agregadas, ver docs/PENDING.md`) dejan claro dónde conectar los datos reales sin tener que rediseñar nada.

---

## 6. Modal de video — `DemoVideoModal.jsx` (NUEVO)

### Objetivo UX
Mostrar un demo grabado sin sacar al visitante de la landing, con la misma sensación de "estándar de la industria" que cualquier modal de YouTube/Loom embebido.

### Layout y Estructura

```
┌─────────────────────────────────────────────┐
│  backdrop: bg-slate-950/70 + backdrop-blur-sm │
│                                                │
│         ┌───────────────────────────┐  [X]   │
│         │                             │        │
│         │   iframe 16:9 (aspect-video)│        │
│         │                             │        │
│         └───────────────────────────┘         │
│              max-w-3xl w-full                  │
└─────────────────────────────────────────────┘
```

### Especificación de componentes

**Backdrop:**
- Clases: `fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm`
- `motion.div`: `initial={{ opacity: 0 }}` `animate={{ opacity: 1 }}` `exit={{ opacity: 0 }}` `transition={{ duration: 0.2 }}`
- `onClick={onClose}` en el backdrop (cierra al hacer clic fuera).
- `z-[60]` — por encima del Nav (`z-50`) y a la par de `AnnouncementBar` (ambos `z-[60]`, sin conflicto porque nunca compiten por el mismo espacio visual: la barra es una franja de 40px arriba, el modal cubre toda la pantalla).

**Panel:**
- Envuelto en `<div className="relative w-full max-w-3xl">` (ancla el botón de cierre) con `onClick={(e) => e.stopPropagation()}` para que un clic dentro del panel no dispare el cierre del backdrop.
- Panel en sí: `bg-slate-900 rounded-xl overflow-hidden shadow-2xl` — **fondo oscuro fijo, sin variantes `dark:`**, mismo criterio de excepción que `CtaBanner.jsx` (franja de marca/chrome de media que no varía con el tema — un reproductor de video se ve mejor en chrome oscuro universalmente, igual que el propio YouTube).
- `motion.div` del panel: `initial={{ opacity: 0, scale: 0.95, y: 8 }}` `animate={{ opacity: 1, scale: 1, y: 0 }}` `exit={{ opacity: 0, scale: 0.95, y: 8 }}` `transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}`

**Iframe:**
- Contenedor: `<div className="aspect-video w-full">` (utilidad nativa de Tailwind desde 3.1, ya disponible sin plugin adicional — 16:9 exacto sin padding-trick manual).
- `<iframe className="w-full h-full" src={DEMO_VIDEO_URL} title="Demo de CONNEX" frameBorder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen />`

**Constante de URL (placeholder explícito, no una URL real inventada):**
```js
// Placeholder — reemplazar por el video real de demo (Loom o YouTube) antes de producción.
// Ver docs/PENDING.md § Cambios Temporales.
const DEMO_VIDEO_URL = 'https://www.youtube.com/embed/EXAMPLE_VIDEO_ID';
```
No usar un ID de video real de YouTube como placeholder (ni siquiera uno "gracioso") — un iframe apuntando a contenido de terceros real, con copyright de terceros, no debería poder llegar a producción por accidente. `EXAMPLE_VIDEO_ID` no resuelve a nada, lo cual es intencional: el iframe se ve vacío/roto hasta que alguien reemplace la constante — señal visual de que falta contenido real, no un video ajeno prestado.

**Botón de cierre:**
- Posición: fuera del panel, arriba a la derecha — `absolute -top-10 right-0 md:-top-12 md:right-0`
- Clases: `text-white/80 hover:text-white transition-colors`
- Ícono `X` de `lucide-react`, `size={28}`.
- `aria-label="Cerrar video"`

### Flujo de interacción
1. Clic en "Ver demo en vivo" (`HeroCtas.jsx`, prop `onOpenDemoVideo`) → `isDemoVideoOpen = true` en `Landing.jsx` → modal monta con animación de entrada.
2. Clic en el backdrop, clic en `X`, o tecla `Escape` (listener `keydown` en un `useEffect` activo solo mientras `isOpen === true`) → los tres cierran el modal de la misma forma (`onClose`).
3. Clic dentro del panel (en la zona del iframe) no cierra el modal (`stopPropagation`).
4. Se recomienda implementar los 3 mecanismos de cierre (backdrop, botón, Escape) — es el comportamiento estándar ya usado en los modales existentes del proyecto (`ConfirmModal.jsx` y similares cierran con backdrop; agregar Escape es una mejora de accesibilidad de teclado que ninguno de los modales actuales tiene, vale la pena introducirla aquí como precedente nuevo).

### Accesibilidad
- `role="dialog"` `aria-modal="true"` `aria-label="Demo de CONNEX"` en el panel.
- El foco debe moverse al botón de cierre al abrir el modal (o al panel) y volver al botón "Ver demo en vivo" al cerrar — gestión de foco estándar de modal, no implementada en los modales previos del proyecto pero recomendada aquí como buena práctica incremental, no bloqueante si el tiempo del sprint es corto.
- `Escape` para cerrar (ver flujo arriba) es la pieza de accesibilidad de teclado más importante de este componente — el iframe embebido puede atrapar el foco (Tab dentro del iframe) si no hay una salida de teclado clara.

---

## 7. Datos placeholder (contenido exacto a usar)

### 7.1 Testimonios — `TESTIMONIALS` (6 entradas, reutilizan las mismas 6 empresas ficticias ya establecidas en `ClientLogosBar.jsx`: Nortex, Vela Labs, Aurora Retail, Kompas, Riko, Zentra — continuidad intencional, un visitante que vio el logo en el carrusel superior reconoce el nombre de la empresa en el testimonio)

| # | Nombre | Cargo | Empresa | Quote |
|---|--------|-------|---------|-------|
| 1 | Camila Rojas | Jefe de Atención al Cliente | Nortex | "Desde que migramos a CONNEX bajamos el tiempo de primera respuesta de 12 minutos a menos de 2. El equipo por fin ve todo en un solo lugar." |
| 2 | Andrés Salazar | Fundador | Vela Labs | "Somos un equipo pequeño, pero con CONNEX respondemos como si fuéramos el doble. Las automatizaciones nos quitaron el trabajo repetitivo." |
| 3 | Mariana Restrepo | Directora de Operaciones | Aurora Retail | "Antes perdíamos pedidos entre WhatsApp y correo. Con el inbox unificado de CONNEX no se nos escapa una conversación." |
| 4 | Julián Vargas | Gerente de Servicio al Cliente | Kompas | "La IA sugiere respuestas tan afinadas que nuestros agentes nuevos rinden como si llevaran meses en el equipo." |
| 5 | Laura Gómez | Coordinadora de Soporte | Riko | "Los reportes en tiempo real nos permitieron detectar cuellos de botella que llevábamos meses sin ver." |
| 6 | Santiago Duarte | Head of CX | Zentra | "Implementar CONNEX tomó menos de una semana y el equipo lo adoptó sin fricción. Justo lo que necesitábamos." |

### 7.2 Casos de éxito — `CASE_STUDIES` (2 entradas)

**Caso 1 — Nortex** (misma empresa que el testimonio #1, pero con una persona distinta — el director de tecnología, no la jefe de atención al cliente — igual que pasaría en una cuenta real con más de un vocero):
- Industria: `Tecnología`
- Métrica: `3.2x`
- Label de métrica: `más conversaciones resueltas por agente/día`
- Quote: `"CONNEX nos permitió triplicar la capacidad de nuestro equipo sin contratar una sola persona más. La IA hace el trabajo pesado y nuestros agentes se enfocan en lo que importa."`
- Atribución: `Ricardo Peña, Director de Tecnología`

**Caso 2 — Aurora Retail** (misma empresa que el testimonio #3, mismo criterio de vocero distinto):
- Industria: `Retail / E-commerce`
- Métrica: `-68%`
- Label de métrica: `en tiempo de primera respuesta`
- Quote: `"Pasamos de responder en 15 minutos a menos de 5. Para un retail como el nuestro, esa velocidad se traduce directamente en ventas."`
- Atribución: `Valentina Ochoa, CTO`

### 7.3 Comentario obligatorio en el código
Igual que `ClientLogosBar.jsx` documenta sus nombres ficticios, `TestimonialsSection.jsx` y `CaseStudiesSection.jsx` deben llevar un comentario equivalente al inicio del array de datos:
```js
// Testimonios ficticios — reutilizan las mismas 6 empresas placeholder de
// ClientLogosBar.jsx (ver docs/PENDING.md § Cambios Temporales). Reemplazar
// por testimonios reales cuando existan clientes dispuestos a dar su nombre.
```

---

## 8. Archivos a crear

```
frontend/src/components/landing/AnnouncementBar.jsx
frontend/src/components/landing/TestimonialsSection.jsx
frontend/src/components/landing/CaseStudiesSection.jsx
frontend/src/components/landing/TrustBadges.jsx
frontend/src/components/landing/DemoVideoModal.jsx
```

## 9. Archivos a modificar

```
frontend/src/components/Landing.jsx        → nuevo estado (isAnnouncementBarVisible, isDemoVideoOpen),
                                               nuevo orden de secciones, reasigna scrollToFeaturesSection
frontend/src/components/landing/LandingNav.jsx   → prop announcementBarVisible, top-0 explícito + transition-[top]
frontend/src/components/landing/HeroSection.jsx  → onScrollToFeatures → onOpenDemoVideo
frontend/src/components/landing/HeroCopy.jsx     → onScrollToFeatures → onOpenDemoVideo, agrega <TrustBadges />
frontend/src/components/landing/HeroCtas.jsx     → botón "Ver demo en vivo" cambia su onClick
frontend/src/components/landing/LandingFooter.jsx → agrega RatingBadge en la fila inferior
```

## 10. Lo que el frontend NO debe decidir

- No decidir si el link "Ver caso completo" es clickeable — está explícitamente deshabilitado (§3), no es un olvido.
- No agregar un rating numérico en ningún lado de la landing — decisión tomada en §5, no negociable sin pasar de nuevo por diseño.
- No cambiar el padding de `HeroSection.jsx` como primera opción — solo si la verificación visual en 320-375px de ancho lo exige (§1).
- No usar un ID de video real de YouTube/Loom como placeholder — usar literalmente `EXAMPLE_VIDEO_ID` (§6).
- No inventar rutas nuevas (`/novedades`, `/casos/nortex`, etc.) — reutilizar `scrollToFeaturesSection` o dejar el link deshabilitado, según corresponda.
- No usar emojis como íconos en ningún componente nuevo — todo ícono es `lucide-react` o `react-icons/si` (`SiMeta` confirmado disponible).

## 11. Accesibilidad — resumen transversal

- Todo elemento interactivo nuevo (botón de cierre de barra, dots, flechas del carrusel, botón de cierre de modal) es un `<button>` real con `aria-label` cuando no lleva texto visible.
- El modal de video es el único componente nuevo que requiere gestión de `Escape` — ningún modal existente en el proyecto lo tenía, se introduce aquí como mejora incremental.
- Contraste verificado en cada sección arriba; la única excepción documentada (gradiente de métrica en Casos de Éxito) replica una decisión ya aprobada en `StatsSection.jsx`, no introduce una regresión nueva.
