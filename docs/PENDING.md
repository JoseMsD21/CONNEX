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
