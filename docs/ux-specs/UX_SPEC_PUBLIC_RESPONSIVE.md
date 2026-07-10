# UX Spec — Responsive Landing.jsx + PageLayout.jsx (AUDIT-CRIT-02)

> ✅ **Implementado** — ver `docs/COMPLETED.md`.

**Versión:** 1.0
**Fecha:** 2026-07-03
**Autor:** Senior Product Designer, CONNEX
**Destino:** Agente `frontend--dev--connex`
**Contexto:** `Landing.jsx` y `PageLayout.jsx` (layout compartido de 8 páginas públicas) no tienen breakpoints responsive funcionales. Es la puerta de entrada pública del producto — crítico antes de cualquier lanzamiento.
**Alcance:** Esto es el arreglo mínimo viable de responsividad sobre la estructura **actual** de ambos archivos. NO es el rediseño completo de `docs/ux-specs/UX_SPEC_VISUAL_IDENTITY.md` (6 sprints, aún no implementado, incluye light mode default y reescritura en subcomponentes). Cuando ese rediseño se ejecute, debe heredar los mismos principios de breakpoint definidos aquí (`md:` = 768px como umbral principal, confirmado en la sección 10.6 de ese spec).

---

## Objetivo UX

Que un agente o prospecto que abre CONNEX desde un teléfono (320–428px) pueda leer el hero, navegar el menú, comparar planes y llegar al footer sin texto cortado, botones desbordados ni columnas ilegibles — con la misma jerarquía visual que en desktop, solo reflowed.

---

## Breakpoints de referencia (Tailwind default, sin config custom)

```
Base (mobile):  0–639px    sin prefijo
sm:             ≥640px     móvil grande / phablet
md:             ≥768px     tablet — umbral navbar desktop↔hamburguesa
lg:             ≥1024px    desktop — 3ra/4ta columna en grids
```

`frontend/tailwind.config.js` no tiene `screens` custom — se usan los breakpoints default de Tailwind 3.3. No agregar breakpoints custom (`xs`, etc.) para esta tarea.

---

# A. Landing.jsx

## Layout y Estructura

```
MOBILE (<768px)                          DESKTOP (≥768px)
┌────────────────────────┐               ┌──────────────────────────────────────┐
│ [Logo] Iniciar Sesión ☰│ h:~56px       │ [Logo]  Caract. Precios  [Iniciar Ses]│ h:64px
├────────────────────────┤               ├────────────────────────────────────────┤
│ (dropdown si ☰ abierto)│ overlay        │                                        │
├────────────────────────┤               │         Hero (texto centrado)          │
│   Hero (stack vertical) │               │         CTAs en fila                  │
│   H1 3xl, botones full  │               │         Mockup ancho                  │
│   width apilados        │               └────────────────────────────────────────┘
├────────────────────────┤               ┌────────────────────────────────────────┐
│ Stats: 1 columna        │               │ Stats: 3 columnas                     │
├────────────────────────┤               └────────────────────────────────────────┘
│ Features: 1 columna     │               ┌────────────────────────────────────────┐
├────────────────────────┤               │ Features: 2 col (md) / 3 col (lg)     │
│ Pricing: 1 columna      │               └────────────────────────────────────────┘
├────────────────────────┤               ┌────────────────────────────────────────┐
│ CTA final               │               │ Pricing: 2 col (md) / 4 col (lg)      │
├────────────────────────┤               └────────────────────────────────────────┘
│ Footer: 2 columnas      │               ┌────────────────────────────────────────┐
└────────────────────────┘               │ Footer: 4 columnas                    │
                                          └────────────────────────────────────────┘
```

## Especificación de Componentes

### 1. Navbar

**Contenedor:**
- Actual: `max-w-7xl mx-auto px-6 py-4 flex items-center justify-between`
- Nuevo: `max-w-7xl mx-auto px-4 sm:px-6 py-3 sm:py-4 flex items-center justify-between`

**Logo (icono + wordmark):**
- Icono: `w-8 h-8 sm:w-10 sm:h-10 bg-gradient-to-br from-indigo-500 to-indigo-600 rounded-lg flex items-center justify-center shrink-0` — `<MessageCircle size={20} className="text-white sm:hidden" />` / `size={24}` en `sm:` (o simplemente dejar `size={22}` fijo, la diferencia es marginal)
- Wordmark: `text-lg sm:text-2xl font-bold bg-gradient-to-r from-indigo-400 to-indigo-600 bg-clip-text text-transparent`

**Links de navegación (Características, Precios):**
- Envolver en contenedor: `hidden md:flex items-center gap-6`
- Clases de cada link sin cambios: `text-slate-300 hover:text-white transition`

**Botón "Iniciar Sesión" (siempre visible, es la acción de mayor prioridad):**
- Actual: `px-6 py-2 bg-indigo-600 hover:bg-indigo-700 rounded-lg text-white font-semibold transition`
- Nuevo: `px-3 py-1.5 text-xs sm:px-4 sm:py-2 sm:text-sm md:px-6 md:py-2 md:text-base bg-indigo-600 hover:bg-indigo-700 rounded-lg text-white font-semibold transition whitespace-nowrap`

**Botón hamburguesa (nuevo, solo <768px):**
```jsx
<button
  onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
  className="md:hidden p-2.5 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white transition"
  aria-label={mobileMenuOpen ? 'Cerrar menú' : 'Abrir menú'}
  aria-expanded={mobileMenuOpen}
  aria-controls="landing-mobile-menu"
>
  {mobileMenuOpen ? <X size={22} /> : <Menu size={22} />}
</button>
```
- Importar `Menu` y `X` de `lucide-react` (agregar al import existente en la línea 3).
- Ubicación: dentro del mismo `flex items-center gap-3 sm:gap-6` que envuelve el botón de login, a su derecha. Estructura del lado derecho del nav:
  ```jsx
  <div className="flex items-center gap-3 sm:gap-6">
    <div className="hidden md:flex items-center gap-6">{/* links */}</div>
    <button /* Iniciar Sesión */ />
    <button className="md:hidden ..." /* hamburguesa */ />
  </div>
  ```

**Dropdown móvil (nuevo, solo cuando `mobileMenuOpen === true` y viewport <768px):**
```jsx
{mobileMenuOpen && (
  <div id="landing-mobile-menu" className="md:hidden border-t border-slate-700 bg-slate-900/98 backdrop-blur px-4 py-3 flex flex-col gap-1">
    <Link to="/caracteristicas" onClick={() => setMobileMenuOpen(false)} className="px-3 py-3 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white transition text-sm font-medium">
      Características
    </Link>
    <Link to="/precios" onClick={() => setMobileMenuOpen(false)} className="px-3 py-3 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white transition text-sm font-medium">
      Precios
    </Link>
  </div>
)}
```
- Es hijo directo del `<nav>` (que ya es `fixed w-full`), NO del `<div className="max-w-7xl...">` interno — así ocupa el ancho completo y se superpone al contenido de la página en lugar de empujarlo. Este solapamiento es comportamiento esperado (el usuario está interactuando con el menú, no leyendo el hero).
- Sin animación de entrada — `tailwindcss-animate` no está instalado en este proyecto todavía (ver `UX_SPEC_VISUAL_IDENTITY.md` sprint VISUAL-01, no implementado). Mostrar/ocultar instantáneo es aceptable para este fix. No agregar `animate-in` ni dependencias nuevas.
- Estado normal: oculto (`mobileMenuOpen === false`, no se renderiza — no usar `hidden`, usar renderizado condicional para no dejar el elemento en el DOM/tab order cuando está cerrado).
- Estado vacío/carga/error: no aplica, es navegación estática.

### 2. Hero

**Sección contenedora:**
- Actual: `pt-32 pb-20 px-6`
- Nuevo: `pt-24 sm:pt-28 md:pt-32 pb-12 sm:pb-16 md:pb-20 px-4 sm:px-6`

**H1:**
- Actual: `text-6xl font-bold text-white mb-6`
- Nuevo: `text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-bold text-white mb-4 sm:mb-6 leading-tight`
- `leading-tight` es necesario porque a `text-3xl` en 2 líneas el line-height default de Tailwind deja demasiado aire.

**Subtítulo:**
- Actual: `text-xl text-slate-400 mb-8`
- Nuevo: `text-base sm:text-lg md:text-xl text-slate-400 mb-6 sm:mb-8`

**Contenedor de CTAs:**
- Actual: `flex items-center justify-center gap-4`
- Nuevo: `flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 sm:gap-4`

**Botón primario "Iniciar Sesion":**
- Actual: `px-8 py-3 bg-indigo-600 hover:bg-indigo-700 rounded-lg text-white font-semibold text-lg transition flex items-center gap-2`
- Nuevo: `w-full sm:w-auto justify-center px-6 sm:px-8 py-3 bg-indigo-600 hover:bg-indigo-700 rounded-lg text-white font-semibold text-base sm:text-lg transition flex items-center gap-2`

**Botón secundario "Ver Demo":**
- Actual: `px-8 py-3 border border-slate-700 hover:border-slate-600 rounded-lg text-white font-semibold text-lg transition`
- Nuevo: `w-full sm:w-auto px-6 sm:px-8 py-3 border border-slate-700 hover:border-slate-600 rounded-lg text-white font-semibold text-base sm:text-lg transition text-center`

**Hero mockup placeholder:**
- Actual: `mt-16 p-8 bg-gradient-to-b from-slate-800 to-slate-900 rounded-2xl border border-slate-700`
- Nuevo: `mt-10 sm:mt-12 md:mt-16 p-4 sm:p-6 md:p-8 bg-gradient-to-b from-slate-800 to-slate-900 rounded-2xl border border-slate-700`
- Icono interno (`MessageCircle size={64}`) sin cambio — el `aspect-video` ya escala con el contenedor.

### 3. Stats

**Grid contenedor:**
- Actual: `max-w-6xl mx-auto px-6 grid grid-cols-3 gap-8 text-center`
- Nuevo: `max-w-6xl mx-auto px-4 sm:px-6 grid grid-cols-1 sm:grid-cols-3 gap-6 sm:gap-8 text-center`
- A partir de `sm:` (640px) los 3 números caben en fila porque son cortos ("50+", "100K+", "99.9%"). Debajo de eso, se apilan para que las descripciones no rompan a 2 líneas ilegibles.

**Sección contenedora:**
- Actual: `py-16 bg-slate-800/50 border-y border-slate-700`
- Nuevo: `py-10 sm:py-12 md:py-16 bg-slate-800/50 border-y border-slate-700`

**Número (`text-4xl font-bold text-indigo-400`):**
- Nuevo: `text-3xl sm:text-4xl font-bold text-indigo-400`

### 4. Features

**Sección contenedora:**
- Actual: `py-20 px-6`
- Nuevo: `py-12 sm:py-16 md:py-20 px-4 sm:px-6`

**H2:**
- Actual: `text-4xl font-bold text-white mb-4 text-center`
- Nuevo: `text-2xl sm:text-3xl md:text-4xl font-bold text-white mb-3 sm:mb-4 text-center`

**Grid (ya tiene breakpoints, ajustar solo gap):**
- Actual: `grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8`
- Nuevo: `grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6 md:gap-8`
- Columnas: 1 en mobile/tablet chico (<768px), 2 en tablet (768–1023px), 3 en desktop (≥1024px). Sin cambio de esta lógica — ya es correcta.

### 5. Pricing

**Sección contenedora:**
- Actual: `py-20 px-6 bg-slate-800/50 border-y border-slate-700`
- Nuevo: `py-12 sm:py-16 md:py-20 px-4 sm:px-6 bg-slate-800/50 border-y border-slate-700`

**H2:** mismo patrón que Features (`text-2xl sm:text-3xl md:text-4xl`).

**Grid (ya tiene breakpoints, ajustar solo gap):**
- Actual: `grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6`
- Nuevo: `grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6`
- 1 columna <768px, 2 columnas 768–1023px, 4 columnas ≥1024px. Sin cambio de esta lógica — ya es correcta.

### 6. CTA final

**Sección contenedora:**
- Actual: `py-20 px-6`
- Nuevo: `py-12 sm:py-16 md:py-20 px-4 sm:px-6`

**H2:**
- Actual: `text-4xl font-bold text-white mb-6`
- Nuevo: `text-2xl sm:text-3xl md:text-4xl font-bold text-white mb-4 sm:mb-6`

**Botón:**
- Actual: `px-8 py-4 bg-indigo-600 hover:bg-indigo-700 rounded-lg text-white font-semibold text-lg transition`
- Nuevo: `w-full sm:w-auto px-6 sm:px-8 py-3.5 sm:py-4 bg-indigo-600 hover:bg-indigo-700 rounded-lg text-white font-semibold text-base sm:text-lg transition`

### 7. Footer

**Sección contenedora:**
- Actual: `border-t border-slate-700 bg-slate-900 py-8 px-6`
- Nuevo: `border-t border-slate-700 bg-slate-900 py-8 px-4 sm:px-6`

**Grid de columnas (Producto / Empresa / Legal / Conecta):**
- Actual: `max-w-6xl mx-auto grid grid-cols-4 gap-8 mb-8`
- Nuevo: `max-w-6xl mx-auto grid grid-cols-2 md:grid-cols-4 gap-6 sm:gap-8 mb-8`
- 2 columnas en mobile/tablet (<768px) — 4 listas de 2-3 links son legibles en 2×2. 4 columnas desde `md:` (768px). NO usar `grid-cols-1` en mobile: dejaría el footer excesivamente largo con scroll innecesario, y cada columna tiene máximo 3 links cortos.

**Copyright inferior:** sin cambios (`text-center text-slate-600 text-sm border-t border-slate-700 pt-8`) — ya centra y envuelve bien a cualquier ancho.

---

# B. PageLayout.jsx

Este layout envuelve las 8 páginas públicas: `AcercaDePage`, `BlogPage`, `CaracteristicasPage`, `ContactoPage`, `PreciosPage`, `PrivacidadPage`, `SeguridadPage`, `TerminosPage`.

## Layout y Estructura

```
MOBILE (<640px)                    DESKTOP (≥640px)
┌──────────────────────┐           ┌────────────────────────────────────────┐
│← [Logo]CONNEX     h:56│           │← Volver | [Logo]CONNEX      Título h:64│
├──────────────────────┤           ├──────────────────────────────────────────┤
│                        │           │                                          │
│   contenido (children) │           │        contenido (children, max-w-4xl) │
│   px-4                 │           │        centrado, px-6                  │
│                        │           │                                          │
├──────────────────────┤           ├──────────────────────────────────────────┤
│ © footer               │           │              © footer                  │
└──────────────────────┘           └────────────────────────────────────────┘
```

## Especificación de Componentes

### Nav

**Contenedor:**
- Actual: `max-w-7xl mx-auto px-6 py-4 flex items-center justify-between`
- Nuevo: `max-w-7xl mx-auto px-4 sm:px-6 py-3 sm:py-4 flex items-center justify-between`

**Grupo izquierdo (back + divider + logo):**
- Actual: `flex items-center gap-4`
- Nuevo: `flex items-center gap-2 sm:gap-4 min-w-0` (`min-w-0` permite que el wordmark trunque en vez de forzar overflow horizontal de la página si el título fuera larguísimo — salvaguarda, no cambia el layout visual normal)

**Botón "Volver":**
- Actual: `flex items-center gap-2 text-slate-400 hover:text-white transition group` con `<span className="text-sm">Volver</span>`
- Nuevo: sin cambio de clases — a 320px de ancho ya cabe (`← Volver` + divider + logo + "CONNEX" ≈ 200px de 320-32px de padding = 288px disponibles). No ocultar el texto "Volver": es la única forma de regresar y debe permanecer legible.

**Divider:**
- Sin cambios: `w-px h-5 bg-slate-700`

**Logo (icono + wordmark):**
- Icono: actual `w-8 h-8` → sin cambio, ya es compacto
- Wordmark: actual `text-xl font-bold ...` → Nuevo: `text-lg sm:text-xl font-bold bg-gradient-to-r from-indigo-400 to-indigo-600 bg-clip-text text-transparent`

**Título (lado derecho):**
- Sin cambios: `text-slate-400 text-sm hidden sm:block` — ya está correctamente oculto en mobile (no hay espacio, y es redundante con el `<h1>` de cada página).

### Contenido

**Wrapper:**
- Actual: `pt-24 pb-20 px-6` con `<div className="max-w-4xl mx-auto">`
- Nuevo: `pt-20 sm:pt-24 pb-12 sm:pb-16 md:pb-20 px-4 sm:px-6`
- `max-w-4xl mx-auto` sin cambios — 896px es un ancho de lectura correcto en cualquier viewport, no requiere breakpoint.

### Footer

**Contenedor:**
- Actual: `border-t border-slate-700 py-6 px-6 text-center text-slate-600 text-sm`
- Nuevo: `border-t border-slate-700 py-6 px-4 sm:px-6 text-center text-slate-600 text-sm`

## Tipografía en las 8 páginas hijas (fuera de PageLayout.jsx, pero mismo root cause)

`PageLayout.jsx` no controla la tipografía del `<h1>` de cada página — vive en cada archivo hijo. Para que el fix sea coherente, aplicar el mismo patrón de escalado en el `<h1>` de las 8 páginas:
- Patrón actual repetido en todas: `text-4xl font-bold text-white mb-4` (o `mb-6`)
- Patrón nuevo: `text-2xl sm:text-3xl md:text-4xl font-bold text-white mb-3 sm:mb-4` (mantener el `mb` original de cada archivo)

Grids internas que YA tienen `md:` (no requieren cambio, ya son responsive correctas):
- `AcercaDePage.jsx`: `grid-cols-1 md:grid-cols-2` y `grid-cols-2 md:grid-cols-4` — el segundo caso ya usa 2 columnas en mobile, correcto para datos cortos tipo stat.
- `CaracteristicasPage.jsx`: `grid-cols-1 md:grid-cols-3` y `grid-cols-1 md:grid-cols-2`
- `PreciosPage.jsx`: `grid-cols-1 md:grid-cols-2`
- `ContactoPage.jsx`: `grid-cols-1 md:grid-cols-2`, y tabla con `overflow-x-auto` ya presente — correcto, no tocar.
- `SeguridadPage.jsx`: `grid-cols-1 md:grid-cols-2`, y tabla con `overflow-x-auto` ya presente — correcto, no tocar.

Nota para el implementador: `BlogPage.jsx` línea 208 tiene un `flex items-center justify-between` fuera del alcance de esta auditoría (no es Landing ni PageLayout). Si al probar en 375px ese row se ve apretado, aplicar `flex-col sm:flex-row items-start sm:items-center` — verificar visualmente, no está especificado aquí porque no fue parte del hallazgo AUDIT-CRIT-02.

---

## Flujo de Interacción

1. Usuario abre Landing en mobile (<768px) → ve navbar compacto con logo + botón "Iniciar Sesión" + ícono `Menu`.
2. Usuario toca el ícono `Menu` → `mobileMenuOpen` pasa a `true` inmediatamente (estado local, sin llamada a API) → el ícono cambia a `X` → aparece el panel con "Características" y "Precios" superpuesto sobre el hero.
3. Usuario toca un link del panel → navega vía `react-router-dom` `Link` → el `onClick` inline pone `mobileMenuOpen` en `false` antes/durante la navegación, para que si el usuario vuelve atrás el menú no quede abierto.
4. Usuario toca `X` o hace click fuera del panel → **no hay backdrop-click-to-close especificado en este fix** (a diferencia del Sidebar del dashboard). Es opcional que el frontend agregue un `onClick` en el `<main>` que cierre el menú si está abierto, pero no es requisito de esta spec — mínimo viable es abrir/cerrar solo con el botón hamburguesa.
5. Usuario redimensiona la ventana de <768px a ≥768px con el menú abierto → el panel debe dejar de renderizarse porque su contenedor usa `md:hidden` (CSS puro, no requiere lógica JS adicional) — pero `mobileMenuOpen` puede seguir en `true` en el estado de React; esto es inofensivo porque el `md:hidden` lo oculta visualmente. No es necesario sincronizar el estado con `resize` listeners para este fix.

## Lo que el Frontend NO debe decidir

- El breakpoint del cambio navbar desktop↔hamburguesa es `md:` (768px) — no `sm:` ni `lg:`.
- El panel móvil es un dropdown que se superpone al contenido (position dentro del `<nav>` fixed), no un drawer lateral ni modal centrado — no reutilizar el patrón de `Sidebar.jsx` (slide desde la izquierda con backdrop) para este caso, son contextos distintos (nav superior vs. nav lateral de app).
- No instalar `tailwindcss-animate`, `framer-motion` ni ninguna librería nueva para esta tarea — eso pertenece a `UX_SPEC_VISUAL_IDENTITY.md` (fuera de alcance de AUDIT-CRIT-02). El show/hide del menú móvil es renderizado condicional instantáneo.
- El botón "Iniciar Sesión" permanece siempre visible en el navbar de Landing en todos los breakpoints — nunca se esconde detrás del hamburguesa.
- Footer de Landing usa 2 columnas en mobile (no 1) — ya definido arriba, no reducir a columna única.
- `max-w-4xl` del contenido de `PageLayout.jsx` no cambia entre breakpoints — solo el padding lateral cambia.
- El título de página (`{title}`) en el nav de `PageLayout.jsx` sigue oculto en mobile (`hidden sm:block`) — no se reintroduce en ninguna otra posición del mobile layout, ya que cada página ya muestra su propio `<h1>` como fuente de verdad del título.

## Accesibilidad

- Botón hamburguesa: `aria-label` dinámico (`"Abrir menú"` / `"Cerrar menú"`), `aria-expanded={mobileMenuOpen}`, `aria-controls="landing-mobile-menu"` apuntando al `id` del panel.
- Área táctil del botón hamburguesa: `p-2.5` sobre un ícono de 22px ≈ 40×40px — cumple el mínimo recomendado de 40×40px para touch targets (WCAG 2.5.5 AA relajado; el ideal 44×44 no es estrictamente necesario en un ícono secundario).
- Contraste verificado: `text-slate-300` (#CBD5E1) sobre `bg-slate-900/98` ≈ ratio 11:1 — cumple AA y AAA. `text-slate-400` sobre `bg-slate-800/50` ≈ ratio 5.2:1 — cumple AA (4.5:1 mínimo).
- Los links del panel móvil son elementos `<Link>` reales (no `<div onClick>`) — navegables por teclado (`Tab`) y lectores de pantalla sin trabajo adicional.
- Cuando el panel móvil está cerrado, no debe renderizarse en el DOM (renderizado condicional `{mobileMenuOpen && (...)}`, no `className="hidden"`) para que no quede en el tab order ni sea anunciado por lectores de pantalla mientras está invisible.
