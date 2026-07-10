# UX Spec — Identidad Visual, Animaciones y Rediseño Landing

> ✅ **Implementado** — ver `docs/COMPLETED.md`.

**Versión:** 1.0  
**Fecha:** 2026-07-01  
**Autor:** Senior Product Designer, CONNEX  
**Destino:** Agentes `frontend--dev--connex` · `ux-ui--designer--connex`  
**Contexto:** La plataforma carece de identidad visual propia (logo genérico), no tiene animaciones más allá de los toasts, y la Landing no compite visualmente con los 5 competidores directos analizados (respond.io, trengo.com, botpenguin.com, sleekflow.io, hubspot.es).  
**Implementación:** 6 sprints independientes — VISUAL-01 al VISUAL-06. Cada sprint es un PR separado.

---

## 0. Análisis de Competidores — Decisiones Derivadas

Se analizaron los 5 competidores directos. Hallazgos clave que dictan las decisiones de este spec:

| Patrón | Competidores | Decisión para CONNEX |
|--------|-------------|----------------------|
| Landing en modo claro (default) | 5/5 | Landing usa light mode como default; dark mode disponible via toggle |
| Hero split layout (texto izq, mockup der) | 4/5 | Reemplaza el hero centrado actual |
| Social proof inmediato post-hero | 5/5 | Barra de logos de clientes + badges |
| Copy orientado al problema del cliente | 5/5 | Nuevo headline problema → solución |
| Métricas de ROI cuantificadas | 4/5 | Stats con cifras de negocio específicas |
| Sección de integraciones | 4/5 | Grid con logos WhatsApp, Telegram, Shopify, etc. |
| FAQ / Acordeón | 3/5 | Sección FAQ plegable |
| Video o tour interactivo | 3/5 | Botón "Ver demo en vivo" (Sprint VISUAL-06) |
| Testimonios / casos de estudio | 5/5 | Sección testimonios (Sprint VISUAL-06) |
| Carrusel auto-scroll de logos | 4/5 | Logo carrusel animado con CSS |

Referencia principal de diseño: **respond.io** (el más premium del análisis).

---

## 1. Sistema de Librerías de Animación

### 1.1 Stack elegido

| Librería | Versión | Uso |
|----------|---------|-----|
| `framer-motion` | ^11.x | Animaciones de entrada, transiciones de vista, gestos, scroll-based |
| `tailwindcss-animate` | ^1.x | Clases CSS utilitarias: `animate-fade-in`, `animate-slide-up`, `animate-zoom-in` |
| `@formkit/auto-animate` | ^0.8.x | Listas que se animan solas al añadir/quitar/reordenar items |

### 1.2 Instalación (Sprint VISUAL-01)

```bash
cd frontend
npm install framer-motion @formkit/auto-animate
npm install -D tailwindcss-animate
```

### 1.3 Configuración Tailwind

En `frontend/tailwind.config.js`:
```js
module.exports = {
  darkMode: 'class',          // habilita dark: variante por clase en <html>
  plugins: [
    require('tailwindcss-animate'),
  ],
}
```

### 1.4 Estilos de animación por zona

| Zona | Estilo | Características |
|------|--------|-----------------|
| Dashboard / App interior | **Moderno/Fluido (B)** | Spring physics, slide+fade, 200–350ms, easing con ligero overshooting |
| Landing page | **Moderno/Fluido (B)** | whileInView stagger, entry animations |
| Loading states | **Expresivo/Energético (C)** | Bouncing dots, pulsos, scale, alta energía |
| Listas (Inbox, Contactos) | **AutoAnimate** | Zero-config, enter/exit/reorder automático |

---

## 2. Logo — ConnexLogo.jsx

### 2.1 Concepto

Símbolo de **nodos conectados**: 4 nodos en gama indigo (1 hub central + 3 nodos secundarios) unidos por líneas, representando la omnicanalidad. Reemplaza el `MessageCircle` de lucide-react en todos los contextos.

### 2.2 Tokens de color del logo

| Elemento | Color | Tailwind equiv |
|----------|-------|----------------|
| Nodo hub (primario) | `#6366f1` | `indigo-500` |
| Nodos secundarios | `#818cf8` | `indigo-400` |
| Nodo terciario (pequeño) | `#a5b4fc` | `indigo-300` |
| Líneas de conexión | `#4f46e5` | `indigo-600` |
| Líneas punteadas | `#334155` | `slate-700` |
| Wordmark gradient | `#a5b4fc → #6366f1` | `indigo-300 → indigo-500` |

### 2.3 Props del componente

```jsx
// Archivo: frontend/src/components/ui/ConnexLogo.jsx
<ConnexLogo
  variant="full"      // 'full' | 'symbol' | 'favicon'
  size={32}           // número en px (controla viewBox scale)
  animated={false}    // true → nodos pulsan en hover
  className=""        // clases extra
/>
```

**Variantes:**
- `full` — símbolo + wordmark "CONNEX" (sidebar, landing nav, login)
- `symbol` — solo el SVG de nodos (uso en cuadrado, favicon, notificaciones)
- `favicon` — versión simplificada de 3 nodos en cuadrado redondeado indigo (para `public/favicon.svg`)

### 2.4 Archivos a modificar (reemplazar MessageCircle)

| Archivo | Uso actual | Cambio |
|---------|-----------|--------|
| `frontend/src/components/Sidebar.jsx` | `<div w-10 h-10>MessageCircle</div>` + texto | `<ConnexLogo variant="full" size={28} />` |
| `frontend/src/components/Landing.jsx` | `<div w-10 h-10>MessageCircle</div>` + texto | `<ConnexLogo variant="full" size={26} />` |
| `frontend/src/components/Login.jsx` | `<div w-16 h-16>MessageCircle</div>` | `<ConnexLogo variant="symbol" size={48} animated />` |
| `frontend/src/components/Header.jsx` | Si tiene logo, reemplazar | `<ConnexLogo variant="full" size={24} />` |
| `public/favicon.svg` | Crear nuevo | SVG del símbolo en cuadrado indigo |

### 2.5 Animación del logo

Al hacer hover sobre `ConnexLogo` con `animated={true}`, los nodos ejecutan un pulse suave:
```css
@keyframes node-pulse {
  0%, 100% { r: attr(r); opacity: 1; }
  50% { r: calc(attr(r) + 2px); opacity: 0.8; }
}
```
Implementado con Framer Motion `whileHover` en cada `<circle>` del SVG.

---

## 3. Sistema de Tema — Dark / Light

### 3.1 Arquitectura

- `ThemeContext.jsx` en `frontend/src/context/` — provee `{ theme, toggleTheme }`
- Persiste en `localStorage` con clave `connex_theme`
- En mount: lee localStorage → aplica clase `dark` al `<html>` → por defecto **light mode para la Landing**, **dark para el app**
- La Landing detecta si el usuario ya tiene preferencia guardada; si no, arranca en light

### 3.2 Regla de default

```
Visitante nuevo (sin preferencia guardada):
  - Landing → light mode
  - Login → light mode
  - Dashboard (post-login) → dark mode

Usuario con preferencia guardada:
  - Respeta su elección en todos los contextos
```

### 3.3 Toggle UI

Botón en la **navbar de la Landing** (no flotante — dentro del `<nav>` a la izquierda del CTA):
- Icono `Sun` de lucide-react cuando está en dark → clic cambia a light
- Icono `Moon` de lucide-react cuando está en light → clic cambia a dark
- Tamaño: `36×36px`, `rounded-lg`, `bg-slate-100 dark:bg-slate-800`

El mismo toggle aparece en el **Header del dashboard** (junto a las notificaciones).

### 3.4 Tailwind tokens por tema

Usar las variantes `dark:` de Tailwind. Los componentes usan:

| Rol | Light | Dark |
|-----|-------|------|
| Fondo base | `bg-white` | `dark:bg-slate-900` |
| Fondo superficie | `bg-slate-50` | `dark:bg-slate-800` |
| Fondo card | `bg-white` | `dark:bg-slate-800` |
| Borde | `border-slate-200` | `dark:border-slate-700` |
| Texto principal | `text-slate-900` | `dark:text-white` |
| Texto secundario | `text-slate-500` | `dark:text-slate-400` |
| Acción primaria | `bg-indigo-600` (igual en ambos) | — |

---

## 4. Landing Page — Rediseño Completo

### 4.1 Principio de diseño

La landing es la cara pública de CONNEX. Referencia principal: **respond.io**. Debe transmitir:
- **Confianza** — social proof visible desde el primer scroll
- **Claridad** — el visitante entiende el producto en <5 segundos
- **Urgencia** — CTAs claros orientados a conversión

### 4.2 Estructura de secciones (orden exacto)

```
1. Nav (sticky)
2. Hero — split layout
3. Logos de clientes (barra de social proof)
4. Stats con ROI
5. Features (grid 3 columnas)
6. Cómo funciona (3 pasos)
7. Integraciones (grid de logos)
8. Testimonios
9. FAQ (acordeón)
10. CTA final (banner gradiente)
11. Footer
```

### 4.3 Sección 1 — Navbar

**Estructura:**
```
[Logo ConnexLogo full] [Características] [Precios] [Blog]    [🌙/☀️ toggle] [Iniciar Sesión →]
```

- Sticky, `backdrop-blur-md`, border-bottom en scroll
- Altura: `64px`
- En móvil: logo + hamburger menu (slide-in drawer)
- El toggle de tema va entre los links de nav y el CTA — nunca flotante

### 4.4 Sección 2 — Hero (Split Layout)

**Layout desktop:** 2 columnas, 55% texto / 45% mockup  
**Layout móvil:** stack vertical, texto arriba, mockup abajo

**Columna izquierda (texto):**
```
[Badge animado: "● Plataforma IA · Disponible ya"]

[H1 — 2 líneas, ~56px bold]
¿Tus clientes escriben por WhatsApp,
llaman y confirman por email?
Nosotros lo unificamos.

[Subtítulo — ~16px, text-slate-500]
CONNEX centraliza todas tus conversaciones en un
dashboard con IA, reportes en tiempo real y automatizaciones
sin código. Tu equipo responde más rápido. Tus clientes, más felices.

[2 CTAs]
[Comenzar gratis →]  [Ver demo en vivo ▶]

[Nota] Sin tarjeta de crédito · 14 días gratis · Cancela cuando quieras

[Pills canales: WhatsApp · Telegram · Instagram · Facebook · Email]
```

**Columna derecha (mockup):**
- Mini-preview del dashboard CONNEX: sidebar + lista de conversaciones con avatares de colores + chat activo
- Badge flotante parpadeando: "🤖 IA sugeriendo respuesta…"
- Ligera sombra `drop-shadow-2xl` y `border` sutil
- En hover: muy sutil `translateY(-4px)` (Framer Motion)

**Animaciones de entrada (secuencia):**

| Elemento | Delay | Efecto |
|----------|-------|--------|
| Badge | 100ms | fadeUp |
| H1 | 250ms | fadeUp + spring |
| Subtítulo | 400ms | fadeUp |
| CTAs | 550ms | fadeUp |
| Pills | 650ms | fadeUp |
| Mockup | 800ms | scaleUp (0.93→1) + fadeUp |

### 4.5 Sección 3 — Social Proof (logos clientes)

Barra de ancho completo, inmediatamente debajo del hero:

```
Empresas que confían en CONNEX:
[Logo A]  [Logo B]  [Logo C]  [Logo D]  [Logo E]  [Logo F]
```

- Carrusel auto-scroll infinito con CSS `@keyframes scroll` (sin JS)
- Logos en `opacity-50 grayscale hover:opacity-100 hover:grayscale-0 transition`
- Fondo: `bg-slate-50 dark:bg-slate-800/50`, border-y sutil

### 4.6 Sección 4 — Stats con ROI

4 métricas en grid horizontal con icono + número + descripción:

| Métrica | Valor | Ícono |
|---------|-------|-------|
| Empresas activas | 50+ | 🏢 |
| Conversaciones/mes | 100K+ | 💬 |
| Tiempo respuesta IA | <2s | ⚡ |
| Disponibilidad | 99.9% | 🟢 |

Animación: `whileInView` de Framer Motion — cada stat entra con `stagger(0.15s)` al hacer scroll.

### 4.7 Sección 5 — Features (grid)

6 cards en grid 3×2 con:
- Icono grande (44×44px, `rounded-xl`, `bg-indigo-50 dark:bg-indigo-900/20`)
- Título (`font-bold`)
- Descripción (2 líneas)
- Badge opcional "✓ En producción" o "🤖 IA"

Animación: `whileInView` stagger 150ms por card.

Cards:
1. 💬 Inbox Unificado
2. 🤖 IA en Tiempo Real (Claude AI)
3. 📊 Reportes y Analytics
4. ⚡ Automatizaciones sin código
5. 👥 Multi-agente con roles
6. 🔒 Seguridad Enterprise

### 4.8 Sección 6 — Cómo Funciona (3 pasos)

Números grandes + línea conectora entre pasos:

```
[1] Conecta tus canales     [2] Invita a tu equipo     [3] Atiende y mide
    Sin código, wizard           Roles y permisos            IA + reportes live
    guiado paso a paso           en minutos                  en tiempo real
```

### 4.9 Sección 7 — Integraciones

Headline: "Conecta con tus herramientas favoritas"  
Grid de logos con `grayscale hover:grayscale-0`:

| Canal/App | Icono |
|-----------|-------|
| WhatsApp | `react-icons/si` SiWhatsapp |
| Telegram | SiTelegram |
| Instagram | SiInstagram |
| Facebook | SiFacebook |
| Shopify | SiShopify |
| HubSpot | SiHubspot |
| Salesforce | SiSalesforce |
| Gmail | SiGmail |
| Zapier | SiZapier |
| Stripe | SiStripe |

### 4.10 Sección 8 — Testimonios

3 cards de testimonio con:
- Quote entre comillas (16px, italic)
- Avatar (gradiente de color) + Nombre + Cargo + Empresa
- Logo de la empresa (pequeño, grayscale)

Layout: grid 3 columnas en desktop, 1 en móvil.

### 4.11 Sección 9 — FAQ (Acordeón)

6 preguntas frecuentes expandibles con animación `AnimateHeight` de Framer Motion:

1. ¿CONNEX funciona con WhatsApp Business API?
2. ¿Cuántos agentes puede tener mi equipo?
3. ¿Hay un período de prueba gratuito?
4. ¿Mis datos están seguros?
5. ¿Puedo cancelar en cualquier momento?
6. ¿Tiene integración con mi CRM?

### 4.12 Sección 10 — CTA Final

Banner de ancho completo con gradiente indigo diagonal:
- H2: "¿Listo para transformar tu atención al cliente?"
- Subtítulo: "Únete a más de 50 empresas que ya confían en CONNEX"
- 2 botones: [Comenzar gratis →] [Hablar con ventas]
- Fondo con malla de puntos sutil

### 4.13 Sección 11 — Footer

3 columnas + fila de copyright:

```
[Logo CONNEX]          [Producto]          [Empresa]          [Legal]
Plataforma              Características     Acerca de          Términos
omnichannel con IA.     Precios             Blog               Privacidad
                        Seguridad           Contacto           Seguridad
                        Documentación       Carreras           GDPR

[Redes: LinkedIn, Twitter/X, Instagram]
© 2026 CONNEX · Hecho en Colombia 🇨🇴
```

---

## 5. Dashboard — Animaciones de Vista

### 5.1 Transiciones entre vistas (AnimatePresence)

En `App.jsx`, envolver el componente de vista actual con `AnimatePresence`:

```jsx
<AnimatePresence mode="wait">
  <motion.div
    key={currentView}
    initial={{ opacity: 0, y: 12 }}
    animate={{ opacity: 1, y: 0 }}
    exit={{ opacity: 0, y: -8 }}
    transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
  >
    {renderView(currentView)}
  </motion.div>
</AnimatePresence>
```

### 5.2 AutoAnimate en listas

Agregar `useAutoAnimate` al contenedor padre de:
- Lista de conversaciones en `Inbox.jsx`
- Lista de contactos en `Contacts.jsx`
- Columnas de `Pipeline.jsx`
- Lista de campañas en `Campaigns.jsx`

### 5.3 Micro-interacciones en botones

Todos los botones de acción primaria usan `whileTap={{ scale: 0.97 }}` de Framer Motion.  
Los items del sidebar usan `whileHover={{ x: 3 }}` sutil.

### 5.4 Sidebar móvil mejorado

El sidebar ya tiene `transition-transform duration-300`. Mejorar con Framer Motion:
- Backdrop con `AnimatePresence` + `opacity: 0→0.6` en mount/unmount
- Drawer con `x: -288→0` spring

---

## 6. Loading States Expresivos

### 6.1 Componente Spinner.jsx

```
Archivo: frontend/src/components/ui/Spinner.jsx
Props: size ('sm'|'md'|'lg'), variant ('dots'|'ring'|'pulse')
```

**Variant `dots` (default):**  
3 círculos que hacen bounce en secuencia (stagger 0.15s). Color `indigo-500`.  
Altura total: 24px (sm), 32px (md), 48px (lg).

**Variant `ring`:**  
Círculo con stroke `stroke-dashoffset` animado — spin continuo.

**Variant `pulse`:**  
Un solo punto que escala 1→1.5→1 con `box-shadow` expandiéndose.

### 6.2 Skeleton screens

Para las vistas de carga inicial (`isLoading === true`):
- `Inbox.jsx` — 5 filas de conversación skeleton con `animate-pulse` (tailwindcss-animate)
- `Contacts.jsx` — 8 filas de tabla skeleton
- `Dashboard.jsx` — 4 cards de métricas skeleton + 2 gráficos skeleton
- `Reports.jsx` — gráfico skeleton + tabla skeleton

### 6.3 Reemplazar todos los loaders actuales

Buscar en el frontend todos los `text-slate-400 text-center py-8` con "Cargando..." y reemplazar con `<Spinner />`.

---

## 7. Sprint VISUAL-06 — respond.io Feature Parity

> Este sprint es el más complejo y va último. Depende de VISUAL-01 al VISUAL-05.

### 7.1 Video/Tour interactivo

- Botón "▶ Ver demo en vivo" en el hero abre un modal con `<iframe>` de Loom o YouTube (demo grabado)
- Modal con `AnimatePresence` + `backdrop-blur`

### 7.2 Badges de confianza

- Badge "Meta Business Partner" (con logo oficial de Meta en SVG)
- Badge "Seguridad SSL" con ícono de candado
- Badge de rating (propio, basado en reviews reales cuando lleguen)
- Posición: debajo de los CTAs del hero o en el footer

### 7.3 Carrusel de testimonios

Carrusel controlado con Framer Motion `drag="x"` o auto-advance cada 5s:
- 3 cards visibles en desktop, 1 en móvil
- Dots indicadores
- Auto-avance pausado en hover

### 7.4 Sección "Casos de éxito"

2 cards horizontales con:
- Logo de empresa
- Métrica destacada en grande ("3x más conversiones")
- Quote del CTO/Director
- Link "Ver caso completo →"

### 7.5 Banner de anuncio (top bar)

Encima del nav, fondo `indigo-600`, texto blanco:  
`🎉 CONNEX v2 ya disponible — [Ver novedades →]`  
Con botón X para cerrar (persiste en `sessionStorage`).

---

## 8. Archivos Nuevos a Crear

| Archivo | Sprint | Descripción |
|---------|--------|-------------|
| `frontend/src/components/ui/ConnexLogo.jsx` | VISUAL-01 | Componente SVG del logo |
| `frontend/src/components/ui/Spinner.jsx` | VISUAL-05 | Loading states expresivos |
| `frontend/src/components/ui/ThemeToggle.jsx` | VISUAL-01 | Botón 🌙/☀️ |
| `frontend/src/context/ThemeContext.jsx` | VISUAL-01 | Provider de tema claro/oscuro |
| `frontend/src/hooks/useTheme.js` | VISUAL-01 | Hook que consume ThemeContext |
| `frontend/src/components/landing/HeroSection.jsx` | VISUAL-02 | Hero split layout |
| `frontend/src/components/landing/ClientLogosBar.jsx` | VISUAL-02 | Carrusel logos clientes |
| `frontend/src/components/landing/StatsSection.jsx` | VISUAL-02 | 4 métricas ROI |
| `frontend/src/components/landing/FeaturesSection.jsx` | VISUAL-02 | Grid 3×2 features |
| `frontend/src/components/landing/HowItWorksSection.jsx` | VISUAL-02 | 3 pasos |
| `frontend/src/components/landing/IntegrationsSection.jsx` | VISUAL-02 | Grid logos integraciones |
| `frontend/src/components/landing/TestimonialsSection.jsx` | VISUAL-06 | Carrusel testimonios |
| `frontend/src/components/landing/FaqSection.jsx` | VISUAL-02 | Acordeón FAQ |
| `frontend/src/components/landing/CtaBanner.jsx` | VISUAL-02 | Banner CTA final |
| `frontend/src/components/landing/AnnouncementBar.jsx` | VISUAL-06 | Top bar anuncio |
| `public/favicon.svg` | VISUAL-01 | Ícono de CONNEX (nodos en cuadrado) |

---

## 9. Archivos a Modificar

| Archivo | Sprint | Cambio |
|---------|--------|--------|
| `frontend/tailwind.config.js` | VISUAL-01 | `darkMode: 'class'`, plugin `tailwindcss-animate` |
| `frontend/package.json` | VISUAL-01 | Agregar framer-motion, @formkit/auto-animate, tailwindcss-animate |
| `frontend/src/index.css` | VISUAL-01 | Agregar keyframes globales, custom vars CSS para tema |
| `frontend/src/App.jsx` | VISUAL-04 | Envolver vistas en `AnimatePresence` |
| `frontend/src/components/Landing.jsx` | VISUAL-02 | Reescribir usando subcomponentes de `landing/` |
| `frontend/src/components/Sidebar.jsx` | VISUAL-01 | Reemplazar logo por `ConnexLogo`, mejorar sidebar móvil |
| `frontend/src/components/Login.jsx` | VISUAL-01 | Reemplazar logo por `ConnexLogo` |
| `frontend/src/components/Header.jsx` | VISUAL-01 | Agregar `ThemeToggle`, reemplazar logo |
| `frontend/src/components/Inbox.jsx` | VISUAL-04 | `useAutoAnimate` en lista de conversaciones |
| `frontend/src/components/Contacts.jsx` | VISUAL-04 | `useAutoAnimate` en tabla |
| `frontend/src/components/Pipeline.jsx` | VISUAL-04 | `useAutoAnimate` en columnas kanban |
| `frontend/src/index.jsx` | VISUAL-01 | Envolver app en `ThemeContext.Provider` |

---

## 10. Notas para el Agente Implementador

1. **Nunca modificar el `.env`** — las librerías no requieren variables de entorno.
2. **Mantener el fallback en memoria** — los cambios son 100% frontend, no afectan el backend.
3. **Respetar la paleta slate/indigo** — no introducir nuevos colores base. El tema claro usa `slate-50/100/200` como fondos.
4. **Los tests existentes no deben romperse** — los cambios de UI no tocan lógica. Verificar `npm test` al finalizar cada sprint.
5. **No usar `gray-*`** — la paleta está migrada a `slate-*`. Ver `docs/ux-specs/UX_SPEC_PALETTE_MIGRATION.md`.
6. **Compatibilidad móvil obligatoria** — cada sección nueva debe ser responsive. El breakpoint principal es `md:` (768px).
7. **`PUBLIC_REGISTRATION_ENABLED = false`** permanece — el CTA "Comenzar gratis" sigue llevando al login hasta que se active el registro.
