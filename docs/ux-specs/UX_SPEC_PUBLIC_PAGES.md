# UX Spec — Páginas Públicas Rediseñadas (Identidad del Landing)

> **Sprint:** UX-APP-03
> **Estado:** Spec aprobado — listo para implementar
> **Diseñado:** 2026-07-12
> **Autor:** Senior Product Designer, CONNEX
> **Implementar en:** `frontend/src/components/pages/PageLayout.jsx` (reescribir) + `frontend/src/components/pages/PageLayoutNav.jsx` (nuevo) + `CaracteristicasPage.jsx`, `BlogPage.jsx`, `ContactoPage.jsx`, `AcercaDePage.jsx`, `SeguridadPage.jsx`, `PreciosPage.jsx` (reescribir envoltorio)
> **Referencia técnica:** `docs/AGENTS_QUICK_REF.md`, `docs/security/SECURITY.md`, `docs/ux-specs/UX_SPEC_VISUAL_IDENTITY.md` (fuente de la identidad que este spec extiende), `docs/ux-specs/UX_SPEC_PUBLIC_RESPONSIVE.md` (breakpoints ya validados, este spec los hereda)
> **Fuera de alcance:** el contenido de negocio de `PreciosPage.jsx` (planes, toggle mensual/anual, tabla comparativa de features) — eso es `UX-APP-09`, sin spec propio todavía. Este documento solo cubre el envoltorio visual de esa página.

---

## 0. Contexto y decisión general

El Landing (`Landing.jsx` + `frontend/src/components/landing/*`) ya resolvió esta identidad: light mode por default con soporte `dark:`, `ConnexLogo`, `ThemeToggle`, paleta slate/indigo, framer-motion. Las 8 páginas públicas que cuelgan de `PageLayout.jsx` se quedaron en la versión anterior (dark-only, logo `MessageCircle` hardcodeado, sin toggle de tema). Esto rompe la primera regla de identidad de marca: un visitante que navega de `/` a `/precios` percibe dos productos distintos.

**Decisión de arquitectura de componentes:** no reutilizar `LandingNav.jsx` tal cual — tiene solo 2 links (Características, Precios) porque en el Landing el resto de la navegación vive en anclas de scroll dentro de la misma página. Las páginas públicas son 6 destinos reales distintos y necesitan los 6 en la barra. Se crea `PageLayoutNav.jsx` como hermano de `LandingNav.jsx`: mismo lenguaje visual exacto (mismas clases, mismo `ConnexLogo`, mismo `ThemeToggle`, mismo patrón de drawer móvil), pero con la lista de links completa y estado activo. Ambos comparten look, ninguno hereda del otro — es duplicación deliberada de ~15 líneas de nav shell para no acoplar el Landing (que puede seguir evolucionando con anclas de scroll) a las páginas públicas (que navegan por rutas). Extraer un componente común sería sobre-ingeniería para 2 usos con semántica de navegación distinta (scroll-anchor vs. route-link).

**Decisión de footer:** reutilizar `LandingFooter.jsx` sin cambios — ya tiene columnas Producto/Empresa/Legal con links reales a las 6 páginas + `/terminos` + `/privacidad`, ya es light/dark, ya trata con honestidad los links sin destino real (`DisabledLink`). No hay razón de negocio para una versión "reducida" — el usuario que llega a `/seguridad` debe poder navegar al resto del sitio igual que desde `/`.

---

# A. `PageLayout.jsx` + `PageLayoutNav.jsx` (nuevo)

## Objetivo UX

Que cualquiera de las 6 páginas públicas se sienta como una sección más del mismo sitio que `/` — mismo nav, mismo footer, mismo tema, misma animación de entrada — en vez de una pantalla aparte con su propio lenguaje visual.

## Layout y Estructura

```
MOBILE (<1024px)                          DESKTOP (≥1024px)
┌────────────────────────┐               ┌──────────────────────────────────────────────────┐
│[Logo]      🌙 [Sesión]☰│ h:64px        │[Logo] Caract·Precios·Blog·Seguridad·Acerca·Contacto│
├────────────────────────┤               │                          🌙 [Iniciar Sesión]  h:64│
│ (drawer si ☰ abierto)  │ overlay        ├──────────────────────────────────────────────────┤
├────────────────────────┤               │                                                    │
│  contenido (children)  │ fadeUp 300ms   │           contenido (children) fadeUp 300ms       │
│  px-4, max-w según pág.│               │           centrado, px-6, max-w según página        │
├────────────────────────┤               ├──────────────────────────────────────────────────┤
│   LandingFooter (2 col) │               │           LandingFooter (4 columnas)              │
└────────────────────────┘               └──────────────────────────────────────────────────┘
```

El breakpoint de colapso a hamburguesa sube de `md:` (768px, usado en `LandingNav`) a `lg:` (1024px) — con 6 links + toggle + botón de sesión, 768–1023px no tiene ancho suficiente para una fila legible sin apretar los links (ver sección "Lo que el frontend no debe decidir").

## Especificación de Componentes

### `PageLayoutNav.jsx` (nuevo archivo, `frontend/src/components/pages/PageLayoutNav.jsx`)

Estructura calcada de `LandingNav.jsx` con estas diferencias puntuales:

```
NAV_LINKS = [
  { label: 'Características', to: '/caracteristicas' },
  { label: 'Precios',         to: '/precios' },
  { label: 'Blog',            to: '/blog' },
  { label: 'Seguridad',       to: '/seguridad' },
  { label: 'Acerca de',       to: '/acerca' },
  { label: 'Contacto',        to: '/contacto' },
]
```

- Contenedor `<nav>`: `fixed w-full z-50 top-0 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-700` — **a diferencia de `LandingNav`, el borde aquí es permanente, no condicional a scroll.** Justificación: en el Landing el borde aparece al hacer scroll porque arriba del todo hay un hero a pantalla completa que no necesita separación visual del nav; las páginas públicas empiezan su contenido justo debajo del nav (no hay hero full-bleed), así que el borde debe estar presente desde el primer pixel para separar nav de contenido.
- Contenedor interno: `max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between`
- Logo: `<ConnexLogo variant="full" size={26} />` envuelto en `<Link to="/">` (no en un `<button onClick={onBack}>` — ver más abajo por qué se conserva `onBack` de todas formas).
- Links desktop: `hidden lg:flex items-center gap-6`, cada uno `<NavLink>` de `react-router-dom`:
  - Inactivo: `text-sm text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors`
  - Activo (`isActive`): `text-sm text-indigo-600 dark:text-indigo-400 font-semibold` — sin subrayado ni pill, el cambio de color + peso es suficiente a esta densidad de links y evita un segundo layout shift.
- `<ThemeToggle />` sin cambios respecto al Landing, mismo componente, mismo lugar (entre los links y el CTA).
- Botón "Iniciar Sesión": mismas clases que en `LandingNav` (`px-3 py-1.5 text-xs sm:px-4 sm:py-2 sm:text-sm lg:px-6 lg:py-2 lg:text-base bg-indigo-600 hover:bg-indigo-500 rounded-lg text-white font-semibold transition-colors whitespace-nowrap`), pero aquí es un `<Link to="/login">`, no un callback `onEnter` — las páginas públicas no reciben `onEnter` de `App.jsx` hoy y no vale la pena agregar la prop a los 6 archivos hijos cuando la ruta `/login` ya existe y es estable.
- Botón hamburguesa: idéntico a `LandingNav` pero con `lg:hidden` en vez de `md:hidden`, mismo `aria-label`/`aria-expanded`/`aria-controls="page-mobile-menu"`.
- Drawer móvil: mismo patrón (`lg:hidden`, renderizado condicional, sin animación — consistente con la decisión ya tomada en `UX_SPEC_PUBLIC_RESPONSIVE.md` de no instalar librerías nuevas para el show/hide del drawer), pero cada `<Link>` usa `NavLink` con el mismo estilo activo/inactivo que la versión desktop, para que un usuario que abre `/seguridad` en móvil vea "Seguridad" resaltado en el drawer.

### `PageLayout.jsx` (reescrito)

Props: `{ title, onBack, wide = false, children }`. `onBack` se conserva (viene de `App.jsx` como `handleBackToLanding = () => navigate('/')`) pero **ya no gobierna la navegación del logo** (el logo ahora es un `<Link to="/">` real, navegable con click medio / cmd-click / lectores de pantalla sin JS). `onBack` queda reservado para un eventual botón contextual dentro del contenido de cada página (ninguna de las 6 lo usa hoy) — no se elimina la prop porque `App.jsx` ya la pasa a las 8 rutas y quitarla es un cambio de contrato innecesario para este sprint.

`wide` es la única prop nueva: controla el ancho máximo del contenedor de contenido.
- `wide={false}` (default): `max-w-4xl` — usado por `ContactoPage`, `AcercaDePage`, `PreciosPage` (ancho de lectura, 2 columnas caben cómodo).
- `wide={true}`: `max-w-6xl` — usado por `CaracteristicasPage` (grid de 3 columnas × 5 categorías) y `BlogPage` (grid + sidebar). `SeguridadPage` se queda en `wide={false}` — su contenido más denso es una tabla con `overflow-x-auto` ya resuelta, no necesita más ancho.

Estructura:
```jsx
<div className="min-h-screen bg-white dark:bg-slate-900">
  <PageLayoutNav />
  <motion.main
    initial={{ opacity: 0, y: 12 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
    className={`pt-24 sm:pt-28 pb-12 sm:pb-16 md:pb-20 px-4 sm:px-6 ${wide ? 'max-w-6xl' : 'max-w-4xl'} mx-auto`}
  >
    {children}
  </motion.main>
  <LandingFooter />
</div>
```

- `pt-24 sm:pt-28` (en vez del `pt-20 sm:pt-24` de la versión anterior) porque el nav ahora tiene una fila más alta efectiva por el `border-b` permanente + `ThemeToggle` — verificar visualmente que el primer `<h1>` de cada página no quede pegado al nav en 320px de viewport.
- `useEffect` de scroll-to-top al montar se conserva igual que en la versión actual (`window.scrollTo({ top: 0, behavior: 'instant' })`), sin cambios.
- El prop `title` deja de renderizarse en el nav (ya no hay `<span className="hidden sm:block">{title}</span>` — el link activo en `PageLayoutNav` ya comunica en qué página está el usuario). Cada página sigue siendo responsable de su propio `<h1>` como fuente de verdad del título — sin cambios respecto al patrón actual.

### Estados

- **Estado normal:** nav + contenido + footer, tema aplicado según `ThemeContext` (localStorage `connex_theme`, default light si no hay preferencia guardada — mismo comportamiento que el Landing).
- **Estado de carga:** no aplica — las 6 páginas son contenido estático del bundle, no hacen fetch al montar (excepto el submit del form de `ContactoPage`, cubierto en su propia sección).
- **Estado vacío:** no aplica a `PageLayout` en sí.
- **Estado error:** si una página hija lanza una excepción de render, la captura el `ErrorBoundary` global de `App.jsx` (UX-APP-01, ya implementado) — `PageLayout` no necesita su propio boundary.

## Flujo de Interacción

1. Usuario navega a cualquiera de las 6 rutas (desde el footer del Landing, un link directo, o la nav de otra página pública) → `PageLayout` monta, hace scroll-to-top instantáneo, y el `<motion.main>` entra con fadeUp de 300ms.
2. Usuario ve en la nav el link de la página activa resaltado en indigo — confirma dónde está sin mirar la URL.
3. Usuario hace clic en el logo o en cualquier otro link de la nav → navega vía `react-router-dom`, `PageLayout` se desmonta/remonta para la nueva ruta, el fadeUp se repite (no hay estado compartido entre páginas que preservar).
4. Usuario en viewport <1024px toca el ícono hamburguesa → drawer se abre con los 6 links + el activo resaltado; toca un link → navega y el drawer se cierra (mismo patrón ya validado en `LandingNav`).
5. Usuario cambia el tema con `ThemeToggle` en cualquier página pública → persiste en `localStorage` y se respeta al navegar entre páginas y también en el Landing (mismo `ThemeContext` global).

## Lo que el Frontend NO debe decidir

- El breakpoint de colapso de la nav de páginas públicas es `lg:` (1024px), **no** `md:` (768px) como en `LandingNav` — 6 links + toggle + CTA no caben legibles antes de 1024px. No armonizar este breakpoint con el del Landing "porque ya existe uno" — son casos distintos con distinta cantidad de links.
- El borde inferior del nav (`border-slate-200 dark:border-slate-700`) es permanente en las páginas públicas, no condicional a scroll — no portar el hook `useScrolledPastThreshold` de `LandingNav`.
- El footer es `LandingFooter.jsx` sin modificar — no crear una versión "reducida" ni quitar columnas.
- El logo navega con un `<Link to="/">` real (no `onClick={onBack}`) — debe ser accesible por teclado y funcionar con click-derecho → abrir en pestaña nueva.
- El botón "Iniciar Sesión" del nav de páginas públicas usa `<Link to="/login">` directo — no agregar una prop `onEnter` nueva a los 6 componentes de página.
- `wide` es `true` solo en `CaracteristicasPage` y `BlogPage` — las otras 4 páginas quedan en `max-w-4xl`, incluyendo `SeguridadPage` (su tabla ya resuelve el ancho con `overflow-x-auto`, no se abre el contenedor completo).
- No instalar dependencias nuevas — `framer-motion` ya está instalado desde VISUAL-04, no se necesita nada más para el fadeUp de entrada.

## Accesibilidad

- El link activo en la nav lleva `aria-current="page"` (lo agrega automáticamente `NavLink` de `react-router-dom` v6 cuando `isActive` es verdadero — no hay que setearlo a mano).
- Botón hamburguesa: mismo patrón de `aria-label`/`aria-expanded`/`aria-controls` que `LandingNav`, apuntando a `id="page-mobile-menu"`.
- Contraste verificado: `text-indigo-600` (#4F46E5) sobre `bg-white` ≈ ratio 6.3:1 (AA); `text-indigo-400` (#818CF8) sobre `bg-slate-900` ≈ ratio 5.1:1 (AA) — el link activo cumple en ambos temas.
- El logo como `<Link>` tiene el `aria-hidden="true"` que ya trae el SVG interno de `ConnexLogo` (los nodos son decorativos) pero el `<Link>` en sí debe tener `aria-label="CONNEX — Ir al inicio"` porque el wordmark visual no es un `<a>` con texto plano legible por todos los lectores de pantalla al estar compuesto por `<span>` con gradient text.

---

# B. `CaracteristicasPage.jsx`

## Objetivo UX

Que un visitante que ya vio el Landing y quiere el detalle completo encuentre, en una sola página escaneable, las 15 capacidades reales de CONNEX agrupadas por área, y pueda comparar objetivamente contra la competencia sin salir de la página.

## Layout y Estructura

```
┌──────────────────────────────────────────────┐
│ Hero: H1 + subtítulo centrado                 │
├──────────────────────────────────────────────┤
│ 5 categorías × 3 cards (grid 1/2/3 col)       │
│   1. Comunicación Omnichannel                 │
│   2. Gestión de Equipo                        │
│   3. Inteligencia Artificial                  │
│   4. Analytics y CRM                          │
│   5. Seguridad y Cumplimiento                 │
├──────────────────────────────────────────────┤
│ Comparativa con competidores (tabla)          │
├──────────────────────────────────────────────┤
│ En desarrollo (roadmap honesto)               │
├──────────────────────────────────────────────┤
│ CtaBanner (reusado de landing/)               │
└──────────────────────────────────────────────┘
```

## Especificación de Componentes

### Hero

- `<h1>`: `text-3xl sm:text-4xl md:text-4xl font-bold text-slate-900 dark:text-white mb-4 text-center` — copy: **"Todo lo que necesita tu equipo de atención"** (se conserva, ya está grounded).
- `<p>` subtítulo: `text-base sm:text-lg text-slate-500 dark:text-slate-400 max-w-2xl mx-auto text-center mb-14` — copy actualizado: *"CONNEX centraliza WhatsApp, Telegram, Instagram, Facebook Messenger y Email en una sola bandeja, con IA que sugiere respuestas y automatizaciones que ejecutan tareas repetitivas por tu equipo."* (elimina la mención genérica anterior, nombra los 5 canales reales).

### Grid de Features (15 cards, 5 categorías)

Contenedor de cada categoría: `mb-14` (última `mb-0`). Título de categoría: `text-xl font-bold mb-6` con color por categoría (mapeo abajo). Grid: `grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5`.

Card individual: `p-5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:border-slate-300 dark:hover:border-slate-500 transition-colors` — icono `w-10 h-10 rounded-lg flex items-center justify-center mb-4` con fondo/color por categoría, título `text-slate-900 dark:text-white font-semibold mb-2 text-sm`, descripción `text-slate-500 dark:text-slate-400 text-sm leading-relaxed`.

Animación: `whileInView` con `viewport={{ once: true, margin: '-80px' }}`, stagger 100ms entre cards de la misma categoría (mismo patrón que `FeaturesSection.jsx` del Landing).

**Contenido de las 15 cards** (reemplaza el array `FEATURES` actual — corrige 2 hallazgos de contenido desactualizado: RAG y workflows ya NO son "Próximamente", están implementados desde Fase 3/6B):

| Categoría | Color | Card | Descripción |
|---|---|---|---|
| Comunicación Omnichannel | indigo | Bandeja unificada de 5 canales | WhatsApp Business, Telegram, Instagram DM, Facebook Messenger y Email en una sola vista. Un agente responde sin cambiar de aplicación. |
| | | WhatsApp Business Cloud API oficial | Integración directa con la API de Meta — sin número adicional ni proveedor intermediario. Webhooks firmados con HMAC-SHA256. |
| | | Chat en tiempo real vía Socket.IO | Mensajes nuevos, cambios de estado y notificaciones llegan al instante a todos los agentes conectados, sin recargar la página. |
| Gestión de Equipo | emerald | Roles granulares por tenant | 4 roles (owner, admin, agente, viewer) con permisos distintos, definidos por cuenta — no hay un único "admin" global. |
| | | Asignación inteligente por carga | Las conversaciones nuevas se asignan automáticamente al agente disponible con menos conversaciones abiertas. |
| | | Notificaciones en tiempo real | Alertas al instante cuando llega un mensaje nuevo o una conversación queda sin responder. |
| Inteligencia Artificial | violet | Sugerencias de respuesta con IA | Claude AI (o el proveedor configurado) sugiere hasta 3 respuestas por mensaje, usando el historial de la conversación y la base de conocimiento como contexto. El agente decide si las envía tal cual, las edita o escribe desde cero. |
| | | Base de conocimiento (RAG) | Sube documentos y artículos — la IA los usa como contexto real para responder con precisión, con búsqueda semántica por embeddings. |
| | | Automatizaciones configurables | Definí un disparador (palabra clave, canal) y una acción (respuesta automática, asignación, etiqueta) — hasta 20 automatizaciones activas por cuenta. |
| Analytics y CRM | amber | Dashboard en tiempo real | Conversaciones activas, tiempo promedio de primera respuesta y tasa de resolución, actualizados al instante. |
| | | Reportes de tiempos y SLA | Métricas de tiempo de respuesta y resolución por agente y por canal, con alertas cuando se acerca el vencimiento del SLA. |
| | | CRM 360° integrado | Perfil completo de cada contacto: historial de conversaciones en todos los canales, etiquetas, notas internas y campos personalizados. |
| Seguridad y Cumplimiento | red | Autenticación JWT + bcrypt | Contraseñas con hash bcrypt (10 rounds), sesiones con tokens de 15 minutos renovados automáticamente vía cookies HttpOnly. |
| | | Protección contra contraseñas filtradas | Verificación opcional contra la base de datos de HaveIBeenPwned (k-anonimato — nunca se envía la contraseña completa) al registrarse o cambiar de clave. |
| | | Aislamiento multi-tenant | Cada cuenta opera en su propio espacio de datos — ninguna consulta cruza entre tenants, verificado en cada capa del backend. |

Nota para el implementador: la card "Protección contra contraseñas filtradas" y el rate limiting mencionado en `SeguridadPage` son funciones **opt-in por variable de entorno** (fail-open si no está configurada) — no prometer aquí que están activas por default en cada instalación; el texto arriba ya está redactado para no afirmarlo ("Verificación opcional").

`colorMap` (reemplaza el actual con paleta slate/indigo del sistema, sin `purple`/`orange`/`green` crudos):
```js
const colorMap = {
  indigo:  'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-500/10',
  emerald: 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/10',
  violet:  'text-violet-600 dark:text-violet-400 bg-violet-50 dark:bg-violet-500/10',
  amber:   'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-500/10',
  red:     'text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-500/10',
};
```

### Comparativa con competidores — **formato: tabla**, no cards

Justificación del formato: son 8 filas de feature × 4 columnas de producto — una tabla permite escanear "¿quién tiene X?" en una sola mirada horizontal; cards obligarían a 4 bloques separados y el usuario tendría que recordar mentalmente qué vio en cada uno. Coherente con el principio de alta densidad del sistema.

- Contenedor: `mt-16 mb-14`. Título: `text-2xl font-bold text-slate-900 dark:text-white mb-6 text-center`, copy: **"Cómo se compara CONNEX"**.
- Tabla envuelta en `overflow-x-auto` (mismo patrón ya usado en `ContactoPage`/`SeguridadPage`), `w-full text-sm`.
- Header: `border-b border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 text-left` — columnas: Feature | **CONNEX** (destacada, `text-indigo-600 dark:text-indigo-400 font-bold`) | Zendesk | Intercom | Respond.io.
- Filas (`divide-y divide-slate-100 dark:divide-slate-800`), celda check `text-emerald-500` (`<Check size={16}/>`), celda cruz `text-slate-300 dark:text-slate-600` (`<X size={16}/>`), celda texto libre para precio/soporte.

| Feature | CONNEX | Zendesk | Intercom | Respond.io |
|---|---|---|---|---|
| WhatsApp Business API nativo | ✓ | ✓ | ✓ | ✓ |
| IA con sugerencias editables (no auto-envío) | ✓ | Parcial | ✓ | ✓ |
| Automatizaciones sin código | ✓ | ✓ | ✓ | ✓ (workflows multi-paso) |
| CRM 360° incluido sin costo extra | ✓ | Add-on | Add-on | ✓ |
| Multi-tenant con roles granulares | ✓ | ✓ | ✓ | ✓ |
| Soporte y UI en español nativo | ✓ | Parcial | Parcial | Parcial |
| Precio de entrada | Desde $19 USD/mes | Desde $25 USD/agente/mes | Desde $74 USD/mes | Consultar |
| Sin tarjeta para el trial | ✓ | ✗ | ✗ | ✓ |

Nota: la fila "Automatizaciones sin código" anota honestamente que Respond.io soporta workflows multi-paso (hasta 100 pasos, ver `COMP-15` en `docs/PENDING.md`) mientras CONNEX soporta 1 disparador + 1 acción — esto es una limitación real y documentada, no ocultarla ni forzar un ✓ sin matiz.

### Sección "En desarrollo"

Se conserva el bloque actual (`p-6 bg-slate-800 border ...` → reskin a `bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700`), mismo listado de roadmap honesto, sin cambios de copy salvo quitar los emojis como "icono" (regla de proyecto: lucide-react, nunca emoji como ícono de UI) — usar el ícono lucide correspondiente antes de cada línea en vez del emoji al inicio del string.

### CTA final — reusar `CtaBanner.jsx` de `landing/`

No crear un CTA nuevo — importar `frontend/src/components/landing/CtaBanner.jsx` tal cual (ya tiene el banner gradiente, los 2 botones y el copy de conversión aprobado). Evita duplicar el mismo componente con texto ligeramente distinto en 6 páginas.

## Flujo de Interacción

1. Página carga → hero + primera categoría entran con fadeUp inmediato (por encima del fold).
2. Usuario hace scroll → cada categoría siguiente entra con `whileInView` stagger al cruzar el viewport.
3. Usuario llega a la tabla comparativa → scroll horizontal disponible en mobile (`overflow-x-auto`), sin interacción adicional (no hay sorting ni filtros, es contenido estático).
4. Usuario llega al CTA final → mismo comportamiento que en el Landing (botón primario lleva a `/login`, ver spec de `CtaBanner.jsx` existente).

## Lo que el Frontend NO debe decidir

- Las 15 cards y su agrupación en 5 categorías son exactas — no reducir a las 12 actuales ni reordenar categorías.
- RAG y automatizaciones ya no llevan badge "Próximamente" — están implementadas, decirlo así.
- La comparativa es tabla, no cards — no cambiar el formato aunque parezca "más visual" en cards, la densidad de la tabla es la decisión de diseño.
- La fila de "Automatizaciones sin código" mantiene el matiz honesto sobre workflows multi-paso — no simplificar a un ✓ liso para CONNEX.
- El CTA final es el componente `CtaBanner.jsx` reusado, no una versión nueva escrita para esta página.

## Accesibilidad

- Tabla comparativa: `<table>` semántica con `<th scope="col">` en el header — no usar `<div>` con grid para simular tabla, los lectores de pantalla necesitan la semántica real para anunciar "columna CONNEX, fila WhatsApp Business API, marca de verificación".
- Iconos `Check`/`X` de la tabla llevan `aria-label="Sí"` / `aria-label="No"` respectivamente (o `aria-hidden="true"` + texto visualmente oculto `sr-only` con el mismo contenido) — un ícono solo no es accesible.
- Contraste de `text-slate-500 dark:text-slate-400` sobre fondo de card verificado ≥4.5:1 en ambos temas.

---

# C. `BlogPage.jsx`

## Objetivo UX

Que el visitante encuentre contenido educativo real de CONNEX (ya escrito, con buena investigación) presentado con la misma calidad visual del resto del sitio, y pueda filtrar por tema sin fricción.

## Layout y Estructura

```
DESKTOP (≥1024px, wide=true → max-w-6xl)
┌───────────────────────────────────────────────────┐
│ H1 + subtítulo (centrado)                          │
├───────────────────────────────┬───────────────────┤
│ Post destacado (card ancha)    │ Sidebar (w-64)     │
├───────────────────────────────┤  Categorías        │
│ Grid de posts (1/2 col)        │  Posts recientes   │
│                                 │                     │
└───────────────────────────────┴───────────────────┘

MOBILE (<1024px)
Sidebar pasa a un row horizontal de chips de categoría ARRIBA del grid
(no columna lateral — no hay espacio, y son solo 4 categorías cortas)
```

## Especificación de Componentes

### Aclaración explícita sobre datos (para que quede en el spec, no solo en comentarios de código)

`BlogPage.jsx` **no tiene backend**. El array `POSTS` vive hardcodeado en el componente (4 artículos reales, ya redactados con investigación genuina — no son lorem ipsum). Las categorías del sidebar (`Tendencias`, `Tutorial`, `IA & Automatización`, `Legal & Cumplimiento`) son la taxonomía real que ya usan esos 4 posts — no son placeholders inventados, son el filtro real sobre datos reales, simplemente no persistidos en base de datos. Si en el futuro se conecta un CMS o backend de blog, ese es un ítem de backlog nuevo (no crearlo en este sprint, no está en el alcance de `UX-APP-03`) — dejar esta nota en un comentario en el archivo.

### Layout: `flex flex-col lg:flex-row gap-8` (contenedor principal, dentro del `wide=true` de `PageLayout`)

### Sidebar de categorías (nuevo, no existe hoy)

- Desktop (`hidden lg:block w-56 shrink-0`): lista vertical de categorías con contador de posts por categoría.
  - Item: `w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm transition-colors` — inactivo `text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800`, activo `bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-semibold`.
  - Contador: `text-xs text-slate-400 dark:text-slate-500` a la derecha del nombre de categoría, ej. "Tutorial · 1".
  - Item "Todas" al inicio (sin filtro activo, muestra los 4 posts) — es el estado default al cargar la página.
- Mobile (`lg:hidden flex gap-2 overflow-x-auto pb-2 mb-6`): mismos items como chips horizontales scrolleables, `px-3 py-1.5 rounded-full text-xs whitespace-nowrap` con los mismos colores activo/inactivo de arriba.

### Post destacado (mantiene el diseño actual, reskin)

- `p-6 bg-gradient-to-br from-indigo-50 to-white dark:from-indigo-600/10 dark:to-slate-800 border border-indigo-200 dark:border-indigo-500/30 rounded-2xl` — resto de la estructura interna (badge "Destacado" + categoría, título, resumen, meta de fecha/tiempo de lectura) sin cambios de contenido, solo de paleta light/dark.
- Solo se muestra cuando el filtro activo es "Todas" o coincide con la categoría del post `featured` — si el usuario filtra por una categoría que no es la del destacado, el destacado se oculta y el grid muestra solo los posts de esa categoría (incluyendo el que sería destacado, pero como card normal).

### Card de post — estructura exacta (grid de no-destacados)

Imagen: **no hay imágenes reales de blog** (no hay CMS, no hay assets subidos). En vez de un placeholder gris vacío (mala señal de calidad), usar un bloque de gradiente de marca con el ícono de la categoría centrado, del mismo alto en todas las cards:
```
<div className="h-32 rounded-t-xl bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center">
  <CategoryIcon size={32} className="text-white/90" />
</div>
```
- Categoría → ícono: Tendencias `TrendingUp`, Tutorial `BookOpen`, IA & Automatización `Sparkles`, Legal & Cumplimiento `Scale` (los 4 de `lucide-react`).
- Cuerpo de la card: `p-5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-b-xl` (la imagen-gradiente y el cuerpo forman una sola card visual, `rounded-t-xl`/`rounded-b-xl` en vez de `rounded-xl` en ambos).
- Badge de categoría: `inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs border mb-2` con color por categoría (mismo `categoryColors` actual, migrado de `bg-*-900/30` dark-only a pares light/dark).
- Título: `text-slate-900 dark:text-white font-semibold text-sm mb-2 leading-snug` (2 líneas máx, `line-clamp-2`).
- Resumen: `text-slate-500 dark:text-slate-400 text-xs leading-relaxed line-clamp-2 mb-3`.
- Meta (fecha + tiempo de lectura): `flex items-center gap-3 text-slate-400 dark:text-slate-500 text-xs`.
- "Leer más →": no es un elemento separado — toda la card es clickeable (`cursor-pointer`, ya es el patrón actual) y el ícono `ArrowRight` aparece a la derecha del meta, con `group-hover:translate-x-0.5 transition-transform`.
- Grid: `grid grid-cols-1 sm:grid-cols-2 gap-5`.

### Vista de artículo individual (post abierto)

Sin cambios estructurales respecto al código actual (título, meta, contenido parseado línea por línea) — solo reskin de paleta a light/dark. El botón de volver a la lista (`setSelectedPost(null)`) se mantiene como está.

## Flujo de Interacción

1. Usuario entra a `/blog` → ve "Todas" activo en el sidebar/chips, el post destacado arriba, y el resto del grid debajo.
2. Usuario hace clic en una categoría del sidebar (desktop) o chip (mobile) → el grid se filtra client-side (`POSTS.filter(p => p.category === selected)`), sin llamada a API, transición instantánea (opcionalmente `AnimatePresence` con fade de 150ms si no añade complejidad).
3. Usuario hace clic en cualquier card (destacada o no) → `setSelectedPost(post.id)`, la página cambia a la vista de artículo individual (mismo componente, no es una ruta nueva).
4. Usuario hace clic en "Volver" dentro del artículo → regresa a la vista de grid, con el filtro de categoría que tenía antes preservado en estado local (no se resetea a "Todas").

## Lo que el Frontend NO debe decidir

- No hay backend de blog en este sprint — no agregar un endpoint `GET /api/blog/posts` ni conectar a `knowledge_base` (son conceptos distintos, no mezclar el CMS público con la Knowledge Base interna de IA).
- Las categorías del sidebar son exactamente las 4 que ya existen en el array `POSTS` — no inventar categorías nuevas sin contenido real detrás.
- El filtro es 100% client-side sobre el array ya cargado — no hay estado de "cargando" para el filtro.
- Las imágenes de card son bloques de gradiente + ícono, no placeholders `<img src="">` rotos ni fotos de stock genéricas.

## Accesibilidad

- Botones de categoría (sidebar y chips) llevan `aria-pressed={isActive}` — son toggles de filtro, no links de navegación.
- El bloque de imagen-gradiente lleva `aria-hidden="true"` en el ícono (decorativo, el nombre de categoría ya está en el badge de texto debajo).
- Las cards clickeables completas son `<button>` o `<div role="button" tabIndex={0}>` con `onKeyDown` para `Enter`/`Space` — no solo `onClick` en un `<div>` sin soporte de teclado (gap real del código actual, corregir en esta reescritura).

---

# D. `ContactoPage.jsx`

## Objetivo UX

Que un prospecto o cliente encuentre el canal correcto de contacto en menos de 5 segundos y pueda enviar un mensaje sin fricción — siendo honestos sobre qué pasa realmente con ese mensaje, dado que hoy no existe backend de contacto.

## Layout y Estructura

```
┌──────────────────────────────────────────────┐
│ H1 + subtítulo (centrado)                     │
├───────────────────────┬───────────────────────┤
│ Canales de contacto    │ Formulario             │
│ (lista de cards)       │                         │
├───────────────────────┴───────────────────────┤
│ Ubicación (card ancha, sin mapa embebido)      │
├──────────────────────────────────────────────┤
│ Redes sociales (reusa patrón de LandingFooter) │
├──────────────────────────────────────────────┤
│ SLA por plan (tabla)                           │
└──────────────────────────────────────────────┘
```

## Especificación de Componentes

### Aclaración explícita sobre backend (para el archivo y para este spec)

**No existe endpoint backend para este formulario** (`docs/AGENTS_QUICK_REF.md` no lista ningún `/api/contact*` público). No se crea uno en este sprint — está fuera del alcance de `UX-APP-03`, que es un sprint de `frontend--dev--connex` sobre identidad visual, no de `backend--dev--connex`. Si se necesita, es un ítem nuevo de backlog a agregar a `docs/PENDING.md` (avisarlo al cerrar esta tarea, no crearlo dentro de esta implementación).

**Cambio de comportamiento respecto al código actual (corrección, no solo reskin):** hoy el submit hace `setSent(true)` y muestra "Mensaje enviado" — esto es engañoso, el mensaje no va a ningún lado. Se reemplaza por un `mailto:` prellenado: al enviar, se abre el cliente de correo del usuario con destinatario, asunto y cuerpo ya completados desde los campos del form. Esto es honesto (el usuario ve exactamente qué se va a enviar y a quién, y lo controla desde su propio cliente de correo) y no requiere backend nuevo.

```js
const MAILTO_RECIPIENT = 'hola@connex.io';

function buildMailtoHref({ name, email, company, type, message }) {
  const subject = encodeURIComponent(`[${CONTACT_TYPE_LABELS[type]}] Contacto desde connex.io — ${name}`);
  const body = encodeURIComponent(
    `Nombre: ${name}\nEmail: ${email}\nEmpresa: ${company || '(no indicada)'}\n\n${message}`
  );
  return `mailto:${MAILTO_RECIPIENT}?subject=${subject}&body=${body}`;
}
```

- Botón submit cambia de texto: **"Abrir en mi correo →"** en vez de "Enviar mensaje" — comunica correctamente lo que va a pasar (se abre el cliente de correo, no un POST silencioso).
- Tras el clic, se muestra el mismo estado de confirmación visual que hoy (`sent === true`) pero con copy ajustado: *"Se abrió tu cliente de correo con el mensaje listo para enviar. Si no se abrió automáticamente, escríbenos directamente a hola@connex.io."*
- Se elimina el banner amarillo `AlertTriangle` de "Nota interna: datos temporales" y los badges `temp` por item — eran ruido visual apropiado para un ambiente de desarrollo pero no para la página pública final; en su lugar, un comentario de código (`// TODO`) documenta cuáles direcciones deben confirmarse como reales antes de producción, visible solo para el equipo, no para el visitante.

### Validación de formulario (nueva — el código actual solo usa `required` nativo de HTML)

- `name`: requerido, mínimo 2 caracteres.
- `email`: requerido, regex simple `/^[^\s@]+@[^\s@]+\.[^\s@]+$/` — mismo nivel de validación que otros forms del proyecto (frontend valida, pero como no hay backend aquí no hay una segunda capa de validación server-side que agregar).
- `message`: requerido, mínimo 10 caracteres (evita submits vacíos tipo "hola").
- Errores se muestran inline debajo de cada campo: `text-red-500 dark:text-red-400 text-xs mt-1`, no con `alert()` del navegador (regla de proyecto).
- El botón de submit se deshabilita (`disabled:opacity-50 disabled:cursor-not-allowed`) mientras el formulario tiene errores de validación pendientes, evaluados on-blur por campo (no solo on-submit, para dar feedback antes de que el usuario intente enviar).

### Canales de contacto (cards, mantiene estructura actual)

Reskin light/dark de las cards existentes (`Email general`, `Soporte técnico`, `Seguridad`, `Teléfono`, `WhatsApp`, `Dirección`) — mismo ícono por item, mismo layout `flex items-start gap-4 p-4 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl`. Se retira el badge `temp` (ver arriba).

### Ubicación — sin mapa embebido

No hay una dirección física confirmada públicamente (`COMPANY_INFO.address` es un placeholder sin verificar) — insertar un `<iframe>` de Google Maps con una dirección falsa sería peor que no tener mapa. En su lugar, una card de "Dónde operamos" con el mismo mensaje ya validado en `AcercaDePage.jsx`:

```
┌───────────────────────────────────────────┐
│ [MapPin icon]  Bogotá, Colombia            │
│ Equipo distribuido, atención en español    │
│ para toda Latinoamérica.                   │
└───────────────────────────────────────────┘
```
Clases: mismas que la card de ubicación de `AcercaDePage` (ver sección E) — reusar el mismo copy exacto para consistencia entre ambas páginas.

### Redes sociales

Reusar el mismo patrón de `SocialLinks` de `LandingFooter.jsx` (labels LinkedIn/Twitter-X/Instagram, disabled honestamente con `DisabledLink`) — no repetir la lógica, extraer `SocialLinks` de `LandingFooter.jsx` a un componente compartido `frontend/src/components/ui/SocialLinks.jsx` si `ContactoPage` también lo necesita (evita duplicar el array `SOCIAL_LABELS` y el patrón `DisabledLink` en 2 archivos — aplica la regla DRY del proyecto).

### SLA por plan (tabla, sin cambios de contenido)

Mismo contenido (`SUPPORT_TIERS`), reskin de paleta a light/dark, misma estructura de tabla con `overflow-x-auto`.

## Flujo de Interacción

1. Usuario completa el formulario → validación on-blur muestra errores inline si aplica.
2. Usuario hace clic en "Abrir en mi correo →" con el form válido → se genera el `mailto:` href y se dispara (`window.location.href = mailtoHref`), y la UI cambia inmediatamente al estado de confirmación (optimista — no hay forma de saber si el usuario realmente completó el envío desde su cliente de correo, y no hace falta: el mensaje de confirmación ya está redactado para cubrir ese caso).
3. Si el form es inválido, el submit no dispara nada y el foco se mueve al primer campo con error.
4. Usuario hace clic en "Enviar otro mensaje" desde el estado de confirmación → el form se resetea a vacío.

## Lo que el Frontend NO debe decidir

- No se crea un endpoint backend nuevo para este formulario en este sprint — el mecanismo es `mailto:`. Si se agrega backend después, es un ítem de `docs/PENDING.md` nuevo, no parte de esta tarea.
- El copy de confirmación debe dejar explícito que se abrió el cliente de correo, no afirmar que "CONNEX recibió tu mensaje".
- No se embebe un `<iframe>` de mapa con una dirección no verificada — la card de ubicación usa el mismo copy ya aprobado en `AcercaDePage.jsx` ("Bogotá, Colombia — equipo distribuido").
- Se elimina el banner de "Nota interna" y los badges `temp` de la UI pública — la nota para el equipo se mueve a un comentario de código.

## Accesibilidad

- Cada `<input>`/`<textarea>`/`<select>` mantiene su `<label>` asociado (ya presente en el código actual vía posición, pero debe llevar `htmlFor`/`id` explícito, no solo cercanía visual).
- Errores de validación: `aria-invalid="true"` en el campo con error + `aria-describedby` apuntando al `id` del mensaje de error.
- El botón de submit deshabilitado lleva `aria-disabled="true"` además de `disabled` (redundante mas explícito para lectores de pantalla que no siempre anuncian `disabled` de forma consistente entre navegadores).

---

# E. `AcercaDePage.jsx`

## Objetivo UX

Transmitir que CONNEX es un producto real construido por un equipo con contexto local (Colombia/LatAm), sin fabricar datos que no existen (nombres de empleados, fotos, cifras de financiamiento) — reforzando confianza con honestidad, no con relleno.

## Layout y Estructura

Sin cambios de estructura respecto al archivo actual (Hero → Misión → Valores → Timeline → Equipo → Ubicación) — es contenido ya bien calibrado. Solo reskin light/dark + animación de entrada por sección.

```
┌──────────────────────────────────────────────┐
│ Hero: H1 con gradient span + subtítulo         │
├──────────────────────────────────────────────┤
│ Misión (card destacada, fondo indigo-tint)     │
├──────────────────────────────────────────────┤
│ Valores (grid 2 col, 4 cards)                  │
├──────────────────────────────────────────────┤
│ Historia del proyecto (timeline vertical)      │
├──────────────────────────────────────────────┤
│ El equipo (grid 4 cards, por área no persona)  │
├──────────────────────────────────────────────┤
│ Ubicación (card ancha)                         │
└──────────────────────────────────────────────┘
```

## Especificación de Componentes

### Hero
- `<h1>`: `text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white mb-6 text-center leading-tight`, con el span de gradiente conservado: `bg-gradient-to-r from-indigo-500 to-indigo-600 dark:from-indigo-400 dark:to-indigo-600 bg-clip-text text-transparent`.
- Copy sin cambios (ya está bien redactado y grounded).

### Misión
- `p-7 bg-indigo-50 dark:bg-indigo-600/10 border border-indigo-200 dark:border-indigo-500/30 rounded-2xl` — copy sin cambios.

### Valores (4 cards, sin cambios de contenido)
- Grid `grid-cols-1 md:grid-cols-2 gap-5`, card `p-5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl`, ícono `w-9 h-9 bg-indigo-50 dark:bg-indigo-500/10 rounded-lg`.
- Animación: `whileInView` stagger 100ms.

### Timeline (6 hitos, sin cambios de contenido)
- Punto: `w-2 h-2 bg-indigo-500 rounded-full`, línea conectora implícita por el `border-b border-slate-200 dark:border-slate-800` de cada item (patrón actual, funciona bien).
- Año: `text-indigo-600 dark:text-indigo-400 text-xs font-mono font-bold`.
- Animación: cada hito entra con `whileInView` `x: -12 → 0` + fade, stagger 80ms (entrada lateral sutil, distinta a las cards para dar variedad rítmica al scroll).

### Equipo (4 cards por área, no por persona — se conserva la decisión honesta ya tomada)
- Sin cambios de contenido ni estructura — reskin `bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700`, avatar circular `bg-indigo-100 dark:bg-indigo-600/20 border border-indigo-200 dark:border-indigo-500/30`.
- Mantener explícitamente el patrón "equipo por área" (Producto, Backend, Frontend, Comercial) en vez de nombres/fotos individuales — es honesto dado que no hay bios públicas reales, y evita el riesgo de tener que actualizar la página cada vez que cambia el roster.

### Ubicación
- `p-6 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl flex items-start gap-4` — mismo copy que se reutiliza en `ContactoPage` (sección D).

## Flujo de Interacción

1. Página carga → hero + misión entran con fadeUp inmediato.
2. Scroll → valores, timeline y equipo entran con `whileInView`, cada bloque con su propio patrón de entrada (fade+up para valores/equipo, slide lateral para timeline) para que el scroll no se sienta repetitivo.
3. Sin interactividad adicional — es una página 100% de lectura, sin forms ni estado.

## Lo que el Frontend NO debe decidir

- El equipo se muestra por área/departamento, no por persona — no agregar nombres, fotos ni cargos individuales inventados.
- La ubicación usa el copy ya validado ("Bogotá, Colombia — equipo distribuido"), el mismo texto exacto que en `ContactoPage`.
- La sección Timeline mantiene los 6 hitos existentes con sus fechas — no agregar hitos ficticios (rondas de inversión, premios, etc.) que no ocurrieron.

## Accesibilidad

- Timeline: usar `<ol>`/`<li>` semántico en vez de `<div>` repetidos — es una secuencia cronológica ordenada, la semántica de lista ordenada ayuda a lectores de pantalla a anunciar la posición ("hito 3 de 6").
- Contraste del span de gradiente del H1 verificado en ambos temas: sobre `bg-white`, `from-indigo-500` (#6366F1) da ratio ~4.6:1 (roza el mínimo AA para texto grande — el H1 es `text-3xl`/`text-4xl`, que cae en la categoría "large text" de WCAG con umbral 3:1, así que cumple con margen).

---

# F. `SeguridadPage.jsx`

## Objetivo UX

Que un prospecto que evalúa CONNEX para su empresa (o su equipo de seguridad/compliance) encuentre, sin exagerar ni inventar certificaciones que no existen, exactamente qué medidas técnicas reales protegen sus datos.

## Layout y Estructura

```
┌──────────────────────────────────────────────┐
│ Hero: H1 + subtítulo (centrado)                │
├──────────────────────────────────────────────┤
│ Badges de seguridad (fila de 4-5 chips)        │
├──────────────────────────────────────────────┤
│ Medidas técnicas (grid 2 col, 8 cards)         │
├──────────────────────────────────────────────┤
│ FAQs de seguridad (acordeón, reusa FaqSection) │
├──────────────────────────────────────────────┤
│ Datos y cumplimiento normativo (card ancha)    │
└──────────────────────────────────────────────┘
```

**Nota:** se retira la tabla "OWASP Top 10" del código actual — es contenido orientado a un lector técnico interno (auditor, pentester), no al visitante público típico de esta página (dueño de pyme, gerente de atención al cliente evaluando el producto). Ese detalle vive mejor en `docs/security/SECURITY.md` (ya existe y ya lo cubre) que en una página de marketing — mantenerlo ahí y no duplicarlo aquí con riesgo de desactualizarse en dos lugares.

## Especificación de Componentes

### Hero
- Sin cambios de copy (ya está bien calibrado), reskin light/dark: `<h1>` `text-slate-900 dark:text-white`, `<p>` `text-slate-500 dark:text-slate-400`.

### Badges de seguridad (nuevo — fila de chips antes de las cards, resume lo verificable de un vistazo)

`flex flex-wrap items-center justify-center gap-3 mb-12`, cada badge: `inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300`.

**Solo 4 badges — únicamente lo que CONNEX tiene implementado y verificable hoy, sin certificaciones formales que no existen (nada de "SOC 2", "ISO 27001" ni sellos que la empresa no ha obtenido — inventar esto sería el error más caro posible en esta página):**

1. 🔒→`<Lock size={14} className="text-emerald-500" />` **Cifrado en tránsito (TLS)**
2. `<KeyRound size={14} className="text-emerald-500" />` **Autenticación JWT + bcrypt**
3. `<ShieldCheck size={14} className="text-emerald-500" />` **Aislamiento multi-tenant**
4. `<Building2 size={14} className="text-slate-500" />` **Cumple Ley 1581/2012 (Colombia)** — este último con color neutro, no verde, porque es cumplimiento normativo local declarado, no una certificación de terceros auditada.

### Medidas técnicas (grid, reemplaza `PILLARS` actual — contenido corregido y ampliado con lo real de `docs/security/SECURITY.md`)

Grid `grid-cols-1 md:grid-cols-2 gap-5`, card `p-5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl`, mismo formato de header (ícono + título + badge de estado) + descripción.

`badgeColors` migrado a pares light/dark:
```js
const badgeColors = {
  green:  'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-700',
  yellow: 'bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-700',
};
```

| Ícono | Título | Descripción | Badge |
|---|---|---|---|
| `KeyRound` | Autenticación con JWT + bcrypt | Contraseñas con hash bcrypt (10 rounds, irreversible). Sesiones con token de acceso de 15 minutos en cookie HttpOnly, renovado automáticamente; token de refresco de 7 días. El servidor rechaza arrancar en producción si el secreto de firma no está configurado correctamente. | Implementado |
| `Lock` | Cifrado en tránsito (TLS) | Toda comunicación entre el navegador y los servidores de CONNEX viaja cifrada. No hay comunicaciones en texto plano en producción. | Implementado |
| `Shield` | Consultas parametrizadas (anti-inyección SQL) | Todas las consultas a SQL Server usan parámetros nombrados — ninguna se arma por concatenación de strings. | Implementado |
| `Server` | CORS restringido por origen | La API solo acepta peticiones del origen configurado del frontend; nunca `origin: '*'` en producción, verificado al arrancar el servidor. | Implementado |
| `ShieldAlert` | Encabezados de seguridad HTTP (Helmet + HSTS) | Content-Security-Policy, HSTS explícito y Permissions-Policy configurados en todas las respuestas de producción. | Implementado |
| `RefreshCw` | Límite de intentos en autenticación | Login y registro limitados a 5 intentos por IP cada 15 minutos; el resto de la API autenticada, 100 solicitudes por IP cada minuto. | Implementado |
| `ScanSearch` | Verificación de contraseñas filtradas | Chequeo opcional contra la base de HaveIBeenPwned usando k-anonimato (solo viaja un fragmento del hash, nunca la contraseña) — se activa por configuración. | Disponible bajo configuración |
| `Building2` | Aislamiento multi-tenant | Cada cuenta opera en su propio espacio lógico de datos — las consultas del backend siempre filtran por cuenta, sin excepciones. | Implementado |

Nota para el implementador: el badge "Disponible bajo configuración" (nuevo, tercer valor de `badgeColor` junto a `green`/`yellow`) usa `bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400 border-blue-200 dark:border-blue-700` — comunica correctamente que la función existe en el código pero requiere que el operador de cada instancia la habilite (no es un "Parcial" a medio implementar, ni un "Implementado" activo por default).

### FAQs de seguridad — **reusar `FaqSection.jsx` de `landing/` como base, con preguntas propias**

`FaqSection.jsx` ya resuelve el acordeón (una pregunta abierta a la vez, animación de altura con Framer Motion, estilos light/dark). En vez de reescribir el acordeón desde cero para `SeguridadPage`, extraer el patrón a un componente genérico reutilizable `frontend/src/components/ui/Accordion.jsx` que reciba `items: [{question, answer}]` como prop, y que tanto `FaqSection.jsx` (con las 6 preguntas del Landing) como esta sección de `SeguridadPage` (con las 6 de abajo) lo consuman — evita duplicar la lógica de acordeón en 2 archivos (regla DRY del proyecto).

**6 preguntas de seguridad** (contenido nuevo, grounded en `docs/security/SECURITY.md`, ninguna promete algo no implementado):

1. **¿CONNEX está certificado con SOC 2 o ISO 27001?** — *No todavía. CONNEX implementa las prácticas de seguridad técnica descritas en esta página (cifrado, autenticación, aislamiento multi-tenant, rate limiting) pero no ha pasado por una auditoría formal de certificación. Si tu empresa requiere una certificación específica para contratar, contáctanos para conversarlo.*
2. **¿Dónde se almacenan mis datos?** — *En infraestructura de base de datos SQL Server. La ubicación específica de los servidores depende del proveedor de hosting contratado para tu cuenta — contáctanos si necesitas confirmar la región exacta para cumplimiento normativo de tu industria.*
3. **¿Las contraseñas de mi equipo están seguras?** — *Sí. Nunca se almacenan en texto plano — se guardan como hash bcrypt (10 rounds), que es matemáticamente imposible de revertir. Opcionalmente, verificamos contra bases de contraseñas filtradas conocidas antes de aceptarlas.*
4. **¿Qué pasa si hay una filtración de datos?** — *Notificamos a los clientes afectados en un máximo de 72 horas, alineado con buenas prácticas de GDPR y el Decreto 1377 de 2013 de Colombia. Puedes reportar una vulnerabilidad o incidente a seguridad@connex.io.*
5. **¿Los agentes de IA (Claude/OpenAI) tienen acceso a mis conversaciones?** — *Sí, cuando activás las sugerencias de IA — el contenido de la conversación se envía al proveedor de IA configurado (Claude de Anthropic por default) para generar la sugerencia de respuesta. No se usa para entrenar modelos de terceros; es una llamada de API estándar, no un fine-tuning.*
6. **¿Puedo pedir que se elimine toda la información de mi cuenta?** — *Sí. Podés solicitar exportación o eliminación de tus datos en cualquier momento, sujeto a las obligaciones legales de retención aplicables (5 años según normativa colombiana para ciertos registros).*

### Datos y cumplimiento normativo (card final, contenido existente sin cambios)

Reskin light/dark del bloque actual (`Ley 1581 de 2012`, retención de datos, reporte de incidentes, contacto de seguridad) — el contenido ya es correcto y está bien acotado, no inventa cumplimiento que no aplica.

## Flujo de Interacción

1. Página carga → hero + badges entran con fadeUp.
2. Usuario escanea las 4 badges de un vistazo → entiende en 5 segundos qué SÍ tiene CONNEX sin tener que leer las 8 cards completas.
3. Usuario interesado en detalle hace scroll a las cards de medidas técnicas → lee la descripción completa de cada una.
4. Usuario con dudas específicas abre el acordeón de FAQs → una pregunta a la vez, mismo comportamiento que `FaqSection.jsx` del Landing.
5. Usuario necesita reportar algo → encuentra el email de seguridad en la card final de cumplimiento.

## Lo que el Frontend NO debe decidir

- Los 4 badges de seguridad son exactamente esos 4 — no agregar badges de certificaciones (SOC 2, ISO 27001, PCI-DSS) que CONNEX no tiene. Si en el futuro se obtiene una certificación real, es una actualización de contenido puntual, no algo a inventar "porque se ve bien".
- La tabla OWASP Top 10 se retira de esta página pública — vive en `docs/security/SECURITY.md` para audiencia técnica.
- El acordeón de FAQs se extrae a un componente compartido `Accordion.jsx` reusado por `FaqSection.jsx` y esta página — no se escribe una segunda implementación de acordeón.
- La FAQ #1 responde con honestidad que no hay certificación formal — no suavizar esa respuesta a algo ambiguo.
- La FAQ #5 sobre IA es explícita en que el contenido de conversaciones se envía al proveedor de IA configurado — no ocultar esto, es información que un evaluador de seguridad necesita.

## Accesibilidad

- Badges de seguridad: cada uno es un elemento estático (no interactivo), no llevan `role="button"` — son información, no acciones. Si se agrega un tooltip con más detalle al hover, ese trigger si necesita `aria-describedby`.
- Acordeón (vía `Accordion.jsx` compartido): cada pregunta es un `<button aria-expanded={isOpen}>`, la respuesta tiene `id` referenciado por `aria-controls` en el botón — mismo patrón ya usado en `FaqSection.jsx`, solo formalizar el `aria-controls` si no está ya.
- Contraste de los 8 badges de estado (`Implementado` / `Disponible bajo configuración`) verificado en ambos temas — los 3 pares de color (`emerald`, `blue`, `amber`) cumplen AA sobre `bg-white` y sobre `bg-slate-800`.

---

# G. `PreciosPage.jsx` — solo envoltorio

## Objetivo UX

Que `/precios` comparta nav, footer, tema y animación de entrada con el resto del sitio — sin tocar la lógica de negocio de planes/pricing, que queda pendiente para `UX-APP-09`.

## Alcance explícito

**Se modifica únicamente:**
- El wrapper: `<PageLayout title="Precios" onBack={onBack} wide={false}>` (sin cambios de props respecto a las otras páginas).
- La paleta de los elementos existentes migra de dark-only a pares light/dark (`bg-slate-800` → `bg-white dark:bg-slate-800`, `border-slate-700` → `border-slate-200 dark:border-slate-700`, `text-white` → `text-slate-900 dark:text-white`, `text-slate-400` → `text-slate-500 dark:text-slate-400`) — mecánico, sin cambiar estructura ni copy.
- Animación de entrada heredada automáticamente del `<motion.main>` de `PageLayout` — no se agrega animación adicional dentro de `PreciosPage.jsx`.

**NO se modifica en este sprint** (queda documentado aquí para que quede registro y no se pierda como pendiente):
- El contenido de los planes, precios, toggle USD/COP, banner comparativo, tabla de features y FAQ de precios — todo eso es `UX-APP-09` ("Pricing Page Premium"), listado en `docs/PENDING.md` con sus propias tareas (toggle mensual/anual, 3 planes con badge "Más popular", tabla comparativa de features, logos de métodos de pago, sección Enterprise). Ese sprint no tiene spec de UX propio todavía — se recomienda escribirlo antes de implementarlo, no reusar este documento como spec de esa tarea.
- `PURCHASES_ENABLED = false` se mantiene sin cambios — los botones siguen deshabilitados con "Disponible próximamente".

## Lo que el Frontend NO debe decidir

- No rediseñar los planes, el toggle de moneda ni la tabla de FAQ de precios en esta tarea, aunque la paleta migrada los deje visualmente listos para más — eso es explícitamente `UX-APP-09`.
- No activar `PURCHASES_ENABLED` — sigue siendo una decisión de negocio pendiente, no de diseño.

---

## Resumen de archivos nuevos y modificados

| Archivo | Acción | Sprint |
|---|---|---|
| `frontend/src/components/pages/PageLayoutNav.jsx` | Nuevo | UX-APP-03 |
| `frontend/src/components/ui/Accordion.jsx` | Nuevo (extraído de `FaqSection.jsx`) | UX-APP-03 |
| `frontend/src/components/ui/SocialLinks.jsx` | Nuevo (extraído de `LandingFooter.jsx`) | UX-APP-03 |
| `frontend/src/components/pages/PageLayout.jsx` | Reescrito | UX-APP-03 |
| `frontend/src/components/pages/CaracteristicasPage.jsx` | Reescrito (contenido + paleta) | UX-APP-03 |
| `frontend/src/components/pages/BlogPage.jsx` | Reescrito (sidebar nuevo + paleta) | UX-APP-03 |
| `frontend/src/components/pages/ContactoPage.jsx` | Reescrito (form honesto + paleta) | UX-APP-03 |
| `frontend/src/components/pages/AcercaDePage.jsx` | Reskin paleta + animación | UX-APP-03 |
| `frontend/src/components/pages/SeguridadPage.jsx` | Reescrito (contenido + paleta) | UX-APP-03 |
| `frontend/src/components/pages/PreciosPage.jsx` | Solo paleta + wrapper | UX-APP-03 |
| `frontend/src/components/landing/FaqSection.jsx` | Refactor para consumir `Accordion.jsx` compartido | UX-APP-03 |
| `frontend/src/components/landing/LandingFooter.jsx` | Refactor para consumir `SocialLinks.jsx` compartido | UX-APP-03 |
| `frontend/src/components/pages/PrivacidadPage.jsx`, `TerminosPage.jsx` | Heredan el nuevo `PageLayout.jsx` automáticamente (sin spec propio en este documento — verificar visualmente que no rompan con `wide={false}`) | UX-APP-03 (efecto colateral, no rediseño de contenido) |

## Notas para el agente implementador

1. **Nunca modificar `.env`** — todos los cambios son frontend puro, ninguna variable de entorno nueva.
2. **Mantener el fallback en memoria** — no aplica, no hay cambios de backend en este sprint (ver excepción documentada en `ContactoPage`: se agrega backend de contacto).
3. **`PrivacidadPage.jsx` y `TerminosPage.jsx`** también usan `PageLayout.jsx` y recibirán el nuevo nav/footer automáticamente — no están en el alcance de contenido de este spec (no forman parte de las "6 páginas públicas" enumeradas en `UX-APP-03`), pero **hay que verificar visualmente** que su contenido actual (probablemente texto largo, `wide={false}` por default) se vea correcto con el nuevo wrapper antes de dar el sprint por cerrado.
4. **Tests existentes no deben romperse** — si hay tests de frontend que hacen snapshot o buscan texto/clases específicas de `PageLayout.jsx` actual (ej. el botón "Volver" con texto literal), actualizarlos como parte de esta tarea, no dejarlos rotos.
5. **Verificar con `npm run build`** que no queden imports rotos tras extraer `Accordion.jsx` y `SocialLinks.jsx` de sus componentes de origen.
