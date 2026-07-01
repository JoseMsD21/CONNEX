# CONNEX — Pendientes y Backlog

> **Propósito:** Solo tareas futuras, deuda técnica activa y próximos pasos.
> El historial de lo resuelto está en `docs/COMPLETED.md`.
> **Última actualización:** 2026-07-01 — QA-01 cerrado (cryptoUtils.test.js existe y pasa 12/12 tests). DEPLOY_CHECKLIST.md creado. Solo FE-02 y DOC-04 activos como deuda técnica. Cambios temporales para pruebas con testers activados.
> **Fase actual:** Fases 1-5 + Sprint Escalabilidad + Fases 6A-6E + NEG-01/02/03 completados.

---

## Estado del Proyecto

| Fase | Estado |
|------|--------|
| Fases 1-5 | CERRADAS — 100% completas |
| Fase 6A — UX Quick Wins | COMPLETA |
| Fase 6B — IA Multi-proveedor + KB | COMPLETA 2026-06-27 |
| Fase 6C — Canales + CRM + IA | COMPLETA 2026-06-27 |
| Fase 6D — Campañas + Email + Flujos | COMPLETA 2026-06-27 |
| Fase 6E — Billing + Infra | COMPLETA 2026-06-27 |
| Sprint Escalabilidad y Seguridad | COMPLETO 2026-06-29 — 365/365 tests |

---

## Cambios Temporales — Fase de Pruebas con Testers

> **Estado activo** desde 2026-07-01. Vigente durante las pruebas con amigos, testers y programadores.
> **Antes del lanzamiento público general:** revertir todo el código listado y completar las acciones manuales de esta sección.

### Código (revertir antes del lanzamiento público)

| Archivo | Cambio temporal | Cómo activar para producción |
|---------|----------------|------------------------------|
| `frontend/src/data/companyInfo.js` | NIT `'900.123.456-7'`, teléfono `'+57 300 000 0000'`, dirección `'Calle 123 #45-67, Bogotá D.C.'` — valores demo ficticios | Reemplazar con NIT, teléfono y dirección reales (requisito Ley 1581 Colombia) |
| `frontend/src/components/pages/PreciosPage.jsx` | `PURCHASES_ENABLED = false` — botones de compra muestran "Disponible próximamente" | Cambiar constante a `true` (requiere Stripe + Wompi configurados en `.env`) |
| `frontend/src/components/Login.jsx` | `PUBLIC_REGISTRATION_ENABLED = false` — registro público bloqueado con aviso al usuario | Cambiar constante a `true` cuando el registro esté abierto al público |
| `frontend/src/components/Landing.jsx` | CTAs del hero y footer cambiados a "Iniciar Sesión" en lugar de "Comenzar Gratis" / "Obtén 14 Días Gratis" | Restaurar textos originales y rutas a `/register` cuando el registro esté activo |

### Acciones Manuales (no son código)

Necesarias antes de abrir el registro y los pagos al público general. Ninguna requiere tocar el código:

- **TODO-LEGAL:** Reemplazar datos demo en `frontend/src/data/companyInfo.js` con NIT real, teléfono y dirección reales de la empresa.
- **STRIPE:** Crear productos en Stripe (Básico $19, Profesional $69, Business $149), obtener Price IDs y configurar en `.env` de producción.
- **WOMPI:** Crear cuenta en Wompi con NIT real y obtener claves de producción para `.env`.
- **VAPID:** Generar VAPID keys con `npx web-push generate-vapid-keys` y configurar `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` en `.env`.
- **ENV-PROD:** Completar todas las variables restantes en `.env` de producción (ver `backend/.env.example`).
- **MULTI-TENANT:** Ejecutar migración del tenant `'default'` (pasos 3.1–3.4 de `MULTITENANT_ACTIVATION_CRITERIA.md`) y verificar criterios Go/No-Go para activar `MULTI_TENANT_STRICT=true`.

---

## Deuda Técnica

### DOC-04 — 4 decisiones arquitectónicas sin ADR formal

- **Agente:** `tech--writer--connex`
- **Qué documentar:** cacheManager, jobQueue, cryptoUtils, tenantUtils — cada uno necesita un ADR en `docs/ARCHITECTURE.md` con motivación, alternativas descartadas y consecuencias.

### FE-02 — `SettingsMobileNav` con `<select>` nativo

- **Agente:** `frontend--dev--connex`
- **Descripción:** La navegación de Settings en móvil usa componentes personalizados en lugar de un `<select>` nativo, lo que degrada la UX en dispositivos táctiles.
- **Esfuerzo estimado:** 1 día.

---

## Acciones Manuales (no son código)

> Las acciones de la fase de pruebas y pre-lanzamiento están en **## Cambios Temporales** (arriba).
> Esta sección contiene acciones estructurales independientes de esa fase.

### BILLING-DOC — Actualizar docs/BILLING.md con estructura de precios final

- **Descripción:** La inconsistencia entre planes legacy (`subscriptionPlan`) y activos (`plan`) debe resolverse antes del primer cobro real. Ver `docs/BILLING.md`.
- **Responsable:** Propietario del negocio + db--admin--connex (migración de valores en DB).

---

## Criterios Go/No-Go para MULTI_TENANT_STRICT=true

> Ver criterios completos en `docs/MULTITENANT_ACTIVATION_CRITERIA.md`

| Criterio | Descripción |
|----------|-------------|
| G-01 | `multitenant.test.js` existe y pasa con `MULTI_TENANT_STRICT=true` |
| G-02 | `npm test` incluye multitenant.test.js y pasa 100% |
| G-03 | Al menos un tenant real creado distinto de `'default'` |
| G-04 | Usuarios operativos tienen fila activa en `tenant_members` |
| G-05 | `POST /api/auth/switch-tenant` funciona para todos los roles |
| G-06 | Migración de datos del tenant `'default'` ejecutada y verificada |
| G-07 | `GET /api/channels/status` muestra estado correcto con nuevo tenantId |
| G-08 | Suite completa pasa con `MULTI_TENANT_STRICT=true` en staging |
| G-09 | Bearer token solo activo en dev/test |
| G-10 | assignmentController usa `request.tenantId` del middleware |

---

## Próximos Pasos para Deploy a Producción

### Horizonte 1 — Desbloquear el primer cliente (acciones manuales)

> Los detalles de cada ítem están en **## Cambios Temporales → Acciones Manuales** (arriba).

1. ~~Rotar contraseña SQL Server~~ — ✅ COMPLETADO 2026-06-30
2. Completar `frontend/src/data/companyInfo.js` con NIT, teléfono y dirección reales (TODO-LEGAL)
3. Crear productos en Stripe (Básico $19, Profesional $69, Business $149) y obtener Price IDs
4. Crear cuenta en Wompi con NIT real
5. Crear cuentas en Groq, Cloudflare Workers AI, Google AI, OpenAI, Anthropic
6. Configurar todas las variables en `.env` de producción (ver `backend/.env.example`)
7. Generar VAPID keys: `npx web-push generate-vapid-keys`
8. `cd backend && npm install` — instalar dependencias nuevas si el entorno es nuevo
9. Ejecutar migración del tenant `'default'` (pasos 3.1-3.4 de `MULTITENANT_ACTIVATION_CRITERIA.md`)
10. Verificar criterios Go/No-Go y activar `MULTI_TENANT_STRICT=true` en staging

#### Horizonte 2 — Antes del lanzamiento público (~1-2 semanas de código)

1. **FE-02** — `SettingsMobileNav` con `<select>` nativo (1 día)
2. **DOC-04** — Documentar 4 ADRs: cacheManager, jobQueue, cryptoUtils, tenantUtils
3. ~~**QA-01**~~ — CERRADO 2026-07-01: `cryptoUtils.test.js` existe y pasa 12/12 tests

---

## Sprints de Identidad Visual y Experiencia de Usuario

> **Spec completo:** `docs/UX_SPEC_VISUAL_IDENTITY.md`  
> **Referencia principal:** respond.io (competidor #1 analizado)  
> **Decisión de sesión (2026-07-01):** Diseño completo aprobado. Implementar en 6 sprints independientes, cada uno es un PR separado.  
> **Agente responsable:** `frontend--dev--connex` + `ux-ui--designer--connex`

### VISUAL-01 — Base: Logo + Librerías + Tema Claro/Oscuro

**Agente:** `frontend--dev--connex`  
**Esfuerzo estimado:** 1-2 días  
**Dependencias:** Ninguna — es el punto de partida  

**Tareas:**
- Instalar `framer-motion ^11`, `@formkit/auto-animate ^0.8`, `tailwindcss-animate ^1` en `frontend/`
- Configurar `tailwind.config.js`: `darkMode: 'class'` + plugin `tailwindcss-animate`
- Crear `frontend/src/context/ThemeContext.jsx` — provee `{ theme, toggleTheme }`, persiste en `localStorage('connex_theme')`, default light para Landing y dark para app post-login
- Crear `frontend/src/hooks/useTheme.js` — hook que consume ThemeContext
- Crear `frontend/src/components/ui/ThemeToggle.jsx` — botón `Moon`/`Sun` (lucide-react), 36×36px, `rounded-lg`
- Crear `frontend/src/components/ui/ConnexLogo.jsx` — SVG propio con 4 nodos conectados en gama indigo. Props: `variant` ('full'|'symbol'|'favicon'), `size` (px), `animated` (boolean). Ver spec sección 2.
- Reemplazar `MessageCircle` por `ConnexLogo` en: `Sidebar.jsx`, `Landing.jsx`, `Login.jsx`, `Header.jsx`
- Crear `public/favicon.svg` — símbolo de nodos en cuadrado `rounded-[14px]` indigo
- Agregar `ThemeContext.Provider` en `frontend/src/index.jsx`
- Agregar `ThemeToggle` en nav de `Landing.jsx` (entre links y CTA, no flotante)
- Agregar `ThemeToggle` en `Header.jsx` del dashboard
- Verificar `npm test` — 19/19 tests frontend deben seguir pasando

### VISUAL-02 — Landing Page Rediseño Completo

**Agente:** `frontend--dev--connex`  
**Esfuerzo estimado:** 3-4 días  
**Dependencias:** VISUAL-01 completado  

**Decisión de diseño:** La Landing usa light mode como default (igual que todos los competidores B2B). El toggle permite cambiarlo. El dashboard sigue siendo dark por default.

**Crear subcomponentes en `frontend/src/components/landing/`:**
- `HeroSection.jsx` — split layout (55% texto / 45% mockup). Headline orientado al problema del cliente: *"¿Tus clientes escriben por WhatsApp, llaman y confirman por email? Nosotros lo unificamos."* Badge animado, 2 CTAs, pills de canales con colores reales, mockup del dashboard con badge "IA sugeriendo…"
- `ClientLogosBar.jsx` — barra de logos de clientes con carrusel CSS auto-scroll infinito (`@keyframes scroll`), logos en grayscale con hover a color
- `StatsSection.jsx` — 4 métricas en grid: 50+ empresas, 100K+ conversaciones/mes, <2s respuesta IA, 99.9% uptime. Iconos + número grande en gradiente indigo
- `FeaturesSection.jsx` — grid 3×2: Inbox Unificado, IA Tiempo Real, Reportes, Automatizaciones, Multi-agente, Seguridad. Icono 44px + título + descripción + badge
- `HowItWorksSection.jsx` — 3 pasos numerados con línea conectora visual
- `IntegrationsSection.jsx` — grid de logos con `react-icons/si`: WhatsApp, Telegram, Instagram, Facebook, Shopify, HubSpot, Salesforce, Gmail, Zapier, Stripe. Grayscale + hover a color
- `FaqSection.jsx` — 6 preguntas en acordeón con Framer Motion `AnimateHeight`
- `CtaBanner.jsx` — banner gradiente indigo diagonal, H2 + subtítulo + 2 botones + malla de puntos sutil
- Reescribir `Landing.jsx` para importar y componer todos estos subcomponentes
- Footer actualizado: 4 columnas (logo+desc, Producto, Empresa, Legal) + redes sociales + copyright 🇨🇴

### VISUAL-03 — Animaciones de la Landing

**Agente:** `frontend--dev--connex`  
**Esfuerzo estimado:** 1-2 días  
**Dependencias:** VISUAL-02 completado  

**Tareas:**
- Hero: secuencia de entrada con `motion.div` — badge 100ms, H1 250ms, subtítulo 400ms, CTAs 550ms, pills 650ms, mockup 800ms (scale 0.93→1 + fadeUp)
- Mockup del hero: `whileHover={{ y: -4 }}` sutil con spring
- Stats: `whileInView` con stagger 150ms por métrica, `once: true`
- Feature cards: `whileInView` stagger 120ms por card
- Logo carrusel: animación CSS pura (`@keyframes scroll`) — no JS
- Integrations grid: `whileInView` stagger 60ms por logo
- FAQ: `AnimatePresence` + height animation al abrir/cerrar cada item
- Badge del hero: punto verde con `animate-pulse` (tailwindcss-animate)
- Fondo hero: orbes con `filter: blur(60px)`, animación `orbFloat` CSS (translateY + scale)
- Todos los `whileInView` con `viewport={{ once: true, margin: "-50px" }}`

### VISUAL-04 — Dashboard: Transiciones y Micro-interacciones

**Agente:** `frontend--dev--connex`  
**Esfuerzo estimado:** 2 días  
**Dependencias:** VISUAL-01 completado (no depende de VISUAL-02/03)  

**Tareas:**
- `App.jsx`: envolver vista actual en `AnimatePresence mode="wait"` con `motion.div` (opacity 0→1, y 12→0, duration 200ms, easing `[0.22, 1, 0.36, 1]`)
- `Inbox.jsx`: `useAutoAnimate(ref)` en el contenedor de la lista de conversaciones
- `Contacts.jsx`: `useAutoAnimate(ref)` en `<tbody>` o contenedor de filas
- `Pipeline.jsx`: `useAutoAnimate(ref)` en cada columna kanban
- `Campaigns.jsx`: `useAutoAnimate(ref)` en lista de campañas
- Sidebar items: `whileHover={{ x: 3 }}` + `transition={{ type: "spring", stiffness: 400 }}`
- Botones de acción primaria: `whileTap={{ scale: 0.97 }}`
- Sidebar móvil: mejorar backdrop con `AnimatePresence` (opacity 0→0.6) + drawer con `x: -288→0` spring

### VISUAL-05 — Loading States Expresivos

**Agente:** `frontend--dev--connex`  
**Esfuerzo estimado:** 1-2 días  
**Dependencias:** VISUAL-01 completado  

**Tareas:**
- Crear `frontend/src/components/ui/Spinner.jsx` con 3 variants:
  - `dots` (default): 3 círculos indigo-500 con bounce stagger 0.15s (Framer Motion)
  - `ring`: círculo con `stroke-dashoffset` animado, spin continuo
  - `pulse`: punto único que escala 1→1.5→1 con box-shadow expansivo
  - Props: `size` ('sm'|'md'|'lg'), `variant`
- Crear skeletons con `animate-pulse` (tailwindcss-animate):
  - `Inbox.jsx`: 5 filas skeleton mientras `isLoading`
  - `Contacts.jsx`: 8 filas de tabla skeleton
  - `Dashboard.jsx`: 4 cards skeleton + 2 charts skeleton
  - `Reports.jsx`: chart skeleton + tabla skeleton
- Buscar y reemplazar todos los "Cargando..." en texto plano con `<Spinner />`
- Spinner dot style C (expresivo): es el que se muestra en transiciones de página completa

### VISUAL-06 — respond.io Feature Parity (Landing avanzada)

**Agente:** `frontend--dev--connex`  
**Esfuerzo estimado:** 3-4 días  
**Dependencias:** VISUAL-01, VISUAL-02, VISUAL-03 completados  

**Tareas:**
- Crear `frontend/src/components/landing/AnnouncementBar.jsx` — top bar fijo encima del nav, fondo `bg-indigo-600`, texto blanco, botón X que cierra y persiste en `sessionStorage('connex_bar_closed')`
- Crear `frontend/src/components/landing/TestimonialsSection.jsx` — carrusel con `drag="x"` de Framer Motion (o auto-advance 5s), 3 cards en desktop, 1 en móvil, dots indicadores
- Crear `frontend/src/components/landing/CaseStudiesSection.jsx` — 2 cards horizontales con logo empresa + métrica grande + quote + link
- Agregar modal de video en hero: botón "▶ Ver demo en vivo" abre `motion.div` con backdrop-blur y `<iframe>` de Loom/YouTube
- Crear badges de confianza en hero: "🤝 Meta Business Partner", "🔒 SSL Certificado" — usar SVG oficial cuando esté disponible
- Agregar sistema de ratings propio cuando haya reviews reales (placeholder por ahora)
- Integrar todas las secciones nuevas en `Landing.jsx` en el orden correcto

---

## Sprints de UX del Dashboard y Páginas Públicas

> **Origen:** Sesión de brainstorming 2026-07-01 — análisis del código actual + comparativa con 5 competidores.  
> **Agente responsable:** `frontend--dev--connex` · `ux-ui--designer--connex`  
> **Nota:** Cada sprint es independiente salvo donde se indica dependencia. Orden sugerido: alta → media → backlog.

---

### UX-APP-01 — Empty States + Error Boundary

**Prioridad:** 🔴 Alta  
**Esfuerzo estimado:** 1-2 días  
**Dependencias:** Ninguna

**Contexto:** `EmptyStateWithCTA.jsx` existe pero no se usa de forma uniforme. Cada vista tiene textos distintos. No existe `ErrorBoundary` — un crash de componente tumba toda la app sin mensaje de error al usuario.

**Tareas:**
- Rediseñar `EmptyStateWithCTA.jsx`: props `icon` (SVG o emoji), `title`, `description`, `ctaLabel`, `onCta`. Ilustración SVG animada con `animate-pulse` de tailwindcss-animate
- Aplicar el componente uniformemente en: `Inbox.jsx` (sin conversaciones), `Contacts.jsx` (sin contactos), `Pipeline.jsx` (sin oportunidades), `Campaigns.jsx` (sin campañas), `KnowledgeBase.jsx` (sin artículos), `Workflows.jsx` (sin automatizaciones)
- Crear `frontend/src/components/ui/ErrorBoundary.jsx` — clase React que captura errores y muestra pantalla de "Algo salió mal" con botón de recargar
- Crear `frontend/src/components/pages/NotFoundPage.jsx` — página 404 con logo, mensaje y botón de volver al inicio
- Crear `frontend/src/components/ui/NetworkErrorBanner.jsx` — banner sticky que aparece cuando axios falla con network error, se auto-oculta al reconectar
- Envolver `App.jsx` en `<ErrorBoundary>` como wrapper global
- Registrar `NotFoundPage` en el router de `App.jsx` como ruta catch-all `*`

---

### UX-APP-02 — Command Palette ⌘K

**Prioridad:** 🔴 Alta  
**Esfuerzo estimado:** 2 días  
**Dependencias:** VISUAL-01 (ThemeContext)

**Contexto:** Ningún competidor omnichannel de nivel enterprise carece de command palette. respond.io, Linear, Notion lo tienen. Actualmente 0 referencias a keyboard navigation global en el frontend.

**Tareas:**
- Instalar `cmdk` (2KB) en `frontend/`
- Crear `frontend/src/components/ui/CommandPalette.jsx` — modal con `<Command>` de cmdk, input de búsqueda, grupos de comandos
- Grupos de comandos: **Navegar** (Inbox, Contactos, Reportes, Settings...), **Acciones** (Nueva conversación, Buscar contacto, Crear campaña), **Recientes** (últimas 5 vistas)
- Activar con `Ctrl+K` / `⌘K` — listener global en `App.jsx` con `useEffect`
- `Escape` cierra el palette
- Animación de entrada con Framer Motion: scale 0.95→1 + fade, backdrop blur
- Integrar en `Dashboard.jsx` — siempre disponible desde cualquier vista
- Icono de búsqueda en `Header.jsx` que también abre el palette al hacer clic

---

### UX-APP-03 — Páginas Públicas Rediseñadas

**Prioridad:** 🔴 Alta  
**Esfuerzo estimado:** 2-3 días  
**Dependencias:** VISUAL-02 completado

**Contexto:** Las 6 páginas públicas (`CaracteristicasPage`, `PreciosPage`, `BlogPage`, `ContactoPage`, `AcercaDePage`, `SeguridadPage`) tienen estilos diferentes al nuevo landing. El visitante experimenta una identidad fragmentada al navegar.

**Tareas:**
- Actualizar `PageLayout.jsx` para usar el nuevo navbar (con `ConnexLogo`, toggle tema, links) y footer del landing rediseñado
- `CaracteristicasPage.jsx` — reescribir con el nuevo estilo: hero de características, grid de features expandido (12+ cards), comparativa con competidores, CTA final
- `PreciosPage.jsx` — ver UX-APP-09 (Pricing Premium) — hacerlos en el mismo sprint
- `BlogPage.jsx` — grid de artículos con card (imagen, categoría, título, fecha, resumen, "Leer más"), sidebar con categorías
- `ContactoPage.jsx` — formulario de contacto con validación + mapa o dirección + links de redes sociales + tiempo de respuesta estimado
- `AcercaDePage.jsx` — historia del producto, valores, equipo (placeholders), línea de tiempo
- `SeguridadPage.jsx` — badges de seguridad, lista de medidas técnicas, FAQs de seguridad
- Todas las páginas: light mode como default, mismo navbar/footer, animate entry con Framer Motion

---

### UX-APP-04 — SEO + Open Graph + Meta Tags

**Prioridad:** 🔴 Alta  
**Esfuerzo estimado:** 1 día  
**Dependencias:** Ninguna

**Contexto:** La Landing no tiene meta tags, Open Graph ni Twitter Card. Google no puede indexar la descripción ni mostrar preview al compartir en redes.

**Tareas:**
- Instalar `react-helmet-async` en `frontend/`
- Envolver `App` en `<HelmetProvider>` en `index.jsx`
- Crear `frontend/src/hooks/useSEO.js` — hook que recibe `{ title, description, image, url }` y aplica Helmet
- Agregar meta tags en: `Landing.jsx`, `CaracteristicasPage.jsx`, `PreciosPage.jsx`, `BlogPage.jsx`, `AcercaDePage.jsx`
- Open Graph: `og:title`, `og:description`, `og:image` (1200×630px), `og:url`, `og:type`
- Twitter Card: `twitter:card`, `twitter:title`, `twitter:description`, `twitter:image`
- Schema.org JSON-LD en Landing: `Organization` con nombre, logo, descripción, contacto, redes sociales
- Crear `public/og-image.png` — imagen de 1200×630px con el logo y tagline para compartir en redes
- `<link rel="canonical">` en todas las páginas públicas
- Favicon: `<link rel="icon" href="/favicon.svg">` en `index.html`

---

### UX-APP-05 — Pipeline con Drag & Drop Real

**Prioridad:** 🟡 Media  
**Esfuerzo estimado:** 2 días  
**Dependencias:** VISUAL-04 (Framer Motion instalado)

**Contexto:** `Pipeline.jsx` tiene columnas kanban pero sin drag & drop. Los competidores (respond.io, trengo) permiten mover oportunidades entre etapas arrastrando.

**Tareas:**
- Instalar `@dnd-kit/core @dnd-kit/sortable @dnd-kit/utilities` en `frontend/`
- Refactorizar `Pipeline.jsx` para usar `DndContext` + `SortableContext` por columna
- Cards de oportunidad envueltas en `useSortable` — drag handle visible en hover
- Animación de drag: `motion.div` con `scale: 1.03` y `box-shadow` mientras se arrastra
- Drop zone highlight: columna destino se ilumina con `border-indigo-400 bg-indigo-900/10`
- Al soltar: llamar al endpoint existente `PATCH /api/pipeline/:id` para actualizar etapa
- Reorder dentro de la misma columna también disponible
- Estado optimista: mover la card inmediatamente, revertir si la API falla con toast de error

---

### UX-APP-06 — Notification Center

**Prioridad:** 🟡 Media  
**Esfuerzo estimado:** 2 días  
**Dependencias:** Ninguna (Socket.IO ya implementado)

**Contexto:** `NotificationsBell.jsx` existe pero solo muestra un contador. No hay panel de notificaciones con historial, categorías ni acciones.

**Tareas:**
- Refactorizar `NotificationsBell.jsx`: al hacer clic abre panel deslizable desde la derecha (Framer Motion `x: 0→320`)
- Categorías con tabs: **Todas** · **Menciones** · **Asignaciones** · **Sistema**
- Cada notificación: icono de categoría + texto + tiempo relativo + punto azul si no leída
- Acciones: marcar una como leída (clic), marcar todas como leídas (botón top-right), eliminar
- Badge en la campana: número de no leídas, desaparece al abrir el panel
- Conectar a Socket.IO: evento `notification:new` agrega al panel en tiempo real con animación (AutoAnimate)
- Persistir notificaciones en `localStorage` para sobrevivir recargas (máx 50 notificaciones)
- Link "Ver todo" → futura vista de notificaciones completa

---

### UX-APP-07 — Keyboard Shortcuts

**Prioridad:** 🟡 Media  
**Esfuerzo estimado:** 1 día  
**Dependencias:** UX-APP-02 (Command Palette)

**Contexto:** Power users (agentes que usan la app 8h/día) necesitan shortcuts para no levantar la mano del teclado. 0 shortcuts implementados actualmente.

**Tareas:**
- Crear `frontend/src/hooks/useKeyboardShortcut.js` — recibe `{ key, ctrl, meta, shift }` + callback, agrega/limpia listener
- Implementar shortcuts globales en `App.jsx`:
  - `Ctrl+K` → abrir Command Palette
  - `G I` → ir a Inbox (secuencia de 2 teclas, timeout 500ms)
  - `G C` → ir a Contactos
  - `G R` → ir a Reportes
  - `G S` → ir a Settings
  - `G P` → ir a Pipeline
- Shortcuts contextuales en `Inbox.jsx`:
  - `Ctrl+Enter` → enviar mensaje del chat activo
  - `Escape` → deseleccionar conversación activa
  - `J` / `K` → navegar entre conversaciones (arriba/abajo)
- Crear `frontend/src/components/ui/ShortcutsHelpModal.jsx` — modal con tabla de todos los shortcuts, abierto con `?` o desde el sidebar footer
- Agregar ícono `?` en el footer del sidebar que abre el modal de shortcuts

---

### UX-APP-08 — Inbox: Acciones en Masa

**Prioridad:** 🟡 Media  
**Esfuerzo estimado:** 2 días  
**Dependencias:** Ninguna

**Contexto:** Los agentes con alto volumen necesitan gestionar múltiples conversaciones a la vez. Actualmente solo se puede actuar en una conversación a la vez.

**Tareas:**
- Agregar checkbox en cada fila de conversación de `Inbox.jsx` — visible en hover o cuando hay selección activa
- Estado `selectedIds: Set<string>` en `Inbox.jsx`
- Checkbox "seleccionar todo" en el header de la lista
- Barra de acciones en masa (aparece con `AnimatePresence` cuando `selectedIds.size > 0`):
  - **Asignar** → dropdown de agentes disponibles
  - **Cambiar estado** → dropdown de estados existentes
  - **Etiquetar** → multiselect de tags
  - **Archivar** → confirmar con modal
  - **Exportar selección** → CSV de las conversaciones seleccionadas
- Conteo: "X conversaciones seleccionadas" con botón para deseleccionar todo
- Al ejecutar acción: estado optimista + spinner en la barra + toast de confirmación

---

### UX-APP-09 — Pricing Page Premium

**Prioridad:** 🟡 Media  
**Esfuerzo estimado:** 1-2 días  
**Dependencias:** UX-APP-03 (Páginas Públicas), VISUAL-02

**Contexto:** `PreciosPage.jsx` existe con `PURCHASES_ENABLED = false`. Cuando se active el pago, necesita ser una página de ventas convincente, no solo una lista de precios.

**Tareas:**
- Toggle mensual / anual en la parte superior — precio anual con badge "-20%"
- 3 cards de plan en grid: **Básico** $19/mes · **Profesional** $69/mes · **Business** $149/mes
- Card "Profesional" con badge "Más popular" y borde indigo destacado
- Tabla comparativa de features debajo de los planes (check/cross por feature)
- Sección "¿Preguntas sobre precios?" con FAQ de 5 preguntas (acordeón)
- Logos de métodos de pago: Stripe (tarjeta), Wompi (Colombia)
- Sección "Enterprise" al final: contactar ventas para planes personalizados
- Badge "Sin tarjeta de crédito para el trial"
- Cuando `PURCHASES_ENABLED = false`: mantener el diseño pero deshabilitar los botones de compra con el texto "Disponible próximamente"

---

### UX-APP-10 — Accesibilidad (a11y) Audit Completo

**Prioridad:** 🔵 Backlog  
**Esfuerzo estimado:** 3 días  
**Dependencias:** Ninguna (puede hacerse en paralelo)

**Contexto:** Solo 8 componentes tienen `aria-*`. Requerido para clientes enterprise y mercados regulados (sector salud, gobierno, banca).

**Tareas:**
- Agregar `aria-label` a todos los botones que solo tienen ícono (sin texto visible): sidebar items, botones de cerrar modal, botones de acción en chat
- Implementar focus trap en modales: `Tab` y `Shift+Tab` ciclan dentro del modal, `Escape` cierra
- Agregar `<SkipToContent />` — link invisible que aparece al hacer Tab desde el inicio, salta al contenido principal
- Verificar contraste de colores WCAG AA: indigo-400 sobre slate-800 debe pasar 4.5:1
- `role="dialog"` + `aria-modal="true"` + `aria-labelledby` en todos los modales (`ConfirmModal.jsx`, paneles de canales)
- `role="alert"` en los toasts de error
- `aria-live="polite"` en el contador de conversaciones no leídas del sidebar
- Navegación completa con Tab en el sidebar — verificar que el orden sea lógico
- Instalar `eslint-plugin-jsx-a11y` como devDependency para detectar issues futuros automáticamente
- Documentar en `docs/ACCESSIBILITY.md` las decisiones tomadas y los patrones a seguir

---

### UX-APP-11 — Performance: Lazy Loading y Code Splitting

**Prioridad:** 🔵 Backlog  
**Esfuerzo estimado:** 1 día  
**Dependencias:** Ninguna

**Contexto:** Todas las vistas se cargan en el bundle inicial. Con 13+ vistas pesadas, el tiempo de primera carga es innecesariamente alto.

**Tareas:**
- Convertir cada vista del `Dashboard.jsx` switch/case a `React.lazy()`:
  - `Inbox`, `Contacts`, `Reports`, `Analytics`, `KnowledgeBase`, `Workflows`, `Pipeline`, `Campaigns`, `PQR`, `Settings`
- Envolver el `renderView()` con `<Suspense fallback={<Spinner size="lg" />}>`
- Instalar `rollup-plugin-visualizer` (devDependency) para analizar el bundle: `npm run build -- --report`
- Configurar chunks manuales en `vite.config.js` para separar: recharts, framer-motion, socket.io-client
- Imágenes con `loading="lazy"` en `Landing.jsx` y páginas públicas
- Preconnect hints en `index.html` para dominios de API y Socket.IO
- Meta: reducir JS inicial de ~600KB a <250KB gzip

---

### UX-APP-12 — Chat: Input Enriquecido

**Prioridad:** 🔵 Backlog  
**Esfuerzo estimado:** 3-4 días  
**Dependencias:** Ninguna

**Contexto:** El input del chat es texto plano. WhatsApp soporta negrita (`*texto*`), cursiva (`_texto_`) y tachado (`~texto~`). Los agentes los usan a mano sin UI.

**Tareas:**
- Instalar `emoji-picker-element` (Web Component, ~50KB) — sin dependencia de React pesada
- Agregar toolbar sobre el input: botones **B** / *I* / ~S~ para aplicar formato WhatsApp, botón 😊 para abrir emoji picker
- Contador de caracteres para WhatsApp (máx 4096) — se muestra en rojo cuando supera el límite
- Vista previa del formato: texto con `*negrita*` se previsualiza como **negrita** en un tooltip
- Adjuntos: botón de clip → input file oculto → preview de imagen antes de enviar (thumbnail + botón de cancelar)
- Responder a mensaje específico: al hacer clic en "Responder" en un mensaje, aparece un bloque de cita encima del input
- Menciones de agente con `@nombre` — lista desplegable de agentes del equipo
- Draft persistente: guardar el borrador del input en `sessionStorage` por `conversationId`

---

### UX-APP-13 — Dashboard Home: Vista de KPIs del Día

**Prioridad:** 🔵 Backlog  
**Esfuerzo estimado:** 3 días  
**Dependencias:** Ninguna (usa endpoints de analytics existentes)

**Contexto:** Al hacer login, el usuario aterriza en Inbox. No hay una vista "home" con resumen ejecutivo del día. respond.io y HubSpot tienen dashboards de KPIs al inicio.

**Tareas:**
- Crear `frontend/src/components/DashboardHome.jsx` — vista home del dashboard (distinto de `Dashboard.jsx` que es el shell)
- Agregar `case 'home':` en el switch de `Dashboard.jsx`, con `DashboardHome` como default si no hay `currentView`
- Agregar ítem "Inicio" al principio del sidebar con ícono `Home` de lucide-react
- **Sección 1 — KPIs del día** (4 cards en grid): conversaciones activas ahora, tiempo promedio de primera respuesta, conversaciones resueltas hoy, satisfacción promedio (CSAT)
- **Sección 2 — Mi actividad** (para el agente logueado): mis conversaciones asignadas, pendientes por responder, menciones sin leer
- **Sección 3 — Alertas** (condicional): conversaciones con SLA vencido (badge rojo), canales desconectados, errores de webhook
- **Sección 4 — Actividad reciente del equipo**: últimas 10 acciones (conversación resuelta, agente conectado, campaña enviada) en formato timeline
- Datos de KPIs desde `GET /api/analytics/summary` (endpoint existente) con refresco automático cada 60s

---

### UX-APP-14 — Dark/Light Mode en el Dashboard Completo

**Prioridad:** 🔵 Backlog  
**Esfuerzo estimado:** 4-5 días  
**Dependencias:** VISUAL-01 (ThemeContext), VISUAL-04

**Contexto:** VISUAL-01 crea el ThemeContext y aplica el toggle. Este sprint extiende la lógica a todos los componentes del dashboard con las variantes `dark:` de Tailwind.

**Tareas:**
- Auditar todos los componentes del dashboard y reemplazar clases `bg-slate-900`, `bg-slate-800` etc. por pares `bg-white dark:bg-slate-900`, `bg-slate-50 dark:bg-slate-800`
- Prioridad de archivos: `Sidebar.jsx`, `Header.jsx`, `Inbox.jsx`, `Contacts.jsx`, `Settings.jsx`, `Dashboard.jsx`
- `index.css`: mover las custom CSS que usen colores hardcoded a CSS variables `--bg-base`, `--surface`, etc.
- Verificar que todos los modales (`ConfirmModal.jsx`) y paneles sean correctos en ambos modos
- Toast, Spinner y componentes `ui/` deben respetar el tema
- Test visual: abrir cada vista en light mode y dark mode, capturar screenshot para revisión
- Documentar los tokens de color en `docs/UX_SPEC_VISUAL_IDENTITY.md` sección 3.4 (ya documentada)

---

### UX-APP-15 — Onboarding Rediseñado

**Prioridad:** 🟡 Media  
**Esfuerzo estimado:** 2-3 días  
**Dependencias:** VISUAL-01 (logo nuevo)

**Contexto:** `OnboardingWizard.jsx` existe con 3 pasos básicos. respond.io tiene uno de los mejores onboardings del mercado: visual, guiado, con progress bar y checks animados.

**Tareas:**
- Rediseñar `OnboardingWizard.jsx`: progress bar con steps numerados en la parte superior, barra de progreso porcentual
- Cada paso con animación de entrada Framer Motion (slide desde la derecha, salida hacia la izquierda)
- **Paso 0 — Bienvenida**: "Bienvenido a CONNEX, [nombre]" con el logo animado, estimación de tiempo ("5 minutos")
- **Paso 1 — Conecta tu primer canal**: cards de canales disponibles con estado (WhatsApp, Telegram, etc.), botón de conectar por canal
- **Paso 2 — Invita a tu equipo**: input de email + rol, lista de invitaciones pendientes
- **Paso 3 — Configura respuestas rápidas**: ejemplos pre-cargados que el usuario puede aceptar o editar
- **Paso 4 — Todo listo**: animación de confetti (canvas, sin librería), checklist de lo completado, botón "Ir al Inbox"
- Check animado (✓ verde con spring) al completar cada paso
- Botón "Hacer más tarde" en cada paso que omite ese paso específico
- Guardar progreso en backend: endpoint existente de onboarding

---

### UX-APP-16 — PWA: Instalable en Móvil y Desktop

**Prioridad:** 🔵 Backlog  
**Esfuerzo estimado:** 2-3 días  
**Dependencias:** UX-APP-04 (favicon SVG)

**Contexto:** Los agentes móviles usan la app desde el browser. Una PWA les permite instalarla como app nativa con ícono en pantalla de inicio, notificaciones push y acceso offline parcial.

**Tareas:**
- Crear `public/manifest.json`: name, short_name "CONNEX", icons (192×192 y 512×512 del favicon), theme_color `#6366f1`, background_color, display "standalone"
- Crear `public/sw.js` — service worker básico: cache de assets estáticos (shell), network-first para API calls
- Registrar service worker en `frontend/src/index.jsx`
- Agregar `<link rel="manifest">` en `index.html`
- Crear íconos PWA: `public/icon-192.png` y `public/icon-512.png` (del logo ConnexLogo en cuadrado indigo)
- Banner de instalación: cuando el browser emite `beforeinstallprompt`, mostrar un banner sutil en el Header con "Instalar CONNEX →"
- Notificaciones push: las notificaciones del Notification Center (UX-APP-06) también se emiten como push notification cuando la app está en background
- Offline page: si no hay conexión y el SW no tiene cache, mostrar `/offline.html` con el logo y "Reconectando..."

---

### UX-APP-17 — Global Search Avanzado

**Prioridad:** 🟡 Media  
**Esfuerzo estimado:** 2 días  
**Dependencias:** UX-APP-02 (Command Palette como punto de entrada)

**Contexto:** `searchController.js` existe con Meilisearch integrado (`GET /api/search?q=&index=`). La búsqueda avanzada no está expuesta en la UI.

**Tareas:**
- En el Command Palette (UX-APP-02), cuando el usuario escribe texto, disparar `GET /api/search?q=term&index=all` con debounce 300ms
- Mostrar resultados agrupados por tipo: **Conversaciones** · **Contactos** · **Campañas** · **Knowledge Base**
- Cada resultado con ícono de tipo, snippet de texto con el término resaltado, metadata (fecha, canal)
- Clic en resultado navega a la entidad correspondiente y cierra el palette
- Crear `frontend/src/components/search/SearchResultItem.jsx` — componente reutilizable
- Historial de búsquedas recientes en `localStorage` (últimas 10 búsquedas)
- Filtros rápidos en el palette: `#conversación`, `#contacto`, `#campaña` para limitar la búsqueda por tipo
- Soporte para búsqueda sin Meilisearch: fallback a endpoints de listado con filtro `q=` cuando `MEILISEARCH_URL` no está configurado

---

### UX-APP-18 — Inbox: Filtros Avanzados

**Prioridad:** 🟡 Media  
**Esfuerzo estimado:** 2 días  
**Dependencias:** Ninguna

**Contexto:** El Inbox tiene tabs básicos (Todos, Abiertos, Cerrados) pero sin filtros por canal, agente, etiqueta o fecha. Los equipos grandes necesitan filtrar por agente asignado y canal.

**Tareas:**
- Agregar botón "Filtros" en el header de la lista de conversaciones → abre panel lateral de filtros
- Panel de filtros con: **Canal** (multiselect: WhatsApp, Telegram, etc.), **Agente** (dropdown de agentes del equipo), **Etiquetas** (multiselect de tags), **Fecha** (rango: hoy, ayer, última semana, rango custom), **Prioridad** (si existe), **Estado** (abierto, cerrado, pendiente)
- Chips de filtros activos sobre la lista — cada chip tiene "×" para eliminarlo individualmente
- Botón "Limpiar filtros" cuando hay filtros activos
- Los filtros se envían como query params al endpoint existente `GET /api/chat/conversations`
- Persistir filtros en `sessionStorage` para sobrevivir navegación entre vistas
- Contador "Mostrando X de Y conversaciones" cuando hay filtros activos

---

### UX-APP-19 — Analytics: Visualizaciones Enriquecidas

**Prioridad:** 🔵 Backlog  
**Esfuerzo estimado:** 2 días  
**Dependencias:** Ninguna (recharts ya instalado)

**Contexto:** `Analytics.jsx` y `Reports.jsx` usan recharts pero con configuración básica. Los competidores muestran heatmaps de horarios, funnels de conversión y comparativas temporales.

**Tareas:**
- Heatmap de horarios: cuadrícula 7×24 (días × horas) coloreada por volumen de mensajes — identifica picos de demanda
- Gráfico de tiempo de primera respuesta: área chart con percentiles P50/P90/P95 — identifica cuellos de botella
- Funnel de conversación: barra horizontal mostrando % que pasa de "abierta" → "en progreso" → "resuelta" → "satisfacción enviada"
- Comparativa de agentes: bar chart horizontal con tiempo de respuesta promedio por agente
- Selector de período mejorado: botones predefinidos (Hoy, Ayer, 7d, 30d, 90d) + rango custom con date picker
- Exportar gráfico como imagen PNG (botón en cada chart: `<canvas>.toBlob()`)
- Skeleton de gráfico mientras carga: rectángulo animado con `animate-pulse` mismo tamaño que el chart
- Tooltips personalizados en recharts con el estilo visual de CONNEX (slate/indigo)

---

### UX-APP-20 — Contact 360°: Panel CRM Completo

**Prioridad:** 🟡 Media  
**Esfuerzo estimado:** 3 días  
**Dependencias:** Ninguna (spec ya existe en `docs/UX_SPEC_INBOX_CRM_PANEL.md`)

**Contexto:** `ContactContextPanel.jsx` existe pero el spec `UX_SPEC_INBOX_CRM_PANEL.md` (2026-06-24) está aprobado y pendiente de implementación completa. Este sprint lo implementa.

**Tareas:** Ver spec completo en `docs/UX_SPEC_INBOX_CRM_PANEL.md`. Resumen:
- Panel lateral derecho de 320px en el Inbox con información completa del contacto
- Secciones: Datos del contacto, Canales activos, Historial de conversaciones, Notas internas, Métricas (tiempo total, satisfacción, primera conversación)
- Campos custom del CRM editables inline
- Timeline de actividad del contacto en orden cronológico inverso
- Conectado a `GET /api/contacts/:id` y endpoints de CRM existentes

---

### UX-APP-21 — Campaigns: Message Builder Visual

**Prioridad:** 🟡 Media  
**Esfuerzo estimado:** 3 días  
**Dependencias:** UX-APP-12 (Input Enriquecido, opcional)

**Contexto:** `CampaignForm.jsx` tiene un textarea para el mensaje. Sin preview del mensaje tal como lo vería el cliente en WhatsApp.

**Tareas:**
- Rediseñar `CampaignForm.jsx`: layout de 2 columnas — editor a la izquierda, preview a la derecha
- Preview en tiempo real: burbuja de WhatsApp con el fondo verde característico, muestra el texto formateado, variables reemplazadas con valores de ejemplo `{{nombre}} → Juan`
- Editor de variables: detecta `{{variable}}` en el texto y muestra chips editables debajo del textarea con label y valor de ejemplo
- Contador de mensajes SMS/WhatsApp: si el mensaje supera 1024 caracteres, avisa que puede dividirse
- Template picker: galería de plantillas aprobadas (si existen) con botón "Usar este template"
- Preview de dispositivo: frame de teléfono alrededor del preview de WhatsApp
- Validación en tiempo real: resaltar variables no definidas en rojo

---

### UX-APP-22 — Settings: Navegación Jerárquica

**Prioridad:** 🟡 Media  
**Esfuerzo estimado:** 1-2 días  
**Dependencias:** Ninguna (spec ya existe en `docs/UX_SPEC_SETTINGS_CATEGORIES.md`)

**Contexto:** Spec `UX_SPEC_SETTINGS_CATEGORIES.md` (2026-06-24) aprobado y pendiente. 10 tabs planos → sidebar vertical con grupos colapsables.

**Tareas:** Ver spec completo en `docs/UX_SPEC_SETTINGS_CATEGORIES.md`. Resumen:
- Reemplazar tabs horizontales de `Settings.jsx` por sidebar vertical con 4 grupos colapsables
- Grupos: **Mi cuenta** (General, Seguridad, Notificaciones), **Equipo** (Miembros, Roles, Horario), **Canales** (WhatsApp, Telegram, Instagram, Facebook, Email), **Plataforma** (IA, Automatizaciones, API, Billing)
- Animación de colapso/expansión con Framer Motion
- URL que refleja la sección activa para deep linking

---

### UX-APP-23 — Reports: Export PDF y Excel

**Prioridad:** 🔵 Backlog  
**Esfuerzo estimado:** 2 días  
**Dependencias:** UX-APP-19 (Analytics enriquecido, recomendado)

**Contexto:** Existe `GET /api/chat/conversations/export` para CSV. Los gerentes necesitan reportes en PDF para presentaciones y Excel para análisis.

**Tareas:**
- Instalar `jspdf` + `html2canvas` para exportar a PDF
- Instalar `xlsx` (SheetJS) para exportar a Excel
- Botón "Exportar" en `Reports.jsx` → dropdown: CSV (ya existe), Excel (nuevo), PDF (nuevo)
- PDF: captura el gráfico + tabla de datos en un PDF con el logo de CONNEX en el header, fecha del reporte, período seleccionado
- Excel: hoja 1 "Resumen" con los KPIs, hoja 2 "Detalle" con la tabla completa
- Nombre del archivo: `connex-reporte-YYYY-MM-DD.pdf` / `.xlsx`
- Estado de carga durante la generación: botón con spinner, no bloquea la UI

---

### UX-APP-24 — Real-time Presence Indicators

**Prioridad:** 🔵 Backlog  
**Esfuerzo estimado:** 1-2 días  
**Dependencias:** Ninguna (Socket.IO ya implementado con rooms por tenant)

**Contexto:** Los agentes no saben quién más está en línea ni qué conversación están viendo. Esto causa que dos agentes respondan la misma conversación.

**Tareas:**
- Emitir evento `agent:presence` via Socket.IO cuando el agente abre una conversación, con `{ agentId, conversationId }`
- En el sidebar: lista de agentes activos ahora con punto verde (online) o gris (offline)
- En cada conversación de la lista del Inbox: si otro agente la está viendo, mostrar su avatar superpuesto en miniatura
- Banner de advertencia al abrir una conversación que otro agente está respondiendo: "⚠️ Ana también está viendo esta conversación"
- Limpieza: si el agente no emite `heartbeat` en 30s, se marca como offline
- El estado de presencia usa los rooms de Socket.IO existentes `tenant:{id}:conversation:{id}`

---

### UX-APP-25 — Tenant Switcher Mejorado

**Prioridad:** 🔵 Backlog  
**Esfuerzo estimado:** 1 día  
**Dependencias:** Ninguna

**Contexto:** `TenantSwitcher.jsx` existe pero con UI mínima. En cuentas multi-tenant, el cambio de empresa debe ser rápido y visual.

**Tareas:**
- Rediseñar `TenantSwitcher.jsx`: dropdown con avatar/inicial del tenant, nombre de empresa, plan activo
- Cada opción en el dropdown: avatar (inicial en color generado por hash del nombre) + nombre + badge del plan
- Animación de apertura con Framer Motion (scale 0.95→1)
- Buscador dentro del dropdown si hay más de 5 tenants
- Tenant activo con checkmark ✓ y fondo indigo suave
- Shortcut para abrir: `G T` (como en las keyboard shortcuts)
- Feedback al cambiar: toast "Cambiando a [Empresa]..." mientras carga + spinner en el logo

---

### UX-APP-26 — Quick Replies con Preview

**Prioridad:** 🔵 Backlog  
**Esfuerzo estimado:** 1 día  
**Dependencias:** UX-APP-12 (Input Enriquecido, recomendado)

**Contexto:** Las respuestas rápidas existen en el backend pero la UI para usarlas en el chat es básica. No hay preview antes de insertar.

**Tareas:**
- Al escribir `/` en el input del chat, mostrar panel flotante con lista de respuestas rápidas disponibles
- Filtrado en tiempo real: `/hola` filtra las que contienen "hola"
- Cada ítem: atajo `/hola` + preview del texto (primeras 80 chars) + categoría
- Navegación con flechas ↑↓ + Enter para seleccionar, Escape para cerrar
- Preview al hacer hover: tooltip con el mensaje completo
- Al seleccionar: inserta el texto en el input con las variables `{{nombre}}` destacadas para editar
- Crear desde el panel: botón "Nueva respuesta rápida" al final de la lista → abre modal de creación

---

### UX-APP-27 — Knowledge Base UI Mejorada

**Prioridad:** 🔵 Backlog  
**Esfuerzo estimado:** 2 días  
**Dependencias:** Ninguna

**Contexto:** `KnowledgeBase.jsx` existe con CRUD básico. La UI podría ser mucho más rica: búsqueda semántica visible, categorías, vista de artículo con formato.

**Tareas:**
- Barra de búsqueda prominente en el top de `KnowledgeBase.jsx` con búsqueda semántica en tiempo real via `GET /api/knowledge-base?search=`
- Vista de árbol de categorías en sidebar izquierdo — agrupar artículos por categoría/tag
- Vista de artículo completo al hacer clic — renderizar markdown si el contenido lo usa
- Editor mejorado: textarea con preview de markdown lado a lado al crear/editar
- Estadísticas por artículo: veces usado en respuesta sugerida, último acceso
- Botón "Usar en respuesta" desde el panel de Knowledge Base dentro del Inbox

---

### UX-APP-28 — Workflow Builder Visual Upgrade

**Prioridad:** 🔵 Backlog  
**Esfuerzo estimado:** 2 días  
**Dependencias:** VISUAL-04 (Framer Motion), spec en `docs/UX_SPEC_WORKFLOW_BUILDER.md`

**Contexto:** Spec `UX_SPEC_WORKFLOW_BUILDER.md` existe y está aprobado. `WorkflowBuilder.jsx` tiene implementación parcial. Este sprint completa el builder según el spec.

**Tareas:** Ver spec completo en `docs/UX_SPEC_WORKFLOW_BUILDER.md`. Mejoras adicionales:
- Animación de entrada de los cards TRIGGER → ACCIÓN con Framer Motion stagger
- Visualización de workflows activos con badge "✓ Activo" en verde
- Test de workflow: botón "Probar ahora" que ejecuta el workflow con datos de ejemplo y muestra el resultado

---

### UX-APP-29 — Status Page Pública

**Prioridad:** 🔵 Backlog  
**Esfuerzo estimado:** 1 día  
**Dependencias:** Ninguna

**Contexto:** Las empresas enterprise exigen una página de estado del servicio. respond.io, HubSpot y trengo tienen `status.dominio.com`.

**Tareas:**
- Crear `frontend/src/components/pages/StatusPage.jsx` — ruta pública `/status`
- Consumir `GET /api/health` para mostrar el estado actual del backend
- Indicadores de estado: **API** · **Base de datos** · **WhatsApp webhook** · **Telegram webhook** · **Email**
- Cada indicador: semáforo verde/amarillo/rojo + tiempo de respuesta en ms
- Historial de incidentes (últimos 30 días) — lista simple con fecha, descripción e impacto
- Uptime porcentual de los últimos 90 días — barra de disponibilidad
- Sin autenticación — página completamente pública

---

### UX-APP-30 — Multi-idioma (i18n) — Inglés

**Prioridad:** 🔵 Backlog  
**Esfuerzo estimado:** 4-5 días  
**Dependencias:** Ninguna (infraestructura base)

**Contexto:** `SettingsContext.jsx` ya tiene un sistema de `t()` para traducción. La app ya tiene textos en inglés y español mezclados. Este sprint formaliza el sistema para soportar inglés completo.

**Tareas:**
- Instalar `i18next` + `react-i18next` en `frontend/`
- Crear `frontend/src/locales/es.json` — todos los textos en español
- Crear `frontend/src/locales/en.json` — traducción al inglés de todos los textos
- Reemplazar strings hardcoded en todos los componentes por `t('key')`
- Selector de idioma en `Settings.jsx` → sección General → dropdown ES/EN
- Persistir idioma en `localStorage('connex_lang')`
- Detectar idioma del browser en primer uso como default
- La Landing también soporta ambos idiomas con selector en el navbar
