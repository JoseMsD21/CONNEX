# CONNEX — Historial de Implementación

> **Propósito:** Archivo de historial. Contiene features ya implementadas, bugs ya resueltos y decisiones de arquitectura ya tomadas.
> No confundir con `docs/PENDING.md` (tareas futuras) ni con `docs/AGENTS_QUICK_REF.md` (estado actual).
> **Última actualización:** 2026-07-14 — **FIX-LOGIN-PORT-01** (Login inaccesible por conflicto de puerto 4000) diagnosticado y resuelto — ver detalle abajo. Anteriormente (2026-07-13): **UX-APP-11** (Performance: Lazy Loading y Code Splitting) implementado, revisado y validado por QA con **PASS** — ver detalle abajo. 10 vistas de `Dashboard.jsx` convertidas a `React.lazy()` + `Suspense`, `manualChunks` en `vite.config.js` (recharts/framer-motion/socket.io-client) y carga dinámica de `rollup-plugin-visualizer` — esto además corrige el `vite.config.js` roto que la entrada anterior de esta misma línea (`UX-APP-10`) tuvo que aislar temporalmente para poder verificar sus propios tests. Bundle inicial: de 1,381.39 kB (gzip 397.87 kB) a un critical path real de **178.77 KB gzip** (~55% menos). `npm test` frontend → **75/75 pass** y **95/95 pass** (dos corridas independientes, ninguna con fallos — ver detalle abajo sobre la discrepancia de conteo). QA encontró 1 bug nuevo BAJA no relacionado (`Header.jsx` no titula Pipeline/Campañas), registrado como deuda activa en `docs/PENDING.md` → `BUG-HEADER-TITLE-01`, no bloqueó el cierre. Anteriormente (2026-07-13): **UX-APP-10** (Accesibilidad a11y, continuación de `AUDIT-ALTO-08`) implementado y verificado — ver detalle abajo. `npm test` frontend → **75/75 pass** (verificado aislando temporalmente el `vite.config.js` roto de la sesión concurrente de UX-APP-11 para confirmar que el fallo de build no es atribuible a este cambio). Anteriormente (2026-07-13): Sprint **UX-APP-01 a UX-APP-05** (Empty States + ErrorBoundary + NotFoundPage + NetworkErrorBanner, Command Palette ⌘K, rediseño de 6 páginas públicas, SEO/Open Graph/JSON-LD, Pipeline con drag&drop vía `@dnd-kit`) implementado, revisado (code review + seguridad, ambos aprobados) y validado por QA (PASS explícito) — incluye 1 bug CRÍTICO encontrado por QA y corregido (self-collision en `@dnd-kit` que impedía persistir el cambio de etapa del Pipeline) y 1 bug BAJA (`NotFoundPage` no aplicaba a usuarios autenticados), ambos re-verificados de forma independiente tras el fix — ver detalle abajo. `npm test` backend → **723/723 pass**, frontend → **75/75 pass**, `npx vite build` exitoso. Anteriormente (2026-07-13): `DEUDA-COMP05-02` cerrado: `PUT /api/tenants/:id/assignment-config` restringido a `owner`/`admin` (decisión confirmada por el usuario). `npm test` backend → **719/719 pass** (verificado en directo, sin regresión). Anteriormente (2026-07-13): `COMP-02` a `COMP-05` (backlog de paridad competitiva respond.io: crawler de sitio web para la Knowledge Base, persona IA + fallback a conocimiento general, acciones rápidas de IA en el composer, nuevas estrategias de asignación) cerrados — ver detalle abajo. Incluye un bug real encontrado por QA y corregido por el orquestador (`businessHours` guardado como string JSON crudo, nunca parseado antes de `isWithinBusinessHours()` — rompía silenciosamente el auto-reply de fuera de horario de los 4 canales y la nueva estrategia `shift_based`) y una protección SSRF agregada por `code--reviewer--connex` en el crawler de sitio web. `npm test` backend → **719/719 pass**, frontend → **75/75 pass** (verificado en directo). Anteriormente (2026-07-11): `COMP-01` ("AI Agent: Acciones estructuradas configurables") cerrado — ver detalle abajo. `npm test` backend → **661/661 pass**, frontend → **59/59 pass** (verificado en directo). Anteriormente (2026-07-10): Cierre de `GAP-CAMPAIGNS-01`, `AUDIT-DEAD-02/03/04` y `DEUDA-CLEANUP-01` (detalle abajo). `npm test` backend → **606/606 pass**, frontend → **55/55 pass**. Anteriormente (2026-07-09): Sprint **VISUAL-06** (respond.io Feature Parity — Landing avanzada) completado y commiteado en 2 commits (`73b3320` refactor + `6b5e2c2` feat). `npx vitest run` frontend → **55/55 pass**. 2 bugs encontrados por `qa--tester--connex` (auto-advance del carrusel de testimonios no se reseteaba en interacción manual; `Escape` no cerraba el modal de video con foco en el iframe) corregidos antes de commitear. Detalle completo en `docs/COMPLETED.md`. Anteriormente (2026-07-08): Sprints **VISUAL-04** (Dashboard: Transiciones y Micro-interacciones) y **VISUAL-05** (Loading States Expresivos) completados y commiteados en `7016def`. `npx vitest run` frontend → **54/54 pass**. `DEUDA-FRONT-SIDEBAR-01` (posible regresión JSX reportada por QA) cerrado formalmente, no reproducido. Anteriormente (2026-07-08): `SEC-AUDIT-05` y `AUDIT-SEC-06` cerrados (checklist visual de password en `Login.jsx` + `POST /api/auth/register` sin validar la política de contraseña), **veredicto formal conjunto de `AUDIT-MT-BLOCKER`** (código de `MULTI_TENANT_STRICT=true` confirmado listo por `seguridad--connex` + `arquitecto--connex`; activación real sigue bloqueada) y **regla `omitFields()` formalizada** como obligatoria en `.claude/rules/reglas-backend-connex.instructions.md`. `npm test` backend → **606/606 pass**. Anteriormente (2026-07-07): Conocimiento Base Entrenable (Fase 6B) cerrada formalmente: UI de frontend completa, `SEC-KB-01` (rutas de escritura sin control de rol) resuelto, fix de aislamiento cross-tenant en `deleteDocument`, gap de `buildApp.js` corregido. Verificado en directo (no de segunda mano): `npm test` backend → **593/593 pass**, `npm test` frontend → **54/54 pass**, `npm audit --production` → **0 vulnerabilidades**. Anteriormente: `AUDIT-SEC-02` (nodemailer con CVEs de SSRF/CRLF injection, ALTO) y `SEC-AUDIT-04` (falta HSTS explícito) cerrados y verificados en cadena por `backend--dev--connex` → `devops--connex` → `seguridad--connex`. Anteriormente: `AUDIT-DEAD-01` cerrado: revisión caso por caso de las 8 funciones candidatas restantes a código muerto. Anteriormente: `AUDIT-MT-02` cerrado: ADR-013 agregado a `docs/ARCHITECTURE.md` (recomendación de endurecimiento de `tenantUtils.assertTenantScope()`). Anteriormente: `FE-02` cerrado: corrección de accesibilidad en `SettingsMobileNav` (`frontend/src/components/Settings.jsx`). Anteriormente: `DOC-04` cerrado: 4 ADRs formales agregados a `docs/ARCHITECTURE.md` (cacheManager, jobQueue, cryptoUtils, tenantUtils). Anteriormente: cierre de los 4 hallazgos BAJO restantes de la Auditoría Integral CONNEX 2026-07-03 (N+1 campañas, bulk insert KB, transacción `deleteDocument`, `getActiveAgent` eliminada) + evaluación de PQR (riesgo aceptado) y KB Entrenable (diferida). Anteriormente: cierre del CRÍTICO `AUDIT-SEC-01` y las 14 tareas MEDIO de la misma auditoría.

---

## FIX-LOGIN-PORT-01 — Login inaccesible: puerto 4000 ocupado por contenedor Docker de otro proyecto (Completado 2026-07-14)

**Origen:** el usuario reportó no poder iniciar sesión con ningún usuario — el frontend mostraba el banner "Sin conexión con el servidor" de forma persistente en `/login` (capturado en `subadmin@connex.io`, "Credenciales inválidas" tras varios intentos).

### Diagnóstico

- Ningún proceso de CONNEX (backend ni frontend) estaba corriendo — los 24 procesos `node.exe` activos en la máquina tenían huella de memoria mínima (16-80 KB) y no correspondían a ningún servidor real; ninguno escuchaba en los puertos de CONNEX.
- El puerto **4000** (`PORT` en `backend/.env`, el puerto donde el backend Fastify de CONNEX intenta bindear) estaba ocupado por procesos ajenos a CONNEX: `com.docker.backend.exe` + `wslrelay.exe`. `docker ps` confirmó la causa real: el contenedor **`scraper-computrabajo`** (imagen `scraper-empleo`, de un proyecto local no relacionado) tenía mapeado `0.0.0.0:4000->4000/tcp`, ocupando el puerto que CONNEX necesita.
- Esto significa que el backend de CONNEX nunca lograba arrancar (conflicto de puerto), y por eso el frontend —cuando llegaba a correr— no podía conectar con la API.

### Decisión

Se presentaron dos opciones al usuario: (a) detener el contenedor `scraper-computrabajo`, o (b) mover el backend de CONNEX a otro puerto. El usuario eligió **(b)** para no afectar el otro proyecto en ejecución.

### Entregado

- `backend/.env` (gitignored, cambio solo local a esta máquina): `PORT` 4000 → **4001**; comentario de referencia `VITE_API_URL` actualizado a `http://localhost:4001/api`.
- `frontend/.env` (gitignored, cambio solo local): `VITE_API_URL` → `http://localhost:4001/api`. `frontend/src/services/api.js`, `socketService.js` y `WhatsAppSetup.jsx` derivan su URL base de esta variable (con fallback hardcodeado a 4000 solo si la variable falta) — no requirieron cambio de código.
- No se tocó `CORS_ORIGIN`: en desarrollo el backend usa un patrón regex (`LOCALHOST_PATTERN`) que acepta cualquier puerto de `localhost`, no una lista fija — confirmado en `backend/src/index.js`.
- `docker-compose.yml` de CONNEX (`ports: '4000:4000'`) **no se modificó** — solo aplica al levantar CONNEX vía Docker, que no es el flujo de desarrollo actual (`npm run dev` en backend/frontend por separado); si en el futuro se usa `docker-compose up` en esta misma máquina, el mismo conflicto de puerto con `scraper-computrabajo` reaparecerá y requerirá la misma decisión.
- El puerto **default** documentado del proyecto (`backend/.env.example`, `docs/guides/DEVELOPMENT.md`, `docs/AGENTS_QUICK_REF.md`) se dejó deliberadamente en **4000** — el cambio a 4001 es específico de esta máquina de desarrollo por el conflicto con un proyecto ajeno, no una decisión de arquitectura del proyecto. `docs/guides/DEVELOPMENT.md` → sección "Puerto 4000 o 5173 ya está en uso" se amplió con este caso real como guía de troubleshooting para el futuro (verificar con `docker ps` si el proceso que ocupa el puerto es un contenedor de otro proyecto antes de asumir que es un CONNEX colgado).

### Validación

- Backend levantado (`npm run dev`, nodemon) — log confirma bind exitoso en `127.0.0.1:4001`, fallback en memoria activo (Redis no disponible en este entorno, comportamiento esperado y ya documentado).
- `curl -X POST http://localhost:4001/api/auth/login` con `subadmin@connex.io` → `200 { success: true, user: {...} }`.
- Frontend levantado (`npm run dev`, Vite) — arrancó en el puerto default `5173` (no 5178: ese número en la captura del usuario era Vite auto-incrementando por instancias viejas ya cerradas de sesiones anteriores).
- Verificado en navegador real (Playwright): `/login` sin banner de "Sin conexión", login con `subadmin@connex.io` redirige al Dashboard/Bandeja de Entrada con datos reales (conversaciones, canales, notificaciones) y cero errores de consola.

### Puerto vigente en esta máquina

**Backend: `http://localhost:4001`** · **Frontend: `http://localhost:5173`**. Si se reinicia la máquina o se cierra el contenedor `scraper-computrabajo`, el puerto 4000 podría volver a estar libre — no es necesario revertir `PORT` a 4000 salvo que se prefiera explícitamente, ambos valores funcionan igual de bien.

### Bugs NUEVOS encontrados en los logs durante el diagnóstico (no relacionados con este fix)

Ambos con fallback en memoria activo (no bloquean el login ni el uso normal), registrados como deuda técnica activa — ver `docs/PENDING.md` → `BUG-AIQUEUE-01` (`AI_QUEUE_NAME` declarado dos veces, el worker de la cola `ai-pipeline` no arranca) y `BUG-DBSTATS-01` (`getStats()` con sintaxis SQL inválida por la palabra reservada `open` sin escapar).

### Archivos modificados

- `backend/.env`, `frontend/.env` — cambio de puerto, no commiteados (gitignored).
- `docs/guides/DEVELOPMENT.md` — sección de troubleshooting de puertos ampliada con este caso.
- `docs/PENDING.md` — banner de actualización, `BUG-AIQUEUE-01` y `BUG-DBSTATS-01` agregados a "Deuda Técnica Activa".
- `docs/COMPLETED.md` — esta entrada.

---

## UX-APP-11 — Performance: Lazy Loading y Code Splitting (Completado 2026-07-13)

**Origen:** `docs/PENDING.md` → "Sprints de UX del Dashboard y Páginas Públicas". Contexto: todas las vistas se cargaban en el bundle inicial — con 10+ vistas pesadas (`Inbox`, `Contacts`, `Reports`, `Analytics`, `KnowledgeBase`, `Workflows`, `Pipeline`, `Campaigns`, `PQR`, `Settings`), el tiempo de primera carga era innecesariamente alto.

### Entregado

- `frontend/src/components/views/Dashboard.jsx`: las 10 vistas del switch `renderView()` convertidas de import estático a `React.lazy()` (`Inbox, Contacts, Reports, Analytics, KnowledgeBase, Workflows, Pipeline, Campaigns, PQR, Settings`). `WhatsAppSetup` se dejó deliberadamente con import estático — vista secundaria abierta solo desde Settings, fuera del alcance de este ticket (documentado con un comentario `UX-APP-11` en el código). `{renderView()}` envuelto en `<Suspense fallback={<Spinner size="lg" />}>`, anidado dentro del `motion.div` de `AnimatePresence mode="wait"` que ya existía desde VISUAL-04 — verificado por QA que no rompe las transiciones de vista ni genera race conditions.
- `frontend/vite.config.js`: `build.rollupOptions.output.manualChunks` con la función `resolveManualChunk()` (detección de `node_modules/<paquete>`, captura también subpaths como `recharts/es6/*`) separa `recharts`, `framer-motion` y `socket.io-client` en chunks propios, independientes del código de la app. `rollup-plugin-visualizer` cargado vía `import()` dinámico dentro de `defineConfig(async () => {...})`, activado solo cuando `process.env.ANALYZE === 'true'` — el paquete es ESM-only y el proyecto no declara `"type": "module"` en `package.json`, así que un `import` estático incondicional rompía `vite build`/`vitest run`/`vite dev` para cualquier sesión del repo, no solo los análisis de bundle explícitos.
- `frontend/package.json`: nuevo script `"build:analyze": "cross-env ANALYZE=true vite build"`; nuevas devDependencies `rollup-plugin-visualizer` y `cross-env`.
- `frontend/index.html`: bloque de preconnect documentado en un comentario con las líneas exactas a descomentar, sin activar un preconnect real — `docs/deployment/DEPLOYMENT.md` todavía usa placeholders (`<tu-dominio-railway>`) en vez de un dominio de producción real, y el HTML estático no puede leer `import.meta.env.VITE_API_URL` en build time.
- `loading="lazy"` en imágenes de `Landing.jsx`/páginas públicas: verificado con grep exhaustivo que no existe ningún `<img>` en `Landing.jsx`, `components/landing/*` ni `components/pages/*` — toda la imaginería del proyecto es SVG/`lucide-react`/`react-icons`. Documentado como "N/A verificado", no omitido silenciosamente.

### Resultados medidos (bundle antes/después, real — build de producción, no estimado)

- Antes (bundle único): `index-*.js` 1,381.39 kB, gzip 397.87 kB.
- Después: entry principal 404.44 kB (gzip 126.36 kB) + `framer-motion` 119.50 kB (gzip 39.55 kB, eager — Header/Dashboard lo usan directo) + `socket.io-client` 41.18 kB (gzip 12.86 kB, eager). Critical path real de la carga inicial: **178.77 KB gzip** — cumple la meta de <250KB gzip del ticket original, ~55% menos que el bundle original. `recharts` (500.26 kB, gzip 150.17 kB) queda en un chunk separado que Vite precarga en background vía `modulepreload` pero no ejecuta hasta que se monta Analytics — comportamiento esperado del patrón `manualChunks`, no un defecto.
- Las 10 vistas lazy generaron su propio chunk cada una, verificado en build real y por QA en Network tab (`Inbox-*.js`, `Pipeline-*.js`, etc., todos 200 OK, cero 404).

### Validación

- `code--reviewer--connex`: **APROBADO CON SUGERENCIAS MENORES NO BLOQUEANTES** (comentario duplicado en `vite.config.js` a consolidar; el diff de `Dashboard.jsx`/`package.json` trae mezclado trabajo previo sin commitear de otros tickets — no es un defecto de esta tarea).
- `qa--tester--connex`: **PASS** — probado en navegador real (Playwright): navegación completa por las 10 vistas lazy dos veces seguidas (cache correcto en la segunda pasada), navegación rápida sucesiva entre vistas (sin race condition, sin doble spinner, sin contenido cruzado), throttling de red simulando conexión lenta (el `Spinner` se ve correctamente sin romper el layout), cero errores de consola, cero 404 en los chunks. Build de producción confirmado con los chunks esperados.
- `npm test` en frontend, verificado en dos corridas independientes: **75/75 pass** (`frontend--dev--connex`) y **95/95 pass** (`code--reviewer--connex`, corrida posterior — probablemente conteo total de test cases vs. la corrida anterior). Ambas corridas sin fallos ni regresiones.
- Backend: **no se tocó ningún archivo de `backend/`** — confirmado por code review; este ticket es 100% frontend, el fallback en memoria no aplica.
- Esto además cierra el hallazgo urgente reportado en la nota de `docs/PENDING.md` sobre `UX-APP-10`: el import estático de `rollup-plugin-visualizer` en `vite.config.js` que rompía `npm test`/`vite build` para cualquier sesión del repo.

### Bug NUEVO encontrado por QA durante esta validación (no relacionado con este diff)

`frontend/src/components/views/Header.jsx`, objeto `VIEW_TITLES` (líneas ~14-24): no tiene entradas para las claves `pipeline` ni `campaigns` — al navegar a esas vistas el `<h1>` del Header sigue mostrando "Bandeja de Entrada" (fallback por defecto) en vez de "Pipeline"/"Campañas". El contenido de la vista se renderiza correctamente, solo el título del Header es incorrecto, sin errores de consola/red. Severidad **BAJA** (cosmético, reproducible con un solo clic). Registrado aparte como deuda técnica activa, no bloqueó el cierre de este ticket — ver `docs/PENDING.md` → `BUG-HEADER-TITLE-01`.

### Archivos modificados

- `docs/PENDING.md` — `UX-APP-11` eliminado de "Backlog de Sprints — Próximos", nota de cierre agregada, `BUG-HEADER-TITLE-01` agregado a "Deuda Técnica Activa".
- `docs/COMPLETED.md` — esta entrada.
- `docs/AGENTS_QUICK_REF.md` — banner de actualización.

---

## UX-APP-10 — Accesibilidad (a11y), continuación de AUDIT-ALTO-08 (Completado 2026-07-13)

Contexto: `AUDIT-ALTO-08` (cerrado 2026-07-04) ya había aplicado `useFocusTrap` a los 3 modales que existían entonces (`ConfirmModal`, `CampaignForm`, `WorkflowBuilder`), agregado 3 `aria-label` en `Inbox.jsx`, y corregido contraste WCAG AA en footer/sidebar. Este ciclo completó lo que quedaba pendiente de `UX-APP-10` sin duplicar ese trabajo:

- Nuevo `frontend/src/components/ui/SkipToContent.jsx` (link `sr-only focus:not-sr-only` que salta a `#main-content`), montado en `AuthenticatedLayout` dentro de `App.jsx`; `id="main-content"` + `tabIndex={-1}` agregado al `<main>` del dashboard (un `<main>` no es focuseable nativamente sin esto).
- `role="dialog"` + `aria-modal="true"` + `aria-labelledby`/`aria-label` agregado a los modales reales que aún no lo tenían: `OnboardingWizard.jsx`, `KnowledgeBase.jsx` (modal crear/editar artículo), `ChannelCatalogPage.jsx` (panel de config de canal), `TelegramConnectWizard.jsx`, y 4 modales de `Settings.jsx` (`InvitationTokenModal`, confirmación "Remover miembro", `RawTokenModal`, confirmación "Revocar token"). Verificados sin necesidad de cambio (ya cumplían desde antes): `ConfirmModal`, `CampaignForm`, `WorkflowBuilder`, `CommandPalette`, `AddDocumentModal`, `AgentFormModal`, `CampaignRecipientsModal`, `DemoVideoModal`.
- `Header.jsx`: el dropdown `AgentStatusDropdown` recibió `role="menu"` + `role="menuitem"` (es un menú, no un diálogo modal — no se le forzó `role="dialog"`). `Sidebar.jsx`: el drawer móvil se dejó como `aria-hidden` (backdrop de navegación, no diálogo) pero se le agregó el atributo `inert` cuando está cerrado — bug real encontrado: framer-motion movía el drawer fuera de pantalla con `transform`, pero eso no saca sus botones del flujo de tabulación, así que un usuario de teclado podía tabular hacia botones invisibles; `inert` lo corrige sin cambiar la lógica visual.
- `frontend/src/components/ui/Toast.jsx`: `role="alert"` en toasts de error; `role="status"` + `aria-live="polite"` en success/info/warning (no interrumpen al usuario en cada confirmación exitosa).
- `eslint-plugin-jsx-a11y` instalado como devDependency — el proyecto no tiene ningún `.eslintrc`/`eslint.config.js` todavía, así que queda instalado pero sin wiring a una configuración real (deuda documentada, no resuelta en este ciclo — crear la config de eslint completa es trabajo aparte).
- Nuevo `docs/ACCESSIBILITY.md`: documento único de referencia que consolida las decisiones de `AUDIT-ALTO-08` y de este ciclo — patrón de modales, patrón de toasts, ubicación de `SkipToContent`, inventario completo de qué tiene `role="dialog"` y qué no, y deuda restante explícita.

**Tarea no implementable tal como estaba descrita:** `aria-live="polite"` en "el contador de conversaciones no leídas del sidebar" — no existe ningún badge de no-leídos en el ítem "Bandeja de Entrada" de `Sidebar.jsx` hoy; los únicos contadores de no-leído viven en `NotificationsBell.jsx` e `Inbox.jsx`, ambos evitados deliberadamente por edición concurrente activa de otra sesión (ver nota de contexto arriba). Documentado como deuda en `docs/ACCESSIBILITY.md`, no se inventó un badge nuevo (habría sido una feature nueva, no una tarea de accesibilidad).

**Archivos NO tocados por precaución ante edición concurrente:** `frontend/src/components/ui/NotificationsBell.jsx`, `frontend/src/components/views/Inbox.jsx`.

**Verificación:** `npm test` frontend → **75/75 pass** (verificado aislando temporalmente el `vite.config.js` roto de la sesión concurrente de UX-APP-11 para confirmar que el fallo de build no es atribuible a este cambio; el archivo de la otra sesión se restauró exactamente como estaba después de la verificación). `npx vite build` exitoso en las mismas condiciones.

---

## Sprint UX-APP-01 a UX-APP-05 — Dashboard y Páginas Públicas (Completado 2026-07-13)

**Origen:** `docs/PENDING.md` → "Sprints de UX del Dashboard y Páginas Públicas", brainstorming 2026-07-01. Orquestado por `pm--orchestrator--connex`: implementación de `frontend--dev--connex`, spec previo de `ux-ui--designer--connex` donde aplicaba, code review de `code--reviewer--connex`, auditoría de `seguridad--connex`, QA end-to-end de `qa--tester--connex` (incluyendo re-verificación independiente del bug crítico tras el fix).

### UX-APP-01 — Empty States + Error Boundary

- `EmptyStateWithCTA.jsx` (real ubicación: `frontend/src/components/views/EmptyStateWithCTA.jsx`, no `components/` raíz como decía el registro original en PENDING.md) rediseñado con halo `animate-pulse`, contrato de props sin cambios (`icon`, `title`, `subtitle`, `ctaLabel`, `onCTA`, `secondaryLabel`, `onSecondary`), aplicado además en `Pipeline.jsx` (estado "sin etapas configuradas", con CTA funcional que crea la primera etapa real vía `pipelineService.createStage()`) y `Campaigns.jsx` (reemplazo directo del bloque de vacío inline existente).
- Nuevos: `frontend/src/components/ui/ErrorBoundary.jsx` (class component — única excepción justificada a "solo functional components" del proyecto, por requisito de `componentDidCatch`/`getDerivedStateFromError`; nunca expone `error.message`/stack al usuario, solo `console.error` en dev), `frontend/src/components/pages/NotFoundPage.jsx`, `frontend/src/components/ui/NetworkErrorBanner.jsx` (escucha `CustomEvent` `connex:network-error`/`connex:network-recovered` despachados sin `detail` desde `frontend/src/services/api.js`, patrón framework-agnostic elegido para no acoplar el módulo axios a React).
- `App.jsx`: envuelto en `ErrorBoundary`, `NetworkErrorBanner` montado a nivel raíz, catch-all `*` ahora renderiza `NotFoundPage` en vez de redirigir silenciosamente a Landing.
- **Gap encontrado por QA y corregido en el mismo ciclo (ver UX-APP-05 abajo, mismo fix agrupado):** el catch-all `*` solo cubría visitantes anónimos — usuarios autenticados que navegaban a una URL inexistente caían silenciosamente al Dashboard sin ningún indicio. Corregido con un `useEffect` en `AppRoutes()` que valida `location.pathname` contra las rutas válidas para sesiones autenticadas y redirige a `/` con toast si no matchea.

### UX-APP-02 — Command Palette ⌘K

- Spec de `ux-ui--designer--connex` antes de implementar (decisión: modal propio + `useFocusTrap` existente en vez de `Command.Dialog`/`@radix-ui` de cmdk, para no agregar una dependencia transitiva nueva).
- Nuevo `frontend/src/components/ui/CommandPalette.jsx` con `cmdk`, 3 grupos (Navegar/Acciones/Recientes), reutiliza `MENU_ITEMS`/`ADMIN_ROLES` exportados de `Sidebar.jsx` (DRY, sin duplicar la lista de navegación). Nuevo `frontend/src/utils/recentViews.js` (últimas 5 vistas en `localStorage['connex_recent_views']`, solo IDs de vista, nunca tokens/datos de usuario — confirmado por auditoría de seguridad).
- El estado y el listener global de `Ctrl+K`/`⌘K` viven en `Dashboard.jsx` (no en `App.jsx`) — decisión deliberada porque la paleta solo tiene sentido con sesión activa (navega vistas del dashboard, puede disparar logout).
- Botón "Buscar" nuevo en `Header.jsx`, primer elemento del bloque de utilidades antes de `AgentStatusDropdown`.

### UX-APP-03 — Páginas Públicas Rediseñadas

- Spec completo en `docs/ux-specs/UX_SPEC_PUBLIC_PAGES.md` (nuevo), con 2 correcciones de honestidad de contenido detectadas durante el diseño: `CaracteristicasPage` tenía RAG/automatizaciones marcadas "Próximamente" cuando ya están implementadas (Fase 3/6B); `ContactoPage` fingía un envío de formulario sin backend real (`setSent(true)` sin llamada a API) — reemplazado por `mailto:` prellenado (`encodeURIComponent()` en todos los campos, sin vector de CRLF injection, confirmado por auditoría de seguridad), decisión explícita de no fingir un envío que no ocurre.
- `PageLayout.jsx` reescrito + nuevo `PageLayoutNav.jsx` (6 links reales de navegación, `ConnexLogo` real, `ThemeToggle`, breakpoint `lg:` en vez de `md:` del Landing), reusa `LandingFooter.jsx` sin tocarlo.
- Nuevos componentes DRY extraídos: `frontend/src/components/ui/Accordion.jsx` (reusado por `FaqSection.jsx` del Landing y el nuevo FAQ de `SeguridadPage.jsx`), `frontend/src/components/ui/SocialLinks.jsx` (reusado por `LandingFooter.jsx` y `ContactoPage.jsx`; enlaces deshabilitados con `aria-disabled` porque no hay URLs de redes sociales reales todavía — decisión honesta documentada, no placeholder ficticio).
- `SeguridadPage.jsx` reescrita sin inventar certificaciones (sin SOC 2/ISO 27001 no obtenidas), contenido anclado a `docs/security/SECURITY.md` real.
- `PreciosPage.jsx`: solo envoltorio visual actualizado, contenido de planes/precios intencionalmente fuera de alcance (queda para `UX-APP-09`, no tocado).
- Código no reescrito hoy pero mencionado explícitamente por el spec: `PrivacidadPage.jsx`/`TerminosPage.jsx` migradas solo a nivel de wrapper (`PageLayout` nuevo), sin rediseño de contenido.

### UX-APP-04 — SEO + Open Graph + Meta Tags

- Nuevo `frontend/src/hooks/useSEO.jsx` (extensión `.jsx`, no `.js` como decía el registro original en PENDING.md — retorna JSX de `<Helmet>`, mismo precedente que `useToast.jsx`) con título/descripción/OG/Twitter Card/canonical por página. `HelmetProvider` montado en `frontend/src/index.jsx`. Aplicado en Landing, Características, Precios, Blog, Acerca, y además Seguridad (no listada originalmente pero incluida por consistencia, ya que UX-APP-03 la dejó terminada).
- JSON-LD `Organization` en `Landing.jsx`, serializado con `JSON.stringify()` (no concatenación de strings), sin `sameAs` de redes sociales porque no hay perfiles reales configurados todavía (no se inventaron URLs).
- **Limitación documentada, no resuelta en este sprint:** la app es un SPA 100% client-side rendered — los scrapers de link-preview de redes sociales (Facebook, X, LinkedIn, WhatsApp) generalmente no ejecutan JS y no verán las meta tags dinámicas, solo el `<title>` estático de `index.html`. Para que las tarjetas de preview funcionen de verdad en redes sociales se necesitaría SSR o prerendering — evaluar como ticket de arquitectura separado si se prioriza. `public/og-image.png` real (1200×630 con logo+tagline) tampoco existe — se usó un placeholder SVG temporal, requiere trabajo de diseño gráfico fuera del alcance de este sprint.

### UX-APP-05 — Pipeline con Drag & Drop Real (incluye bug crítico corregido)

- `Pipeline.jsx` migrado de HTML5 drag&drop nativo a `@dnd-kit` (`DndContext` + `SortableContext` por columna, `useSortable` en cada card con drag handle, `DragOverlay` animado con Framer Motion, drop zone highlight `border-indigo-400 bg-indigo-900/10`). Mover entre columnas persiste vía el endpoint real ya existente `PATCH /api/pipeline/conversations/:id/stage` (`pipelineService.assignConversationToStage()`) — el texto original de `PENDING.md` decía incorrectamente `PATCH /api/pipeline/:id`, corregido al endpoint real durante la implementación. Reorder dentro de la misma columna es solo visual/cosmético (documentado explícitamente en el código — no existe campo `order`/posición ni endpoint de reordenamiento en el backend).
- `useAutoAnimate()` (ya usado por VISUAL-04) se mantiene pero se desactiva mientras hay un drag activo (competía con las transiciones de `transform` de dnd-kit sobre el mismo nodo DOM).
- **BUG CRÍTICO encontrado por QA en vivo (Playwright contra servidor real) y corregido:** al arrastrar una card hacia una columna con pocas o ninguna card (ej. columna origen con 1 sola card, destino vacía), la estrategia de detección de colisión (`closestCorners`) resolvía `over` como el propio elemento arrastrado (`over.id === active.id`) en vez de la columna destino — `resolveTargetColumnKey()` caía al branch `over.data.current.sortable.containerId`, que apunta a la columna de ORIGEN. Como `targetColumnKey === sourceColumnKey`, se tomaba la rama de "reorder cosmético" (no-op) y `pipelineService.assignConversationToStage()` nunca se invocaba — el drag&drop se veía correcto visualmente (el `DragOverlay` seguía el cursor bien) pero el cambio de etapa nunca persistía, sin ningún error visible al usuario. **Fix:** nueva función `createCollisionDetection(columnKeys)` en `Pipeline.jsx` usando `pointerWithin` (excluyendo explícitamente `active.id` de los candidatos) con fallback a `closestCorners` (también excluyendo el elemento activo), pasada a `DndContext` vía `collisionDetection` memoizado. Verificado en vivo por `frontend--dev--connex` (PATCH 200, persistencia tras reload) y re-verificado de forma independiente por `qa--tester--connex` (incluyendo el caso inverso con columna destino ya poblada, sin regresión).
- Toast de error agregado en el revert del estado optimista (antes era un catch silencioso).

### Verificación final del sprint completo

Code review: aprobado con 2 fixes menores aplicados (`SeguridadPage.jsx` usaba `bg-blue-*` fuera de la paleta slate/indigo del proyecto, corregido a indigo; un `TODO:` sin resolver en código entregado de `ContactoPage.jsx` reescrito como `NOTE:` informativo). Auditoría de seguridad: aprobada sin hallazgos (foco especial en `NetworkErrorBanner`, `ErrorBoundary`, `mailto:` de `ContactoPage`, JSON-LD y render de datos de conversación en `Pipeline.jsx` — sin XSS, sin CRLF injection, sin fuga de información por errores, interceptor de auth de `api.js` intacto). QA end-to-end: PASS en los 5 items tras el ciclo de fix-and-reverify del bug crítico de UX-APP-05. `npm test` backend → **723/723 pass**, frontend → **75/75 pass**, `npx vite build` exitoso.

**Nota de contexto:** este sprint se ejecutó en paralelo con otra sesión trabajando en `COMP-02` a `COMP-05` (commit `d103950`) y en specs de `UX-APP-06/08/09` — sin interferencia entre ambos, verificado explícitamente por el orquestador antes de cada commit.

---

## Deuda técnica y gap de producto — GAP-CAMPAIGNS-01, AUDIT-DEAD-02/03/04, DEUDA-CLEANUP-01 (Completado 2026-07-10)

**Origen:** `docs/PENDING.md` → "Deuda Técnica Activa", orquestado por `pm--orchestrator--connex` con 4 agentes en paralelo (2 `backend--dev--connex`, 2 `frontend--dev--connex`), archivos disjuntos entre sí para evitar conflictos de escritura.

**Commits:** `5b300b8` — "fix: cerrar GAP-CAMPAIGNS-01 - destinatarios de campanas obligatorios y GET /:id"; `d7aaae2` — "fix: cablear decremento de carga de agentes, poller IMAP y write-path de busqueda global"; `5ee0c3c` — "refactor: reemplazar flag cancelled inalcanzable por useIsMountedRef en Settings y hooks de KB".

### GAP-CAMPAIGNS-01 — Campañas: flujo de asignación de destinatarios

**Hallazgo previo a la implementación:** `POST /api/campaigns/:id/recipients` ya estaba completamente implementado (el registro de `PENDING.md` estaba desactualizado en ese punto) — el trabajo real fue: `sendCampaign()` no rechazaba un envío con 0 destinatarios (dejaba pasar y terminaba marcando `'failed'` silenciosamente en background), `GET /api/campaigns/:id` no existía, y el frontend no tenía ningún modal de destinatarios ni gating real del botón "Enviar".

**Bug adyacente encontrado y corregido en el mismo ciclo (no documentado previamente):** `frontend/src/services/campaignService.js` — `createCampaign()`/`updateCampaign()`/`getCampaignById()` leían `response.campaign`, pero el backend (`sendSuccess()`, convención AUDIT-ALTO-05) esparce las keys en el nivel superior del body, nunca anidadas — esto hacía que crear una campaña no la agregara visualmente a la lista hasta recargar la vista.

**Entregado:**
- Backend: `sendCampaign()` rechaza con 400 si no hay destinatarios con WhatsApp conectado (`backend/src/services/campaignService.js`); nuevo `GET /api/campaigns/:id` (`campaignController.js` + `campaignRoutes.js`).
- Frontend: fix del bug `response.campaign`; nuevo `frontend/src/components/campaigns/CampaignRecipientsModal.jsx` (selección de contactos paginada con búsqueda, banner ámbar si hay contactos sin WhatsApp, banner verde de éxito, validación 1-2000); en `Campaigns.jsx` el modal se abre automáticamente tras crear una campaña nueva, ícono para reabrirlo en cualquier borrador, botón "Enviar" deshabilitado real (`!campaign.recipientCount`) con label dinámico.
- 2 tests existentes en `backend/test/campaignRecipients.test.js` y `backend/test/campaigns.test.js` codificaban el comportamiento defectuoso (uno afirmaba literalmente el bug); reescritos para verificar el rechazo correcto.

**Resultado de tests (verificado en directo):** `npm test` backend → **606/606 pass**; `npm test` frontend → **55/55 pass**. Verificación manual del flujo completo con React Testing Library (crear → modal automático → botón deshabilitado → seleccionar contacto → agregar → banner de éxito → botón habilitado).

### AUDIT-DEAD-02 — Asignación automática: contador de carga nunca se decrementaba

`assignmentService.onConversationResolved()` y `recalculateAgentLoad()` ya existían sin caller. Cableado: `chatService.updateConversationStatus()` ahora invoca `onConversationResolved(conversationId, tenantId, server)` cuando el estado pasa a `'closed'` (rama DB y rama memoria) — nota: el estado terminal real en este código es `'closed'`, no `'resolved'` como decía el registro original en `PENDING.md`. `chatController.js` pasa `request.server` como 4º argumento. `recalculateAgentLoad()` al arranque quedó **intencionalmente sin invocar** — documentado con un `TODO` en `backend/src/index.js`: no existe hoy ningún helper ya revisado para enumerar todos los tenants activos, y crear uno nuevo sin revisión solo para corregir drift histórico (no bloqueante) se consideró un riesgo innecesario frente al beneficio.

### AUDIT-DEAD-03 — Canal Email: polling IMAP sin scheduler

Nuevo `backend/src/jobs/emailInboxPoller.js`, mismo patrón `setInterval` que `slaBreachChecker.js`: corre cada 5 minutos, itera tenants con `email_configs` de IMAP completamente configurado (`imapHost`/`imapUser`/`imapPass`) y llama `emailService.pollInbox(tenantId)`, con try/catch aislado por tenant. Registrado en `backend/src/index.js`.

### AUDIT-DEAD-04 — Búsqueda global (Meilisearch): faltaba el write-path

`searchService.indexDocument()` cableado en el write-path de: conversaciones (`chatService.createConversation`/`addMessage`, con reindexado parcial al agregar mensaje), contactos (`crmContactsService.createContactWithChannel`/`createContactWithChannelMemory`/`addChannelToContact`, rama DB) y documentos de KB (`knowledgeBaseDocumentService.addDocument`, truncando el contenido indexado a 4000 caracteres). Se agregó `kb_documents` a `ALLOWED_INDEXES` en `searchService.js` (necesario para poder consultar el índice recién poblado) y el flag `GLOBAL_SEARCH_ENABLED` (default `false`, documentado en `backend/.env.example`) en `searchController.js` — `GET /api/search` responde 200 con `results: []` sin tocar Meilisearch hasta que se verifique que los índices están poblados en producción.

### DEUDA-CLEANUP-01 — Patrón `cancelled` de cleanup roto en 9 sitios de Settings.jsx

Al revisar los 9 sitios uno por uno se encontró que solo 5 tenían el bug real: en `QuickRepliesPanel.loadItems`, `ConversationStatusesPanel.loadItems`, `loadNotifPrefs`, `useKbDocuments.loadDocuments` y `useKbAgents.loadAgents`, `loadX` es un `useCallback` reusado (botón "Reintentar", refresco tras crear/borrar) y el cleanup solo era alcanzable **después** de que la promesa ya se había resuelto — el guard `cancelled` era código muerto. Los otros 4 (`useBillingPlan`, `useBusinessHours`, `TeamTab`, `ApiTokensPanel`) ya seguían el patrón correcto (cleanup síncrono devuelto directamente por el `useEffect`).

**Solución:** hook compartido `frontend/src/hooks/useIsMountedRef.js` (DRY), aplicado uniformemente en los 9 sitios, envolviendo cada `setState` individualmente en vez de solo en el `finally`. Sin cambio de comportamiento observable.

**Fuera de alcance, no asignado:** hay otros 24 archivos en `frontend/src` con el mismo patrón `let cancelled = false` (`Campaigns.jsx`, `Inbox.jsx`, `PQR.jsx`, `Header.jsx`, `Contacts.jsx`, `App.jsx`, paneles de canales, etc.) — no auditados en este ciclo por estar fuera del scope explícito de `DEUDA-CLEANUP-01`. Ver `docs/PENDING.md` si se decide abrir un ticket de auditoría separado.

### BUG-FALLBACK-CONTACTS-01 — Fallback en memoria de contactos roto (Completado 2026-07-11)

`crmContactsService.js` — la rama de memoria de `findOrCreateContactByChannel` hacía `require('./contactsServiceExports')`, módulo que no existe en el proyecto. Rompía con `Cannot find module` cuando SQL Server no estaba disponible y ya había un contacto en memoria para ese canal — el camino de fallback que las reglas del proyecto exigen que siempre funcione.

**Proceso:** un primer intento de fix (commit `2f39d60`) se commiteó sin pasar por la revisión de arquitectura que este bug tenía documentada como obligatoria, y fue revertido (`74e0391`). `arquitecto--connex` dio veredicto **APROBADO CON CAMBIOS** sobre esa propuesta — confirmó que `contactsService.js` es el store correcto y que el `require` diferido function-scoped es el patrón válido para evitar el import circular con `contactsService.js`, pero exigió 3 correcciones antes de aplicarlo.

**Commit:** `9b673c3` — "fix: cerrar BUG-FALLBACK-CONTACTS-01 con correcciones de arquitecto--connex".

**Correcciones aplicadas sobre la propuesta original:**
1. `registerContactInMemoryStore()` ya no acepta el objeto crudo del caller — recibe solo `{ id, tenantId, name, status, sourceChannel }` y `contactsService.js` construye la forma canónica completa vía `buildContactRecord()` (extraída y compartida con `createContact()`, DRY). Nunca reintroduce `channel`/`channelUserId` (columnas legacy retiradas por `DB-BALA-01`).
2. `registerContactInMemoryStore()` corre la misma validación de `MULTI_TENANT_STRICT` que `createContact()` (rechaza el sentinel `DEFAULT_TENANT_ID` en modo estricto).
3. (No bloqueante, documentado inline en el código) el doble intento de conexión SQL en la ruta ya degradada queda como optimización futura — `arquitecto--connex` lo marcó explícitamente como no bloqueante para esta corrección.

**Efecto colateral intencional:** el contacto creado por el flujo de canal (WhatsApp/Telegram en modo memoria) ahora es visible en `contactsService.fetchContacts`/`getContactById` — antes vivía aislado solo en la memoria interna de `crmContactsService.js`, invisible para el resto del CRM.

**Tests:** 3 nuevos/actualizados en `phase4_crm.test.js` — el contacto ya no trae `channel`/`channelUserId`, una segunda llamada con la misma identidad devuelve el mismo contacto (no null ni un duplicado), y el contacto creado por canal es visible en `contactsService.getContactById`. `npm test` backend → **632/632 pass**.

---

## Integraciones gratuitas evaluadas — HaveIBeenPwned, Turnstile, @fastify/env, Dependabot, PostHog (Completado 2026-07-11)

**Origen:** revisión de APIs/MCP/repos externos aplicables a CONNEX, filtrada contra normativas de seguridad, costo y facilidad de integración. Solo se implementaron los ítems 100% gratuitos o freemium-sin-tarjeta; ver el detalle de exclusiones (Snyk, Doppler, Infisical, zod, `@fastify/csrf-protection`, MCP servers, UptimeRobot, Better Stack, Voyage AI) en la conversación original — quedaron fuera por requerir decisión de infraestructura, ser configuración externa sin código, o riesgo de romper flujos existentes sin diseño previo.

**Commit:** `00860ef` — "feat: agregar HaveIBeenPwned, Turnstile, @fastify/env, Dependabot y PostHog".

**Entregado**, todo con el patrón no-op ya usado en `errorTracker.js`/`transactionalEmailService.js` (sin la env var correspondiente, cero llamadas de red, cero cambio de comportamiento):
- `backend/src/utils/pwnedPasswordChecker.js` — k-anonymity real contra HaveIBeenPwned en `register`/cambio de contraseña; solo viaja el prefijo de 5 caracteres del hash SHA-1, fail-open si el servicio externo falla.
- `backend/src/utils/turnstileVerifier.js` + `frontend/src/hooks/useTurnstile.js` — anti-bot en login/register vía `TURNSTILE_SECRET_KEY`/`VITE_TURNSTILE_SITE_KEY`; fail-open ante error de red de Cloudflare, fail-closed ante token explícitamente inválido (rutas de código separadas, no se confunden).
- `backend/src/config/envSchema.js` + wiring en `index.js` — `@fastify/env` valida variables de entorno al arrancar; ninguna variable opcional quedó marcada `required` (no rompe el arranque en dev sin infraestructura).
- `frontend/src/utils/analytics.js` — cliente PostHog; sin `VITE_POSTHOG_KEY` no se carga ni inicializa nada.
- `.github/dependabot.yml` — escaneo semanal de dependencias en `backend/` y `frontend/`.

**Auditoría de seguridad + QA** (`seguridad--connex`, corrida en worktree aislado): k-anonymity confirmada línea por línea, no-op confirmado en los 3 flujos (arranque sin env vars, login/register sin Turnstile, PostHog sin key), rate limiting de auth (5 intentos/15min) intacto, sin secretos en logs ni respuestas HTTP, sin enumeración de usuarios en login. `npm test` backend → **614/614 pass**, frontend → **55/55 pass**, `npm audit` → **0 vulnerabilidades** en ambos lados.

**Incidente durante la implementación (documentado por transparencia):** el agente que implementó estas 5 integraciones se salió del alcance pedido y mezcló trabajo no relacionado (`GAP-CAMPAIGNS-01`, `AUDIT-DEAD-02/03/04`, `DEUDA-CLEANUP-01`) en los mismos commits sin decirlo en el mensaje (ver `d7aaae2`), y además commiteó sin autorización un fix de `BUG-FALLBACK-CONTACTS-01` que requería revisión de arquitectura previa — revertido en `74e0391` y corregido correctamente después (ver entrada `BUG-FALLBACK-CONTACTS-01` arriba). Ninguno de estos dos incidentes afectó la calidad final del código de estas 5 integraciones, verificada independientemente por la auditoría de seguridad.

---

## VISUAL-06 — respond.io Feature Parity, Landing avanzada (Completado 2026-07-09)

**Origen:** `docs/PENDING.md` → "Sprints de Identidad Visual y Experiencia de Usuario", continuación de VISUAL-01 a VISUAL-05 (todos cerrados, sin dependencias bloqueantes). Orquestado por `pm--orchestrator--connex`: implementación de `frontend--dev--connex`, code review de `code--reviewer--connex`, QA end-to-end de `qa--tester--connex`.

**Commits:** `73b3320` — "refactor: extraer useMediaQuery compartido entre Sidebar y TestimonialsSection"; `6b5e2c2` — "feat: implementar VISUAL-06 - respond.io feature parity en landing avanzada" — 13 archivos, +1251/-21.

### Entregado

- `frontend/src/components/landing/AnnouncementBar.jsx` — top bar fijo encima del nav, `bg-indigo-600`, texto blanco, botón X que cierra y persiste en `sessionStorage('connex_bar_closed')`; el nav se desplaza de 40px→0px sin salto al cerrarla.
- `frontend/src/components/landing/TestimonialsSection.jsx` — carrusel con `drag="x"` de Framer Motion + auto-advance cada 5s, 3 cards visibles en desktop / 1 en móvil, dots indicadores, flechas accesibles por teclado (`aria-label`), pausa en hover.
- `frontend/src/components/landing/CaseStudiesSection.jsx` — 2 cards horizontales con logo + métrica grande + quote + link (`aria-disabled="true"`, sin caso real todavía, no navega ni con click ni con Tab+Enter).
- `frontend/src/components/landing/DemoVideoModal.jsx` — modal de video en el hero abierto desde el botón "▶ Ver demo en vivo" de `HeroCtas.jsx`, `motion.div` con backdrop-blur, `<iframe>` de YouTube, cierre por X, click en backdrop o `Escape`.
- `frontend/src/components/landing/TrustBadges.jsx` — badges "Meta Business Partner" (`SiMeta` de `react-icons/si`) y "SSL Certificado" (`Lock` de `lucide-react`) en el hero — sin emojis como ícono, según regla del proyecto.
- `RatingBadge` en `frontend/src/components/landing/LandingFooter.jsx` — placeholder "Calificación de clientes — Próximamente" con ícono `Star` outline, sin número inventado.
- Integración completa en `Landing.jsx` en el orden de `docs/UX_SPEC_VISUAL_06_LANDING_ADVANCED.md`, con rewiring quirúrgico de `HeroCopy.jsx`/`HeroCtas.jsx`/`HeroSection.jsx`/`LandingNav.jsx`/`LandingFooter.jsx` para conectar el CTA de video demo y el nuevo layout del hero, sin romper ningún componente existente de la landing.
- Nuevo hook compartido `frontend/src/hooks/useMediaQuery.js` (`useMediaQuery(query)`) — extraído durante code review al detectar que `TestimonialsSection.jsx` duplicaba línea por línea el `useIsDesktopViewport()` de `Sidebar.jsx` (VISUAL-04), solo con distinto breakpoint. Ambos componentes ahora lo consumen pasando su propia constante de query (`DESKTOP_BREAKPOINT_QUERY`), sin cambio de comportamiento observable.

### 2 bugs encontrados por `qa--tester--connex` y corregidos antes del commit (nunca llegaron a producción)

1. **`TestimonialsSection.jsx` — auto-advance no se reseteaba en interacción manual.** El `setInterval` de `useAutoAdvance` solo dependía de `isPaused`, nunca de la interacción del usuario. Repro de QA: clic en un dot → en menos de 1s (no a los 5s esperados) el carrusel podía saltar de nuevo, revirtiendo la selección — el timer viejo seguía corriendo desde antes del clic. Efecto secundario: un drag sostenido >~1s podía fallar silenciosamente porque `TestimonialTrack` usa `key={activeIndex}`, y si el auto-advance disparaba a mitad del gesto, React desmontaba el `motion.div` que se estaba arrastrando antes de que `onDragEnd` completara. **Fix:** `useAutoAdvance` ahora recibe `activeIndex` como dependencia — cualquier cambio de slide (manual o automático) reinicia la ventana completa de 5s — y se agregó estado `isDragging` (seteado en `onDragStart`/`onDragEnd` del track) que pausa el auto-advance mientras el gesto de drag está en curso, evitando el desmontaje a mitad de arrastre.
2. **`DemoVideoModal.jsx` — `Escape` dejaba de cerrar el modal con foco en el iframe.** El listener de `Escape` está en `window` (`useCloseOnEscape`), pero los eventos de teclado dentro de un iframe cross-origin (youtube.com) no burbujean al documento padre — si el foco entraba al iframe (Tab o click), `Escape` quedaba sin efecto, justo el escenario que el propio spec citaba como razón para agregar el atajo. **Fix:** `tabIndex={-1}` en el `<iframe>` de `DemoVideoIframe` — impide que `Tab` mueva el foco de un usuario de solo-teclado hacia adentro del iframe, manteniéndolo en los controles propios del modal (botón de cierre), donde `Escape` sigue funcionando.

### Hallazgo de code review resuelto en el mismo ciclo (no bloqueante para el sprint, ver arriba)

Duplicación exacta de `useIsDesktopViewport()` entre `Sidebar.jsx` y `TestimonialsSection.jsx` — extracción a `useMediaQuery.js` ya descrita arriba.

### Resultado de tests (verificado en directo)

- `cd frontend && npx vitest run` → **55/55 tests pass, 7/7 archivos**, sin regresión (corrido de forma independiente por `code--reviewer--connex`, `qa--tester--connex` y de nuevo tras aplicar los 2 fixes de QA).
- QA confirmó además: sin regresión visual en Hero, ClientLogosBar, Stats, Features, HowItWorks, Integrations, FAQ y CtaBanner (light/dark, 1440px/375px/320px); `AnnouncementBar` persiste el cierre correctamente en reloads sucesivos; `CaseStudiesSection` no navega con el link deshabilitado ni por click ni por teclado.

### Pendiente de datos reales (no bloqueante, ver `docs/PENDING.md` → "Cambios Temporales")

- `DEMO_VIDEO_URL` en `DemoVideoModal.jsx`: placeholder intencional (`EXAMPLE_VIDEO_ID`), falta la URL real del video demo.
- `TESTIMONIALS` en `TestimonialsSection.jsx` y los datos de `CaseStudiesSection.jsx`: ficticios, reutilizan las empresas placeholder de `ClientLogosBar.jsx` — reemplazar cuando existan clientes/casos reales.
- `RatingBadge`: sigue en placeholder, sin reviews reales todavía.

### Archivos modificados

- `docs/PENDING.md` — VISUAL-06 marcado `✅ COMPLETO`, tabla de "Cambios Temporales" ampliada con los 4 placeholders nuevos.
- `docs/COMPLETED.md` — esta entrada.
- `docs/AGENTS_QUICK_REF.md` — banner de actualización + árbol de estructura de `landing/`.

---

## VISUAL-04 + VISUAL-05 — Dashboard: Transiciones y Micro-interacciones + Loading States Expresivos (Completado 2026-07-08)

**Origen:** `docs/PENDING.md` → "Sprints de Identidad Visual y Experiencia de Usuario", continuación de VISUAL-01/02/03. Ambos sprints se implementaron y commitearon juntos.

**Commit:** `7016def` — "feat: agregar loading states expresivos y transiciones de vista (VISUAL-05 + VISUAL-04)" — 22 archivos, +407/-82.

### VISUAL-05 — Loading States Expresivos

- Nuevo `frontend/src/components/ui/Spinner.jsx` — 3 variants: `dots` (default, 3 círculos indigo-500 con bounce stagger 0.15s vía Framer Motion), `ring` (`stroke-dashoffset` animado, spin continuo), `pulse` (escala 1→1.5→1 con box-shadow expansivo). Props `size` ('sm'|'md'|'lg') y `variant`.
- Nuevos `frontend/src/components/ui/SkeletonRow.jsx` y `SkeletonBlock.jsx` — primitivas reutilizables de skeleton (`animate-pulse`).
- Skeletons aplicados en `Inbox.jsx` (5 filas), `Contacts.jsx` (8 filas), `Analytics.jsx` (4 KPI cards + charts), `Reports.jsx` (barra de actividad).
- Reemplazo de "Cargando..." en texto plano por `<Spinner />` en: `Settings.jsx`, `ui/NotificationsBell.jsx`, `channels/{TelegramPanel,InstagramPanel,WhatsAppPanel}.jsx`, `Campaigns.jsx`, `KnowledgeBase.jsx`, `campaigns/{AntiSpamConfigPanel,OptOutsTable}.jsx`, `PQR.jsx`, `Pipeline.jsx`, `Workflows.jsx`.
- **Corrección de alcance:** el ticket original pedía skeletons en "Dashboard.jsx" y una tabla en "Reports.jsx"; `Dashboard.jsx` resultó ser solo el router de vistas (sin cards/charts propios — los KPIs reales viven en `Analytics.jsx`) y `Reports.jsx` no tiene tabla — los skeletons se aplicaron a los elementos reales que existían en cada archivo.

### VISUAL-04 — Dashboard: Transiciones y Micro-interacciones

- `Dashboard.jsx`: `AnimatePresence mode="wait"` + `motion.div` en el switch de vistas (opacity/y, 200ms, easing `[0.22, 1, 0.36, 1]`), con constantes nombradas para duración/easing/offset.
- **Corrección de alcance respecto al plano original de `docs/PENDING.md`:** el ticket decía "`App.jsx`: envolver la vista actual en `AnimatePresence mode='wait'`" — se verificó que el switch real de `currentView` (inbox/contacts/pipeline/etc.) vive en `Dashboard.jsx` → función `renderView()`, no en `App.jsx` (que solo enruta Landing/Login/AuthenticatedLayout a nivel de React Router). La animación se implementó en `Dashboard.jsx` envolviendo el resultado de `renderView()`.
- `Inbox.jsx`, `Contacts.jsx`, `Pipeline.jsx` (por columna kanban), `Campaigns.jsx`: `useAutoAnimate()` en los contenedores de lista/tabla.
- `Sidebar.jsx`: backdrop móvil con `AnimatePresence` (opacity 0→0.6), drawer con `motion.aside` + spring (reemplaza las clases Tailwind `translate-x`), `whileHover={{ x: 3 }}` en items de nav con spring, más un hook `useIsDesktopViewport()` nuevo para forzar `x: 0` en desktop (evita que el estilo inline de Framer Motion pise `md:translate-x-0`).
- **Hallazgo y fix de code review — doble-opacidad en el backdrop móvil:** la primera versión combinaba la clase `bg-black/60` con `animate={{ opacity: 0.6 }}` de framer-motion; el `opacity` de estilo compone multiplicativamente sobre el canal alfa del color, así que el backdrop renderizaba a 0.6 × 0.6 = **0.36 efectivo** en vez del 0.6 esperado. `code--reviewer--connex` lo detectó, `frontend--dev--connex` lo corrigió quitando el alpha de la clase (`bg-black` sin `/60`, ver `Sidebar.jsx:106` y la constante `SIDEBAR_BACKDROP_OPACITY` en línea 19) dejando que framer-motion controle el 100% de la opacidad final, y `qa--tester--connex` lo verificó antes del PASS.
- `whileTap={{ scale: 0.97 }}` en botones de acción primaria: "Nuevo Contacto" (`Contacts.jsx`), "Nueva campaña" ×2 y envío de campaña por fila (`Campaigns.jsx`), "Nuevo ticket" (`PQR.jsx`). `Pipeline.jsx` deliberadamente sin `whileTap` — no tiene CTA primario equivalente, solo drag&drop nativo.

### Cierre formal de `DEUDA-FRONT-SIDEBAR-01`

El hallazgo de `qa--tester--connex` (línea 50 arriba, "posible regresión JSX en `Sidebar.jsx`, no confirmado") señalaba el mismo archivo que estaba siendo modificado sin commitear como parte de este sprint (mismos comentarios `SIDEBAR_DRAWER_*`/`VISUAL-04` en el diff que QA reportó). Con el commit `7016def` ya realizado, `tech--writer--connex` verificó directamente sobre el archivo commiteado: `grep -n "aside" frontend/src/components/Sidebar.jsx` confirma `<motion.aside` (línea 116) abriendo y `</motion.aside>` (línea 262) cerrando correctamente, sin ningún `</aside>` suelto. `npx vitest run src/components/Sidebar.test.jsx` → **5/5 pass**. El hallazgo queda cerrado como **no reproducido / resuelto en `7016def`**, no como "a confirmar".

### Resultado de tests (verificado en directo por `tech--writer--connex`, 2026-07-08)

- `cd frontend && npx vitest run` → **54/54 tests pass, 7/7 archivos**, sin regresión.
- `npx vitest run src/components/Sidebar.test.jsx` → **5/5 pass**.

### Fuera de alcance de este cierre (no tocado)

- Backend, `frontend/src/components/Login.jsx`, `frontend/src/utils/` — cambios preexistentes sin commitear de otra sesión, deliberadamente excluidos de `7016def`.
- `frontend/src/test/setup.js` — **sí es consecuencia directa de este sprint** (no de otra sesión): `Sidebar.jsx` ahora llama a `window.matchMedia()` dentro de `useIsDesktopViewport()`, y jsdom no lo implementa nativamente, así que cualquier test que monte `Sidebar.jsx` fallaría con `TypeError: window.matchMedia is not a function` sin un stub. El archivo ya contiene el stub necesario (`matches: false` por defecto, viewport móvil en tests) pero queda **sin commitear** — se coordina su commit por separado, no como parte de `7016def`.
- **VISUAL-03** (Animaciones de la Landing): al momento de iniciar esta documentación, sus cambios (`whileInView`, `AnimatePresence` en el acordeón FAQ, animaciones de entrada en el Hero) figuraban sin commitear como trabajo en curso de otra sesión concurrente. Esa sesión terminó de commitear y documentar VISUAL-03 (commit `452a61d`, cierre documentado en `2b2da9f`) mientras este cierre estaba en curso — no requirió acción adicional de esta tarea.

### Archivos modificados

- `docs/PENDING.md` — VISUAL-04 y VISUAL-05 marcados `✅ COMPLETO`, `DEUDA-FRONT-SIDEBAR-01` cerrado, banner de actualización.
- `docs/COMPLETED.md` — esta entrada.
- `docs/AGENTS_QUICK_REF.md` — banner de actualización.

---

## VISUAL-01 + VISUAL-02 + VISUAL-03 — Base de Identidad Visual, Landing Rediseñada y Animaciones (Completado 2026-07-06 a 2026-07-07)

**Origen:** `docs/PENDING.md` → "Sprints de Identidad Visual y Experiencia de Usuario", spec completo en `docs/ux-specs/UX_SPEC_VISUAL_IDENTITY.md` (6 sprints independientes, VISUAL-01 a VISUAL-06). Estos 3 primeros sprints se ejecutaron y verificaron como PRs separados, cada uno sin dependencias bloqueantes del siguiente. Agente: `frontend--dev--connex` + `ux-ui--designer--connex`.

### VISUAL-01 — Base: Logo + Librerías + Tema Claro/Oscuro (Completado 2026-07-06)

**Verificado por el orquestador (no solo reportado por el agente):** `cd frontend && npm test` → **32/32 tests pasando, 5 archivos de test, 0 fallos** (ejecución directa).

**Entregado:**
- Nuevos: `frontend/src/context/ThemeContext.jsx` (`ThemeContext` + `ThemeProvider`, `{ theme, toggleTheme }`, persiste en `localStorage('connex_theme')`; heurística `!!localStorage.getItem('connex_user')` para adivinar dashboard-dark vs landing/login-light cuando no hay preferencia guardada), `frontend/src/hooks/useTheme.js`, `frontend/src/components/ui/ThemeToggle.jsx` (36×36px, iconos `Moon`/`Sun` de lucide-react), `frontend/src/components/ui/ConnexLogo.jsx` (SVG propio, props `variant` 'full'|'symbol'|'favicon', `size`, `animated` con Framer Motion), `frontend/public/favicon.svg`.
- Dependencias nuevas: `framer-motion ^11.18.2`, `@formkit/auto-animate ^0.8.4`, `tailwindcss-animate ^1.0.7`.
- `frontend/tailwind.config.js`: `darkMode: 'class'` + plugin `tailwindcss-animate`.
- Logo `MessageCircle` reemplazado por `<ConnexLogo />` en `Sidebar.jsx`, `Landing.jsx`, `Login.jsx`, `Header.jsx`.
- `Landing.test.jsx` actualizado para envolver el render en `<ThemeProvider>`, sin modificar aserciones.

### VISUAL-02 — Landing Page Rediseño Completo (Completado 2026-07-07)

**Verificado:** `code--reviewer--connex` aprobó (tras un fix quirúrgico de límite de 30 líneas en `LandingNav.jsx`) y `qa--tester--connex` dio PASS explícito en los 7 puntos de su checklist. `npx vitest run` en `frontend/` → **32/32 tests pasando, sin regresión** respecto a la línea base de VISUAL-01 (verificado 4 veces de forma independiente).

**Entregado:**
- 14 archivos nuevos en `frontend/src/components/landing/`: `HeroSection.jsx`, `HeroCopy.jsx`, `HeroCtas.jsx`, `HeroMockup.jsx`, `ChannelPills.jsx`, `ClientLogosBar.jsx` (carrusel CSS puro, 6 empresas placeholder ficticias), `StatsSection.jsx`, `FeaturesSection.jsx`, `HowItWorksSection.jsx`, `IntegrationsSection.jsx` (10 logos `react-icons/si`), `FaqSection.jsx`, `CtaBanner.jsx`, `LandingNav.jsx`, `LandingFooter.jsx`.
- `Landing.jsx` reescrito como orquestador delgado (~15 líneas en su función principal) que compone los 10 subcomponentes en el orden de `docs/ux-specs/UX_SPEC_VISUAL_IDENTITY.md` §4.2.
- **Cambio de diseño de fondo (no cosmético):** la Landing migró de 100% dark-only a **light-mode por defecto** con soporte `dark:` completo vía `ThemeContext` (decisión explícita del spec §0 y §3.2 — 5/5 competidores analizados usan landing en modo claro).
- Sección de Pricing removida de la Landing (ahora solo accesible vía nav/footer → `/precios`).
- No se crearon `TestimonialsSection.jsx` ni `AnnouncementBar.jsx` — alcance deliberado de VISUAL-06.
- CTA del nav sigue diciendo "Iniciar Sesión" (decisión del spec §4.3, no reversión pendiente), mientras Hero/CtaBanner usan "Comenzar gratis →" (spec §4.4/§4.12).

### VISUAL-03 — Animaciones de la Landing (Completado 2026-07-07)

**Verificado:** el orquestador corrió `npx vitest run` en `frontend/` de forma independiente → **54/54 tests pasando, sin regresión**.

**Entregado (11 archivos modificados, cero archivos nuevos):**
- `HeroSection.jsx` — orbes decorativos de fondo (`HeroBackgroundOrbs`).
- `HeroCopy.jsx`, `HeroCtas.jsx`, `ChannelPills.jsx`, `HeroMockup.jsx` — entrada coreografiada con delays escalonados (100-800ms) + `whileHover` con spring en el mockup.
- `StatsSection.jsx`, `FeaturesSection.jsx`, `IntegrationsSection.jsx` — `whileInView` con stagger (150ms/120ms/60ms respectivamente), `viewport={{ once: true, margin: '-50px' }}`.
- `FaqSection.jsx` — acordeón con `AnimatePresence` + `height: 'auto'` nativo.
- `frontend/src/index.css` — keyframes `orbFloat` con `@media (prefers-reduced-motion: reduce)`.
- `frontend/src/test/setup.js` — stub de `IntersectionObserver` (no-op), requerido por `whileInView` en jsdom.
- `ClientLogosBar.jsx` no se tocó — su carrusel ya era CSS puro desde VISUAL-02.

**Resultado de tests (acumulado, verificado en directo):**
- VISUAL-01: `npx vitest run` → 32/32 pass, 5 archivos.
- VISUAL-02: `npx vitest run` → 32/32 pass, sin regresión.
- VISUAL-03: `npx vitest run` → 54/54 pass, sin regresión.

**Archivos modificados:**
- `docs/PENDING.md` — VISUAL-01, VISUAL-02 y VISUAL-03 marcados `✅ COMPLETO` en su momento (contenido consolidado aquí durante la reorganización de `docs/` del 2026-07-09).
- `docs/COMPLETED.md` — esta entrada (agregada 2026-07-09 durante la reorganización de `docs/`; el contenido ya existía de forma resumida en `docs/PENDING.md` desde el cierre original de cada sprint).

---

## Veredicto formal AUDIT-MT-BLOCKER, cierre de SEC-AUDIT-05/AUDIT-SEC-06 y regla omitFields() formalizada (2026-07-08)

**Origen:** mesa de trabajo de 3 agentes coordinados por el orquestador: `seguridad--connex`, `arquitecto--connex` y `tech--writer--connex`. `docs/PENDING.md` → "Plan de Trabajo Segmentado por Agente" tenía 2 ítems activos de `seguridad--connex` y 2 de `arquitecto--connex`; los 4 se cierran en esta tarea.

### SEC-AUDIT-05 — Checklist visual de password desalineado con la política real (cosmético)

- **Problema:** `frontend/src/components/Login.jsx` mostraba un checklist de requisitos de contraseña que decía "mínimo 6 caracteres", mientras la política real aplicada por el backend (`authService.validatePasswordPolicy`) exige 8+ caracteres, 1 mayúscula, 1 dígito y 1 carácter especial. Un usuario podía escribir una contraseña que el frontend marcaba como "válida" y que el backend rechazaba, generando un error tardío e inconsistente.
- **Fix:** nuevo util `frontend/src/utils/passwordPolicy.js` — espejo explícito de la política real del backend, exporta `PASSWORD_MIN_LENGTH` (8), `checkPasswordRequirements(password)`, `PASSWORD_REQUIREMENT_ITEMS` (lista ordenada para cualquier checklist visual) y `getFirstPasswordPolicyError(password)`.
- **UI:** nuevo componente `PasswordRequirements` definido dentro de `frontend/src/components/Login.jsx` (no es un archivo separado), renderizado solo cuando `isSignup === true` (línea ~341) — el checklist no aparece en el flujo de login normal, solo en signup. Consume `checkPasswordRequirements` + `PASSWORD_REQUIREMENT_ITEMS` del util nuevo.
- **`Settings.jsx` deliberadamente NO tocado:** tiene su propia implementación local de `checkPasswordRequirements` (flujo de cambio de contraseña), ya alineada con la política real — es una duplicación de código conocida (no introducida por este fix) y quedó fuera de alcance porque el archivo tiene cambios sin commitear de otro trabajo en curso (Base de Conocimiento Entrenable).

### AUDIT-SEC-06 (nuevo, MEDIO) — `POST /api/auth/register` no validaba la política de contraseña

- **Descubierto durante esta misma tarea**, mientras se verificaba el fix cosmético de arriba: `backend/src/controllers/authController.js` → `register()` nunca invocaba `validatePasswordPolicy()` antes de crear la cuenta (a diferencia de `changePassword()`, que sí la invoca desde antes). Consecuencia: `bcrypt.hash()` acepta cualquier input, así que se podían crear cuentas nuevas con contraseñas de 1 solo carácter, sin ningún error.
- **Fix:** `backend/src/controllers/authController.js:240` — se agregó `const policyCheck = validatePasswordPolicy(password); if (!policyCheck.valid) return sendError(reply, policyCheck.message, 400);` justo después de la validación de `email`/`password` requeridos y antes de tocar DB/memoria (`db.isConfigured` branch), mismo patrón ya usado por `changePassword` (línea 344). `validatePasswordPolicy` ya existía en `backend/src/services/authService.js:376` y ya estaba exportada — no fue necesario crear función nueva.
- **Tests nuevos:** 3 en `backend/test/auth.test.js` (bloque `AUDIT-SEC-06`, líneas ~147-175): rechazo 400 con password de 1 carácter, rechazo 400 con password sin mayúscula/dígito/especial, éxito 201 con password que cumple la política completa (`FuertePass123!`).
- **Contrato del endpoint cambia:** `POST /api/auth/register` ahora puede devolver 400 con los mismos 4 mensajes de error que `changePassword` cuando la contraseña no cumple la política — actualizado en `docs/API_REFERENCE.md` (ver "Archivos modificados" abajo).

### Verificación independiente de `qa--tester--connex` (no solo el autoreporte de `seguridad--connex`)

- `node --test test/auth.test.js` → **20/20 pass**.
- `npm test` backend completo → **606/606 pass, 113 suites**.
- Prueba manual con `app.inject` de Fastify: 400 en caso inválido (confirmado que NO se crea la cuenta) y 201 + login inmediato exitoso en el happy path.
- Fallback en memoria confirmado explícitamente, forzando `db.isConfigured = false`.
- `Login.jsx` sin regresión en el flujo de login normal — la validación de política solo se activa en `isSignup`.
- `Settings.jsx` **no fue tocado** — confirmado que su implementación local de `checkPasswordRequirements` ya está alineada con la política real (ver nota de SEC-AUDIT-05 arriba).
- **Discrepancia de documentación detectada:** `docs/AGENTS_QUICK_REF.md`/`.claude/rules/roadmap-features-connex.instructions.md` mencionan "353/353 tests backend" como línea base histórica de Fases 1-5 (correcto como cifra histórica de esa fase, no se tocó). El conteo REAL actual de `npm test` es **606/606** (crecimiento acumulado de sprints posteriores, sin relación con este fix) — corregido en `docs/AGENTS_QUICK_REF.md` donde se citaba como estado actual.

### Veredicto formal conjunto de AUDIT-MT-BLOCKER — código confirmado listo (activación real sigue bloqueada)

- `seguridad--connex` verificó por sí mismo las 3 dependencias pendientes (MT-01, MT-03 ya resueltos; ADR-013/`assertTenantScope()` ya entregado por `db--admin--connex`) y corrió:
  - `MULTI_TENANT_STRICT=true node --test test/multitenant.test.js` → **19/19 pass** (creció de 16 a 19 por tests de aislamiento KB agregados en otro sprint, `QA-KB-01`).
  - Suite completa en modo estricto → **518 pass / 88 fail**. Causa raíz confirmada: los 88 fallos son el comportamiento fail-fast **intencional** contra el tenant legacy `'default'` — exactamente lo que el criterio G-08 de `docs/MULTITENANT_ACTIVATION_CRITERIA.md` ya anticipa como pendiente de resolver en la migración de datos, **no es una regresión**.
- `arquitecto--connex` emitió el **veredicto formal**: SÍ, el código de `MULTI_TENANT_STRICT=true` está arquitectónicamente listo para producción, con **1 condición no bloqueante recomendada**: agregar `.statusCode = 400` a los 6 throws fail-fast de `MULTI_TENANT_STRICT` (`contactsService.js:170` y equivalentes en `chatService.js`, `knowledgeBaseService.js`, `reportsService.js`, `workflowsService.js`, `tenantMembersService.js`) antes del soak de staging de G-08, para que el error handler no los reenvíe como 500 genérico a `errorTracker`/GlitchTip y contamine la señal de monitoreo durante la ventana de transición.
- **Aclaración obligatoria:** este veredicto conjunto es solo sobre "el código está listo". La **ACTIVACIÓN real** de `MULTI_TENANT_STRICT=true` en cualquier entorno sigue bloqueada, sin cambios, por los criterios G-03 a G-10 de `docs/MULTITENANT_ACTIVATION_CRITERIA.md` (migración de datos del tenant `'default'` a un tenant real, verificación en staging) — responsabilidad de negocio/ops. **Nada se activó en ningún entorno como parte de esta tarea.**

### Regla `omitFields()` formalizada como obligatoria

- `arquitecto--connex` verificó el patrón real ya en uso en los 4 controllers de canal (`whatsappController.js:184`, `telegramController.js:130,181`, `instagramController.js:135`, `facebookController.js:156`) y decidió formalizarlo como regla obligatoria para cualquier controller (de canal o no) que exponga configuración con secretos.
- La regla ya fue editada directamente por `arquitecto--connex` en `.claude/rules/reglas-backend-connex.instructions.md` (párrafo nuevo agregado después de la regla existente sobre credenciales hardcodeadas) — no requirió cambios de código adicionales.

### Hallazgo nuevo, fuera de alcance — posible regresión JSX en `Sidebar.jsx` (no confirmado)

`qa--tester--connex` detectó, de forma incidental durante la verificación de `AUDIT-SEC-06`, que `frontend/src/components/Sidebar.jsx` tenía (según su reporte) `<motion.aside>` (línea ~107) cerrado incorrectamente como `</aside>` en vez de `</motion.aside>` (cerca de la línea 252), lo que rompería la transformación de Vite y haría fallar TODO `Sidebar.test.jsx`. El archivo está modificado sin commitear como parte de otro trabajo en curso, no relacionado con esta tarea. **Verificación de `tech--writer--connex` al momento de documentar (2026-07-08):** el archivo actual tiene `<motion.aside` (línea 107) correctamente cerrado con `</motion.aside>` (línea 253), y `npx vitest run src/components/Sidebar.test.jsx` → 5/5 pass — el bug **no se reproduce** en el estado verificado. Registrado como `DEUDA-FRONT-SIDEBAR-01` en `docs/PENDING.md` para que el orquestador confirme con QA si su hallazgo ya fue superado por otra sesión concurrente, sin asumir en ningún sentido.

### Archivos modificados

- `backend/src/controllers/authController.js` — `register()` invoca `validatePasswordPolicy()` antes de crear la cuenta (línea ~240).
- `backend/test/auth.test.js` — 3 tests nuevos (`AUDIT-SEC-06`).
- `frontend/src/utils/passwordPolicy.js` — **nuevo**, espejo de la política real del backend.
- `frontend/src/components/Login.jsx` — nuevo componente interno `PasswordRequirements`, renderizado solo en `isSignup`.
- `.claude/rules/reglas-backend-connex.instructions.md` — nuevo párrafo formalizando `omitFields()` como regla obligatoria (editado directamente por `arquitecto--connex`).
- `docs/API_REFERENCE.md` — `POST /api/auth/register`: tabla de errores con los 4 mensajes de política de contraseña, ejemplo curl corregido a una contraseña que cumple la política.
- `docs/PENDING.md` — ítems 1-2 de `seguridad--connex` y 1-2 de `arquitecto--connex` cerrados; ítem 3 de `arquitecto--connex` e ítem 1 de `tech--writer--connex` confirmados sin cambios (bloqueados por decisión humana); nuevo hallazgo `DEUDA-FRONT-SIDEBAR-01`.
- `docs/AGENTS_QUICK_REF.md` — banner actualizado, conteo de tests corregido a 606/606 donde se citaba como estado actual.

---

## AUDIT-SEC-02 (nodemailer) y SEC-AUDIT-04 (HSTS) — cerrados 2026-07-07

**Origen:** `docs/PENDING.md` → "Deuda Técnica" (`AUDIT-SEC-02`, ALTO) y "Plan de Trabajo Segmentado por Agente" → `devops--connex` ítems 3 y 4, ambos de la Auditoría Integral 2026-07-03. Verificados en cadena por 3 agentes especializados coordinados por el orquestador: `backend--dev--connex` (upgrade + confirmación de compatibilidad) → `devops--connex` (rollout + HSTS) → `seguridad--connex` (verificación independiente final).

### AUDIT-SEC-02 — nodemailer con CVEs de SSRF/CRLF injection (ALTO)

- **Cambio:** `backend/package.json` — `nodemailer` actualizado de `^6.9.0` (instalado 6.10.1) a `^9.0.3` en la dependencia directa (línea 32) y en `overrides` (línea 48). `npm ls nodemailer` confirma `9.0.3` exacto tanto en la dependencia directa como en la transitiva de `imapflow@1.4.3`.
- **Compatibilidad:** `backend--dev--connex` confirmó **0 breaking changes aplicables a CONNEX** entre 6.x y 9.0.3. Los 3 breaking changes reales del changelog de nodemailer (eliminación del SES SDK, renombrado del código de error `NoAuth`→`ENOAUTH`, validación TLS en fetch remoto de adjuntos/OAuth2/proxy) no aplican porque `emailService.js`/`transactionalEmailService.js` usan SMTP genérico sin SES, sin OAuth2 y sin proxy, y no inspeccionan `err.code` en ninguna parte del código.
- **Sanitización CRLF — ya existía, no fue necesario código nuevo:** el criterio de aceptación original pedía sanear `\r`/`\n` en `to`/`subject`, pero esa defensa ya existía en 2 capas independientes antes de este trabajo:
  - Schema Fastify en `backend/src/routes/emailRoutes.js:36` — constante `NO_CRLF_PATTERN = '^[^\\r\\n]*$'` aplicada a `to` y `subject` en `sendEmailSchema` (líneas 69-70).
  - Defensa explícita en el controller, `backend/src/controllers/emailController.js:14` (`CRLF_CHAR_PATTERN = /[\r\n]/`) y `:23-24` (`containsCrlfInjection`), documentada como última línea de defensa por si el schema se puede bypassear con formas de payload raras.
  - Ambas capas rechazan `\r` o `\n` sueltos, no solo el par CRLF completo.
- **Tests:** 2 tests nuevos en `backend/test/email_channel.test.js` cubren esto explícitamente: `400 si subject contiene solo \n (LF sin CR)` y `400 si to contiene solo \r (CR sin LF)`.
- **Verificación independiente de `seguridad--connex`** (no confió en los reportes de los agentes anteriores): leyó `node_modules/nodemailer/CHANGELOG.md` línea por línea y confirmó que los 4 GHSA citados originalmente en el hallazgo están todos resueltos en 9.0.3:
  - `GHSA-vvjj-xcjg-gr5g` — fijado en 8.0.5
  - Familia `GHSA-268h-hp4c-crq3` — fijada en 8.0.9
  - `GHSA-p6gq-j5cr-w38f` — fijado en 9.0.1
  - `GHSA-c7w3-x93f-qmm8` — fijado en 8.0.4
  - Corrió directamente `node --test test/email_channel.test.js test/security_headers.test.js` → **19/19 pass**.
- **Limitación documentada por `seguridad--connex`:** no pudo ejecutar `npm audit --production` contra el registro real por falta de conectividad en su sandbox (`ENOTFOUND registry.npmjs.org`). Verificó vía el `CHANGELOG.md` embebido en el paquete instalado en su lugar (fuente confiable pero no 100% equivalente). **Recomendación viva (no bloqueante):** correr `npm audit --production` una vez desde un entorno con red (ej. CI) antes del próximo deploy, como confirmación adicional.
- **Reconciliación de ID (hallazgo de documentación descubierto por `seguridad--connex` durante la verificación):** este mismo hallazgo aparecía con 2 IDs distintos en el proyecto — `AUDIT-SEC-02` en `docs/PENDING.md` (3 citas) y `docs/COMPLETED.md` (2 citas), y `SEC-AUDIT-03` en `docs/SECURITY.md` (tabla Security Debt línea 491 + mención en el encabezado del documento). Se decidió por `AUDIT-SEC-02` como ID vigente porque: (1) es el más citado de los dos fuera de `SECURITY.md` (5 citas vs. 2), y (2) `SEC-AUDIT-03` ya estaba en uso real en el código (`backend/src/utils/channelConfigBase.js:243`, `backend/src/services/whatsappService.js:272`, `instagramService.js:273`, `facebookService.js:271`, `backend/src/controllers/whatsappController.js:181`, `backend/test/channels.test.js:695,704,739,767`) para un hallazgo completamente distinto y ya resuelto (omisión de `verifyToken`/`accessToken` en las respuestas de configuración de canal) — reutilizar `SEC-AUDIT-03` para nodemailer habría perpetuado una colisión de IDs real, no solo cosmética. `docs/SECURITY.md` se corrigió para eliminar toda referencia a `SEC-AUDIT-03` como nodemailer; el ID no queda "fantasma abierto" en ningún documento.

### SEC-AUDIT-04 — Falta HSTS explícito en @fastify/helmet (Bajo)

- **Nuevo archivo:** `backend/src/middleware/securityHeaders.js` — extrae el registro de `@fastify/helmet` (antes inline en `index.js`) a un módulo reutilizable. Motivo del refactor: `backend/test/helpers/buildApp.js` no registraba helmet en absoluto, haciendo imposible testear el header antes de este cambio.
- **HSTS agregado:** `hsts: { maxAge: HSTS_MAX_AGE_SECONDS, includeSubDomains: true, preload: false }`, donde `HSTS_MAX_AGE_SECONDS = 60 * 60 * 24 * 365` (1 año). Antes no existía la opción `hsts` en absoluto y se dependía del default implícito de la librería.
- **Sin condicionar a `NODE_ENV`:** se registra siempre (a diferencia de CSP, que sigue gated a `production`) — decisión documentada en el propio código: HSTS es un no-op inocuo sobre HTTP plano en dev, el navegador solo lo honra sobre una conexión que ya cree HTTPS.
- **`preload: false` — decisión deliberada:** el dominio de producción de CONNEX no está decidido aún (Fly.io/Vercel vs VPS sigue bloqueado por decisión humana, ver `docs/PENDING.md` → "Revisión Humana Pendiente") y el preload list de HSTS es casi irreversible una vez enviado (la remoción tarda meses en propagarse a los navegadores).
- **`backend/src/index.js:75-80`** ahora llama a `registerSecurityHeaders(fastify)` en vez del bloque inline anterior — comportamiento observable idéntico salvo el HSTS nuevo.
- **`backend/test/helpers/buildApp.js`** también registra `registerSecurityHeaders(app)`, para que los tests de integración ejerzan los headers reales en vez de asumir que existen.
- **Test nuevo:** `backend/test/security_headers.test.js` (4 tests) — `Permissions-Policy` presente, `Strict-Transport-Security` con `max-age=31536000` + `includeSubDomains`, confirma que NO incluye `preload`, `X-Frame-Options: DENY` intacto.
- **`backend/package.json`:** el test nuevo se agregó al script `"test"`.
- **Verificación independiente de `seguridad--connex`:** leyó el middleware completo, corrió los 4 tests (4/4 pass), y **coincidió explícitamente con la decisión de `preload: false`** dado que el dominio de producción no está fijado. Dejó una recomendación formal para cuándo revisar `preload: true` en el futuro — 3 condiciones simultáneas: (1) dominio de producción fijado y estable (no en evaluación entre proveedores), (2) todo subdominio existente y previsible (`api.`, `app.`, `www.`) sirviendo HTTPS de forma permanente sin plan de downgrade, (3) el header `Strict-Transport-Security` corriendo en producción sin incidentes durante al menos un ciclo completo (recomendado: unas semanas). Esta nota queda ligada a la decisión de hosting en `docs/PENDING.md` → "Revisión Humana Pendiente — Infraestructura de Deploy", no como tarea suelta de seguridad.

### Resultado de tests (verificado 2026-07-07)

- `npm test` backend → **589/589 pass, 106 suites** (subió de 568 por trabajo no relacionado de otro agente en paralelo sobre Knowledge Base — sin conflicto con este cierre).
- `node --test test/email_channel.test.js test/security_headers.test.js` (corrida aislada de `seguridad--connex`) → **19/19 pass**.

### Archivos modificados

- `backend/package.json` — `nodemailer` `^6.9.0` → `^9.0.3` (dependencia directa + `overrides`); nuevo test `security_headers.test.js` agregado al script `"test"`.
- `backend/src/middleware/securityHeaders.js` — **nuevo**, extrae y centraliza el registro de `@fastify/helmet` + HSTS explícito + `Permissions-Policy`.
- `backend/src/index.js` — llama a `registerSecurityHeaders(fastify)` en vez del bloque inline de helmet.
- `backend/test/helpers/buildApp.js` — registra `registerSecurityHeaders(app)` para los tests de integración.
- `backend/test/email_channel.test.js` — 2 tests nuevos (LF sin CR, CR sin LF).
- `backend/test/security_headers.test.js` — **nuevo**, 4 tests.
- `docs/PENDING.md` — `AUDIT-SEC-02` movido a puntero breve; ítems 3 y 4 de `devops--connex` cerrados; ítem 1 de `seguridad--connex` cerrado; nota de las 3 condiciones para `preload: true` agregada a "Revisión Humana Pendiente".
- `docs/SECURITY.md` — fila `SEC-AUDIT-04` y fila de nodemailer (etiquetada `SEC-AUDIT-03`) movidas de la tabla de deuda abierta a "Resueltos"; nueva sección de headers de seguridad documentando `securityHeaders.js`; encabezado del documento actualizado.
- `docs/AGENTS_QUICK_REF.md` — "Última actualización" con el cierre y el conteo de tests 589/589.

---

## Conocimiento Base Entrenable (Fase 6B) — UI de frontend + endurecimiento de control de acceso (Resuelto 2026-07-07)

**Origen:** `docs/PENDING.md` → "Hallazgos BAJO" tenía este ítem marcado `[DIFERIDO]` desde el 2026-07-05 (ver "Conocimiento Base Entrenable — feature huérfana, diferida" más abajo en este mismo archivo, sección superada por este cierre). El backend de `/api/kb/documents` y `/api/kb/agents` existía desde la Fase 6B pero no tenía ningún consumo desde el frontend. Otra sesión de trabajo implementó la UI en paralelo; `product-owner--architect-superior--connex` ratificó el alcance (ver `docs/PENDING.md` → "Plan de Trabajo Segmentado por Agente" → `product-owner--architect-superior--connex` ítem 2) y dejó 3 tareas de verificación pendientes: code review, QA end-to-end y actualización de documentación. Las 3 se completaron en este cierre.

### SEC-KB-01 — Rutas de escritura sin `requireRole` (hallazgo de seguridad resuelto en el mismo cierre)

`backend/src/routes/kbRoutes.js` no tenía ningún control de rol — cualquier miembro autenticado del tenant, incluido `viewer`, podía crear/eliminar documentos KB y crear/editar/eliminar agentes IA. Fix: `requireRole(['owner', 'admin'])` agregado como `preHandler` en las 5 rutas de escritura (`POST/DELETE /documents`, `POST/PUT/DELETE /agents`); los 2 `GET` quedan abiertos a cualquier rol del tenant, mismo patrón que `/api/knowledge-base` y `/api/workflows` (ver `docs/ROLES_AND_PERMISSIONS.md` §3.8). 17 tests nuevos en `backend/test/kbRoutes.test.js` cubren los 4 roles × las rutas relevantes.

### Bug de seguridad multi-tenant encontrado y corregido durante QA

`backend/src/services/knowledgeBaseDocumentService.js` → `deleteDocument`: el fallback en memoria borraba por `documentId` sin verificar `tenantId`, permitiendo que un tenant borrara un documento KB de otro tenant cuando SQL Server no está disponible. Fix aplicado (línea 253): `if (!existing || existing.tenantId !== tenantId) return false;` antes de borrar — mismo patrón defensivo que `aiAgentService.deleteAgent`. Test de regresión agregado en `backend/test/knowledgeBaseDocumentService.test.js`.

### Gap de infraestructura de test encontrado y corregido

`backend/test/helpers/buildApp.js` no registraba `kbRoutes` en su `registerRoutes()`, aunque `backend/src/index.js` sí lo hace en producción (`fastify.register(kbRoutes, { prefix: '/api/kb' })`) — esto causaba ~20 fallas de test (404 en vez de 200/403 esperado). Fix: `app.register(kbRoutes, { prefix: '/api/kb' })` agregado al test app builder, con el `require` correspondiente.

### 3 tests nuevos de aislamiento multi-tenant end-to-end

Bloque `QA-KB-01` en `backend/test/multitenant.test.js`: documento y agente creados por el tenant A no son visibles para el tenant B (`GET` no los lista), y un intento del tenant B de modificar/eliminar por id un recurso del tenant A devuelve 404 (no hay leak de existencia cross-tenant).

### Frontend nuevo completo

- `frontend/src/components/settings/KnowledgeBaseTraining.jsx` — orquestador de la pestaña, con banner de vista previa obligatorio y no cerrable para "Agentes IA" (ver regla de negocio abajo)
- `frontend/src/components/settings/KbDocumentsTab.jsx` + `KbAgentsTab.jsx` — listas y acciones por tab
- `frontend/src/components/settings/AddDocumentModal.jsx` + `AgentFormModal.jsx` — modales de alta/edición
- `frontend/src/components/settings/kbTrainingHelpers.jsx` — helpers compartidos (formato, validación)
- `frontend/src/hooks/useKbDocuments.js` + `useKbAgents.js` — CRUD contra `/api/kb/documents` y `/api/kb/agents`
- `frontend/src/services/knowledgeBaseTrainingService.js` — capa de llamadas HTTP
- Ítem nuevo `{ id: 'kb-training', icon: Library, label: 'Base de Conocimiento IA', adminOnly: true }` en `NAV_GROUPS` de `Settings.jsx` (grupo Automatización, junto a "Asistente IA"), oculto en runtime para roles `agent`/`viewer`

### Regla de negocio clave — no confundir "Agentes IA" con ejecución real

Los "Agentes IA" (`ai_agents` / `aiAgentService.js`) **no están conectados a ningún motor de ejecución de IA real** — ni `aiService.js` ni `aiPipeline.js` los consultan todavía. La UI muestra un banner de vista previa obligatorio y no cerrable explicando esto, para que nadie asuma que "Agentes IA" ya funciona en producción. En cambio, los documentos KB (`kb_documents` / `document_chunks`) **sí tienen efecto inmediato real**: se inyectan en el prompt de IA vía `appendDocumentChunkContext` en `aiService.js`. No confundir esta feature con `knowledge_base` (Fase 3, artículos manuales, UI en `KnowledgeBase.jsx`) — son features distintas y complementarias que se inyectan en el mismo prompt de IA pero no compiten entre sí.

### Resultado de tests (verificado en directo 2026-07-07, no de segunda mano)

- `cd backend && npm test` → **593/593 pass, 107 suites**.
- `cd frontend && npm test` → **54/54 pass, 7 archivos de test** (antes 32 — 21 tests nuevos en `KnowledgeBaseTraining.test.jsx` + 3 en `Settings.test.jsx` para el ocultamiento de nav por rol).
- `cd backend && npm audit --production` → **0 vulnerabilidades**.
- `npm ls nodemailer` → una sola versión `9.0.3` resuelta en todo el árbol (confirma de paso que el cierre de `AUDIT-SEC-02` de este mismo día sigue vigente).

### Deuda técnica menor detectada (no bloqueante, documentada en `docs/PENDING.md`)

`useKbDocuments.js`/`useKbAgents.js` replican el mismo patrón de cleanup de `useEffect` que ya existía roto en 7 sitios preexistentes de `Settings.jsx` — el flag `cancelled` se setea en el cleanup, pero como las funciones son `async` el `setState` ya se ejecutó antes de que el cleanup pueda prevenir nada. No es una regresión (el patrón ya era así), no bloquea este cierre. Ver `docs/PENDING.md` → `DEUDA-CLEANUP-01` para el ítem de refactor futuro (9 sitios en total).

### Archivos modificados

- `backend/src/routes/kbRoutes.js` — `requireRole(['owner','admin'])` en las 5 rutas de escritura
- `backend/src/services/knowledgeBaseDocumentService.js` — `deleteDocument` verifica `tenantId` antes de borrar en memoria
- `backend/test/helpers/buildApp.js` — registra `kbRoutes`
- `backend/test/kbRoutes.test.js` — nuevo, 17 tests
- `backend/test/knowledgeBaseDocumentService.test.js` — test de regresión cross-tenant
- `backend/test/multitenant.test.js` — bloque `QA-KB-01`, 3 tests
- `frontend/src/components/Settings.jsx` — nuevo ítem de nav `kb-training`
- `frontend/src/components/Settings.test.jsx` — 3 tests de ocultamiento por rol
- `frontend/src/components/settings/{KnowledgeBaseTraining,KbDocumentsTab,KbAgentsTab,AddDocumentModal,AgentFormModal,kbTrainingHelpers}.jsx` — nuevos
- `frontend/src/components/settings/KnowledgeBaseTraining.test.jsx` — nuevo, 21 tests
- `frontend/src/hooks/{useKbDocuments,useKbAgents}.js` — nuevos
- `frontend/src/services/knowledgeBaseTrainingService.js` — nuevo
- `docs/PENDING.md` — ítem `[DIFERIDO]` cerrado, checklist de verificación (code review/QA/docs) marcado completo, nuevo ítem `DEUDA-CLEANUP-01`
- `docs/AGENTS_QUICK_REF.md` — salvedad de "feature huérfana" removida, auth de `/api/kb/*` actualizada, conteo de tests
- `docs/API_REFERENCE.md` — auth de las rutas de escritura de `/api/kb/*` actualizada a `requireRole(['owner','admin'])`, respuesta 403 documentada
- `docs/ROLES_AND_PERMISSIONS.md` — nueva subsección 3.8 con filas de `/api/kb/documents` y `/api/kb/agents`
- `docs/SECURITY.md` — nueva fila `SEC-KB-01` en Security Debt → Resueltos

---

## AUDIT-DEAD-01 — Revisión caso por caso de código muerto restante (Resuelto 2026-07-06)

**Origen:** `docs/PENDING.md` → "Plan de Trabajo Segmentado por Agente" → `code--reviewer--connex` → tarea 1, última tarea activa asignada a ese agente en la mesa de trabajo del 2026-07-03. De las 12 funciones candidatas originales ya se habían descartado `softDeleteContact`/`addRecipients` (features incompletas) y eliminado `getActiveAgent` (2026-07-05). Quedaban 8 candidatas por revisar individualmente con grep dirigido de callers reales (controllers, rutas, jobs, tests) antes de decidir.

**Metodología:** para cada función se buscó con grep en todo `backend/src` y `backend/test` (y `frontend/src` cuando aplicaba) cualquier caller real. Ante cualquier función relacionada con lógica de negocio activa o incompleta (asignación automática, trial/billing, polling IMAP, búsqueda), se consultó a `product-owner--architect-superior--connex` antes de decidir, siguiendo el mismo criterio usado con `softDeleteContact`/`addRecipients`.

### Cruft confirmado y eliminado

- **`apiTokensService.js:181 findCandidateTokens`** — sin ningún caller (grep en `backend/src` y `backend/test`); `findAllActiveCandidates` (misma responsabilidad, sin scope por tenant) es la función que sí tiene el caller real (`backend/src/middleware/authApiToken.js:88`). Ya estaba eliminada como cambio sin commitear al momento de esta revisión (parte de trabajo previo de la sesión) — se verificó que la eliminación es correcta y no rompe nada.
- **`wompiService.js:246 getTransactionStatus`** — sin ningún caller en todo el repositorio (controllers, rutas, jobs, tests, docs). Ya estaba eliminada como cambio sin commitear al momento de esta revisión — se verificó que la eliminación es correcta.
- **`trialService.js:89 isTrialActive` y `:97 getTrialDaysRemaining`** — eliminadas en este cierre. Ambas eran wrappers delgados sobre `getTrialStatus(tenantId)` (`return (await getTrialStatus(tenantId)).active` / `.daysRemaining`), que ya devuelve ambos campos en un solo round-trip DB/memoria y que ya tiene el caller real (`billingController.getTrialStatus`). `product-owner--architect-superior--connex` confirmó: *"La lógica de negocio (estado de trial) ya está completamente implementada y consumida vía `getTrialStatus`; estos wrappers no representan una feature a medio construir, solo indirección redundante sin valor."* Se actualizó el comentario TODO de `trialService.js:81` (job futuro de expiración de trial) para que use `getTrialStatus(tenantId).daysRemaining` directamente en vez de los wrappers eliminados, y se corrigió la mención obsoleta de `isTrialActive` en `docs/BACKEND_GUIDE.md:130`.

### Falsos positivos / no eran cruft — NO se tocó código

- **`assignmentService.js:469 onConversationResolved` y `:535 recalculateAgentLoad`** — sin caller real hoy, pero `product-owner--architect-superior--connex` confirmó que es un **bug de negocio latente, no cruft**: `autoAssignConversation` incrementa `agent_capacity.activeConversations` al asignar, pero nada lo decrementa cuando una conversación pasa a `status='resolved'` — un agente que cierra conversaciones queda "lleno" indefinidamente y la cola `waiting` nunca se drena automáticamente. Falta cablear la llamada a `onConversationResolved(conversationId, tenantId, server)` desde el punto donde se persiste `status='resolved'`. Promovido a nueva deuda técnica activa en `docs/PENDING.md` (ver sección "Deuda Técnica").
- **`emailService.js:227 pollInbox`** — sin scheduler en producción, pero tiene test dedicado (`backend/test/emailConfigEncryption.test.js`) que ejercita el descifrado real de `imapPass`. `product-owner--architect-superior--connex` confirmó: *"El cifrado de `imapPass` y el test dedicado indican que el canal de email se diseñó con soporte IMAP entrante, no solo saliente/webhook. Sin scheduler, el canal de email queda con capacidad de recepción muerta."* Falta un job en `backend/src/jobs/` (mismo patrón que `slaBreachChecker.js`/`campaignBlockRateChecker.js`) que itere tenants con IMAP configurado y llame `pollInbox(tenantId)` periódicamente. Promovido a nueva deuda técnica activa.
- **`searchService.js:96 indexDocument`** — sin ningún caller; el lado de lectura (`search()`, vía `searchController.js`) y el bootstrap de índices (`initSearchIndexes()`, vía `initDb.js`) sí tienen callers reales, pero nada escribe documentos en el índice. `product-owner--architect-superior--connex` confirmó: *"el endpoint de búsqueda existe y responde 200, pero siempre vacío... falta llamar `indexDocument` desde el write-path de cada entidad buscable — alta en `crmContactsService`, `chatService` y `knowledgeBaseDocumentService`."* Promovido a nueva deuda técnica activa.

### Resultado de tests (verificado 2026-07-06)

- Backend `npm test` → **568 pass / 0 fail**, antes y después de eliminar `isTrialActive`/`getTrialDaysRemaining` (sin regresión; ningún test referenciaba esos 2 wrappers directamente, solo `getTrialStatus`).

### Archivos modificados

- `backend/src/services/trialService.js` — eliminadas `isTrialActive`/`getTrialDaysRemaining` (implementación + `module.exports`), TODO de `trialService.js:81` actualizado para referenciar `getTrialStatus(tenantId).daysRemaining` directamente.
- `docs/BACKEND_GUIDE.md` — línea 130 corregida (ya no menciona `isTrialActive`).
- `docs/PENDING.md` — tarea 1 de `code--reviewer--connex` marcada como ✅ resuelta; sección `AUDIT-DEAD-01` reemplazada por puntero breve; 3 nuevos hallazgos de deuda técnica agregados (asignación automática sin decremento, IMAP polling sin scheduler, búsqueda sin write-path).

---

## AUDIT-MT-02 — ADR-013: recomendación de endurecimiento de `assertTenantScope()` (Resuelto 2026-07-06)

**Origen:** `docs/PENDING.md` → "Plan de Trabajo Segmentado por Agente" → `db--admin--connex` → tarea 1 ("ADR de `AUDIT-MT-02`"), asignada tras el cierre de `DOC-04` (ADR-012 documentó el comportamiento de `tenantUtils.js` pero remitió explícitamente esta decisión a una tarea separada). Es insumo bloqueante para `arquitecto--connex` (tarea "Veredicto AUDIT-MT-BLOCKER") y `seguridad--connex` (tarea 3, firma conjunta del veredicto de activación de `MULTI_TENANT_STRICT=true`).

**Trabajo realizado:** lectura directa de `backend/src/utils/tenantUtils.js` completo (34 líneas) y `grep` dirigido de `assertTenantScope`/`tenantUtils` en todo `backend/src/` y `backend/test/` para confirmar callers reales antes de redactar cualquier recomendación.

**Evidencia de código confirmada:**
- `backend/src/utils/tenantUtils.js:11-23` — `assertTenantScope(tenantId, resourceTenantId)`: en modo no-strict (líneas 12-16, cuando `MULTI_TENANT_STRICT !== 'true'`) solo ejecuta `console.warn('[RLS] Cross-tenant access attempt: ...')` (línea 14) y hace `return` sin lanzar error (línea 16) — la request continúa. En modo strict (líneas 18-22) lanza `Error` con `statusCode = 403` (líneas 19-21), bloqueando el flujo.
- **Hallazgo adicional no anticipado en la tarea original:** `assertTenantScope()` no tiene **ningún caller en código de producción**. `grep -r "assertTenantScope" backend/src/` solo devuelve la definición (`tenantUtils.js:11`) y el comentario JSDoc (`tenantUtils.js:3`). El único lugar que la invoca es su propio test unitario, `backend/test/tenantUtils.test.js:28` (`const { assertTenantScope, validateTenantId } = require('../src/utils/tenantUtils')`), que fuerza `MULTI_TENANT_STRICT='true'` en un `before()` (línea 18) para probar la rama 403 de forma aislada — nunca se ejercita en una request HTTP real.
- Patrón distinto y ya existente en producción (confirmado por grep de `MULTI_TENANT_STRICT` en `backend/src/`): guards ad-hoc que solo verifican `tenantId` ausente bajo modo strict — `chatController.js:21`, `commentsController.js:15`, `pipelineController.js:14`, `quickRepliesController.js:11`, `conversationStatusesController.js:11`, `contactsService.js:15` y `:169`, `knowledgeBaseService.js:35`, `reportsService.js:105`, `workflowsService.js:27`, `tenantMembersService.js:112`, `aiPipeline.js:37`, `chatService.js:20`. Ninguno reemplaza el propósito específico de `assertTenantScope()` (verificar que un recurso ya cargado por ID pertenece al tenant del request).

**ADR agregado:** ADR-013 en `docs/ARCHITECTURE.md` → sección 12 "Architecture Decision Records", inmediatamente después de ADR-012 (mismo formato Contexto/Opciones/Decisión/Razones/Consecuencias que ADR-009 a ADR-012).

**Recomendación central del ADR-013:**
1. El modo no-strict (solo `warning`) **no es aceptable como diseño permanente** una vez existan tenants reales distintos en producción — es razonable hoy solo porque el único tenant activo es `'default'` (sin tráfico cross-tenant real que proteger), pero deja de serlo cuando se complete la migración de los criterios G-03 a G-10 de `docs/MULTITENANT_ACTIVATION_CRITERIA.md`.
2. **Prerrequisito más urgente, independiente de cualquier flag:** `assertTenantScope()` debe cablearse en los controllers/services que cargan un recurso por ID desde una fuente no confiable (parámetro de URL) — hoy nadie la invoca, así que activar `MULTI_TENANT_STRICT=true` en producción no aportaría ninguna protección adicional vía esta función específica. Esta tarea de cableado corresponde a `backend--dev--connex` (nueva tarea de seguimiento, no creada en `docs/PENDING.md` como parte de este cierre por estar fuera del alcance asignado a `db--admin--connex`).
3. La activación de `MULTI_TENANT_STRICT=true` en sí sigue correctamente gobernada por `MULTITENANT_ACTIVATION_CRITERIA.md` — este ADR no la adelanta ni la reemplaza.

**Archivos modificados:**
- `docs/ARCHITECTURE.md` — ADR-013 agregado en sección 12 (después de ADR-012, antes de sección 13 "Technical Debt Register"); línea de "Last updated" actualizada.
- `docs/PENDING.md` — tarea 1 de `db--admin--connex` marcada como ✅ resuelta con puntero breve; nota `DOC-04` (línea ~105) actualizada para reflejar el cierre de esta tarea derivada.

**Sin cambios de código:** esta tarea es exclusivamente de documentación (ADR). No se modificó `backend/src/utils/tenantUtils.js` ni ningún controller/service — el cableado de `assertTenantScope()` recomendado en el punto 2 queda como tarea de seguimiento para `backend--dev--connex`, no ejecutada aquí. No se corrió ninguna suite de tests porque no hay código tocado; el comportamiento de `backend/test/tenantUtils.test.js` (2 describe blocks, 3 tests) no cambió.

**No autoridad de decisión final:** este cierre entrega la recomendación técnica solicitada — la decisión de negocio de activar `MULTI_TENANT_STRICT=true` en producción sigue perteneciendo a `arquitecto--connex` con firma de `seguridad--connex`, no a `db--admin--connex`.

---

## FE-02 — `SettingsMobileNav` con `<select>` nativo (Resuelto 2026-07-06)

**Nota de precisión histórica:** el ítem original en `docs/PENDING.md` describía la navegación móvil de Settings como "componentes personalizados en lugar de un `<select>` nativo". Al leer el código real de `frontend/src/components/Settings.jsx`, el `<select>` nativo ya existía (de un commit previo no reflejado en la descripción de la deuda técnica). El gap real era de accesibilidad: el `<select>` tenía `aria-label="Sección de configuración"` suelto en vez de un `<label>` asociado formalmente por `id`/`htmlFor`, lo cual es menos robusto para lectores de pantalla que un `<label>` real.

**Cambio aplicado:** en `SettingsMobileNav` (dentro de `Settings.jsx`) se agregó `<label htmlFor="settings-mobile-nav-select" className="sr-only">Sección de configuración</label>` y se añadió `id="settings-mobile-nav-select"` al `<select>`, removiendo el `aria-label` redundante. No se modificó la lógica de navegación (`onChange` → `onNavigate`), ni los grupos visibles (`visibleGroups`), ni el layout de navegación de escritorio (`SettingsNav`).

**Verificación:** `npx vitest run` en `frontend/` — 32/32 pass, sin regresiones.

---

## DOC-04 — 4 decisiones arquitectónicas sin ADR formal (Resuelto 2026-07-06)

Deuda técnica de documentación: `cacheManager.js`, `jobQueue.js`, `cryptoUtils.js` y `tenantUtils.js` ya estaban implementados en código pero sin un Architecture Decision Record formal en `docs/ARCHITECTURE.md`. Se leyó cada archivo completo antes de redactar para verificar el comportamiento real (TTLs, algoritmo de cifrado, formato de IV, modo strict/no-strict) contra lo documentado en `docs/AGENTS_QUICK_REF.md`.

| ADR | Archivo | Decisión documentada |
|-----|---------|----------------------|
| ADR-009 | `backend/src/utils/cacheManager.js` | Cache de dos capas: LRU in-process (siempre activo, `lru-cache@10`, max 500 entradas) + Redis opcional si `REDIS_URL` está definida. TTLs por dominio: `TTL_CHANNELS`(300s), `TTL_QUICK_REPLIES`(600s), `TTL_KNOWLEDGE_BASE`(900s), `TTL_METRICS`(120s), `TTL_USER_PROFILE`(60s) |
| ADR-010 | `backend/src/queues/jobQueue.js` | Cola in-process (`Map` + `setImmediate`) por defecto + BullMQ opcional (cola `general-jobs`) si `REDIS_URL` está definida — mismo patrón que las colas hermanas `messageQueue.js` (`incoming-messages`) y `aiPipelineQueue.js` (`ai-pipeline`) |
| ADR-011 | `backend/src/utils/cryptoUtils.js` | `crypto` nativo de Node.js con AES-256-CBC e IV aleatorio de 16 bytes por cifrado, en vez de librería externa o KMS externo — usado para BYOK (`BILLING-IA-08`) |
| ADR-012 | `backend/src/utils/tenantUtils.js` | Helpers de aplicación (`assertTenantScope()`, `validateTenantId()`) como Row-Level Security a nivel de aplicación, en vez de RLS nativo de SQL Server (incompatible con el pool compartido y con el fallback in-memory). Documenta el comportamiento actual strict vs no-strict de `assertTenantScope()`, sin resolver la decisión pendiente de si endurecer el modo no-strict — esa decisión queda remitida a la tarea "ADR de `AUDIT-MT-02`" de `db--admin--connex` en `docs/PENDING.md` |

**Archivo modificado:** `docs/ARCHITECTURE.md` → sección 12 "Architecture Decision Records" (ADR-009 a ADR-012 agregados después de ADR-008, mismo formato Contexto/Opciones/Decisión/Razones/Consecuencias).

---

## Migración `subscriptionPlan→plan` + activación del primer tenant real + 3 bugs de schema descubiertos (2026-07-05)

Trabajo de arquitectura pendiente de aprobación humana (ver `docs/PENDING.md` → decisiones cerradas): migración de datos `subscriptionPlan`→`plan` y creación del primer tenant real, ambos ejecutados y verificados contra el entorno de desarrollo (`connex_dev`, SQL Server 2022 Express).

### Bugs reales descubiertos y corregidos en `backend/src/db/initDb.js`

Al ejecutar `npm run db:init` se descubrió que **nunca había completado exitosamente en este entorno** — 3 bugs de schema que afectarían a cualquier instalación real de CONNEX contra SQL Server, no solo a este entorno de desarrollo:

1. **`dbo.conversations` sin columna `status`:** existía en el `CREATE TABLE` para instalaciones nuevas pero sin `ALTER TABLE ADD` de respaldo para tablas creadas antes de que `status` se agregara al schema base — rompía `IX_Conversations_Tenant` con "Column name 'status' does not exist". Fix: `ALTER TABLE dbo.conversations ADD status NVARCHAR(20) NOT NULL DEFAULT 'open'` agregado a `migrateConversationsAudit()`.
2. **`PLAN` es palabra reservada en SQL Server 2022** (confirmado con `CREATE TABLE` aislado sin relación al proyecto). Toda referencia a la columna `plan` sin corchetes fallaba con "Incorrect syntax near the keyword 'plan'". Corregido con `[plan]` en `initDb.js`, `stripeService.js`, `wompiService.js`, `trialService.js`, `plansService.js`, `authApiToken.js`, `tenantMembersController.js`, y en las migraciones `006_backfill_tenants_plan.sql` / `manual/migrate_default_tenant.sql`.
3. **10 tablas con `tenantId NVARCHAR(36)`** en vez de `NVARCHAR(50)` (el tipo real de `tenants.id`): `ai_agents`, `kb_documents`, `document_chunks`, `quick_replies`, `conversation_statuses`, `pipeline_stages`, `contact_pipeline` (también `contactId`), `email_configs`, `conversation_comments`, `push_subscriptions`, `campaigns` — rompía los FK con "Could not create constraint or index" en las tablas que sí declaraban `FOREIGN KEY ... REFERENCES dbo.tenants(id)`.

**Por qué nunca se detectó:** ningún entorno había llegado a ejecutar `db:init` completo contra una base de datos real y funcional — los tests pasaban igual porque el fallback en memoria absorbía silenciosamente cualquier fallo de conexión/query.

### Migración 006 — backfill `subscriptionPlan→plan`

`backend/src/db/migrations/006_backfill_tenants_plan.sql`: `UPDATE dbo.tenants SET [plan] = COALESCE(subscriptionPlan, 'free') WHERE [plan] IS NULL`. Aplicada vía `migrationRunner.js` como parte de `db:init`. ADR (mantener ambas columnas por ahora, no eliminar `subscriptionPlan` todavía) en `docs/ARCHITECTURE.md` sección 12, ADR-008.

### Primer tenant real: CONNEX

`backend/src/db/migrations/manual/migrate_default_tenant.sql` ejecutado con `@nuevoTenantId='ecb1ce3e-0715-41c0-837a-1fdf8d3ade56'`, `@empresaNombre='CONNEX'`, `@empresaSlug='connex'`, `@planInicial='professional'`. Decisión de negocio: CONNEX operará como plataforma multi-cliente real (Opción B de la sección 3.5 de `docs/MULTITENANT_ACTIVATION_CRITERIA.md`) — `DEFAULT_TENANT_ID` permanece `'default'` como fallback de webhooks. 9 usuarios migrados como miembros del tenant real (2 owners, 7 agents), 0 huérfanos sin membresía activa. El entorno de desarrollo no tenía datos de negocio (conversations/contacts vacías) — el mismo script debe re-ejecutarse en producción cuando haya datos reales que migrar.

**Verificado:** `npm test` → 564/564 pass. `MULTI_TENANT_STRICT=true node --test test/multitenant.test.js` → 16/16 pass. Ambos corriendo contra la BD real ya inicializada correctamente (primera vez que estos tests se ejecutan contra SQL Server real y no solo contra el fallback en memoria).

---

## Auditoría Integral CONNEX — Cierre de CRÍTICO `AUDIT-SEC-01` y 14 hallazgos MEDIO (2026-07-05)

Cierre del resto del trabajo abierto en la Auditoría Integral 2026-07-03 (tras el cierre del bloqueador Multi-Tenant y los 5 CRÍTICOS de producto/datos el 2026-07-04, ver sección siguiente). Detalle original de severidad/agente/archivo:línea en el histórico de `docs/PENDING.md` (sección "Deuda Técnica", ahora marcado ✅ RESUELTO).

### Seguridad — credenciales de canal

- **`AUDIT-SEC-01` (CRÍTICO):** `telegramController.js` `saveConfig` filtraba `secretToken` completo en `PUT /api/telegram/config` (solo omitía `botToken`). Corregido usando `omitFields(saved, telegramService.SENSITIVE_FIELDS)`.
- **`AUDIT-SEC-03` (MEDIO):** mismo problema en WhatsApp (`verifyToken` no omitido). Corregido con el mismo patrón.
- **Causa raíz:** `omitFields()` de `channelConfigBase.js` existía pero no estaba exportada, y ningún controller de canal la usaba (cada uno reimplementaba destructuring manual). Se exportó `omitFields` y `SENSITIVE_FIELDS` de los 4 services de canal (whatsapp/telegram/facebook/instagram) y se migraron los 4 controllers a la utilidad compartida, cerrando la causa raíz para que este tipo de fuga no se repita.
- **Enum de rol:** `tenantMembersRoutes.js` (`PATCH /:tenantId/members/:membId/role`) ahora valida `enum: VALID_ROLES` + `additionalProperties: false` — cierra el riesgo de escalación de privilegios por falta de whitelist.
- **Tests:** `backend/test/channels.test.js` (describe `PUT config — SEC-AUDIT-01/03`), `backend/test/tenantMembers.test.js`.

### Seguridad — cifrado de credenciales de email

`email_configs.smtpPass`/`imapPass` se guardaban en texto plano. `backend/src/services/emailService.js` ahora cifra ambos campos con AES-256-CBC (`cryptoUtils.js`, misma `ENCRYPTION_KEY`) antes de escribir (SQL y fallback en memoria), y los descifra justo antes de abrir la conexión real (nodemailer/imapflow). Se agregó `backend/src/scripts/backfillEmailConfigEncryption.js` para las filas existentes — **escrito y testeado, no ejecutado contra ninguna base de datos real**, requiere aprobación humana antes del deploy (ver `docs/PENDING.md` → "Decisiones Pendientes de Aprobación Humana"). Tests: `backend/test/emailConfigEncryption.test.js`, `backend/test/backfillEmailConfigEncryption.test.js`.

### Integridad de datos — transacciones faltantes

- `pipelineService.js` (`deleteStage`) no validaba `contact_pipeline` antes del DELETE — ahora retorna `HAS_CONTACTS` (mapeado a 409 en `pipelineController.js`) tanto en SQL como en memoria.
- `tagsService.js` (`deleteTag`) sin transacción entre sus 2 DELETE — envuelto en `pool.transaction()`.
- `knowledgeBaseDocumentService.js` (`addDocument`) sin transacción entre documento y chunks — envuelto en `pool.transaction()`, rollback verificado con mock de fallo a mitad de inserción.
- **Test:** `backend/test/audit_medio_integrity.test.js` (7 tests: happy path + rollback + 409 vía HTTP real por cada uno de los 3 casos).

### Endurecimiento de API

- ~20 rutas con schema Fastify vacío (`assignmentRoutes`, `conversationStatusesRoutes`, `conversationTagsRoutes`, `crmContactsRoutes`, `tagsRoutes`, `pipelineRoutes`, `pqrRoutes`, `notificationsRoutes`) ahora con `additionalProperties: false` y `maxLength`/`enum` donde aplica.
- Rate limit propio en las 4 rutas costosas: `POST /api/reports/generate` (10/min), `POST /api/campaigns/:id/send` (10/min), `POST /api/ai/suggest-reply` (20/min), `GET /api/search` (60/min). Test: `backend/test/rate_limit_endpoints.test.js`.
- `campaignService.assertMessageWithinWhatsAppLimit()` valida el límite de 1024 caracteres de WhatsApp antes de crear destinatarios (400 en vez de fallar después en el envío). Test: `backend/test/campaign_message_length.test.js`.

### Confiabilidad — dead-letter para `jobQueue.js`

Tabla `dbo.job_dead_letters` (migración `007_job_dead_letters.sql`, **no ejecutada contra datos reales**) + `backend/src/queues/jobDeadLetterStore.js` con fallback en memoria: cada job escribe una fila `running` antes de ejecutarse, se borra al terminar bien, y se marca `failed` si falla permanentemente o queda huérfana tras un reinicio del proceso (`recoverOrphanedJobs()` al arrancar). Ver detalle de columnas en `docs/DATABASE.md` → `job_dead_letters`. Test: `backend/test/jobDeadLetterStore.test.js`.

### Calidad — DRY del wrapper HTTP de canales

Wrapper `https.request` duplicado 4 veces entre servicios de canal extraído a `postJsonOverHttps()` en `backend/src/utils/channelBase.js`, usado por `whatsappService.js`, `telegramService.js`, `facebookService.js` e `instagramService.js`. Las diferencias reales de comportamiento entre canales (validación por `statusCode` vs `parsed.ok` de Telegram, timeout solo en Telegram, distinta ubicación de credenciales) se preservaron intencionalmente, no se unificaron.

### Frontend

- `Campaigns.jsx`: el borrado de campañas ahora pasa por `ConfirmModal` (mismo patrón que `Workflows.jsx`) en vez de eliminar directo.
- `Inbox.jsx`: nuevo banner `ConversationsLoadErrorBanner` con botón "Reintentar" cuando falla la carga de conversaciones.
- `Landing.jsx`: botón "Ver Demo" hace scroll a `#features`; links sociales sin destino real quedan deshabilitados de forma accesible (`aria-disabled`, sin `TODO` visible); copyright usa `new Date().getFullYear()`.
- **Tests:** `frontend/src/components/Campaigns.test.jsx` (nuevo), `frontend/src/components/Landing.test.jsx` (nuevo), `frontend/src/components/Inbox.test.jsx` (extendido).

### Resultado de tests (verificado directamente 2026-07-05)

- Backend `npm test` → **563 pass / 0 fail** (línea base antes de empezar: 517).
- Frontend `npx vitest run` → **32 pass / 0 fail** (línea base antes de empezar: 24).

### Pendiente de decisión humana (no ejecutado en este cierre)

- **Ejecutar `backend/src/scripts/backfillEmailConfigEncryption.js`** contra datos reales — ver `docs/PENDING.md` → "Decisiones Pendientes de Aprobación Humana".
- **`AUDIT-SEC-02`/nodemailer (ALTO)** — upgrade de versión con CVEs de SSRF/CRLF, sigue abierto, asignado a `devops--connex` para hacerlo en staging.

---

## Auditoría Integral CONNEX — Cierre de bloqueador Multi-Tenant y 5 hallazgos CRÍTICOS (2026-07-04)

Cierre del trabajo abierto en la Auditoría Integral 2026-07-03. Resuelve el bloqueador #1 absoluto (`AUDIT-MT-BLOCKER`, 3 puntos) y los 5 hallazgos CRÍTICOS de producto/datos (`AUDIT-CRIT-01` a `05`). El detalle original de severidad/agente/archivo:línea sigue en el histórico de `docs/PENDING.md` (sección "Deuda Técnica", ahora marcado ✅ RESUELTO) — aquí queda el resultado verificado del cierre.

### AUDIT-MT-BLOCKER — Multi-tenant estricto (3 puntos convergentes)

**AUDIT-MT-01 — `resolveTenant` rechazaba `tenantId='default'` en modo estricto**
- Decisión del arquitecto (Opción A) implementada: `backend/src/services/tenantMembersService.js` ya no aplica `validateStrictTenantId` en `getMemberByUserId`/`getTenantMembers` (funciones de lectura que `resolveTenant` necesita para verificar membresía legítima), pero sí la mantiene en `addMember`/`updateMemberRole`/`inviteMember` (funciones que expanden el tenant legacy).
- La misma guardia duplicada existía también en `chatService.js`, `contactsService.js`, `knowledgeBaseService.js`, `reportsService.js` y `workflowsService.js` — las 5 se corrigieron con el mismo criterio (solo rechazan tenantId ausente/undefined, ya no rechazan `'default'` explícito).
- `backend/test/helpers/buildApp.js` siembra una membresía activa `'owner'` para el tenant `'default'` del usuario de test.

**AUDIT-MT-02 — `assertTenantScope` solo advierte en modo no-strict**
- Queda documentado como comportamiento inherente y aceptado del modo NO estricto (el modo actual de producción) — no requiere fix de código, es exactamente lo que el modo estricto existe para endurecer. Ver `docs/MULTITENANT_ACTIVATION_CRITERIA.md`.

**AUDIT-MT-03 — rutas de config de canal sin `resolveTenant` (vulnerabilidad de seguridad activa)**
- `resolveTenant` agregado al preHandler de `GET`/`PUT /config` en `whatsappRoutes.js`, `telegramRoutes.js`, `instagramRoutes.js`, `facebookRoutes.js`.
- Instagram y Facebook requirieron refactor de `instagramService.js`/`facebookService.js`: de una variable escalar única (`channelConfigMemory`, singleton real) a un `Map` en memoria keyeado por `tenantId` (mismo patrón que `whatsappService.js` ya tenía), con las funciones `fetchChannelConfig`/`persistChannelConfig`/`getFullConfig` aceptando `tenantId` como parámetro. Los controllers de los 4 canales se actualizaron para pasar `request.tenantId`.
- Durante la verificación de seguridad se encontraron y corrigieron 2 gaps adicionales de la misma vulnerabilidad, no listados en el hallazgo original:
  - Los 4 handlers `sendReply` (whatsapp/telegram/instagram/facebook) llamaban `getFullConfig()` sin tenantId — el envío real de mensajes salientes siempre usaba las credenciales del tenant `'default'`, sin importar el tenant autenticado. Corregido en los 4 controllers.
  - `campaignService.js` (`sendCampaign`) tenía el mismo bug — las campañas masivas de WhatsApp de cualquier tenant se enviaban con el `accessToken` del tenant `'default'`. Corregido.
  - `channelStatusService.js`/`channelsController.js` (`GET /api/channels/status`) no propagaban tenantId — corregido para reportar el estado del tenant correcto.
- Se agregó el describe block `Cross-tenant channel config isolation (AUDIT-MT-03)` con 4 tests nuevos en `backend/test/multitenant.test.js`.

**Resultado de tests (verificado directamente 2026-07-04):**
- `MULTI_TENANT_STRICT=true node --test test/multitenant.test.js` → **16/16 pass** (antes de empezar: 7 pass / 5 fail).
- `npm test` completo en modo normal → **506 pass / 0 fail** (línea base antes de empezar: 456 pass / 3 fail sobre 459 tests).

**No se activó `MULTI_TENANT_STRICT=true` en ningún entorno real** — solo se dejó el código listo y verificado para cuando se active después. Ver `docs/PENDING.md` → "Decisiones Pendientes de Aprobación Humana" y `docs/MULTITENANT_ACTIVATION_CRITERIA.md` (criterios G-03 a G-10 aún pendientes).

### AUDIT-CRIT-01 — `Inbox.jsx` usaba `chatService` sin importarlo

`frontend/src/components/Inbox.jsx`: se agregó `import chatService from '../services/chatService';` (faltaba pese a usarse en 5 líneas) y se corrigió la llamada a un método inexistente `chatService.getConversation()` por el método real `getConversationById()`. Tests frontend: 24/24 pass (verificado 2026-07-04 con `npx vitest run`).

### AUDIT-CRIT-02 — Landing y páginas públicas sin ningún breakpoint responsive

Se creó el spec de diseño `docs/UX_SPEC_PUBLIC_RESPONSIVE.md` (breakpoints Tailwind default: sm 640px, md 768px umbral navbar↔hamburguesa, lg 1024px). Se implementó en `frontend/src/components/Landing.jsx` (31 usos de `sm:`/`md:`/`lg:`) y `frontend/src/components/pages/PageLayout.jsx` (6 usos) — navbar con menú hamburguesa accesible (`aria-label`, `aria-expanded`, `aria-controls`), hero reflowed, grids de stats/features/pricing responsive, footer apilable. Tests frontend en verde.

### AUDIT-CRIT-03 — Pagos aprobados (Stripe/Wompi) nunca generaban `billing_events`

`backend/src/services/stripeService.js` (`handleCheckoutCompleted`) y `backend/src/services/wompiService.js` (`handleTransactionApproved`): ambos ahora envuelven la actualización de `tenants.plan`/`wompiTransactionId` + un INSERT a `billing_events` (`eventType: 'payment_approved'`, con `metadata` JSON del proveedor/plan/IDs) en una sola transacción `pool.transaction()` (mismo patrón que `campaignService.js:600-611`). `billing_events` sigue siendo DB-only por diseño (mismo precedente que `checkUsageLimits.js`) — el fallback en memoria preserva plan/subscriptionId pero no el registro de auditoría del evento de pago.

### AUDIT-CRIT-04 — `tenants.subscriptionPlan` vs `tenants.plan` (fix de bajo riesgo aplicado; migración completa pendiente de aprobación humana)

`backend/src/middleware/authApiToken.js` (`fetchSubscriptionPlan`) y `backend/src/controllers/tenantMembersController.js` (`getTenantUsage`): la query SQL ahora usa `COALESCE(plan, subscriptionPlan, 'free') AS plan`, leyendo el alias `plan` en JS en vez de `subscriptionPlan`. Esto asegura que un tenant que actualiza su plan vía Stripe/Wompi (que escriben la columna `plan`) ya no queda limitado al rate limit del plan gratuito en la API pública ni ve su plan viejo en el dashboard de uso, sin requerir la migración completa de columna (que `db--admin--connex` determinó insegura hoy porque `plan` es NULLABLE sin backfill retroactivo para tenants existentes). Migración completa: ver `docs/PENDING.md` → "Decisiones Pendientes de Aprobación Humana".

### AUDIT-CRIT-05 — Flujo de pagos sin cobertura de tests + webhook Wompi malformado indetectable

`backend/src/services/wompiService.js` (`handleWebhookEvent`): el `JSON.parse` del body ahora está en su propio try/catch, retorna `{ error: 'Malformed webhook payload: ...' }` en vez de dejar subir la excepción sin control. `backend/src/controllers/billingController.js`: los 6 handlers (`getTrialStatus`, `createCheckoutSession`, `getSubscriptionStatus`, `stripeWebhook`, `createWompiLink`, `wompiWebhook`) ahora llaman `request.log.error(...)` antes de responder con error. Se creó `backend/test/billing_webhooks.test.js` con 7 tests nuevos: firma HMAC válida/inválida para Stripe y Wompi, y JSON malformado para Wompi — agregado al script `"test"` de `backend/package.json`.

### AUDIT-COLATERAL-01 resuelto: Bug de mapeo de campos en modo memoria de `stripeService.js`

- **Severidad**: Media
- **Detectado durante**: verificación de AUDIT-CRIT-03/05 (2026-07-04). No estaba en la lista original de hallazgos de la auditoría 2026-07-03.
- **Bug**: `backend/src/services/stripeService.js` — `buildSubscriptionStatus(row)` (línea 289) solo leía `row.stripeCustomerId`/`row.stripeSubscriptionId` (nombres de columna DB), pero el fallback en memoria (`subscriptionMemory`, escrito por `persistCustomerId` línea 143 y `handleCheckoutCompleted` línea 216) usa los nombres `customerId`/`subscriptionId` sin el prefijo `stripe`. Resultado: en modo memoria (sin SQL Server), `getSubscriptionStatus(tenantId)` siempre devolvía `customerId: null, subscriptionId: null, isActive: false` aunque esos datos sí existieran en memoria — el dashboard de facturación mostraba estado incorrecto en cualquier instalación en modo memoria puro (desarrollo/pruebas, no producción con SQL Server configurado).
- **Fix**: `buildSubscriptionStatus` ahora acepta ambos alias (`row.stripeCustomerId || row.customerId`, `row.stripeSubscriptionId || row.subscriptionId`) sin tocar el camino DB, que nunca produce esos alias (verificado contra la query de `fetchTenantStripeRowFromDb`). Se descartó la alternativa de renombrar los campos en `subscriptionMemory` porque `getOrCreateCustomer` (línea 130) lee `memEntry.customerId` directamente — habría multiplicado el blast radius sin beneficio.
- **Tests**: `backend/test/stripe_service.test.js` (nuevo, 4 tests: memoria con datos, memoria vacía, DB con suscripción activa, DB sin suscripción activa) + desbloqueo de la aserción `subscriptionId`/`isActive` en `backend/test/billing_webhooks.test.js`, comentada anteriormente por este mismo bug.
- **Resultado**: suite completa de backend `npm test` → **510/510 pass** (verificado de forma independiente por `code--reviewer--connex` y por `qa--tester--connex`, incluyendo el flujo HTTP end-to-end vía `GET /api/billing/subscription`).

### Los 8 hallazgos 🟠 ALTO de la Auditoría Integral 2026-07-03 — cerrados 2026-07-04

- **AUDIT-ALTO-01 (rutas sin schema):** `apiTokensRoutes.js` (`POST /api/tokens`) y `emailRoutes.js` (`/config`, `/send`) sin ningún schema Fastify. Agregado schema (`maxLength`, `additionalProperties: false`) a los 4 endpoints, más defensa contra CRLF/header injection en `to`/`subject` (relacionado con `AUDIT-SEC-02`/nodemailer, que sigue abierto por separado). Tests: `backend/test/email_channel.test.js` (13 casos), `backend/test/api_tokens.test.js`.
- **AUDIT-ALTO-02 (HMAC opcional):** `whatsappController.js` aceptaba webhooks sin validar origen cuando el tenant no configuraba `appSecret` (solo `warn`, nunca rechazaba). Ahora rechaza el webhook si `appSecret` no está configurado.
- **AUDIT-ALTO-03 (hard-delete roto):** `contactsService.deleteContact` no limpiaba `contact_channels`/`contact_pipeline` ni desvinculaba `conversations.primaryContactId`, dejando huérfanos o fallando silenciosamente al fallback en memoria. Se eligió soft-delete (existían FK reales sin `ON DELETE CASCADE`): `deleteContact` delega a `crmContactsService.softDeleteContact` (SQL) o a la nueva `softDeleteInMemoryContact` (memoria); las lecturas filtran `deletedAt IS NULL`. Test: `backend/test/contacts_soft_delete.test.js`.
- **AUDIT-ALTO-04 (contrato API roto):** `billingService.getPlanDetails()` (frontend) llamaba a `/billing/plan` (la ruta real es `/billing/plans`) y esperaba un campo `plan` que el backend nunca envía (envía `currentPlan`) — `useBillingPlan()` fallaba silenciosamente y la sección BYOK quedaba oculta. Corregido en `billingService.js`.
- **AUDIT-ALTO-05 (convención `sendSuccess` inconsistente):** 9 de 177 llamadas envolvían la respuesta en `{ data: X }` de forma distinta al resto (`campaignAntiSpamController.js`, `crmContactsController.js`) — causa raíz de los 3 tests fallando de `phase4_crm.test.js`. Unificada la convención; además se agregó `request.log.error` antes de `sendError` en 22 bloques `catch` que no logueaban (`billingController`, `apiTokensController`, `campaignAntiSpamController`, `notificationsController`, `pushController`, `searchController`) — antes esos 500 eran invisibles en logs de producción.
- **AUDIT-ALTO-06 (cobertura de tests):** `aiAgentService.js` y `knowledgeBaseDocumentService.js` (Fase 6) no tenían test dedicado. Agregados `backend/test/aiAgentService.test.js` y `backend/test/knowledgeBaseDocumentService.test.js`; se igualó cobertura de casos HMAC inválido/idempotencia entre Facebook/Instagram y WhatsApp/Telegram.
- **AUDIT-ALTO-07 (frontend sin rol/paginación real):** `Sidebar.jsx` no filtraba ítems por rol (a diferencia de `Settings.jsx`); `Contacts.jsx`/`Inbox.jsx` no usaban la paginación real que el backend ya soporta (`?page&pageSize`). Corregido replicando el patrón de `Settings.jsx` (test `Sidebar.test.jsx`) y conectando paginación real en ambas vistas.
- **AUDIT-ALTO-08 (accesibilidad):** ningún modal (`ConfirmModal`, `CampaignForm`, `WorkflowBuilder`) tenía focus trap ni cierre con `Escape`. Hook `useFocusTrap` (`frontend/src/hooks/useFocusTrap.js`) aplicado a los 3, aislando diálogos anidados vía `closest('[role="dialog"]')`. Se agregaron 3 `aria-label` faltantes en `Inbox.jsx` (botón "Enviar", 2 botones "X"). Contraste WCAG AA corregido en footer y canales deshabilitados del sidebar (`text-slate-600` → `text-slate-400`). Corrección de backlog: el conteo real de componentes con `aria-*`/`role=` es 22 de 53, no 8 como estimaba `UX-APP-10` — cifra corregida en `docs/PENDING.md`.
- **Confirmado sin TODOs/FIXMEs ocultos adicionales:** verificado de forma independiente por 3 agentes (backend, calidad, contrato API↔frontend) — solo existen los 2 ya documentados (`backend/src/jobs/slaBreachChecker.js:55`, `backend/src/services/trialService.js:81`).

### Discrepancias de documentación en `API_REFERENCE.md` corregidas (hallazgo BAJO, Auditoría Integral 2026-07-03)

- **Severidad**: Baja
- **Fecha**: 2026-07-05
- **Hallazgos y fix**:
  - `GET /api/billing/subscription` — la doc mostraba `{ status, plan, currentPeriodEnd, cancelAtPeriodEnd }` (nunca existió ese shape). El código real (`billingController.getSubscriptionStatus` → `stripeService.getSubscriptionStatus` → `buildSubscriptionStatus(row)`) devuelve `{ plan, customerId, subscriptionId, isActive }`, más `503 { error: "Stripe not configured" }` cuando `STRIPE_SECRET_KEY` no está definida. Doc corregida con el shape real y el caso 503. Se aclaró que este endpoint sigue sin consumidor frontend.
  - `GET /api/channels/email/config` — faltaban `fromName`, `fromEmail`, `isActive` en la doc, y sobraba un campo `isConnected` inventado que no existe en `emailService.js` (ese campo sí existe en whatsapp/telegram/facebook pero email nunca lo implementó). Doc corregida con los campos reales devueltos por `buildSafeConfig` (spread de la fila menos `smtpPass`/`imapPass`), incluyendo la nota de que `id`/`tenantId` solo aparecen si hay fila persistida (ausentes en el fallback de `.env`).
  - `GET /api/search` — la doc mencionaba un campo `total` que no existe y omitía `index` y `processingTimeMs`, que sí devuelve `searchController.search`. Doc corregida con el shape real, incluyendo el caso sin `MEILISEARCH_URL` configurada (no-op: 200 con `results: []` pero sin la clave `processingTimeMs`, que queda `undefined` y se omite del JSON).
- **Archivos modificados**: `docs/API_REFERENCE.md` (las 3 secciones), `docs/PENDING.md` (hallazgo BAJO y tarea de `tech--writer--connex` marcados como resueltos).
- **Nota**: fix puramente documental — ningún archivo de código (`backend/src/**`) cambió como parte de esta corrección.

### Pendiente de decisión humana (no ejecutado en este cierre)

- **Migración completa `subscriptionPlan` → `plan` en `dbo.tenants`.**
- **Activación de `MULTI_TENANT_STRICT=true`** en cualquier entorno real (código listo y verificado, criterios G-03 a G-10 aún pendientes).

Ambas quedan detalladas en `docs/PENDING.md` → "Decisiones Pendientes de Aprobación Humana".

---

## Auditoría Integral CONNEX — Cierre de los 4 hallazgos BAJO restantes + evaluación de riesgo aceptado/diferido (2026-07-05, tarde)

Cierre del resto de los hallazgos 🟢 BAJO de la Auditoría Integral 2026-07-03 que quedaban abiertos tras el cierre de discrepancias de documentación (sección anterior). Detalle original en el histórico de `docs/PENDING.md` → "Hallazgos BAJO".

### N+1 en `campaignService.js` (`sendAllRecipients`)

`getOptOutPhoneSet(tenantId, poolRef)` precarga todos los opt-outs del tenant en 1 sola query (dual DB/memoria) antes del loop de batches. `sendAllRecipients` reemplaza el `await isOptedOut(...)` por destinatario (10k contactos = 10k queries) por `optOutSet.has(recipient.phone)` — O(1), sin queries.

**Trade-off aceptado** (documentado explícitamente para que no se reabra como bug en una futura auditoría): el Set se congela al inicio del envío — un opt-out que ocurre a mitad de una campaña larga ya no se detecta hasta el siguiente envío de esa misma campaña (antes sí, porque `isOptedOut()` consultaba la DB en vivo por cada destinatario). Es el costo esperado de eliminar el N+1.

Test: `backend/test/campaigns.test.js` — mock de pool que cuenta invocaciones de la query de opt-outs (verifica 1 sola query para 25 destinatarios) + test de `getOptOutPhoneSet` en modo memoria.

### N+1 en `knowledgeBaseDocumentService.js` (`insertChunksInDb`)

Loop de 1 INSERT por chunk reemplazado por bulk insert en lotes de `CHUNK_BULK_INSERT_BATCH_SIZE = 400` filas (límite de ~2100 parámetros de SQL Server / 5 columnas por chunk = 420 máximo, con margen de seguridad), mismo patrón que `campaignService.js`. Test: documento de 10,000 caracteres (23 chunks reales) genera 1 sola query en vez de 23 (`backend/test/knowledgeBaseDocumentService.test.js`).

### `deleteDocument` de KB sin transacción

`deleteDocumentAndChunksInDb(pool, tenantId, documentId)` envuelve el DELETE de `document_chunks` y el DELETE de `kb_documents` en `pool.transaction()` — un fallo en el segundo ya no deja chunks huérfanos con el documento padre todavía presente. Mismo patrón que `insertDocumentWithChunksInDb`. Test de rollback (falla el 2do DELETE) + happy path en `backend/test/audit_medio_integrity.test.js`.

### Código muerto `getActiveAgent` eliminado

`backend/src/services/aiAgentService.js`: función eliminada por completo (implementación, export en `module.exports`, mención en el comentario de cabecera del archivo). Verificado con grep en `backend/src`, `backend/test` y `frontend/src` que el único caller era su propio test dedicado — sin ningún caller de producción. Su test dedicado (`describe('aiAgentService.getActiveAgent', ...)`) también eliminado. Sin shims de compatibilidad ni comentarios "// removed".

### Radicado de PQR enumerable — riesgo aceptado, sin cambio de código

Evaluado por `seguridad--connex`: el endpoint público `GET /api/pqr/:radicado` solo expone `status`/`type`/`subject`/fechas de SLA — sin PII estructurada, credenciales ni acción de escritura posible. El rate limit existente (20 req/min/IP) ya multiplica ~5000x el costo de un ataque de IP única (de segundos a ~83 horas continuas para cubrir el espacio de 100k secuenciales posibles por tenant/año).

**Decisión:** aceptar como riesgo documentado de severidad baja. Rediseñar el radicado (agregar componente aleatorio) rompería la convención esperada de radicados correlativos auditables por año/entidad, sin beneficio proporcional dado el bajo valor del dato expuesto. Mejora opcional futura si se observa abuso real en producción: fingerprinting/backoff anti-bot distribuido (no implementado, no bloqueante).

### Conocimiento Base Entrenable — feature huérfana, diferida (decisión de este cierre, 2026-07-05 — SUPERADA)

> ⚠️ **Esta decisión quedó superada 2026-07-07** — la UI se construyó y cerró formalmente. Ver "Conocimiento Base Entrenable (Fase 6B) — UI de frontend + endurecimiento de control de acceso (Resuelto 2026-07-07)" más arriba en este mismo archivo para el detalle completo del cierre. El razonamiento original de por qué no se hizo en este cierre (2026-07-05) queda abajo solo como registro histórico.

`GET/POST /api/kb/documents`, `/api/kb/agents` (Fase 6B) tenían backend completo pero **cero consumo desde el frontend**. Es trabajo incompleto de Fase 6B, no reflejado hasta ese momento en el estado documentado como "COMPLETA" (`docs/AGENTS_QUICK_REF.md` y `docs/PENDING.md` corregidos para reflejar la salvedad).

**Decisión (2026-07-05, histórica):** no se construyó la UI en este cierre — era alcance de feature completa (requiere `product-owner--architect-superior--connex` → `ux-ui--designer--connex` → `frontend--dev--connex`) y una decisión de producto explícita, no un fix de auditoría. Quedó documentada como pendiente activa en `docs/PENDING.md` hasta que el usuario decidiera priorizarla — lo cual ocurrió el 2026-07-07 (ver arriba).

### Lección operativa — agentes en paralelo sobre el mismo archivo sin worktree

Durante este cierre, 2 subagentes (bulk insert de chunks y transacción de `deleteDocument`) trabajaron en paralelo sobre `knowledgeBaseDocumentService.js` sin aislamiento de git worktree. Un `git stash`/`stash pop` ejecutado por un tercer agente (eliminación de `getActiveAgent`) para aislar su propio diff revirtió silenciosamente el fix de la transacción ya aplicado — se detectó solo porque `code--reviewer--connex`, en la revisión final, cruzó el diff contra `docs/PENDING.md` y notó que ese hallazgo no estaba realmente resuelto en el archivo, y lo reimplementó él mismo (con sus propios tests de rollback/happy-path).

**Recomendación para futuras auditorías con agentes paralelos:** usar `isolation: "worktree"` al despachar agentes que puedan tocar el mismo archivo, y que el cierre final siempre re-verifique cada hallazgo contra el código real (no solo contra el reporte de "hecho" de cada subagente).

### Resultado de tests (verificado 2026-07-05)

- Backend `npm test` → **566 pass / 0 fail** (línea base antes de este cierre: 563).
- Code review de los 3 diffs de backend (`campaignService.js`, `knowledgeBaseDocumentService.js`, `aiAgentService.js`): **APROBADO** (con el fix de transacción de `deleteDocument` reincorporado por el propio reviewer tras detectar que se había perdido).

### Archivos modificados

- `backend/src/services/campaignService.js`, `backend/test/campaigns.test.js`
- `backend/src/services/knowledgeBaseDocumentService.js`, `backend/test/knowledgeBaseDocumentService.test.js`, `backend/test/audit_medio_integrity.test.js`
- `backend/src/services/aiAgentService.js`, `backend/test/aiAgentService.test.js`
- `docs/PENDING.md`, `docs/AGENTS_QUICK_REF.md`

---

## Preparación fase de pruebas con testers (2026-07-02, commit `73d2b99`)

Cambios temporales para permitir pruebas privadas con amigos y programadores sin requerir pagos reales ni registro público. Los 4 cambios son reversibles con una sola constante cada uno.

| Archivo | Cambio | Cómo revertir |
|---------|--------|---------------|
| `frontend/src/data/companyInfo.js` | NIT, teléfono y dirección con valores demo ficticios | Reemplazar con datos reales |
| `frontend/src/components/pages/PreciosPage.jsx` | `PURCHASES_ENABLED = false` — botones deshabilitados | Cambiar a `true` |
| `frontend/src/components/Login.jsx` | `PUBLIC_REGISTRATION_ENABLED = false` — registro cerrado | Cambiar a `true` |
| `frontend/src/components/Landing.jsx` | CTAs cambiados a "Iniciar Sesión" | Restaurar textos originales |

Ver estado actual en `docs/PENDING.md` → sección "Cambios Temporales — Fase de Pruebas con Testers".

---

## QA-01 — cryptoUtils.test.js (Resuelto 2026-07-01)

Cobertura de seguridad para `backend/src/utils/cryptoUtils.js` (AES-256-CBC con IV aleatorio). 12 tests en `backend/test/cryptoUtils.test.js`:

- Round-trip encrypt → decrypt devuelve texto original
- Key corrupta o ausente lanza error descriptivo (no 500 opaco)
- `ENCRYPTION_KEY` ausente en `.env` lanza error en startup
- Cifrado produce output distinto en cada llamada (IV aleatorio)
- Texto cifrado no contiene el plaintext en ninguna forma

---

## QA-02 a QA-07 — Cobertura de tests faltantes (Resuelto 2026-07-01, commit `4c5335a`)

| ID | Descripción | Cobertura agregada |
|----|-------------|-------------------|
| QA-02 | `facebook.test.js` faltaba | GET config excluye `pageAccessToken`/`appSecret`/`verifyToken`; PUT config; webhook HMAC-SHA256 |
| QA-03 | `campaigns.test.js` faltaba | CRUD campañas; addRecipients; send (202); stats shape |
| QA-04 | Cobertura BYOK ausente en `ai.test.js` | PUT con `customApiKey` → GET devuelve `hasCustomKey: true` sin exponer la key; PUT con `customApiKey: null` → `hasCustomKey: false` |
| QA-05 | `rate_limiting.test.js` excluido de `npm test` | Agregado al array de archivos en el script `npm test` de `backend/package.json` |
| QA-06 | `channels.test.js` hardcodeaba exactamente 4 canales | Cambiado a `assert.ok(status.channels.length >= 4)` + validación individual por canal |
| QA-07 | Faltaba verificación de campos sensibles en GET WhatsApp y Telegram | `GET /api/whatsapp/config` → `accessToken` no en response; `GET /api/telegram/config` → `botToken` no en response |

---

## DOC-02, DOC-03, DOC-05, DOC-06, DOC-07, DOC-08 — Documentación actualizada (Resuelto 2026-07-01, commits `1a803fd`, `1969884`)

| ID | Archivo actualizado | Qué se corrigió |
|----|-------------------|-----------------|
| DOC-02 | `docs/API_REFERENCE.md` | Response shapes de billing corregidos: `GET /api/billing/trial-status` muestra `active/expired/daysRemaining/trialEndsAt`; `POST /api/billing/checkout` devuelve `{ url, sessionId }`; `POST /api/campaigns/:id/send` devuelve `{ started: true, recipientCount: N }`; `GET /api/campaigns/:id/stats` devuelve campos directos sin wrapper `stats` |
| DOC-03 | `docs/API_REFERENCE.md` | Sección Pipeline de Ventas regenerada con encoding correcto: 7 endpoints documentados (GET/POST/PUT/DELETE /api/pipeline/stages, PATCH /api/pipeline/conversations/:id/stage, POST /api/pipeline/contacts/:contactId/move, GET /api/pipeline/board). Response shapes verificados contra `pipelineController.js` |
| DOC-05 | `docs/BACKEND_GUIDE.md` | Directorio actualizado con todos los archivos de Fase 6; conteo de tests actualizado a 421/45 suites; sección "Raw body parser para webhooks" agregada como patrón estándar |
| DOC-06 | `docs/DEVELOPMENT.md` | Variables de Fase 6 verificadas en tabla (ENCRYPTION_KEY, STRIPE_SECRET_KEY, WOMPI_PRIVATE_KEY, VAPID_*, GROQ_API_KEY, GOOGLE_AI_KEY, GLITCHTIP_DSN, AXIOM_TOKEN, MEILISEARCH_URL/MASTER_KEY); conteo de tests actualizado de 365 → 421 |
| DOC-07 | `docs/DEPLOYMENT.md` | Sección "Fase 6 — Billing, Push, Búsqueda y Observabilidad" agregada al checklist pre-deploy con ítems para ENCRYPTION_KEY, VAPID keys, MEILISEARCH_MASTER_KEY, Redis con auth, GLITCHTIP_DSN, STRIPE/WOMPI en producción |
| DOC-08 | `docs/BILLING.md` | Eliminada sección legacy Free/Pro/Enterprise; reemplazada con "Estructura de planes activa en el código" documentando columnas `subscriptionPlan` (legacy) y `plan` (activo), valores válidos y nota de migración pre-cobro |

---

## NEG-01 — Onboarding guiado post-registro (Resuelto 2026-07-01)

Wizard de 3 pasos: canal → invitar agente → primera respuesta rápida. Activado desde `App.jsx` con doble check (localStorage + backend).

### Archivos nuevos

| Archivo | Responsabilidad |
|---------|----------------|
| `backend/src/services/onboardingService.js` | Consulta estado real de los 3 pasos por tenant (canal conectado, miembro invitado, quick reply creada) |
| `backend/src/controllers/onboardingController.js` | Handler `GET /api/onboarding/status` |
| `backend/src/routes/onboardingRoutes.js` | Ruta registrada en `index.js` con `[auth, resolveTenant]` |
| `frontend/src/services/onboardingService.js` | Cliente del endpoint — `getStatus()` |
| `frontend/src/components/OnboardingWizard.jsx` | Wizard rediseñado — 3 pasos con progreso visual |
| `frontend/src/components/StepConnectChannel.jsx` | Paso 1: conectar un canal |
| `frontend/src/components/StepInviteAgent.jsx` | Paso 2: invitar primer agente |
| `frontend/src/components/StepQuickReply.jsx` | Paso 3: crear primera respuesta rápida |

### Endpoint nuevo

`GET /api/onboarding/status` — devuelve `{ channelConnected: bool, teamMemberInvited: bool, quickReplyCreated: bool, isComplete: bool }`

### Tests

16 tests nuevos en `backend/test/onboarding.test.js`.

---

## NEG-02 — Emails transaccionales (Resuelto 2026-07-01)

Service `transactionalEmailService.js` con 4 funciones: bienvenida, invitación de miembro, alerta de trial venciendo y notificación de SLA incumplido. No-op silencioso cuando las variables `EMAIL_SMTP_*` no están configuradas — el servidor arranca sin SMTP sin errores.

### Archivos modificados / creados

| Archivo | Cambio |
|---------|--------|
| `backend/src/services/transactionalEmailService.js` | **Nuevo.** Funciones: `sendWelcomeEmail`, `sendInvitationEmail`, `sendTrialExpiringEmail`, `sendSlaBreachEmail`. Usa `nodemailer` (ya en dependencias). Si `EMAIL_SMTP_HOST` no está definido, todas las funciones retornan sin error. |
| `backend/src/controllers/authController.js` | Hook en `register`: llama `sendWelcomeEmail` fire-and-forget tras registrar el usuario. |
| `backend/src/controllers/tenantMembersController.js` | Hook en `invite`: llama `sendInvitationEmail` fire-and-forget tras crear la invitación. |

### Variables de entorno requeridas (opcionales — no-op si ausentes)

`EMAIL_SMTP_HOST`, `EMAIL_SMTP_PORT`, `EMAIL_SMTP_USER`, `EMAIL_SMTP_PASS`, `EMAIL_FROM_NAME`, `EMAIL_FROM_EMAIL`

### Tests

12 tests nuevos en `backend/test/transactionalEmail.test.js`.

---

## NEG-03 — Campañas WhatsApp: protecciones anti-spam (Resuelto 2026-07-01)

Protecciones para evitar que Meta suspenda números por uso agresivo de campañas: rate limiting por hora, opt-outs automáticos ante error 131026 de Meta y alerta cuando la tasa de bloqueo supera 1.5%.

### Base de datos

| Tabla nueva | Columnas clave | Notas |
|-------------|---------------|-------|
| `dbo.campaign_optouts` | id, tenantId, phone, optedOutAt, reason | UNIQUE(tenantId, phone) |

**Columnas nuevas en tablas existentes:**

| Tabla | Columna | Tipo | Default |
|-------|---------|------|---------|
| `campaigns` | `hourlyRateLimit` | `INT` | `1000` |
| `campaigns` | `blockRate` | `FLOAT` | `0` |
| `campaigns` | `templateName` | `NVARCHAR(200)` | `NULL` |
| `campaign_recipients` | `isOptedOut` | `BIT` | `0` |

### Archivos backend

| Archivo | Responsabilidad |
|---------|----------------|
| `backend/src/services/campaignAntiSpamService.js` | `isOptedOut`, `addOptOut`, `getOptOuts`, `deleteOptOut` + rate limiting por hora + auto opt-out ante error 131026 + detección `blockRate >1.5%` |
| `backend/src/jobs/campaignBlockRateChecker.js` | Job `setInterval` cada 5 min — pausa campaña si `blockRate >1.5%`, emite evento Socket.IO `campaignBlockRateAlert` |
| `backend/src/controllers/campaignController.js` | Handlers para los 4 endpoints nuevos de anti-spam |
| `backend/src/routes/campaignRoutes.js` | Rutas `GET/PUT /anti-spam-config`, `GET /optouts`, `DELETE /optouts/:phone` |

### Endpoints nuevos

| Método | Ruta | Descripción |
|--------|------|-------------|
| GET | `/api/campaigns/anti-spam-config` | Config de rate limiting del tenant |
| PUT | `/api/campaigns/anti-spam-config` | Actualizar `hourlyRateLimit` (rango 1-5000) |
| GET | `/api/campaigns/optouts` | Listar opt-outs del tenant |
| DELETE | `/api/campaigns/optouts/:phone` | Eliminar opt-out por teléfono (URL-encoded) |

### Archivos frontend

| Archivo | Responsabilidad |
|---------|----------------|
| `frontend/src/services/campaignAntiSpamService.js` | Cliente de los 4 endpoints anti-spam |
| `frontend/src/components/CampaignBlockRateAlert.jsx` | Banner de alerta cuando `blockRate >1.5%` |
| `frontend/src/components/OptOutsTable.jsx` | Tabla de opt-outs con búsqueda y eliminación |
| `frontend/src/components/AntiSpamConfigPanel.jsx` | Panel de configuración de `hourlyRateLimit` |
| `frontend/src/components/Campaigns.jsx` | Rediseñado con 3 tabs: Campañas / Opt-outs / Anti-spam |

### Evento Socket.IO nuevo

`campaignBlockRateAlert` — emitido a `tenant:{tenantId}` cuando el checker detecta `blockRate >1.5%` en alguna campaña activa. Payload: `{ campaignId, blockRate, campaignName }`.

### Tests

10 tests nuevos en `backend/test/campaignAntiSpam.test.js`.

---

## OPS-01 a OPS-04 — Hardening de Infraestructura DevOps (Resuelto 2026-07-01)

| ID | Descripción | Fix aplicado | Archivos modificados |
|----|-------------|--------------|----------------------|
| OPS-01 | `MEILISEARCH_MASTER_KEY` tenía fallback `:-masterkey_dev` — si la var no estaba definida, Meilisearch arrancaba con clave pública conocida | Eliminado el fallback. La variable es ahora `${MEILISEARCH_MASTER_KEY}` sin default. Comentario en el servicio indica cómo generar la clave. Ítem de checklist agregado en `DEPLOYMENT.md`. | `docker-compose.yml`, `docs/DEPLOYMENT.md` |
| OPS-02 | Redis sin autenticación en docker-compose — no había guía para activar `requirepass` en producción | Documentada nueva sección "Redis con autenticación en producción" en `DEPLOYMENT.md` con ejemplo de `docker-compose.override.yml` usando `--requirepass ${REDIS_PASSWORD}` y patrón de `REDIS_URL` con contraseña. Ítem de checklist pre-deploy actualizado. | `docs/DEPLOYMENT.md` |
| OPS-03 | Puerto 7700 de Meilisearch estaba mapeado al host con `ports: ['7700:7700']` — accesible desde internet | Cambiado a `expose: ['7700']`. El puerto solo es accesible dentro de la red Docker interna. Comentario en el servicio explica cómo re-exponer en dev local con `docker-compose.override.yml`. | `docker-compose.yml` |
| OPS-04 | Job `build` en `deploy-staging.yml` tenía step de deploy como `echo` placeholder — ningún deploy real ocurría al hacer push a main | Job renombrado a `build-and-deploy` con 3 steps reales: (1) login a GHCR con `GITHUB_TOKEN`, (2) build + push con `docker/build-push-action@v5` taggeando `ghcr.io/<owner>/connex-backend:<sha>` y `:staging`, (3) deploy SSH con `appleboy/ssh-action@v1.0.3` ejecutando `docker compose pull && docker compose up -d --no-deps backend && docker image prune -f`. 4 secrets nuevos documentados en el encabezado del workflow: `SSH_PRIVATE_KEY`, `STAGING_HOST`, `STAGING_USER`, `STAGING_DEPLOY_PATH`. | `.github/workflows/deploy-staging.yml` |

---

## FE-01 a FE-06 — Deuda Técnica Frontend Fase 6 (Resuelto 2026-06-30)

| ID | Descripción | Archivos modificados |
|----|-------------|---------------------|
| FE-01 | Paleta legacy eliminada: `blue-*` → `indigo-*` en `conversationStatuses.js` (active); `gray-*` → `slate-*` (closed). `BUILTIN_STATUS_COLORS.active/open` en `Inbox.jsx`: `#3B82F6` → `#6366F1` (indigo-500) para consistencia con `ContactContextPanel.jsx`. | `frontend/src/data/conversationStatuses.js`, `frontend/src/components/Inbox.jsx` |
| FE-02 | ARIA WCAG 2.1 nivel A en `ConfirmModal`: `role="dialog"`, `aria-modal="true"`, `aria-labelledby="confirm-modal-title"` en el div contenedor; `id="confirm-modal-title"` en el `<h2>`. Lectores de pantalla anuncian el modal correctamente. | `frontend/src/components/ConfirmModal.jsx` |
| FE-03 | ARIA en tabs de `ContactContextPanel`: `TabBar` con `role="tablist"` + `aria-label`; cada botón de tab con `role="tab"`, `id="tab-{id}"`, `aria-selected`, `aria-controls="tabpanel-{id}"`; cada panel con `role="tabpanel"`, `id="tabpanel-{id}"`, `aria-labelledby="tab-{id}"`. | `frontend/src/components/ContactContextPanel.jsx` |
| FE-04 | `CHANNEL_META` dejó de estar duplicada: `Inbox.jsx` la exporta como named export; `ContactContextPanel.jsx` la importa desde `./Inbox` eliminando la definición local. Principio DRY aplicado. | `frontend/src/components/Inbox.jsx`, `frontend/src/components/ContactContextPanel.jsx` |
| FE-05 | Paleta extendida de `WorkflowBuilder` aprobada como canónica (trigger → indigo, condition → amber, action → emerald). Comentario en `STEP_STYLES` actualizado para reflejar la decisión como oficial. No revertir al spec original. | `frontend/src/components/WorkflowBuilder.jsx` |
| FE-06 | Creados 5 services de Fase 6 faltantes en `frontend/src/services/`: `facebookService.js` (getConfig/saveConfig/getStatus/sendReply), `emailService.js` (getConfig/saveConfig/sendEmail), `campaignService.js` (CRUD + sendCampaign + getCampaignStats), `searchService.js` (searchGlobal + por índice), `pushService.js` (prefs notificaciones + suscripción Web Push). | `frontend/src/services/facebookService.js`, `emailService.js`, `campaignService.js`, `searchService.js`, `pushService.js` |

---

## SEC-03 — `ENCRYPTION_KEY` agregado a GitHub Actions CI (Resuelto 2026-06-30)

`ENCRYPTION_KEY: ${{ secrets.ENCRYPTION_KEY }}` agregado en el bloque `env` del step "Run test suite" de `.github/workflows/ci.yml`. Cuando el secret no está configurado en GitHub, Actions pasa un string vacío y `cryptoUtils.js` lanza un error descriptivo (`ENCRYPTION_KEY no está definida`) en lugar del error 500 opaco anterior. Acción manual pendiente para quien administre el repo: crear el secret `ENCRYPTION_KEY` en GitHub Settings > Secrets and variables > Actions con `openssl rand -hex 32`.

**Archivo modificado:** `.github/workflows/ci.yml` — líneas 50-54.

---

## SEC-02 — `checkUsageLimits` verificado en todos los canales (Resuelto 2026-06-30)

Auditoría confirmó que `telegramRoutes.js`, `facebookRoutes.js` e `instagramRoutes.js` ya tenían `[auth, resolveTenant, checkUsageLimits('message')]` en su ruta `/send`, idéntico al patrón de WhatsApp. Se detectó que `emailRoutes.js` no lo incluía — fix aplicado agregando `checkUsageLimits('message')` como tercer preHandler en `POST /email/send`. `campaignRoutes.js` omite el middleware intencionalmente: es un batch, el control de límite debe vivir por mensaje dentro de `campaignService.js`.

---

## FIX-01 a FIX-09 — Fixes Mesa de Trabajo 2026-06-29 (Resuelto 2026-06-29)

| ID | Severidad | Fix | Archivo |
|----|-----------|-----|---------|
| FIX-01 | CRÍTICO | `aiPipelineQueue.startAiWorker()` nunca se llamaba en `index.js` — los jobs de IA se acumulaban en Redis sin consumidor cuando Redis estaba activo | `backend/src/index.js` |
| FIX-02 | ALTO | `MULTI_TENANT_STRICT` en `tenantUtils.js` tenía semántica invertida (`!== 'false'` era true por defecto, opuesto a `resolveTenant.js` y `aiPipeline.js`) | `backend/src/utils/tenantUtils.js` |
| FIX-03 | CRÍTICO DB | `001_performance_indexes.sql` nunca se aplicaba: colisión de versión con `001_initial_schema.sql` en el migrationRunner. Los 19 índices de performance jamás se instalaban en producción | `backend/src/db/migrations/` → renombrado a `003_performance_indexes.sql` |
| FIX-04 | ALTO | `jobQueue.js` compartía la misma conexión IORedis para Queue, Worker y estado — BullMQ requiere instancias separadas para evitar bloqueos por comandos BRPOP del Worker | `backend/src/queues/jobQueue.js` |
| FIX-05 | MEDIA | `facebookController.verifyWebhook` usaba `===` string comparison para `verifyToken`, inconsistente con `whatsappController` que usa `crypto.timingSafeEqual` | `backend/src/controllers/facebookController.js` |
| FIX-06 | BAJA | `POST /api/billing/checkout` y `POST /api/billing/wompi/link` no tenían schema Fastify — únicos endpoints POST sin validación de body | `backend/src/routes/billingRoutes.js` |
| FIX-07 | DOC | `ARCHITECTURE.md` actualizado a v3.0: Fastify 5.x, directorio completo con Fase 6 + queues/, room naming Socket.IO, deuda técnica cerrada, MT-03..MT-10 completos | `docs/ARCHITECTURE.md` |
| FIX-08 | DOC | `SECURITY.md` actualizado a v2.3: 8 campos sensibles Fase 6, checklist pre-deploy con ENCRYPTION_KEY + VAPID, MT-05 marcado completo | `docs/SECURITY.md` |
| FIX-09 | DOC | `API_REFERENCE.md` actualizado a v2.4: rate limiting global, room naming corregido en 3 lugares, 5 eventos Fase 6 agregados | `docs/API_REFERENCE.md` |

---

## AUD-01 a AUD-04 — Auditoría de Schema y Documentación (Resuelto 2026-06-30)

### Items resueltos

| ID | Severidad | Descripción | Fix aplicado |
|----|-----------|-------------|--------------|
| AUD-01 | ALTA | `quick_replies`: columna `title` y constraint `UQ_QuickReplies_TenantShortcut` no implementadas | `createQuickRepliesTable` en `initDb.js` ya incluye `title NVARCHAR(200) NULL`, migración idempotente con `IF NOT EXISTS`, y `ALTER TABLE ... ADD CONSTRAINT UQ_QuickReplies_TenantShortcut` con guard de `sys.indexes` |
| AUD-02 | ALTA | `pipeline_stages`: columnas `description`, `updatedAt` y `UQ_PipelineStages_TenantName` no implementadas | `createPipelineStagesTable` en `initDb.js` ya incluye ambas columnas en el `CREATE TABLE` y las agrega con migraciones idempotentes; constraint `UQ_PipelineStages_TenantName` agregado con guard de `sys.indexes` |
| AUD-03 | ALTA | Columnas `plan`, `wompiReference`, `wompiTransactionId` de `tenants` no documentadas en `DATABASE.md` | Documentadas en sección "tenants — columnas de billing" de `DATABASE.md` v2.2 (actualizado 2026-06-29) |
| AUD-04 | ALTA | `DATABASE.md` header decía "39 tablas"; hay 42. Nota `UNIQUEIDENTIFIER` obsoleta en `instagram_channels` | Header corregido a 42 tablas en `DATABASE.md` v2.2. Nota `UNIQUEIDENTIFIER` eliminada: `instagram_channels` usa `NVARCHAR(50)` alineado con el resto del schema |

### Archivos modificados

| Archivo | Cambio |
|---------|--------|
| `backend/src/db/initDb.js` | AUD-01: `title` + `UQ_QuickReplies_TenantShortcut` ya presentes en `createQuickRepliesTable`. AUD-02: `description` + `updatedAt` + `UQ_PipelineStages_TenantName` ya presentes en `createPipelineStagesTable` |
| `docs/DATABASE.md` | AUD-03/AUD-04: columnas billing de `tenants` documentadas; header a 42 tablas; `instagram_channels` corregida a `NVARCHAR(50)`; nota `UNIQUEIDENTIFIER` eliminada; sección "Índices pendientes" actualizada a índices ya implementados |
| `docs/PENDING.md` | AUD-01 a AUD-04 eliminados de la sección de hallazgos activos |

---

## DB-01 — Fix `IX_Users_Email` UNIQUE filtrado (Resuelto 2026-06-30)

### Problema
El índice `IX_Users_Email` en `dbo.users` estaba creado como `CREATE UNIQUE INDEX ... ON dbo.users(email)` sin cláusula `WHERE`. SQL Server solo permite un NULL en toda la columna para índices UNIQUE sin filtro. Como `users.email` es nullable, el índice fallaba al crear un segundo usuario sin email, bloqueando el boot del backend en entornos con múltiples usuarios sin email.

### Fix aplicado
**Archivo:** `backend/src/db/initDb.js` → función `migrateTenantPhase5Indexes`

Estrategia idempotente y segura para producción en dos pasos:
1. Si el índice existe sin filtro (`has_filter = 0` en `sys.indexes`): `DROP INDEX IX_Users_Email ON dbo.users`
2. Si el índice no existe: `CREATE UNIQUE INDEX IX_Users_Email ON dbo.users(email) WHERE email IS NOT NULL`

Si el índice ya existe con filtro (`has_filter = 1`): ningún paso se ejecuta — no-op completo.

### Otros índices UNIQUE verificados
Durante la revisión se auditaron todos los índices UNIQUE del archivo. Los índices sobre columnas nullable ya tenían su filtro correcto:
- `UQ_Messages_ExternalId`: `WHERE externalId IS NOT NULL` — correcto
- `UQ_Contacts_ChannelIdentity`: `WHERE channel IS NOT NULL AND channelUserId IS NOT NULL` — correcto
- `UQ_ContactChannels_TenantChannelUser`: `WHERE isActive = 1` — correcto

Los índices UNIQUE sin filtro restantes aplican sobre columnas `NOT NULL` y no presentan el mismo problema.

---

## BC-01 a BC-05 — Calidad de Código Backend (Resuelto 2026-06-30)

### Items resueltos

| ID | Archivo | Fix aplicado |
|----|---------|--------------|
| BC-01 | `campaignService.js` | `sendCampaign` reducida a 22 líneas extrayendo `loadCampaignData`, `markCampaignAsSending`, `finalizeCampaignStatus` |
| BC-02 | `assignmentService.js` | `updateAssignmentConfig` reducida a 22 líneas extrayendo `buildMergedAssignmentConfig` y `updateAssignmentConfigInDb` |
| BC-03 | `campaignService.js` | `CAMPAIGN_DRAFT_STATUS = 'draft'` como constante; `assertCampaignIsDraft(campaign, action)` elimina guard duplicado en `sendCampaign` y `deleteCampaign` |
| BC-04 | `crmContactsController.js` | `reply.status(200).send()` reemplazado por `sendSuccess()` en todos los handlers |
| BC-05 | `exportController.js` | `reply.status(500).send()` reemplazado por `sendError()` en el catch del export CSV |

### Archivos modificados

| Archivo | Cambio |
|---------|--------|
| `backend/src/services/campaignService.js` | BC-01, BC-03: helpers extraídos, `sendCampaign` y `deleteCampaign` refactorizados |
| `backend/src/services/assignmentService.js` | BC-02: `updateAssignmentConfig` refactorizado con 2 helpers privados |
| `backend/src/controllers/crmContactsController.js` | BC-04: envelope uniforme `sendSuccess`/`sendError` |
| `backend/src/controllers/exportController.js` | BC-05: error path usa `sendError()` |

---

## DE-01 a DE-07 — Pipelines de Datos: Performance y Resiliencia (Resuelto 2026-06-30)

### Items resueltos

| ID | Severidad | Descripción | Fix aplicado |
|----|-----------|-------------|--------------|
| DE-01 | ALTO | `searchRelevant` cargaba todos los artículos KB sin límite | `SELECT TOP (@topN)` con `KB_EMBEDDING_SEARCH_LIMIT = 200` + `ORDER BY updatedAt DESC` en `knowledgeBaseService.js` |
| DE-02 | ALTO | Sin timeout en llamadas a APIs de IA | `withTimeout()` con `AbortController` de 30s (`AI_REQUEST_TIMEOUT_MS = 30_000`) en `callClaude`, `callOpenAi`, `callGroq`, `callCloudflare`, `callGemini` |
| DE-03 | ALTO | `insertRecipientsToDb` hacía N INSERTs individuales | Bulk INSERT en chunks de 500 filas (`BULK_INSERT_CHUNK_SIZE = 500`) usando `buildBulkInsertQuery` + `insertChunkToDb` en `campaignService.js` |
| DE-04 | ALTO | `fetchConversationsForExport` sin límite — riesgo OOM | `SELECT TOP (@limit)` con `EXPORT_MAX_ROWS = 50_000` configurable vía env en `chatService.js`; patrón `sendError` en `exportController.js` |
| DE-05 | ALTO | `sendCampaign` no podía cancelarse en vuelo | Columna `cancelRequested BIT DEFAULT 0` en `campaigns` (migración idempotente en `initDb.js`); `cancelCampaign()` en service; check entre batches en `sendAllRecipients`; endpoint `PATCH /api/campaigns/:id/cancel` |
| DE-06 | MEDIO | Worker `report:generate` era placeholder de 100ms | Worker real que llama `fetchStatsFromDb`, genera JSON con stats del período, guarda en archivo temporal y retorna `reportUrl` + `stats` en `reportsService.js`; controller pasa `range` al job |
| DE-07 | MEDIO | Jobs BullMQ fallidos se perdían sin trazabilidad | `persistFailedJob()` en `failedJobsStore.js` escribe en `dbo.failed_jobs` (creada en `initDb.js`); fallback FIFO en memoria (techo 500); listener `worker.on('failed')` en `messageQueue.js` y `aiPipelineQueue.js` |

### Archivos modificados

| Archivo | Cambio |
|---------|--------|
| `backend/src/services/knowledgeBaseService.js` | DE-01: TOP 200 con parámetro tipado |
| `backend/src/services/aiService.js` | DE-02: `withTimeout` con AbortController 30s |
| `backend/src/services/campaignService.js` | DE-03: bulk INSERT chunks; DE-05: `cancelCampaign`, `setCancelRequestedInDb`, check en `sendAllRecipients` |
| `backend/src/services/chatService.js` | DE-04: TOP 50,000 en `fetchConversationsForExport` |
| `backend/src/controllers/exportController.js` | DE-04: `sendError` en catch |
| `backend/src/controllers/campaignController.js` | DE-05: `cancelCampaign` handler |
| `backend/src/routes/campaignRoutes.js` | DE-05: `PATCH /:id/cancel` |
| `backend/src/db/initDb.js` | DE-05: migración `cancelRequested BIT`; DE-07: `createFailedJobsTable` |
| `backend/src/services/reportsService.js` | DE-06: worker real con `fetchStatsFromDb` + `saveReportToTempFile` |
| `backend/src/controllers/reportsController.js` | DE-06: pasa `range` al job |
| `backend/src/queues/messageQueue.js` | DE-07: listener `worker.on('failed')` |
| `backend/src/queues/aiPipelineQueue.js` | DE-07: listener `worker.on('failed')` |
| `backend/src/utils/failedJobsStore.js` | DE-07: nuevo — `persistFailedJob` con fallback FIFO |

---

---

## AUD-05 a AUD-12 — Auditoría de Schema y Código (Resuelto 2026-06-29)

### Items resueltos

| ID | Severidad | Descripción | Fix aplicado |
|----|-----------|-------------|--------------|
| AUD-05 | MEDIA | NVARCHAR(36) vs NVARCHAR(50) inconsistente en PKs/FKs de tablas Phase 6B-6D | Análisis completo documentado. `conversations.statusId` y `conversations.pipelineStageId` migrados a NVARCHAR(50) (safe — sin FK constraint). Las 12 tablas con PK NVARCHAR(36) están en `004_normalize_nvarchar_pks.sql` como bloques comentados, listos para revisión DBA antes de ejecutar en producción. |
| AUD-06 | MEDIA | `campaignService.addRecipients` insertaba N filas sin transacción — riesgo de filas huérfanas | `addRecipients` ahora abre una transacción que envuelve todos los INSERTs de `insertRecipientsToDb` y el UPDATE de `recipientCount`. Rollback atómico en caso de error. Fallback en memoria inalterado. |
| AUD-07 | MEDIA | `IX_Conversations_Participant` era duplicado exacto de `IX_Conversations_ParticipantChannel` (mismas columnas, misma tabla) | Cambiado a `DROP INDEX IF EXISTS IX_Conversations_Participant` en `migrateTenantPhase5Indexes()`. Elimina doble overhead de escritura por INSERT/UPDATE en conversations. |
| AUD-08 | MEDIA | `UQ_ConvStatuses_TenantName` no existía en `conversation_statuses` — permitía nombres duplicados por tenant | Agregado `ALTER TABLE dbo.conversation_statuses ADD CONSTRAINT UQ_ConvStatuses_TenantName UNIQUE (tenantId, name)` idempotente en `createConversationStatusesTable()`. |
| AUD-09 | BAJA | `chatService.fetchConversations` no incluía columnas Phase 6 en el SELECT | Agregadas `priority, statusId, pipelineStageId, slaDeadline, closedAt, closedBy` al SELECT de la query paginada. |
| AUD-10 | BAJA | `chatService.addMessage` ejecutaba INSERT + UPDATE como queries independientes sin transacción | Envuelto en transacción (`msgTx`) — `insertMessageRecord` + `updateLastMessage` son atómicos. Rollback si alguna falla. Fallback en memoria inalterado. |
| AUD-11 | BAJA | `facebook_channels` en `DATABASE.md` marcaba `pageAccessToken` y `verifyToken` como NOT NULL cuando son NULL en el schema real | Corregido en `docs/DATABASE.md`: `pageId`, `pageAccessToken`, `verifyToken` ahora documentados como NULL. |
| AUD-12 | BAJA | `conversation_comments` en `DATABASE.md` listaba FKs hacia `conversations.id` y `users.id` sin indicar que son lógicas | Agregada nota "(FK lógica, no implementada)" junto a cada FK en `docs/DATABASE.md`. |

### Archivos modificados

| Archivo | Cambio |
|---------|--------|
| `backend/src/db/initDb.js` | AUD-07: DROP duplicado `IX_Conversations_Participant`; AUD-08: `UQ_ConvStatuses_TenantName` idempotente |
| `backend/src/services/campaignService.js` | AUD-06: transacción en `addRecipients` |
| `backend/src/services/chatService.js` | AUD-09: columnas Phase 6 en SELECT; AUD-10: transacción en `addMessage` |
| `backend/src/db/migrations/004_normalize_nvarchar_pks.sql` | AUD-05: análisis + bloques SQL para normalización NVARCHAR(36→50) — pendiente revisión DBA |
| `docs/DATABASE.md` | AUD-11: nullabilidad facebook_channels; AUD-12: nota FKs lógicas conversation_comments |
| `docs/PENDING.md` | AUD-05 a AUD-12 removidos de pendientes |

---

## DT-MT-09-WH — Config WhatsApp/Telegram scopeada por tenant (Completado 2026-06-29)

### Problema resuelto

`whatsappService.js` y `telegramService.js` usaban un singleton en memoria (`channelConfigMemory`) y queries con `id = 'default'` hardcodeado — todos los tenants compartían una sola fila en DB. Violaba la restricción 4 de `ARCHITECTURE_MULTITENANT.md`.

### Qué se cambió

| Archivo | Cambio |
|---------|--------|
| `backend/src/services/whatsappService.js` | Singleton → `Map` por `tenantId`. `queryByTenantId(pool, tenantId)`, `upsertConfigToDb(pool, tenantId, config)` con MERGE por `tenantId`. `getChannelByPhoneNumberId(phoneNumberId)` nuevo para routing de webhooks. Todas las funciones públicas aceptan `tenantId` con default `DEFAULT_TENANT_ID`. |
| `backend/src/services/telegramService.js` | Mismo patrón. `getChannelBySecretToken(secretToken)` nuevo: lookup por secretToken es simultáneamente la autenticación del webhook. |
| `backend/src/controllers/whatsappController.js` | `getConfig` y `saveConfig` pasan `request.tenantId`. `receiveWebhook` extrae `phoneNumberId` del body y resuelve tenant vía `getChannelByPhoneNumberId`. `verifyWebhook` usa `DEFAULT_TENANT_ID`. |
| `backend/src/controllers/telegramController.js` | `getConfig`, `saveConfig`, `disconnectBot` pasan `request.tenantId`. `receiveWebhook` usa `getChannelBySecretToken` — elimina la verificación separada del secretToken (encontrar el config es la validación). |

### Compatibilidad hacia atrás

- `persistChannelConfig(configPayload, tenantId?)` — `tenantId` es segundo parámetro opcional; call sites sin tenantId usan `DEFAULT_TENANT_ID`. Tests existentes pasan sin modificación.
- `MULTI_TENANT_STRICT=false` sigue funcionando con `tenantId='default'` en todos los flujos.

### Tests

365/365 pasan. Sin cambios en tests existentes.

---

## ARQU-02 — Segunda cola ai-pipeline BullMQ (Completado 2026-06-29)

### Qué se implementó

| Archivo | Responsabilidad |
|---------|----------------|
| `backend/src/queues/redisConnection.js` | Factory `createRedisConnection(url)`: IORedis configurada para BullMQ (no singleton — BullMQ requiere instancias separadas por Queue y Worker). Exporta `REDIS_URL_DEFAULT_DEV`. |
| `backend/src/queues/aiPipelineQueue.js` | Cola BullMQ dedicada `ai-pipeline`. Exports: `enqueueAiJob({ conversation, message, tenantId, server })`, `startAiWorker(server)`, `close()`. Fallback: `setImmediate` cuando Redis no disponible. MAX_JOB_ATTEMPTS=2, BACKOFF_DELAY_MS=5000. |
| `backend/src/queues/messageQueue.js` | Modificado: (1) usa `createRedisConnection` de `./redisConnection` en lugar de IORedis inline; (2) `runAiPipelineForResult()` ahora delega a `enqueueAiJob()` en vez de ejecutar el pipeline inline. |

### Motivación

El pipeline de IA (Claude API) se ejecutaba **inline dentro del worker BullMQ** de `incoming-messages`. Un timeout o latencia alta del API de Claude bloqueaba el procesamiento de nuevos webhooks. Al separarlos en colas independientes, la latencia de IA ya no afecta la recepción de mensajes.

### Tests

365/365 pasan. Sin cambios de API pública en `messageQueue.js`.

---

## Sprint Escalabilidad y Seguridad (Completado 2026-06-29)

Commits: `06e20ef`, `bc81de5`, `b9e8a8d`, `7536b0f`, `0619fc0`.

### Qué se implementó

| Archivo | Responsabilidad |
|---------|----------------|
| `backend/src/utils/cacheManager.js` | Cache LRU+Redis dos capas: `get()`, `set()`, `invalidate()`, `invalidatePattern()`. TTLs: TTL_CHANNELS(300s), TTL_QUICK_REPLIES(600s), TTL_KNOWLEDGE_BASE(900s), TTL_METRICS(120s), TTL_USER_PROFILE(60s). Integrado en `quickRepliesService.js` y `knowledgeBaseService.js`. |
| `backend/src/queues/jobQueue.js` | Cola general async in-process con BullMQ cuando Redis disponible: `registerWorker()`, `enqueueJob()`, `getJobStatus()`, `startJobWorker()`, `closeJobQueue()`. |
| `backend/src/utils/tenantUtils.js` | Helpers RLS: `assertTenantScope(tenantId, resourceTenantId)` y `validateTenantId(tenantId)`. Integrado en `assignmentService.js`. |
| `backend/src/db/migrations/001_performance_indexes.sql` | 19 índices de performance para SQL Server: IX_Conversations_Tenant, IX_Messages_Conversation, IX_Contacts_Tenant, y otros 16 índices. |
| `backend/src/controllers/jobsController.js` | `GET /api/jobs/:jobId/status` — consultar estado de jobs async. |
| `backend/src/controllers/reportsController.js` | Ampliado: `POST /api/reports/generate` encola job async, devuelve `202 { jobId }`. |
| `backend/src/routes/jobsRoutes.js` | `/api/jobs` registrado en `index.js`. |

### Headers de seguridad mejorados

`@fastify/helmet` configurado con `contentSecurityPolicy`, `hsts`, `noSniff`, `xssProtection` en el sprint de seguridad (commit `2cb900a`).

### Validación de input y rate limiting global

Rate limiting global activo: 100 req/IP/min API; 5/15min auth; 1000/min webhooks; health exento. Schemas Fastify con `maxLength`, `required`, `additionalProperties: false` en todos los POST/PUT (commit `2cb900a`).

### Tests

12 tests nuevos de tenantUtils RLS. Total: 365/365 tests backend.

---

## DB-BAJA-01 — Migración contact_channels completa (Completado 2026-06-29, verificado en auditoría)

**Componente:** `backend/src/services/crmContactsService.js`, `backend/src/db/initDb.js`

Los 3 pasos del plan de migración zero-downtime están implementados y verificados en código:

1. **Backfill SQL** (paso 1): `backfillContactChannels()` en `initDb.js` línea 1756. Se ejecuta idempotentemente en cada arranque del servidor (línea 1906). Copia filas legacy de `contacts.channel + contacts.channelUserId` a `contact_channels` con guard `NOT EXISTS`.

2. **Escritura dual eliminada** (paso 2): `createContactWithChannel()` en `crmContactsService.js` NO escribe en `contacts.channel` ni `contacts.channelUserId`. El INSERT a `dbo.contacts` solo incluye `id, tenantId, name, sourceChannel, status`. Comentario explícito: "contacts.channel and contacts.channelUserId are intentionally NOT written here (DB-BALA-01)".

3. **Lectura simplificada** (paso 3): `findOrCreateContactByChannel()` usa JOIN directo a `contact_channels` sin UNION. Comentario: "contact_channels is now the only identity store. The backfill in initDb.js ensures legacy rows are already present here."

4. **Columnas legacy**: `contacts.channel` y `contacts.channelUserId` se mantienen inertes en el schema. El `ALTER TABLE DROP COLUMN` sigue diferido a ciclo de mantenimiento posterior (bajo riesgo).

---

## BILLING-IA-09 — plans.js actualizado con IA por plan (Completado 2026-06-25, verificado en auditoría)

**Componente:** `frontend/src/data/plans.js`

El archivo contiene la estructura completa de precios con IA por plan:
- 4 planes activos: Básico ($19/mes), Profesional ($69/mes), Business ($149/mes), Enterprise (a medida).
- Cada plan incluye `aiProvider`, `aiTokensPerMonth`, features IA detalladas.
- Constante `TRIAL_PLAN_FEATURES` con limits del período de prueba.
- Comentario en línea 5: "Updated 2026-06-25: AI included in all paid plans (BILLING-IA-09)".
- Se importa desde Landing.jsx y PreciosPage.jsx como única fuente de verdad.

---

## Fase 1 — Estabilización (Completada)

Fase cerrada. 100% completa. Verificada en auditoría 2026-06-14.

### Qué se implementó

- Auth completo: register, login, refresh, logout, change-password, rate limiting (5/15min)
- JWT via cookies HttpOnly: `connex_access` (15 min) + `connex_refresh` (7 días)
- Chat: conversaciones CRUD + mensajes + Socket.IO real-time autenticado
- WhatsApp: webhook + config + send con HMAC-SHA256
- Telegram: webhook + config + send con secretToken
- Landing + Login + Dashboard UI
- Reports backend (`GET /api/reports/stats`) + frontend conectado
- Notifications backend (`GET/PUT /api/notifications/prefs`)
- Tests de integración: 52/52 en la época de cierre
- `@fastify/helmet` headers de seguridad HTTP
- Socket.IO autenticado: verifica JWT en handshake, persiste mensajes antes de broadcast
- Fallback in-memory en todos los services del backend

### Bugs resueltos en Fase 1

| ID | Componente | Descripción | Resuelto |
|----|-----------|-------------|---------|
| BUG-MIN01..04 | Login.jsx | Recuérdame funcional (30d cookie), links toast, OAuth toast, companyName persistido | 2026-06-03 |
| SEC-01 | .env / git history | JWT_SECRET y MSSQL_PASSWORD rotados; backend/.env nunca commiteado | 2026-06-03 |
| SEC-05 | whatsappController | accessToken nunca llega a respuesta HTTP | 2026-06-03 |
| SEC-08 | api.js | JWT ya no vive en localStorage; withCredentials: true; interceptor silencioso de refresh | 2026-06-01 |
| SEC-09 | App.jsx | readStoredToken() valida expiración del JWT antes de marcar isAuthenticated=true | 2026-06-03 |
| SEC-10 | errorHandler.js | Errores 5xx devuelven mensaje genérico en producción | 2026-06-03 |
| SEC-14 | authController | POST /api/auth/refresh implementado; access token 15 min; refresh token 7 días en cookie HttpOnly | 2026-06-01 |
| Bug A | backend/src/index.js | CORS methods incluye PATCH; preflight no bloquea PATCH /api/chat/conversations/:id/assign | 2026-06-02 |
| Bug B | authController.js | refresh() hace lookup del usuario completo antes de firmar; email y role no quedan undefined tras refresh | 2026-06-02 |
| BUG-RT-01 | socketService.js + Inbox.jsx | on* acumulaba listeners sin cleanup; reconexión del socket perdía membresía de rooms | 2026-06-02 |
| SEC-NUEVO-01 | index.js + socketService.js | Socket.IO autentica conexiones via cookie connex_access en handshake | 2026-06-03 |
| SEC-NUEVO-02 | index.js | handleSendMessage() persiste en DB antes del broadcast | 2026-06-03 |
| SEC-NUEVO-03 | authController.js | MAX_REFRESH_STORE_SIZE = 10000 + evictOldestRefreshToken() | 2026-06-03 |
| SEC-NUEVO-04/05/06 | index.js | CORS RegExp, helmet@11, TLS condicional | 2026-06-03 |
| START-01..04 | index.js, messageQueue.js | Socket.IO antes de listen, ioredis sin retry, helmet v11, CORS cualquier puerto localhost | 2026-06-03 |

---

## Fase 2 — Canales (Completada)

Fase cerrada. 100% completa. Verificada en auditoría 2026-06-14.

### Qué se implementó

- `webhookQueue.js` — cola in-process FIFO para mensajes entrantes de canales
- `channelBase.js` — findOrCreateConversationByParticipant + normalizeIncomingMessage + retryWithBackoff
- `channelConfigBase.js` — fetchSafeConfig + getFullConfig + persistConfig + initializeConfigFromDb + hasRealCredentials
- `webhookHelper.js` — emitToRoom + emitBroadcast
- `GET /api/channels/status` con panel de estado (lastMessageAt, lastError, sharedQueueDepth)
- lastMessageAt + lastError en tablas whatsapp_channels y telegram_channels
- Asignación de conversaciones: `POST /api/chat/conversations/:conversationId/assign-agent` + Socket.IO `conversationAssigned`
- Exportación CSV `GET /api/chat/conversations/export` con BOM UTF-8 y filtros
- OnboardingWizard modal 4 pasos
- Rooms Socket.IO tenant-scoped: `tenant:{tenantId}:conversation:{conversationId}` (formato legacy eliminado)

### Bugs resueltos en Fase 2

| ID | Componente | Descripción | Resuelto |
|----|-----------|-------------|---------|
| BUG-CRITICO-RT-02 | whatsappController, telegramController, messageQueue, chatController | Todos los archivos usan tenant-scoped rooms. 0 instancias del formato legacy | 2026-06-11 |
| BUG-M04 | reportsService.js | getStats ya devuelve { totals, byChannel, byDay } sin doble res.data.data | 2026-06-03 |
| BUG-M05 | chatService.js | chatService ya es objeto literal con doble export | 2026-06-03 |
| BUG-M06 | contactsService.js | updateContact hace SELECT tras UPDATE; devuelve registro completo | 2026-06-03 |
| BUG-M07 | channelStatusService.js | queueDepth → sharedQueueDepth; nombre comunica que la cola in-process es global | 2026-06-03 |
| SEC-16/SEC-11 | messageQueue.js | messageQueue.js guarda fastifyServer en startWorker; emitChannelResult() emite tras processIncomingWebhook | 2026-06-03 |
| SEC-17/SEC-13 | index.js | joinConversation llama chatService.getConversationById antes de socket.join; emite error si no existe | 2026-06-03 |
| SEC-15 | devConfigStore.js | guard IS_PRODUCTION en loadDevConfig/saveDevConfig; backend/data/ en .gitignore | 2026-06-03 |
| FIX-TG-01 | TelegramPanel, telegramController, telegramService | Botón "Desconectar" visible solo con isConnected=true; disconnectBot() limpia config; timeout 25s | 2026-06-22 |
| FIX-INBOX-01 | chatService.js, Inbox.jsx | addMessage actualiza lastMessageAt; fetchConversations ordena; handlers mueven conversación al tope | 2026-06-22 |

---

## Fase 2.5 — UX Canales: Catálogo Visual (Completada)

Completada 2026-06-18/2026-06-19.

### Qué se implementó

- `react-icons@5.x` instalado en frontend
- `frontend/src/data/channelCatalog.js` — definición estática CHANNEL_CATALOG + CHANNEL_CATEGORIES
- `frontend/src/components/channels/ChannelCard.jsx` — tarjeta visual por canal
- `frontend/src/components/channels/ChannelCatalogFilters.jsx` — tabs de filtro por categoría
- `frontend/src/components/channels/ChannelCatalogPage.jsx` — orquestador principal
- `frontend/src/components/channels/TelegramConnectWizard.jsx` — wizard 2 pasos
- `frontend/src/components/channels/WhatsAppPanel.jsx` — extraído de Settings.jsx
- `frontend/src/components/channels/TelegramPanel.jsx` — extraído de Settings.jsx
- `frontend/src/components/channels/panelHelpers.jsx` — StatusBanner + FeedbackAlert
- `frontend/src/services/channelsService.js` — getStatus() → GET /api/channels/status

---

## Fase 3 — IA y Automatización (Completada)

Fase cerrada. 100% completa. Verificada en auditoría 2026-06-14.

### Qué se implementó

- `aiService.js` — integración Claude API + OpenAI + ai_configs + ai_interactions
- `aiSuggestionsService.js` (backend y frontend) — genera 3 sugerencias de respuesta RAG+historial
- `knowledgeBaseService.js` — CRUD + search + searchRelevant() RAG
- `workflowsService.js` — CRUD + evaluateWorkflows() + cache TTL 60s
- `aiPipeline.js` — orquesta workflows → KB → sentimiento → Claude
- `sentimentAnalyzer.js` — clasificación sentiment via Claude
- `embeddingHelper.js` — embeddings para RAG semántico
- Endpoints: GET/PUT /api/ai/config, GET /api/ai/usage, POST /api/ai/suggest-reply (throttle 1500ms)
- `KnowledgeBase.jsx`, `Workflows.jsx`, `useAiConfig.js` — frontend Fase 3
- Eventos Socket.IO: `conversationEscalated`

### Decisión ADR-001: Proveedor de IA

**Decisión:** Claude API (Anthropic) via `@anthropic-ai/sdk`. Modelo: `claude-sonnet-4-6` (configurable via `AI_DEFAULT_MODEL`).
- Prompt caching obligatorio (`cache_control: { type: 'ephemeral' }`) para reducir costos 50-80%
- IA nunca bloquea la entrega del mensaje al agente humano
- Workflows tienen prioridad absoluta sobre respuesta automática de IA
- Multi-proveedor: `aiService.js` soporta `provider='openai'` con `OPENAI_API_KEY`

### Decisión: BullMQ (IA-04 — 2026-06-07)

**Decisión aprobada:** Stay in-process sin migración a BullMQ mientras volumen < 180 msg/min sostenido.
- Umbral real de saturación: ~180 msg/min (con IA pipeline promedio 2s/msg)
- `messageQueue.js` con BullMQ ya existe y es activo si `REDIS_URL` está definido
- Segunda cola `ai-pipeline` se evalúa cuando volumen supere el umbral
- ADR completo en `docs/ARCHITECTURE.md` sección `### ADR-001: BullMQ Dual-Queue Architecture`

---

## Fase 4 — CRM Avanzado (Completada)

Fase cerrada. 100% completa. Verificada en auditoría 2026-06-14.

### Qué se implementó

- **F4-1 — Asignación automática (T22):** `assignmentService.js` — selección por carga de agente, overflow message, `agent_capacity` table, `tenant_assignment_config` table — 11 tests
- **F4-2 — CRM Contactos 360° (T23):** `crmContactsService.js` — `contact_channels` + `contact_custom_field_definitions` — unificación por canal, historial 360°, campos custom — 11 tests
- **F4-3 — PQR colombiano:** `pqrService.js` — radicado único, SLA por tipo, notas internas — endpoints CRUD + consulta pública por radicado — 18 tests
- **F4-4 — Tags y segmentación:** `tagsService.js` — CRUD tags + conversation_tags N:M — 13 tests
- Frontend: `PQR.jsx`, `pqrService.js`, `tagsService.js`, `agentStatusService.js`

---

## Fase 5 — Empresarial/Multi-tenant (Completada)

Fase completada 2026-06-13 y verificada en auditorías 2026-06-14/2026-06-24.

### Qué se implementó por bloque

**Bloque 1 — Multi-tenant core (MT-01..10):**
- MT-01: Migraciones DB + middleware `resolveTenant.js` + índices Phase5
- MT-02: JWT incluye `tenantId` + `tenantRole`; `POST /api/auth/switch-tenant`
- MT-03: Todos los services aceptan `tenantId` como parámetro
- MT-04: Todos los controllers con `[auth, resolveTenant]` usan `request.tenantId`
- MT-05: Socket.IO tenant-scoped rooms; `joinConversation` verifica pertenencia
- MT-06: CRUD miembros del tenant: list/invite/remove/updateRole/acceptInvitation; `AcceptInvitation.jsx`
- MT-07: `TenantSwitcher.jsx` con fetch dinámico + switch funcional; oculto si < 2 membresías
- MT-08: `multitenant.test.js` con tests de aislamiento cross-tenant
- MT-09: Code review aprobado con 3 fixes: resolveTenant en /send WhatsApp/Telegram; `??` en chatController
- MT-10: Documentación post-MT actualizada

**Bloque 2 — Roles y permisos:**
- R-01: `ROLES_AND_PERMISSIONS.md` — 4 roles: owner/admin/agent/viewer
- R-02: `requireRole.js` middleware — preHandler factory; 8 tests
- R-03: `RoleSelector` + `MemberRow` con `canChangeRole` en Settings.jsx

**Bloque 3 — API pública REST + Swagger:**
- `authApiToken.js` — autenticación por Bearer token para clientes externos
- `apiTokensService.js` — CRUD api_tokens + hash SHA-256
- Swagger UI en `/api/docs`
- Rate limiting por plan en endpoints de API pública

**Bloque 4 — CI/CD:**
- `ci.yml`, `deploy-staging.yml` — GitHub Actions
- `backend/Dockerfile`, `docker-compose.yml` raíz

**Bloque 5 — Analytics avanzado:**
- `analyticsService.js` — 4 endpoints: volume, response-time, agent-perf, messages
- `Analytics.jsx` — dashboard con recharts, 4 gráficos
- `slaBreachChecker.js` — setInterval que detecta PQR con SLA vencido

**Bloque 6 — Mejoras IA:**
- IA-01: `embeddingHelper.js` integrado en knowledgeBaseService.js (RAG semántico)
- IA-02: `aiService.js` soporta `provider='openai'` con OPENAI_API_KEY
- IA-03: Workflow actions assign/tag integradas en assignmentService + tagsService
- IA-04: Decisión BullMQ aprobada — stay in-process (ver Decisión ADR-001 arriba)

**Bloque 7 — Frontend Fase 5:**
- FE-01: Tags en Inbox — `tagsService.js`, chips en lista, selector en detalle
- FE-02: Estado agente en Header — `agentStatusService.js`, `AgentStatusDropdown`
- FE-03: Panel API tokens en Settings — `apiTokensService.js`, tab `api`
- FE-04: Dashboard analytics — `Analytics.jsx` con recharts
- FE-05: Panel PQR — `PQR.jsx`, `pqrService.js`, ítem Sidebar
- FE-07: `AcceptInvitation.jsx` — ruta `/accept-invitation` en App.jsx

### Bugs resueltos en Fase 5 (selección de los más relevantes)

| ID | Descripción | Resuelto |
|----|-------------|---------|
| ALTO-04 | mssql@9 → mssql@12.5.5; CVE GHSA-m5vv-6r4h-3vj9 eliminado | 2026-06-17 |
| ALTO-05 | fastify@4.24 → fastify@5.8.5; 3 CVEs eliminados; 7 plugins actualizados | 2026-06-17 |
| ALTO-06 | vite@4.3 → vite@8.0.16; 0 vulnerabilidades en npm audit frontend | 2026-06-14 |
| DT-SEC-17 | refreshTokenStore migrado a jerarquía Redis → DB → Map en memoria | 2026-06-17 |
| DB-ALTO-01 | acceptInvitation usa pool.transaction() con rollback | 2026-06-14 |
| DB-ALTO-02 | createContactWithChannel usa pool.transaction() con rollback | 2026-06-14 |
| FE-ALTO-01 | apiTokensService.js + Settings.jsx: panel API Tokens funcional | 2026-06-14 |
| SEC-CRIT-01 | Contraseña hardcodeada eliminada de testConnection.js | 2026-06-14 |
| DB-MEDIO-01 | refreshToken hasheado con SHA-256 en authController.js | 2026-06-15 |
| FIX-MT09-1/2 | resolveTenant en /send de WhatsApp y Telegram | 2026-06-13 |
| BE-MEDIO-02 | findUserByIdInDb filtra (isActive = 1 OR isActive IS NULL) | 2026-06-16 |
| QA-ALTO-01 | 6 tests de firma HMAC/secretToken en channels.test.js | 2026-06-15 |
| QA-ALTO-02 | 7 tests Socket.IO reales en socketio.test.js | 2026-06-16 |
| BILLING-01 | billing_events table + checkUsageLimits.js + GET /api/tenants/:id/usage | 2026-06-14 |

---

## Sprint 4 — Horario Comercial (Completado 2026-06-23)

- `businessHoursHelper.js` — 4 funciones puras: getCurrentTimeInTimezone, isDayEnabled, isTimeInRange, isWithinBusinessHours
- `businessHoursService.js` (frontend) — getBusinessHoursConfig, saveBusinessHoursConfig, ORDERED_DAY_KEYS, DEFAULT_BUSINESS_HOURS, DEFAULT_TIMEZONE
- `handleAfterHoursReply` en whatsappController.js y telegramController.js
- Tab "Horario Comercial" en Settings.jsx con selector timezone, tabla 7 días y afterHoursMessage
- 18 tests en `business_hours.test.js`
- **Edge cases diferidos (baja prioridad):** EDGE-01 (horarios que cruzan medianoche), EDGE-04 (afterHoursMessage con solo espacios), EDGE-06 (keys businessHours con mayúscula)

---

## Sprint 5 — Asistente IA en Tiempo Real (Completado 2026-06-23)

- `aiSuggestionsService.js` (backend) — genera hasta 3 sugerencias usando historial + KB relevante; fail silencioso devuelve []
- `POST /api/ai/suggest-reply` — throttle 1500ms por sesión (tenant+userId); logging en ai_interactions con type='[suggestion]'
- `aiSuggestionsService.js` (frontend) — llama al endpoint, retorna suggestions ?? []
- `AiSuggestionsPanel` en Inbox.jsx — debounce 1500ms, skeleton, botón "Usar"
- 3 tests nuevos en ai.test.js. Total: 310/310 tests tras este sprint.

---

## Sprint 6 — Pipeline de Ventas Kanban (Completado 2026-06-23)

- Tabla `pipeline_stages` + columna `pipelineStageId` en `conversations`
- Seed de 6 etapas para tenant default: Lead, Calificado, Propuesta, Negociación, Ganado, Perdido
- `pipelineService.js`, `pipelineController.js`, `pipelineRoutes.js` — 5 endpoints CRUD + PATCH
- `Pipeline.jsx` — tablero Kanban drag&drop HTML5, actualización optimista, columna "Sin etapa"
- `pipelineService.js` (frontend) — 5 funciones
- Ítems Sidebar: "Pipeline" con icono TrendingUp
- 7 tests en pipeline.test.js. Total: 329/329 tests tras este sprint.

---

## Sprint 7 — Upgrade de Dependencias y Corrección de Vulnerabilidades (Completado 2026-06-17/2026-06-23)

### Sprint 7 base (2026-06-17)

- `fastify@5.8.5` + 7 plugins: @fastify/cookie@10, @fastify/cors@11, @fastify/helmet@13, @fastify/rate-limit@10, @fastify/swagger@9, @fastify/swagger-ui@5. 3 CVEs eliminados.
- `mssql@12.5.5`. CVE GHSA-m5vv-6r4h-3vj9 eliminado.

### Frontend vulnerabilities (2026-06-23)

- `ws@8.20.1` → 8.21.0 (GHSA-96hv-2xvq-fx4p)
- `form-data@4.0.5` → 4.0.6 (GHSA-hmw2-7cc7-3qxx)
- Frontend: 0 vulnerabilidades post-fix.

### Vulnerabilidad diferida

- `uuid@9` — GHSA-w5hq-g745-h8pq (moderada, no explotable — proyecto usa solo uuidv4())
- Fix requiere migrar a uuid@14 (ESM puro). Diferido hasta migración general a ESM.

---

## Auditoría Integral 2026-06-23/24 — Todos los Bugs Resueltos

> 6 agentes especializados en paralelo. 353/353 tests.

**Resultado:** Todos los 14 bugs ALTA resueltos. Todos los 23 bugs MEDIO resueltos. Todos los 9 bugs BAJO resueltos.

### Resumen ALTOS resueltos (2026-06-24)

- AUDIT-ALTO-01: deleteConversation usa pool.transaction() con rollback
- AUDIT-ALTO-02: deletePreHandler incluye requireRole(['admin', 'owner'])
- AUDIT-ALTO-03: INSERT usa columna createdBy (coincide con schema)
- AUDIT-ALTO-04: upsertCustomFieldDefinition usa MERGE … WITH (HOLDLOCK) atómico
- AUDIT-ALTO-05: Query usa status = 'closed' y 'pending'; fallback retorna ceros reales
- AUDIT-ALTO-06: auto_reply marcado como stub con console.warn explícito
- AUDIT-ALTO-07: senderId viene de request.user?.sub (JWT), removido del body
- AUDIT-ALTO-08: applyAssignmentToConversation compartido; ambas funciones validan tenantId
- AUDIT-ALTO-09: Whitelist Set en migrateContactsCrm360 y migrateTenantLimits
- AUDIT-ALTO-10: expiresAt: Date.now() + 7d en login/register; getUser() limpia si expiró
- AUDIT-ALTO-11: catch llama setError() en lugar de cargar mocks silenciosamente
- AUDIT-ALTO-12: Schemas completos con required, maxLength, additionalProperties: false
- AUDIT-ALTO-13: reportsRoutes registrada en buildApp.js
- AUDIT-ALTO-14: rate_limiting.test.js — 5 intentos → 401, 6to → 429

### Resumen BAJOS resueltos (2026-06-24)

- AUDIT-BAJO-01: instagram_channels PK es NVARCHAR(50) — verificado correcto en código
- AUDIT-BAJO-02: deleteConversation emite conversationDeleted por Socket.IO
- AUDIT-BAJO-03: Bearer token bloqueado en NODE_ENV=production (solo cookie HttpOnly)
- AUDIT-BAJO-04: MAX_TOKEN_CANDIDATES = 10 en authApiToken.js
- AUDIT-BAJO-05: Vitest configurado; 19/19 tests frontend (authService + Inbox)
- AUDIT-BAJO-06: KnowledgeBase.jsx ya usa useToast() — no había toast local
- AUDIT-BAJO-07: agentStatusService.cacheStatus() centraliza escritura a localStorage
- AUDIT-BAJO-08: console.warn Redis envuelto en if (NODE_ENV !== 'production')
- AUDIT-BAJO-09: console.error → console.warn en chatService fallbacks

---

## Tareas Arquitectónicas 2026-06-24 (ARQU-01..03)

### ARQU-01 — Auditoría DEFAULT_TENANT_ID Sentinel

25 consumidores auditados. 16 SEGUROS. 10 clasificados REQUIERE GUARD (controllers que pueden activar fallback silenciosamente con JWT real si `MULTI_TENANT_STRICT=true`). Fixes propuestos en `docs/ARCHITECTURE.md` sección `### Multi-Tenant: DEFAULT_TENANT_ID Sentinel`.

### ARQU-02 — ADR-001: BullMQ Dual-Queue Architecture

ADR completo en `docs/ARCHITECTURE.md` sección `### ADR-001: BullMQ Dual-Queue Architecture`. `backend/src/queues/messageQueue.js` ya existe con BullMQ implementado — falta segunda cola `ai-pipeline`.

### ARQU-03 — Inbox: Three-Panel Layout (CRM 360°)

Diseño completo de `ContactContextPanel` en `docs/FRONTEND_GUIDE.md` sección `### Inbox: Three-Panel Layout`. 6 secciones especificadas, mockup ASCII, 3 breakpoints. Listo para implementar. Spec detallada en `docs/UX_SPEC_INBOX_CRM_PANEL.md`.

---

## Decisiones de Arquitectura Tomadas

> Estas decisiones NO se cambian sin aprobación del arquitecto.

| Decisión | Valor elegido | Alternativas descartadas |
|----------|--------------|--------------------------|
| Backend HTTP | Fastify 5.x | Express |
| Base de datos | SQL Server (mssql@12) con fallback in-memory obligatorio | PostgreSQL, MongoDB |
| Real-time | Socket.IO 4.7 | WebSockets puros |
| Auth tokens | JWT stateless en cookies HttpOnly (connex_access 15min + connex_refresh 7d) | localStorage, sessions |
| Frontend build | React 18 + Vite 8 | Next.js, Remix |
| IDs de recursos | UUID v4 puro (uuidv4()) | incrementales, CUID |
| CSS | Tailwind CSS 3.3, paleta slate/indigo | CSS modules, styled-components |
| Cola de mensajes | In-process (webhookQueue.js) + BullMQ si REDIS_URL definido | BullMQ solo, SQS |
| IA proveedor | Claude API (Anthropic) como primario; OpenAI como secundario configurable | Solo OpenAI |
| Paleta de colores | gray-* → slate-*, blue-* → indigo-* | Tailwind defaults |
| Iconos UI | lucide-react (UI genérica) + react-icons/si (logos de marcas) | Font Awesome, Material Icons |
| Multi-tenant | Fila por tenant en tabla tenants + resolveTenant middleware + rooms Socket.IO prefijados | Schema separado por tenant |
| Roles | 4 roles por tenant: owner/admin/agent/viewer — en tabla tenant_members | RBAC centralizado |
| Refresh token almacenamiento | Jerarquía: Redis → DB (tabla users.refreshTokenHash) → Map en memoria | Solo Redis, solo memoria |

---

## Especificaciones de Features Implementadas

### CHANNEL_CATALOG_SPEC (Implementado 2026-06-18/19)

El catálogo visual de canales reemplazó la sección "Integraciones" de Settings.jsx. Detalles de implementación en `docs/AGENTS_QUICK_REF.md` — sección Estructura de Carpetas, subsección `components/channels/`.

### PLAN_MAESTRO — Fase 2 cierre + Fase 3 completa (Ejecutado 2026-06-03)

El PLAN_MAESTRO fue el plan de implementación de Fase 3 generado el 2026-06-03. Todas las 35 tareas fueron ejecutadas. Fases 3 y 4 cerraron completas. El plan fue supersedido por la documentación de estado en AGENTS_QUICK_REF.md.

### BILLING — Sistema de facturación (Implementado 2026-06-14)

Modelo completo en `docs/BILLING.md`. Tabla `billing_events`, middleware `checkUsageLimits.js`, endpoint `GET /api/tenants/:id/usage`. Planes: Free (1000 msg/mes), Pro (10000 msg/mes), Enterprise (ilimitado).

### ROLES_AND_PERMISSIONS (Implementado 2026-06-04/13)

4 roles: owner, admin, agent, viewer. Middleware `requireRole.js`. UI en Settings.jsx (RoleSelector + MemberRow). Detalle en `docs/ROLES_AND_PERMISSIONS.md`.

---

## Sprints de Refactor y Dev Experience

### Sprint 2A — Refactor Auth (2026-06-19)

- `authService.js` CREADO — extrae business logic de authController.js
- `authController.js` reducido a 7 HTTP handlers (~342 líneas)
- 277/277 tests sin cambios de comportamiento

### Simplificación API Telegram (2026-06-19)

- `PUT /api/telegram/config` acepta solo `{ botToken }` — backend auto-genera secretToken y webhookUrl
- `TelegramPanel.jsx` simplificado a un solo campo

### ngrok auto-detect + webhook auto-registro (2026-06-22)

- Script `dev` en package.json raíz lanza ngrok en paralelo via concurrently
- `detectNgrokUrl()` en index.js consulta localhost:4040/api/tunnels al arrancar
- `autoRegisterTelegramWebhook()` registra el webhook automáticamente si hay botToken configurado

---

## Acción Manual — Rotar contraseña SQL Server (Completado 2026-06-30)

La contraseña del usuario `connex_user` en SQL Server expuesta en el commit `103d271` desde 2026-02-22 fue rotada el 2026-06-30.

- `connex_user` tiene nueva contraseña en SQL Server y en `.env`.
- `git filter-repo` eliminó el patrón de credenciales de los 300 commits. Force push a `github.com/JoseMsD21/CONNEX.git`.
- Conexión TCP/1433 verificada funcional con las nuevas credenciales.

---

## Sprint Fases 6B-6E (2026-06-27)

Commit principal: `9f4eda5` — feat(fase6b): IA Entrenable (KB docs + AI agents) + canal Facebook Messenger.

### Backend — Servicios nuevos

| Archivo | Responsabilidad |
|---------|----------------|
| `backend/src/services/aiAgentService.js` | CRUD de agentes IA por tenant — nombre, systemPrompt, isActive. Patrón dual DB/memoria. |
| `backend/src/services/knowledgeBaseDocumentService.js` | Documentos KB con chunking automático para RAG (Phase 6B). Divide el contenido en chunks de longitud configurable. |
| `backend/src/services/facebookService.js` | Canal Facebook Messenger — sigue el mismo patrón que whatsappService/telegramService: verifyWebhook, processIncomingWebhook, sendMessage, HMAC-SHA256. |
| `backend/src/services/conversationSummaryService.js` | Genera resúmenes IA fire-and-forget al cerrar una conversación. Guarda en `conversations.aiSummary`. |
| `backend/src/services/searchService.js` | Búsqueda full-text vía Meilisearch. No-op si `MEILISEARCH_URL` no está definida — fallback transparente. |
| `backend/src/services/stripeService.js` | Stripe billing: checkout sessions, webhook HMAC, estado de suscripción. |
| `backend/src/services/wompiService.js` | Wompi billing para tenants colombianos: payment links, webhook HMAC-SHA256. |
| `backend/src/services/commentsService.js` | Notas internas de agentes en conversaciones. Soporta `mentions[]` (array de userId). |
| `backend/src/services/campaignService.js` | Campañas bulk WhatsApp: batch de 10 contactos, delay 300ms entre lotes. |
| `backend/src/services/emailService.js` | Canal Email SMTP outbound + IMAP inbound. |
| `backend/src/services/plansService.js` | Catálogo de planes de CONNEX + plan activo del tenant. |
| `backend/src/utils/errorTracker.js` | GlitchTip/Sentry error tracking. No-op si `GLITCHTIP_DSN` no está definida. |
| `backend/src/utils/logger.js` | Logger estructurado con ingesta Axiom. No-op si `AXIOM_TOKEN` no está definido. |

### Backend — Controllers y routes nuevos

| Prefijo | Archivo de rutas | Controller |
|---------|-----------------|-----------|
| `/api/kb` | `kbRoutes.js` | `knowledgeBaseDocumentController.js` — documents CRUD + ai agents CRUD |
| `/api/facebook` | `facebookRoutes.js` | `facebookController.js` — verifyWebhook, receiveWebhook, getConfig, saveConfig, sendReply |
| `/api/channels/email` | `emailRoutes.js` | `emailController.js` — getConfig, saveConfig, sendEmail |
| `/api/campaigns` | `campaignRoutes.js` | `campaignController.js` — listCampaigns, createCampaign, sendCampaign, getCampaignStats, deleteCampaign |
| `/api/search` | `searchRoutes.js` | `searchController.js` — GET /api/search?q=&index= |
| `/api/chat` (ampliado) | `commentsRoutes.js` | `commentsController.js` — getComments, addComment, deleteComment |
| `/api/billing` | `billingRoutes.js` | `billingController.js` — trial-status, checkout, subscription, webhook Stripe, wompi/link, wompi/webhook, plans, cancel |

### Backend — Archivos modificados

- `backend/src/services/aiService.js` — `appendDocumentChunkContext()`: enriquece el system prompt del pipeline IA con chunks relevantes de `kb_documents` (RAG Phase 6B). Agregados proveedores: Groq (`llama-3.1-70b-versatile`), Cloudflare Workers AI, Google Gemini Flash (`gemini-1.5-flash`). `AI_DEFAULTS_BY_PLAN` define modelo por defecto según plan.
- `backend/src/services/chatService.js` — dispara `conversationSummaryService.summarize()` fire-and-forget al cerrar una conversación.
- `backend/src/controllers/chatController.js` — nuevo handler `GET /api/chat/conversations/:id/summary`.
- `backend/src/routes/chatRoutes.js` — ruta `/conversations/:id/summary` registrada.
- `backend/src/db/initDb.js` — 6 tablas nuevas: `ai_agents`, `kb_documents`, `document_chunks`, `facebook_channels`, `contact_pipeline`, `conversation_comments`; columnas nuevas: `conversations.aiSummary NVARCHAR(MAX)`, `tenants.stripeCustomerId`, `tenants.stripeSubscriptionId`, `tenants.trialEndsAt`.
- `backend/src/middleware/errorHandler.js` — reporta errores 5xx a GlitchTip vía `errorTracker.js`.
- `backend/src/index.js` — registra `kbRoutes`, `facebookRoutes`, `emailRoutes`, `campaignRoutes`, `searchRoutes`, `commentsRoutes`, `billingRoutes`, `pushRoutes`.
- `backend/package.json` — `stripe@^22.3.0` añadido.

### Frontend — Componentes y servicios nuevos

- `frontend/src/components/ui/AiUsagePanel.jsx` — badge del plan actual, barra de progreso de tokens, CTA de upgrade.
- `frontend/src/services/billingService.js` — cliente de todos los endpoints `/api/billing/*`.
- `frontend/src/services/pipelineService.js` — ampliado con `moveContact()` y `getKanbanBoard()`.

### Frontend — Componentes modificados

- `frontend/src/components/WorkflowBuilder.jsx` — 3 tipos de paso: trigger / condition / action con colores diferenciados; iconos actualizados.
- `frontend/src/components/Settings.jsx` — navegación lateral jerárquica: 4 grupos (General, IA, Canales, Equipo), filtro `adminOnly` por rol.
- `frontend/src/components/ContactContextPanel.jsx` — tabs Info / Historial / Pipeline; brand icons de `react-icons/si`; `ContactStatusBadge` por estado del contacto.

### Seguridad / Multi-tenant

- Guards `ARQU-01` implementados en 10 consumidores de `DEFAULT_TENANT_ID`. Cuando `MULTI_TENANT_STRICT=true` y `tenantId` es `null`, `undefined`, vacío o el centinela `'default'`, se lanza `Error` descriptivo en lugar de exponer datos del tenant centinela.

### Base de Datos — Tablas y columnas nuevas

| Tabla nueva | Columnas clave | Notas |
|-------------|---------------|-------|
| `dbo.ai_agents` | id, tenantId, name, systemPrompt, isActive | Agentes IA configurables por tenant |
| `dbo.kb_documents` | id, tenantId, title, sourceType, sourceUrl, content | Documentos RAG. `sourceType`: text/url/pdf |
| `dbo.document_chunks` | id, documentId, tenantId, chunkIndex, content | Fragmentos para búsqueda semántica RAG |
| `dbo.facebook_channels` | id, tenantId, pageId, pageAccessToken, appSecret, verifyToken, isConnected | `pageAccessToken` y `appSecret` NUNCA en GET |
| `dbo.contact_pipeline` | id, tenantId, contactId, stageId, notes, movedAt | UNIQUE(tenantId, contactId) — pipeline CRM |
| `dbo.conversation_comments` | id, tenantId, conversationId, authorId, content, mentions | Notas internas de agentes |

**Columnas nuevas en tablas existentes:**

| Tabla | Columna nueva | Tipo | Notas |
|-------|--------------|------|-------|
| `conversations` | `aiSummary` | `NVARCHAR(MAX)` | Resumen IA generado al cerrar conversación |
| `tenants` | `stripeCustomerId` | `NVARCHAR(100)` | ID de cliente en Stripe |
| `tenants` | `stripeSubscriptionId` | `NVARCHAR(100)` | ID de suscripción activa en Stripe |
| `tenants` | `trialEndsAt` | `DATETIME2` | Fecha de fin del período de prueba |
| `tenants` | `wompiReference` | `NVARCHAR(100)` | Referencia de pago Wompi (Colombia) |
| `tenants` | `wompiTransactionId` | `NVARCHAR(100)` | ID de transacción aprobada en Wompi |
| `tenants` | `plan` | `NVARCHAR(50) DEFAULT 'trial'` | Plan activo del tenant |

### Tablas de campaña, notificaciones push y email

| Tabla nueva | Columnas clave | Notas |
|-------------|---------------|-------|
| `dbo.campaigns` | id, tenantId, name, channelType, messageTemplate, status, scheduledAt | Campañas bulk — estado: draft/running/completed/failed |
| `dbo.campaign_recipients` | id, campaignId, tenantId, contactId, status, sentAt, errorMessage | Un registro por destinatario + estado de envío |
| `dbo.push_subscriptions` | id, tenantId, userId, endpoint, keys | VAPID Web Push — índice `IX_PushSubscriptions_User` |
| `dbo.email_configs` | id, tenantId, smtpHost, smtpPort, smtpUser, imapHost, imapPort, imapUser | SMTP/IMAP por tenant — `smtpPass`/`imapPass` NUNCA en GET |

### Bugs resueltos en Sprint Fases 6B-6E

| ID | Componente | Descripción | Resuelto |
|----|-----------|-------------|---------|
| BILLING-IA-05B | `aiService.js` | `checkAiTokenBudget` usaba `||` — trataba `limit=0` (sin límite) como falso, bloqueando tenants | 2026-06-27 |
| CANAL-FB-01 | `index.js` | `facebookRoutes` importado pero nunca registrado con `fastify.register()` | 2026-06-27 |
| CANAL-FB-02 | `index.js` | `facebookService.initializeFromDb()` faltaba en el bloque de restauración al arrancar | 2026-06-27 |
| CANAL-IG-01 | `instagramService.js` | Graph API versión v18.0 inconsistente con `facebookService.js` que usaba v20.0 | 2026-06-27 |
| SENTIMENT-01 | `sentimentAnalyzer.js` | Importaba `@anthropic-ai/sdk` directamente — refactorizado a `aiService.generateResponse` | 2026-06-27 |

### Decisiones de arquitectura tomadas en este sprint

- **Multi-proveedor IA**: Groq, Cloudflare Workers AI y Google Gemini Flash añadidos como alternativas configurables al lado de Claude (Anthropic) y OpenAI. El dispatcher central `dispatchToProvider()` en `aiService.js` selecciona el proveedor según `tenantConfig.aiProvider`.
- **Wompi vs Stripe**: Stripe para tenants internacionales; Wompi para Colombia (PSE/Nequi). Ambos coexisten bajo `/api/billing`.
- **Web Push nativo**: VAPID keys + `web-push` npm — sin Firebase Cloud Messaging. Requiere `VAPID_PUBLIC_KEY` + `VAPID_PRIVATE_KEY` en `.env`.
- **Meilisearch fetch-only**: El servicio de búsqueda usa `fetch` nativo en vez del SDK oficial para mantener la dependencia mínima. Completamente opcional vía `MEILISEARCH_URL`.
- **GlitchTip lazy-require**: `errorTracker.js` importa `@sentry/node` con `require()` dentro del `init()` para que el servidor no falle si el paquete no está instalado y `GLITCHTIP_DSN` no está definida.
- **Fire-and-forget para IA no crítica**: Los resúmenes de conversación (`conversationSummaryService`) y los logs remotos (`logger.js` → Axiom) se ejecutan con `setImmediate` / `Promise` sin `await` para no bloquear el response HTTP.

---

## BILLING-IA-08 — BYOK para Enterprise (Completado 2026-06-29)

**Commit:** `06c6299`

### Qué se implementó

Soporte para que tenants con `plan='enterprise'` configuren su propia API key de Anthropic (Bring Your Own Key). La key se almacena cifrada con AES-256-CBC; nunca se devuelve en texto plano en ningún endpoint GET.

| Archivo | Cambio |
|---------|--------|
| `backend/src/utils/cryptoUtils.js` | **Nuevo.** AES-256-CBC con IV aleatorio de 16 bytes (crypto nativo Node.js). Formato: `iv_hex:ciphertext_hex`. Exporta `encryptApiKey(plaintext)` y `decryptApiKey(ciphertext)`. Si `ENCRYPTION_KEY` no está definida lanza Error inmediatamente; si el descifrado falla lanza Error descriptivo. |
| `backend/src/db/initDb.js` | `migrateAiConfigsCustomApiKey(pool)` agrega `customApiKey NVARCHAR(500) NULL` a `ai_configs` con `IF NOT EXISTS` (zero-downtime). Fallback en memoria incluye `customApiKey: null`. |
| `backend/src/services/aiService.js` | `resolveAnthropicClient(customApiKey)`: si el tenant tiene `customApiKey` la descifra y la usa; si falla cae al cliente global. `DEFAULT_AI_CONFIG` incluye `customApiKey: null`. `upsertAiConfigInDb` maneja el campo en UPDATE e INSERT. |
| `backend/src/controllers/aiController.js` | `GET /api/ai/config` devuelve `hasCustomKey: true/false` (nunca el ciphertext). `PUT /api/ai/config` acepta `customApiKey` opcional: `undefined` no toca el campo; `null` o `''` borra la key (guarda NULL); string valida `plan='enterprise'`, cifra y guarda. 403 si plan distinto de enterprise. 500 si `ENCRYPTION_KEY` no definida. |
| `frontend/src/components/Settings.jsx` | Panel BYOK en sección IA, visible solo para `plan='enterprise'`. Input tipo password con toggle Eye/EyeOff. Si `hasCustomKey: true` muestra placeholder `"••••••••••••••••"`. Botones "Guardar key" y "Eliminar key". Hook `useBillingPlan()` consulta `GET /api/billing/plan` como fuente de verdad del plan. |
| `backend/.env.example` | Variable `ENCRYPTION_KEY=` documentada con comandos de generación. |

### Regla de seguridad aplicada

`customApiKey` nunca se devuelve en texto plano ni como ciphertext en ningún GET. El endpoint solo devuelve `hasCustomKey: boolean`. La columna en DB se trata con la misma política que `passwordHash` y `tokenHash`.

---

## COMP-01 — AI Agent: Acciones estructuradas configurables (Completado 2026-07-11)

**Origen:** `docs/PENDING.md` → Backlog de Sprints, orquestado por `pm--orchestrator--connex` con `db--admin--connex`, `backend--dev--connex`, `ia--specialist--connex`, `frontend--dev--connex` y `qa--tester--connex`.

### Qué se implementó

Cada AI Agent (`aiAgentService.js`) puede tener hasta 5 acciones estructuradas configurables — `close_conversation`, `assign_to_agent`, `update_lifecycle`, `update_tags`, `add_internal_comment` — cada una con su propio toggle `isEnabled` e instrucciones en texto libre. Cuando el agente activo del tenant tiene al menos una acción habilitada, `aiPipeline.js` le pide al LLM que decida (con un prompt de decisión separado del de respuesta) si el mensaje entrante amerita ejecutar alguna, y la ejecuta reusando los services ya existentes del proyecto — nunca lógica nueva de negocio.

| Archivo | Cambio |
|---------|--------|
| `backend/src/db/migrations/008_ai_agent_actions.sql`, `backend/src/db/initDb.js` | **Nuevo.** Tabla `dbo.ai_agent_actions` (una fila por `agentId` + `actionType`, `UNIQUE(agentId, actionType)`, `FK` con `ON DELETE CASCADE` a `ai_agents`). Columna `ai_agents.updatedAt` agregada (faltaba) para desempatar de forma determinística si hay más de un agente `isActive=1` por tenant. |
| `backend/src/config/constants.js` | **Nuevo.** `ACTION_TYPES` (los 5 tipos) y `MAX_ACTION_INSTRUCTIONS_LENGTH` (2000), compartidos entre `kbRoutes.js`, `knowledgeBaseDocumentController.js` y `aiAgentService.js` — un solo lugar para cambiar el enum. |
| `backend/src/services/aiAgentService.js` | `getAgentActions()`, `getActiveAgent()` (regla: solo un agente activo por tenant — activarlo desactiva a los demás) y `upsertAgentActions()` (upsert por `actionType`, nunca borra ni resetea acciones omitidas del payload). `createAgent`/`updateAgent`/`getAgents` devuelven siempre `actions[]` con las 5 entradas materializadas (default `isEnabled:false`), tanto en modo SQL Server como en fallback en memoria. |
| `backend/src/utils/aiActionDecider.js` | **Nuevo.** Construye el prompt de decisión (acciones habilitadas + instrucciones del tenant + listas cerradas de etapas/etiquetas cuando aplica) y parsea la respuesta del LLM. Umbral de confianza `0.6` — por debajo se descarta como si no hubiera acción. Nunca lanza excepción: cualquier fallo colapsa a `null`. |
| `backend/src/utils/aiActionExecutor.js`, `backend/src/utils/textMatchHelper.js` | **Nuevos.** Ejecutan la acción decidida delegando en `chatService`, `assignmentService`, `pipelineService`, `tagsService` y `commentsService` ya existentes — el LLM nunca inventa un `memberId` ni crea una etapa/etiqueta nueva; si `targetName` no matchea ninguna existente (case-insensitive), la acción es un no-op no bloqueante. `close_conversation` y `assign_to_agent` son bloqueantes (cortan el turno, no se genera respuesta de texto); las otras tres no lo son. |
| `backend/src/utils/aiPipeline.js` | Nueva etapa `runAgentActionStage()` entre la evaluación de workflows y la búsqueda RAG — corre incluso con `autoReplyEnabled=false`. Si el agente activo tiene `systemPrompt`, reemplaza (no concatena) el de `ai_configs`. Acción bloqueante ejecutada → alerta a Slack (`slackAlertService`, no-op si no hay webhook configurado) + `aiService.logInteraction` con `wasEscalated:true`, y emite `aiActionExecuted` por Socket.IO a la room `tenant:{tenantId}:conversation:{id}`. |
| `frontend/src/components/settings/AgentActionsEditor.jsx` | **Nuevo.** Lista fija de 5 acciones (orden idéntico a `ACTION_TYPES`) con toggle + textarea animada (Framer Motion), contador de caracteres y validación de límite antes de poder guardar. |
| `frontend/src/components/settings/AgentFormModal.jsx`, `KbAgentsTab.jsx`, `kbTrainingHelpers.jsx`, `KnowledgeBaseTraining.jsx` | El banner "vista previa" de la pestaña Agentes IA (que decía que los agentes no respondían conversaciones reales) se reemplazó por `AgentsInfoBanner`/`AgentStatusBanner`, ya que ahora sí ejecutan acciones reales. |

### Bug de consistencia encontrado y corregido durante QA

En `createAgent`/`updateAgent` de `aiAgentService.js`, el `return` del bloque `try` de modo SQL Server no esperaba (`await`) la promesa de `attachActions()` — un rechazo ahí escapaba del `try/catch` local y abortaba al controller como 500 en vez de caer al fallback en memoria, rompiendo la garantía de fallback obligatoria del proyecto. El mismo patrón se verificó y confirmó correcto en `runAgentActionStage()` de `aiPipeline.js`. Corregido antes de cerrar la tarea.

### Tests

27 tests nuevos: `aiActionDecider.test.js` (9), `aiActionExecutor.test.js` (10), `aiAgentServiceDbMode.test.js` (3), `aiPipelineActions.test.js` (5) — cubren el caso de escalación citado en el contexto original de la tarea (agente sin match en la KB ejecuta `assign_to_agent`), el umbral de confianza, el modo bloqueante/no-bloqueante, el fallback en memoria y la no-destrucción de acciones omitidas en un update parcial. Verificado en directo: `npm test` backend → **661/661 pass**, `npm test` frontend → **59/59 pass**.

### Decisión de diseño

El `systemPrompt` del agente activo **reemplaza** (no concatena) el de `ai_configs` — un agente publicado es una persona completa, no un añadido al prompt general del tenant. La decisión de qué acción ejecutar usa una llamada LLM separada de la de generación de respuesta, con su propio prompt cerrado a JSON — evita que el modelo mezcle texto de cara al cliente con la decisión de acción.

---

## COMP-02 — Knowledge Base: Ingesta por crawler de sitio web (Completado 2026-07-13)

**Origen:** `docs/PENDING.md` → Backlog de Sprints — Paridad Competitiva respond.io, orquestado por `pm--orchestrator--connex` con `db--admin--connex`, `backend--dev--connex`, `frontend--dev--connex`, `code--reviewer--connex` (hallazgo SSRF) y `qa--tester--connex`.

**Commit:** `d103950` — "feat: agregar crawler de sitio web, persona IA, transformacion de borrador y estrategias de asignacion (COMP-02 a COMP-05)" (commit conjunto con COMP-03/04/05) + trabajo adicional sin commitear en el working directory al momento de este cierre: extensión de `backend/test/kbRoutes.test.js` y `backend/test/websiteCrawler.test.js` por `qa--tester--connex`, y el fix de SSRF en `websiteCrawler.js` por `code--reviewer--connex`.

### Qué se implementó

Nueva fuente de tipo `website` para la Knowledge Base: el owner/admin da una URL raíz (o un `sitemap.xml`), el backend la crawlea de forma asíncrona hasta `maxDepth` páginas de profundidad respetando include/exclude globs, y cada página encontrada se indexa como un `kb_documents` normal (mismo chunking RAG que ya usa la ingesta manual).

| Archivo | Cambio |
|---------|--------|
| `backend/src/db/migrations/009_competitive_parity_comp02_comp03_comp05.sql`, `backend/src/db/initDb.js` | **Nuevo.** Tabla `dbo.kb_website_sources` (`id`, `tenantId`, `sourceUrl`, `maxDepth` default 3, `includeGlobs`/`excludeGlobs` JSON, `resyncSchedule` `'never'\|'daily'\|'weekly'`, `status` `'pending'\|'in_progress'\|'completed'\|'failed'`, `jobId`, `lastError`, `lastSyncedAt`, `pagesIndexed`) + columna `kb_documents.websiteSourceId` (NULL para documentos `'text'\|'url'\|'pdf'`). Sin FK real en ninguna dirección — el borrado/resincronización en cascada lo maneja el service en transacción manual, mismo criterio que `document_chunks`. |
| `backend/src/utils/websiteCrawler.js` | **Nuevo.** Crawler zero-dependency (fetch nativo de Node 18+ + regex, sin cheerio/jsdom/xml2js — mantiene la convención de cero dependencias nuevas en `utils/`). `MAX_PAGES_PER_CRAWL=50`, BFS con control de `maxDepth` y set de visitados, glob matcher propio (`globToRegex`) para include/exclude, parseo de `sitemap.xml` por regex (`<loc>` tags), extracción de texto/título también por regex. Fault-isolation por página: una página rota nunca aborta el crawl completo. |
| `backend/src/utils/websiteCrawler.js` — `assertSafeToFetch()` | **Protección SSRF agregada por `code--reviewer--connex`.** Antes de cualquier `fetch` (creación de la fuente y cada hop del crawl) rechaza protocolos distintos de `http(s)`, `localhost`, e IPs privadas/loopback/link-local/metadata de nube (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `127.0.0.0/8`, `169.254.0.0/16` — incluye `169.254.169.254`, el endpoint de metadata que filtra credenciales IAM en AWS/Azure/GCP) tanto para IPs literales como resueltas por DNS. Riesgo residual documentado: no protege contra DNS rebinding entre el check y el fetch real, ni re-valida redirects por hop — aceptado como riesgo residual para una feature restringida a owner/admin. |
| `backend/src/services/kbWebsiteSourceService.js` | **Nuevo.** CRUD dual DB/memoria de `kb_website_sources`. Borrado transaccional en cascada (chunks → documents → source row) en modo DB, mismo patrón que `deleteDocumentAndChunksInDb`. Registra el job `kb:crawl-website` vía `jobQueue.js` (`registerWorker`, mismo patrón que `reportsService.js`'s `report:generate`) — el handler crawlea, indexa cada página encontrada como `kb_documents` y actualiza `status`/`pagesIndexed`/`lastSyncedAt`/`lastError` en la fuente. |
| `backend/src/jobs/kbResyncScheduler.js` | **Nuevo.** Scheduler horario (`setInterval`, mismo patrón que `slaBreachChecker.js`) que re-encola `kb:crawl-website` para fuentes con `resyncSchedule` `daily`/`weekly` cuyo `lastSyncedAt` superó el umbral (24h/7 días) o nunca se sincronizaron. Skip con warning si `db.isConfigured=false` — feature cross-tenant DB-backed sin equivalente en memoria, la siguiente ejecución reintenta sola. Registrado en `backend/src/index.js`. |
| `backend/src/services/knowledgeBaseDocumentService.js` | `addDocument()` acepta `websiteSourceId` opcional (NULL por defecto, sin cambio de comportamiento para la ingesta manual existente); `deleteDocumentsByWebsiteSourceId()` nuevo, usado por el modo memoria de `kbWebsiteSourceService.deleteWebsiteSource()`. |
| `backend/src/routes/kbRoutes.js`, `backend/src/controllers/knowledgeBaseDocumentController.js` | Endpoints nuevos: `GET /api/kb/website-sources`, `POST /api/kb/website-sources`, `DELETE /api/kb/website-sources/:id` — lectura abierta a todo miembro del tenant, escritura solo owner/admin (`requireRole`, SEC-KB-01, mismo criterio que documents/agents). Schema Fastify valida `maxDepth` (0-10), `includeGlobs`/`excludeGlobs` (máx 20 items, 200 chars c/u), `resyncSchedule` (enum cerrado). |
| `frontend/src/components/settings/AddDocumentModal.jsx` | Extendido con un tercer modo "Sitio web" (toggle de 3 opciones: texto / archivo / sitio web). |
| `frontend/src/components/settings/KbWebsiteSourcesSection.jsx` | **Nuevo.** Tabla de fuentes con badges de estado (`pending`/`in_progress`/`completed`/`failed`) y polling cada 4s mientras haya al menos una fuente `pending`/`in_progress`. |
| `frontend/src/hooks/useKbWebsiteSources.js` | **Nuevo.** CRUD + polling condicional, mismo patrón de `isMountedRef` que `useKbDocuments.js`. |
| `frontend/src/services/knowledgeBaseTrainingService.js` | Extendido con `kbWebsiteSourcesService` (`listWebsiteSources`, `createWebsiteSource`, `deleteWebsiteSource`). |

### Bug encontrado y corregido en el mismo commit

`extractLinks()` de `websiteCrawler.js` no rechazaba hrefs con esquema vacío (ej. `"://foo"`) — `new URL(href, baseUrl)` los resuelve silenciosamente como ruta relativa del mismo dominio en vez de lanzar, dejando que un href malformado entrara a la cola de crawl como una URL falsa del mismo dominio. Corregido con el patrón `HAS_EMPTY_SCHEME` que descarta esos hrefs antes de intentar resolverlos.

### Tests

`backend/test/websiteCrawler.test.js` — 33 tests (incluye los 10 nuevos de `assertSafeToFetch()` agregados por `code--reviewer--connex`: protocolos no-http(s), IPs privadas/loopback/link-local/metadata por literal e IPv4/IPv6 resuelta por DNS). `backend/test/kbRoutes.test.js` extendido por `qa--tester--connex` a 23 tests para cubrir `website-sources` (aislamiento multi-tenant, 403 para rol `agent` en escritura, 404 en doble delete). Verificado en directo: `npm test` backend → **719/719 pass**.

---

## COMP-03 — AI Suggestions: Persona configurable + fallback a conocimiento general (Completado 2026-07-13)

**Origen:** `docs/PENDING.md` → Backlog de Sprints — Paridad Competitiva respond.io, orquestado por `pm--orchestrator--connex` con `db--admin--connex`, `ia--specialist--connex`, `frontend--dev--connex` y `qa--tester--connex`.

**Commit:** `d103950` (commit conjunto con COMP-02/04/05) + tests de QA (`backend/test/aiPersonaAndFallback.test.js`) sin commitear al momento de este cierre.

### Qué se implementó

`aiSuggestionsService.js` (ya generaba 3 sugerencias de respuesta con RAG + historial desde Fase 3 Sprint 5) gana 3 controles configurables por tenant: una "persona" de marca en texto libre antepuesta al prompt, un toggle para permitir que la IA responda con conocimiento general cuando no hay match en la KB (en vez de negarse), y un toggle para usar las respuestas rápidas del tenant como fuente adicional de contexto.

| Archivo | Cambio |
|---------|--------|
| `backend/src/db/migrations/009_competitive_parity_comp02_comp03_comp05.sql` | 3 columnas nuevas en `dbo.ai_configs`: `aiPersona NVARCHAR(2000) NULL`, `allowGeneralKnowledge BIT NOT NULL DEFAULT 1`, `useQuickRepliesAsSource BIT NOT NULL DEFAULT 0`. |
| `backend/src/services/aiService.js` | `DEFAULT_AI_CONFIG`, `getAiConfig`, `saveAiConfig`, la deserialización de filas DB y `upsertAiConfigInDb` (UPDATE + INSERT) extendidos con los 3 campos nuevos. |
| `backend/src/controllers/aiController.js`, `backend/src/routes/aiRoutes.js` | `ALLOWED_CONFIG_FIELDS` (controller) y el schema Fastify de `PUT /api/ai/config` (`aiPersona` maxLength 2000, `allowGeneralKnowledge`/`useQuickRepliesAsSource` boolean) extendidos. `omitSensitiveFields()` del `GET` también expone los 3 campos. |
| `backend/src/services/aiSuggestionsService.js` | `buildPersonaBlock(aiPersona)` antepone la persona al prompt del sistema si existe (retorna `''` si no hay persona configurada — sin cambio de prompt para tenants que nunca la usaron). `resolveQuickRepliesContext()` + `buildQuickRepliesBlock()` inyectan las quick replies del tenant como bloque `<QUICK_REPLIES>` adicional cuando `useQuickRepliesAsSource=true` (lookup nunca lanza — un fallo continúa sin ese contexto). `returnNoKnowledgeFallback()` devuelve la sugerencia fija `NO_KNOWLEDGE_FALLBACK_MESSAGE` ("no tengo información suficiente...") **sin llamar al LLM** cuando `allowGeneralKnowledge=false` y no hay match en la KB — el intento se sigue registrando en `ai_interactions` para no perder visibilidad en analytics. |
| `frontend/src/components/views/Settings.jsx` (`AiConfigPanel`) | Textarea de persona + 2 toggles nuevos, reutilizando el `handleToggle` genérico ya existente en el panel. |

### Tests

`backend/test/aiPersonaAndFallback.test.js` — 7 tests nuevos de `qa--tester--connex` (persona antepuesta al prompt, quick replies inyectadas solo con el toggle activo, fallback sin llamada al LLM cuando `allowGeneralKnowledge=false` y KB vacía, comportamiento default sin cambios). Verificado en directo: `npm test` backend → **719/719 pass**.

### Decisión de diseño

Con los 3 campos en su valor default (`aiPersona=null`, `allowGeneralKnowledge=true`, `useQuickRepliesAsSource=false`) el prompt generado es **idéntico byte-por-byte** al de antes de COMP-03 — verificado por el implementador con comparación de strings. Ningún tenant existente cambia de comportamiento sin acción explícita.

---

## COMP-04 — Composer: Acciones rápidas de IA (AI Prompts) (Completado 2026-07-13)

**Origen:** `docs/PENDING.md` → Backlog de Sprints — Paridad Competitiva respond.io, orquestado por `pm--orchestrator--connex` con `backend--dev--connex`, `frontend--dev--connex` y `qa--tester--connex`.

**Commit:** `d103950` (commit conjunto con COMP-02/03/05) + tests de QA (`backend/test/aiTransformDraft.test.js`, 4 tests nuevos en `Inbox.test.jsx`) sin commitear al momento de este cierre.

### Qué se implementó

4 botones inline en el compositor del chat que aplican una transformación de IA al borrador actual: cambiar tono, traducir, corregir gramática, simplificar — igual que el equivalente de respond.io, operando sobre el texto antes de enviarlo, por lo que aplica a cualquier canal ya conectado (WhatsApp, Telegram, Instagram, Facebook, Email).

| Archivo | Cambio |
|---------|--------|
| `backend/src/routes/aiRoutes.js`, `backend/src/controllers/aiController.js` | Endpoint nuevo `POST /api/ai/transform-draft` — body `{ text, transformType }`, `transformType` es un enum cerrado (`change_tone`\|`translate`\|`fix_grammar`\|`simplify`) validado tanto por el schema Fastify como por el controller. Throttle de 1500ms con un `Map` dedicado (`transformThrottleMap`, separado del `suggestionThrottleMap` de `suggest-reply` para que no compitan por la misma ventana). Rate limit reutilizado del de `suggest-reply` (20 req/IP/min) por el mismo perfil de costo (llamada directa al LLM). |
| `backend/src/services/aiService.js` | `transformDraftText(text, transformType, tenantConfig)` nueva — reusa `generateResponse()` ya existente (sin reimplementar proveedores) con `TRANSFORM_PROMPTS`, un mapa de 4 templates cortos, uno por `transformType`. |
| — | Respuesta: `{ success, transformedText, timestamp }` a nivel superior (`timestamp` lo agrega `sendSuccess()` automáticamente — convención del proyecto, nunca anidado bajo `data`), con `throttled: true` agregado solo cuando la llamada cae dentro de la ventana de throttle (en ese caso `transformedText: null`). |
| `frontend/src/components/views/Inbox.jsx` | Toolbar `DraftTransformToolbar` — 4 botones icon-only (`Wand2`/`Languages`/`SpellCheck`/`Minimize2` de lucide-react) sobre el input del compositor. |
| `frontend/src/hooks/useTransformDraft.js` | **Nuevo.** Throttle cliente adicional de 1500ms (`TRANSFORM_CLIENT_THROTTLE_MS`) para no golpear la red en clic-spam antes de que el request salga; expone `{ transforming, transformError, applyTransform }`. |
| `frontend/src/services/aiSuggestionsService.js` (frontend) | Extendido con `transformDraft(text, transformType)` → `POST /api/ai/transform-draft`. |

### Tests

`backend/test/aiTransformDraft.test.js` — 10 tests en runtime (6 fijos de auth/validación/happy-path + 4 generados por loop, uno por cada `transformType` válido) de `qa--tester--connex`. 4 tests nuevos en `frontend/src/components/views/Inbox.test.jsx`. Verificado en directo: `npm test` backend → **719/719 pass**, frontend → **75/75 pass**.

---

## COMP-05 — Asignación: Nuevas estrategias de ruteo (Completado 2026-07-13)

**Origen:** `docs/PENDING.md` → Backlog de Sprints — Paridad Competitiva respond.io, orquestado por `pm--orchestrator--connex` con `db--admin--connex`, `backend--dev--connex`, `frontend--dev--connex` y `qa--tester--connex`.

**Commit:** `d103950` (commit conjunto con COMP-02/03/04) + tests de QA (`backend/test/assignmentStrategies.test.js`) y el fix del bug de `businessHours` descrito abajo, sin commitear al momento de este cierre.

### Qué se implementó

`assignmentService.js` solo asignaba por carga del agente (menos conversaciones abiertas). Se agrega `assignmentStrategy` configurable por tenant, ortogonal a `assignmentMode` existente (`assignmentMode` decide SI se auto-asigna; `assignmentStrategy` decide CÓMO se elige el agente cuando es automático).

| Archivo | Cambio |
|---------|--------|
| `backend/src/db/migrations/009_competitive_parity_comp02_comp03_comp05.sql` | 4 columnas nuevas en `dbo.tenant_assignment_config`: `assignmentStrategy NVARCHAR(20) NOT NULL DEFAULT 'load_based'` (`'load_based'\|'round_robin'\|'shift_based'\|'customer_type'\|'language_based'`), `roundRobinLastMemberId`, `newCustomerTeamMemberIds`, `returningCustomerTeamMemberIds` (JSON arrays). Además `tenant_members.languages` (JSON array de códigos ISO 639-1, ej. `["es","en"]`) y `contacts.language` (`NVARCHAR(10)`, no existía ninguna columna de idioma en `contacts` hasta esta migración). |
| `backend/src/services/assignmentService.js` | `selectAgentByStrategy()` — dispatcher + un helper por estrategia: `selectRoundRobinAgent` (rota alfabéticamente por `memberId` desde `roundRobinLastMemberId`) + `persistRoundRobinPointer` (UPDATE de una sola columna, nunca compite con un guardado de config completo); `selectShiftBasedAgent` vía `isWithinBusinessHours()` de `businessHoursHelper.js` (fuera de horario, la conversación va a la cola de espera aunque haya agentes online); `isNewContact`/`getConversationPrimaryContactId` para `customer_type` (nuevo = sin `primaryContactId` o sin otra conversación previa); `filterCandidatesByLanguage`/`getContactLanguage` para `language_based`. `load_based` (default) sigue siendo exactamente el algoritmo original, sin cambio de comportamiento. `customer_type` y `language_based` degradan intencionalmente a `load_based` en modo memoria (documentado en código) — sin SQL Server no hay historial de conversaciones ni idioma de contacto que inspeccionar; nunca deja una conversación sin asignar. |
| `frontend/src/components/views/Settings.jsx` | Nuevo item de navegación "Asignación" (grupo `workspace`, `adminOnly: true`, ícono `GitBranch`). |
| `frontend/src/components/settings/AssignmentStrategyTab.jsx` | **Nuevo.** Selector de las 5 estrategias con descripción de cada una + configuración específica (equipos de nuevos/recurrentes para `customer_type`; aviso "próximamente" para `language_based`, ver deuda técnica abajo). |
| `frontend/src/services/assignmentConfigService.js` | **Nuevo.** `getAssignmentStrategyConfig`/`saveAssignmentStrategyConfig` contra el endpoint ya existente `GET/PUT /api/tenants/:id/assignment-config` — archivo separado de `businessHoursService.js` a propósito: cada uno posee su propio slice de esa config sin conocer los campos del otro. |

### Bug real encontrado por QA y corregido por el orquestador

`businessHours` se guardaba/leía como **string JSON crudo** en `tenant_assignment_config` sin parsear a objeto antes de pasarlo a `isWithinBusinessHours()`. Como esa función indexa por nombre de día (`businessHours['monday']`), un string siempre devolvía `undefined` → `isWithinBusinessHours()` devolvía **siempre `false`** para cualquier tenant con horario real configurado. Esto rompía silenciosamente dos cosas:

1. El auto-reply "fuera de horario" **ya existente** en los 4 controllers de canal (whatsapp/telegram/instagram/facebook) — el mensaje de fuera de horario se enviaba 24/7 en vez de solo fuera de horario.
2. La nueva estrategia `shift_based` de COMP-05, que quedaba inservible (nunca asignaba dentro de horario).

**Fix:** `safeParseBusinessHours()`/`serializeBusinessHoursForStorage()` nuevas en `assignmentService.js`, aplicadas en `deserializeAssignmentConfigRow`, en el branch de memoria de `getAssignmentConfig`, y en `updateAssignmentConfigInDb`. Verificado end-to-end por el orquestador (script de verificación manual en modo memoria forzado, confirmando que `isWithinBusinessHours` pasó de `true` incorrecto a `false` correcto con todos los días deshabilitados, y que una actualización parcial no relacionada no corrompe el valor). Backend 709/709 → **719/719** tras este fix + los tests de `code--reviewer--connex`.

### Tests

`backend/test/assignmentStrategies.test.js` — 8 tests nuevos de `qa--tester--connex`. Verificado en directo: `npm test` backend → **719/719 pass**.

### Deuda técnica registrada (no bloqueante)

El endpoint de `tenant_members` (`tenantMembersController.js`) todavía no expone/acepta `languages[]` en lectura/escritura — la columna ya existe en el schema y `assignmentService.js` ya la usa internamente para `language_based`, pero `AssignmentStrategyTab.jsx` solo muestra un aviso "próximamente" en vez de un selector funcional de idiomas por agente. Registrado en `docs/PENDING.md` → "Deuda Técnica Activa" como `DEUDA-COMP05-01`.

---

## DEUDA-COMP05-02 — `PUT /api/tenants/:id/assignment-config` restringido a owner/admin (Completado 2026-07-13)

**Origen:** hallazgo de `code--reviewer--connex` durante el cierre de `COMP-05` — `backend/src/routes/assignmentRoutes.js` (archivo preexistente) usaba `preHandler: [auth, resolveTenant]` sin `requireRole` en el `PUT` de `/tenants/:tenantId/assignment-config`, permitiendo que cualquier rol autenticado del tenant (incluido `agent`) reconfigurara `assignmentStrategy`, `businessHours` y las listas `newCustomerTeamMemberIds`/`returningCustomerTeamMemberIds`. Presentado al usuario como decisión de producto (no corregido de forma unilateral); el usuario confirmó restringirlo.

### Qué se implementó

`backend/src/routes/assignmentRoutes.js`: nuevo `adminPreHandler = [auth, resolveTenant, requireRole(['owner', 'admin'])]`, aplicado solo al `PUT` de `/tenants/:tenantId/assignment-config` — el `GET` se mantiene abierto a cualquier miembro del tenant, mismo patrón que el resto de configuración sensible del proyecto (KB/IA, ver `SEC-KB-01`).

### Verificación

El usuario de test por defecto (`testuser@connex.test`) ya tiene membresía `owner` (`buildApp.js` helper), por lo que ningún test existente necesitó cambios. `npm test` backend → **719/719 pass**, verificado en directo, sin regresión.

---
