# CONNEX — Pendientes y Backlog

> **Propósito:** Solo tareas futuras, deuda técnica activa y próximos pasos.
> El historial de lo resuelto está en `docs/COMPLETED.md`.
> **Última actualización:** 2026-07-08 — Sprints **VISUAL-04** (Dashboard: Transiciones y Micro-interacciones) y **VISUAL-05** (Loading States Expresivos, ver sección "Sprints de Identidad Visual y Experiencia de Usuario" abajo) completados y commiteados en `7016def` (22 archivos, +407/-82): `AnimatePresence`/`motion.div` en las transiciones de vista de `Dashboard.jsx`, `useAutoAnimate()` en listas de `Inbox.jsx`/`Contacts.jsx`/`Pipeline.jsx`/`Campaigns.jsx`, drawer móvil de `Sidebar.jsx` migrado de clases Tailwind a `motion.aside` + spring, nuevo `ui/Spinner.jsx` (variants dots/ring/pulse) y `ui/SkeletonRow.jsx`/`SkeletonBlock.jsx` reemplazando los "Cargando..." en texto plano en 13 componentes. `npx vitest run` en `frontend/` → **54/54 tests pass, 7/7 archivos**, sin regresión (verificado 3 veces de forma independiente durante la implementación, 1 vez más por `tech--writer--connex` al documentar). **`DEUDA-FRONT-SIDEBAR-01` cerrado formalmente** — ver "Deuda Técnica" abajo: el archivo commiteado en `7016def` es el mismo que generó la duda de QA (mismos comentarios `SIDEBAR_DRAWER_*`/`VISUAL-04`), confirmado con `<motion.aside` (línea 116) cerrando en `</motion.aside>` (línea 262) y `Sidebar.test.jsx` en 5/5 pass. Con VISUAL-03 ya cerrado por otra sesión (commit `452a61d`, documentado en `2b2da9f`), los sprints VISUAL-01 a VISUAL-05 quedan completos — siguiente sprint: **VISUAL-06** (Landing avanzada, sin dependencias bloqueantes).
> **Actualización anterior:** 2026-07-08 — Mesa de trabajo de 3 agentes (`seguridad--connex`, `arquitecto--connex`, `tech--writer--connex`): **`SEC-AUDIT-05`** (checklist visual de password en `Login.jsx` desalineado con la política real, cosmético) y **`AUDIT-SEC-06`** (nuevo, MEDIO — `POST /api/auth/register` no invocaba `validatePasswordPolicy()`, permitía cuentas con password de 1 carácter) cerrados y verificados. **Veredicto formal conjunto de `AUDIT-MT-BLOCKER`:** `seguridad--connex` + `arquitecto--connex` firmaron que el código de `MULTI_TENANT_STRICT=true` está arquitectónicamente listo (1 recomendación no bloqueante: `.statusCode = 400` en los 6 throws fail-fast antes del soak de staging G-08) — la **activación real sigue bloqueada**, sin cambios, por los criterios G-03 a G-10. También se formalizó la regla `omitFields()` como obligatoria en `.claude/rules/reglas-backend-connex.instructions.md`. `npm test` backend → **606/606 pass** (creció de 593 por trabajo no relacionado de otras sesiones en paralelo). **Hallazgo reportado por `qa--tester--connex`, resuelto en la actualización de arriba:** posible regresión JSX en `Sidebar.jsx` — ver "Deuda Técnica" abajo (`DEUDA-FRONT-SIDEBAR-01`). Detalle completo en `docs/COMPLETED.md`.
> **Actualización anterior (2):** 2026-07-07 — **Conocimiento Base Entrenable: CERRADA formalmente** (ver "Hallazgos BAJO" → feature ya no huérfana). Las 3 tareas de cierre pendientes (code review, QA end-to-end, actualización de docs) quedaron completadas: `code--reviewer--connex` aprobó el diff completo, `qa--tester--connex` validó el flujo end-to-end (crear/eliminar documento, crear/editar/activar agente), `tech--writer--connex` actualizó `AGENTS_QUICK_REF.md`/`API_REFERENCE.md`/`ROLES_AND_PERMISSIONS.md`/`SECURITY.md`. Nueva pestaña "Base de Conocimiento IA" en Settings, endurecimiento de control de acceso (`SEC-KB-01`: lectura abierta, escritura owner/admin) y defensa adicional de aislamiento multi-tenant en `deleteDocument` (test `QA-KB-01`). Re-verificado en directo por `tech--writer--connex`: `npm test` backend → **593/593 pass**, `npm test` frontend → **54/54 pass**, `npm audit --production` → **0 vulnerabilidades**.
> **Actualización anterior (3):** 2026-07-07 — Sprint **VISUAL-02** (Landing Page Rediseño Completo, ver sección "Sprints de Identidad Visual y Experiencia de Usuario" abajo) completado y verificado: `frontend--dev--connex` implementó, `code--reviewer--connex` aprobó (tras un fix quirúrgico de límite de 30 líneas en `LandingNav.jsx`) y `qa--tester--connex` dio PASS explícito en los 7 puntos de su checklist. `npx vitest run` en `frontend/` → **32/32 tests pass**, misma línea base que VISUAL-01, sin regresión (verificado 4 veces de forma independiente). Siguiente sprint: VISUAL-03 (sin dependencias bloqueantes).
> **Actualización anterior (4):** 2026-07-07 — `AUDIT-SEC-02` (nodemailer con CVEs de SSRF/CRLF injection, ALTO) y `SEC-AUDIT-04` (falta HSTS explícito) cerrados y verificados en cadena por `backend--dev--connex` → `devops--connex` → `seguridad--connex`. `nodemailer` actualizado a `9.0.3`, 0 breaking changes; HSTS explícito agregado en `backend/src/middleware/securityHeaders.js`. `npm test` backend → **589/589 pass**. Detalle completo en `docs/COMPLETED.md`.
> **Actualización anterior (5):** 2026-07-06 — `AUDIT-DEAD-01` cerrado (código muerto): 4 funciones cruft eliminadas (`findCandidateTokens`, `getTransactionStatus`, `isTrialActive`, `getTrialDaysRemaining`), 3 confirmadas como features incompletas y promovidas a `AUDIT-DEAD-02/03/04` (asignación automática sin decremento de carga, IMAP polling sin scheduler, búsqueda Meilisearch sin write-path). `npm test` backend → **568/568 pass**.
> **Actualización anterior (6):** 2026-07-06 — Sprint **VISUAL-01** (Logo + Librerías + Tema Claro/Oscuro, ver sección "Sprints de Identidad Visual y Experiencia de Usuario" abajo) completado y verificado por el orquestador — frontend **32/32 tests pass**. Siguiente sprint: VISUAL-02 (sin dependencias bloqueantes).
> **Pendiente de aprobación humana:** ejecutar `backend/src/scripts/backfillEmailConfigEncryption.js` contra datos reales antes del deploy, y la migración completa de columna `subscriptionPlan`→`plan` en `dbo.tenants` — ver "Decisiones Pendientes de Aprobación Humana" abajo. `MULTI_TENANT_STRICT=true` sigue SIN activarse en ningún entorno real (faltan criterios G-03 a G-10).
> **Fase actual:** Fases 1-5 + Sprint Escalabilidad + Fases 6A-6E + NEG-01/02/03 completados.

---

## Estado del Proyecto

| Fase | Estado |
|------|--------|
| Fases 1-5 | CERRADAS — 100% completas |
| Fase 6A — UX Quick Wins | COMPLETA |
| Fase 6B — IA Multi-proveedor + KB | COMPLETA — Multi-proveedor IA + Conocimiento Base Entrenable (KB) con UI de frontend agregada 2026-07-07 (ver "Hallazgos BAJO" abajo). |
| Fase 6C — Canales + CRM + IA | COMPLETA 2026-06-27 |
| Fase 6D — Campañas + Email + Flujos | COMPLETA 2026-06-27 |
| Fase 6E — Billing + Infra | COMPLETA 2026-06-27 |
| Sprint Escalabilidad y Seguridad | COMPLETO 2026-06-29 — ver conteo real de tests actualizado abajo (AUDIT-2026-07-04) |

> ✅ **AUDIT-2026-07-04 — Conteo de tests verificado tras cierre del bloqueador Multi-Tenant y 5 CRÍTICOS:** ejecución directa confirma **backend: 506 tests, 506 pass, 0 fail** (`npm test`, modo normal) y **backend modo estricto: 16 tests, 16 pass, 0 fail** (`MULTI_TENANT_STRICT=true node --test test/multitenant.test.js`). Frontend: **24 tests, 24 pass, 0 fail** (`npx vitest run`). La discrepancia de `phase4_crm.test.js` (AUDIT-QA-01, 3 tests) y de `Inbox.test.jsx` (AUDIT-QA-02, 2 tests) documentada en la corrección anterior (AUDIT-2026-07-03) ya no se reproduce — ambos archivos pasan al 100% en la verificación directa de hoy. Detalle del cierre del bloqueador MT + 5 CRÍTICOS en `docs/COMPLETED.md`.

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
| `frontend/src/components/landing/LandingNav.jsx` | CTA del nav sigue diciendo "Iniciar Sesión" (decisión de VISUAL-02, no reversión pendiente — spec §4.3) | Ninguna acción de código: es el copy definitivo del nav, no un cambio temporal |
| `frontend/src/components/landing/HeroCtas.jsx` + `CtaBanner.jsx` | Con VISUAL-02 el copy ya es "Comenzar gratis →" (decisión del spec de identidad visual, no reversión del cambio temporal), pero el botón sigue funcionalmente llevando a `/login` vía `onEnter` → `handleEnterLogin` mientras `PUBLIC_REGISTRATION_ENABLED = false` en `Login.jsx:15` | Cuando `PUBLIC_REGISTRATION_ENABLED` pase a `true`, redirigir estos CTAs a `/register` en vez de `/login` |
| `frontend/src/components/landing/DemoVideoModal.jsx` | `DEMO_VIDEO_URL` apunta a `https://www.youtube.com/embed/EXAMPLE_VIDEO_ID` a propósito — nunca resuelve a contenido real (VISUAL-06) | Reemplazar por el ID real del video demo (Loom o YouTube) |
| `frontend/src/components/landing/TestimonialsSection.jsx` | `TESTIMONIALS` son ficticios, reutilizan las 6 empresas placeholder de `ClientLogosBar.jsx` (VISUAL-06) | Reemplazar por testimonios reales cuando existan clientes dispuestos a dar su nombre |
| `frontend/src/components/landing/CaseStudiesSection.jsx` | Casos de éxito con 2 de esas mismas empresas placeholder y métricas de ejemplo (VISUAL-06) | Reemplazar por casos de éxito reales, con logo real de la empresa |
| `frontend/src/components/landing/LandingFooter.jsx` (`RatingBadge`) | Sistema de ratings propio en placeholder "Calificación de clientes — Próximamente", sin número inventado (VISUAL-06) | Activar con el promedio real cuando existan reviews de clientes |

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

> **Sección agregada 2026-07-03 — Auditoría Integral CONNEX.** Hallazgos confirmados con evidencia directa (archivo:línea) por 9 agentes especializados (seguridad, backend, frontend, UX/accesibilidad, BD schema, BD transacciones, calidad, QA end-to-end, contrato API↔frontend) + verificación cruzada del orquestador en los hallazgos más críticos. Ordenados por severidad. Los ítems de seguridad (AUDIT-SEC-*) tienen su detalle completo en `docs/SECURITY.md` → Security Debt.

> ✅ **Bloqueador Multi-Tenant (`AUDIT-MT-BLOCKER`) y 5 hallazgos CRÍTICOS (`AUDIT-CRIT-01` a `05`) + `AUDIT-COLATERAL-01`** — resueltos y verificados 2026-07-04. Detalle completo en `docs/COMPLETED.md` → "Auditoría Integral CONNEX — Cierre de bloqueador Multi-Tenant y 5 hallazgos CRÍTICOS (2026-07-04)". Nota viva: `MULTI_TENANT_STRICT=true` sigue SIN activarse en ningún entorno real (ver "Criterios Go/No-Go" y "Decisiones Pendientes de Aprobación Humana" abajo).

> ✅ **Veredicto formal conjunto de `AUDIT-MT-BLOCKER` — código confirmado arquitectónicamente listo** — cerrado 2026-07-08. `seguridad--connex` y `arquitecto--connex` firmaron el veredicto: SÍ, el código de `MULTI_TENANT_STRICT=true` está listo para producción, con 1 condición no bloqueante (agregar `.statusCode = 400` a los 6 throws fail-fast de `MULTI_TENANT_STRICT` en `contactsService.js:170` y equivalentes en `chatService.js`, `knowledgeBaseService.js`, `reportsService.js`, `workflowsService.js`, `tenantMembersService.js`, antes del soak de staging de G-08, para que el error handler no los reenvíe como 500 genérico a `errorTracker`/GlitchTip). **Esto es solo sobre el código — la ACTIVACIÓN real de `MULTI_TENANT_STRICT=true` sigue bloqueada**, sin cambios, por los criterios G-03 a G-10 de `docs/MULTITENANT_ACTIVATION_CRITERIA.md` (migración de datos del tenant `'default'`, verificación en staging) — responsabilidad de negocio/ops, nada se activó en ningún entorno como parte de esta tarea. Detalle completo en `docs/COMPLETED.md` → "Veredicto formal AUDIT-MT-BLOCKER, cierre de SEC-AUDIT-05/AUDIT-SEC-06 y regla omitFields() formalizada (2026-07-08)".

---

> ✅ **Los 8 Hallazgos 🟠 ALTO** — resueltos y verificados 2026-07-04 (schemas Fastify, HMAC obligatorio en WhatsApp, soft-delete de contactos, contrato `/billing/plans`, convención `sendSuccess`, cobertura de tests Fase 6, rol/paginación en frontend, accesibilidad de modales). Detalle completo en `docs/COMPLETED.md` → "Los 8 hallazgos 🟠 ALTO de la Auditoría Integral 2026-07-03 — cerrados 2026-07-04".

---

> ✅ **Los 14 Hallazgos 🟡 MEDIO** — resueltos y verificados 2026-07-05 (`npm test` backend 563/563, frontend 32/32, sin regresiones). Detalle completo en `docs/COMPLETED.md` → "Auditoría Integral CONNEX — Cierre de CRÍTICO `AUDIT-SEC-01` y 14 hallazgos MEDIO (2026-07-05)". Nota viva: el script de backfill de cifrado de email (`backend/src/scripts/backfillEmailConfigEncryption.js`) sigue **sin ejecutarse contra datos reales** (ver "Decisiones Pendientes de Aprobación Humana" abajo).

---

### 🟢 Hallazgos BAJO (resumen)

> ✅ **6 de 7 resueltos/evaluados 2026-07-05** (N+1 en `sendAllRecipients`, bulk insert de chunks KB, transacción en `deleteDocument`, `getActiveAgent` eliminada, radicado PQR evaluado como riesgo aceptado, discrepancias de `API_REFERENCE.md`). Detalle completo en `docs/COMPLETED.md` → "Auditoría Integral CONNEX — Cierre de los 4 hallazgos BAJO restantes + evaluación de riesgo aceptado/diferido (2026-07-05, tarde)" y "Discrepancias de documentación en `API_REFERENCE.md` corregidas".

> ✅ **Conocimiento Base Entrenable — UI de frontend agregada y CERRADA formalmente** — resuelto 2026-07-07. Nueva pestaña "Base de Conocimiento IA" en Settings (`frontend/src/components/settings/KnowledgeBaseTraining.jsx` + `KbDocumentsTab.jsx`/`KbAgentsTab.jsx`/`AddDocumentModal.jsx`/`AgentFormModal.jsx`), consumiendo `GET/POST/DELETE /api/kb/documents` y `GET/POST/PUT/DELETE /api/kb/agents` vía `useKbDocuments.js`/`useKbAgents.js`/`knowledgeBaseTrainingService.js`. De paso se endureció el control de acceso del backend (`SEC-KB-01`): lectura abierta a cualquier rol del tenant, escritura (crear/editar/borrar documentos y agentes) restringida a `owner`/`admin` vía `requireRole`, y se corrigió `deleteDocument` en `knowledgeBaseDocumentService.js` para verificar `tenantId` antes de borrar (defensa adicional de aislamiento, cubierta por el nuevo test `QA-KB-01` en `multitenant.test.js`). Las 3 tareas de cierre que quedaban pendientes en la sección `product-owner--architect-superior--connex` (code review, QA end-to-end, docs) se completaron — ver detalle abajo. Backend **593/593 pass** (verificado en directo por `tech--writer--connex`, no de segunda mano), frontend **54/54 pass**. Detalle completo en `docs/COMPLETED.md`.

> ✅ **`SEC-AUDIT-05`** (checklist visual de password en `Login.jsx` desalineado con la política real) **y `AUDIT-SEC-06`** (nuevo, MEDIO — `POST /api/auth/register` no aplicaba `validatePasswordPolicy()`, permitía cuentas con password de 1 carácter) — cerrados y verificados 2026-07-08. Nuevo componente `PasswordRequirements` (definido dentro de `frontend/src/components/Login.jsx`, solo activo en el flujo de signup) + nuevo util `frontend/src/utils/passwordPolicy.js` que espeja la política real del backend (8+ caracteres, mayúscula, dígito, carácter especial). Fix de `AUDIT-SEC-06` en `backend/src/controllers/authController.js` → `register()` (línea ~240): se agregó la invocación de `validatePasswordPolicy()` (ya existente en `authService.js`) antes de tocar DB/memoria, mismo patrón que `changePassword`. 3 tests nuevos en `backend/test/auth.test.js`. **Verificación independiente de `qa--tester--connex`** (no solo el autoreporte de seguridad): `node --test test/auth.test.js` → 20/20 pass; `npm test` backend completo → 606/606 pass, 113 suites; prueba manual con inject de Fastify confirmó 400 en caso inválido (sin crear cuenta) y 201 + login inmediato exitoso en happy path; fallback en memoria confirmado explícitamente (`db.isConfigured=false`); `Login.jsx` sin regresión en el flujo de login normal. `Settings.jsx` **NO** fue tocado — tiene su propia implementación local de `checkPasswordRequirements` ya alineada con la política real (duplicación de código conocida), fuera de alcance por tener cambios sin commitear de otro trabajo en curso (Base de Conocimiento Entrenable). **Discrepancia de documentación detectada por QA (no bloqueante):** el conteo histórico "353/353 tests backend" de Fases 1-5 sigue siendo correcto como cifra histórica de esa fase (ver `.claude/rules/roadmap-features-connex.instructions.md`, sin tocar); el número vigente de HOY es **606/606** — corregido en `docs/AGENTS_QUICK_REF.md`. Detalle completo en `docs/COMPLETED.md`.

> ✅ **Regla `omitFields()` formalizada como obligatoria** — decidido y documentado 2026-07-08 por `arquitecto--connex`, tras verificar el patrón real en los 4 controllers de canal (`whatsappController.js:184`, `telegramController.js:130,181`, `instagramController.js:135`, `facebookController.js:156`). La regla ya vive en `.claude/rules/reglas-backend-connex.instructions.md` (párrafo agregado después de la regla de credenciales hardcodeadas) — aplica a cualquier controller de canal nuevo y a cualquier otro controller futuro que exponga configuración con secretos. Sin cambios de código adicionales.

> ✅ **`DEUDA-FRONT-SIDEBAR-01`** (posible regresión JSX en `Sidebar.jsx`, reportada por QA) — **cerrado formalmente 2026-07-08**, no reproducido. El hallazgo de `qa--tester--connex` (sospecha de `<motion.aside>` cerrado como `</aside>`) señalaba el mismo archivo que estaba siendo modificado sin commitear por el sprint VISUAL-04. Con el commit `7016def` ya realizado, se confirmó directamente sobre el archivo commiteado: `<motion.aside` (línea 116) cierra correctamente en `</motion.aside>` (línea 262), y `npx vitest run src/components/Sidebar.test.jsx` → **5/5 pass**. Detalle completo en `docs/COMPLETED.md` → "VISUAL-04 + VISUAL-05".

### DEUDA-CLEANUP-01 — Patrón `cancelled` de cleanup roto en 9 sitios de Settings.jsx

**Prioridad:** 🟢 Baja (no bloqueante, no es regresión)
**Origen:** detectado durante el cierre de Conocimiento Base Entrenable (2026-07-07) — `useKbDocuments.js` y `useKbAgents.js` replican el mismo patrón de cleanup de `useEffect` que ya existía roto en 7 sitios preexistentes de `Settings.jsx` (QuickRepliesPanel, ConversationStatusesPanel, panel de tokens, miembros, horario comercial, notificaciones, plan).
**Descripción:** el flag `cancelled` se setea en el cleanup del `useEffect`, pero como la función que lo lee es `async`, el `setState` dentro del `try/catch/finally` ya se ejecutó antes de que el cleanup pueda prevenir nada — el flag se revisa después del punto donde ya haría falta. No es una regresión (el patrón ya era así en los 7 sitios originales), no bloquea ningún cierre, pero ahora son 9 sitios con el mismo bug latente en vez de 7.
**Acción sugerida (futura, no asignada todavía):** revisar los 9 sitios de una sola vez, usando `AbortController` o comprobando el flag `cancelled` antes del primer `await` en vez de solo en el `finally`.

> ✅ **AUDIT-DEAD-01 — Código muerto detectado** — resuelto y verificado 2026-07-06 (`npm test` backend 568/568). De las 8 candidatas restantes: `findCandidateTokens` y `getTransactionStatus` confirmadas sin caller y eliminadas; `isTrialActive`/`getTrialDaysRemaining` confirmadas cruft (wrappers redundantes de `getTrialStatus`) y eliminadas. `onConversationResolved`/`recalculateAgentLoad`, `pollInbox` e `indexDocument` NO se eliminaron — `product-owner--architect-superior--connex` confirmó que son features incompletas, promovidas abajo a `AUDIT-DEAD-02`, `AUDIT-DEAD-03` y `AUDIT-DEAD-04`. Detalle completo en `docs/COMPLETED.md` → "AUDIT-DEAD-01 — Revisión caso por caso de código muerto restante (2026-07-06)".

> **INFO — impacto cosmético, no funcional:** hay una lista adicional de funciones exportadas pero usadas solo internamente en su propio archivo (`export` innecesario) en `authService.js`, `stripeService.js`, `wompiService.js`, `campaignService.js`, `facebookService.js`, `instagramService.js`, `pqrService.js`, `searchService.js`, `knowledgeBaseDocumentService.js`, `workflowsService.js`, `businessHoursHelper.js`, `cacheManager.js`, `channelBase.js`, `embeddingHelper.js`, `aiService.js`, `apiTokensService.js` — limpieza opcional de bajo impacto, no requiere acción previa a ningún deploy.

### AUDIT-DEAD-02 — Asignación automática: contador de carga nunca se decrementa

**Agente:** `backend--dev--connex`
**Origen:** hallazgo derivado de `AUDIT-DEAD-01` (2026-07-06) — `assignmentService.js:469 onConversationResolved` y `:535 recalculateAgentLoad` no tienen ningún caller, pero `product-owner--architect-superior--connex` confirmó que es un bug de negocio, no cruft.
**Descripción:** `autoAssignConversation` incrementa `agent_capacity.activeConversations` al asignar una conversación nueva, pero nada llama a `onConversationResolved` cuando la conversación pasa a `status='resolved'`. Consecuencia: el contador de un agente solo sube y nunca baja — eventualmente todo agente activo aparece "ocupado" (`currentStatus='busy'`) aunque ya haya cerrado sus conversaciones, y la cola `waiting` nunca se drena automáticamente vía `drainWaitingQueue`.
**Acción:** cablear la llamada a `assignmentService.onConversationResolved(conversationId, tenantId, server)` desde el controller/service que persiste `status='resolved'` en `dbo.conversations` (ej. `chatController`). Considerar también invocar `recalculateAgentLoad(tenantId)` al arranque del servidor para corregir drift acumulado antes de este fix.

### AUDIT-DEAD-03 — Canal Email: polling IMAP sin scheduler

**Agente:** `backend--dev--connex`
**Origen:** hallazgo derivado de `AUDIT-DEAD-01` (2026-07-06) — `emailService.js:227 pollInbox` no tiene ningún caller en producción (solo un test dedicado), pero `product-owner--architect-superior--connex` confirmó que el cifrado de `imapPass` y el test existente indican que el canal de email se diseñó con soporte IMAP entrante, no solo saliente/webhook.
**Descripción:** hoy no existe ningún job en `backend/src/jobs/` que llame `pollInbox(tenantId)` periódicamente (sí existen para SLA y campañas: `slaBreachChecker.js`, `campaignBlockRateChecker.js`). La capacidad de recepción de email por IMAP está implementada pero inalcanzable.
**Acción:** crear `backend/src/jobs/emailInboxPoller.js` con el mismo patrón `setInterval` que los jobs existentes, iterando tenants con `email_configs` de IMAP configurado y llamando `pollInbox(tenantId)`.

### AUDIT-DEAD-04 — Búsqueda global (Meilisearch): falta el write-path

**Agente:** `backend--dev--connex`
**Origen:** hallazgo derivado de `AUDIT-DEAD-01` (2026-07-06) — `searchService.js:96 indexDocument` no tiene ningún caller, pero `product-owner--architect-superior--connex` confirmó que es la mitad faltante de una feature, no cruft.
**Descripción:** `searchController.js` (endpoint `GET /api/search`) y `initDb.js` (bootstrap de índices) sí tienen callers reales, pero ningún service llama a `indexDocument` para poblar los índices de Meilisearch. Resultado: el endpoint de búsqueda responde 200 pero siempre vacío — riesgo de producto (el usuario cree que buscó y no encontró nada).
**Acción:** llamar `searchService.indexDocument(index, id, document)` desde el write-path de cada entidad buscable — alta/actualización en `crmContactsService.js`, `chatService.js` (conversaciones) y `knowledgeBaseDocumentService.js`. Evaluar feature-flag para no exponer "búsqueda global" en el frontend hasta que esté cableada.

### Confirmado: sin TODOs/FIXMEs ocultos adicionales

Verificado de forma independiente por 3 agentes distintos (backend, calidad, contrato API↔frontend): solo existen los 2 ya documentados — `backend/src/jobs/slaBreachChecker.js:55` y `backend/src/services/trialService.js:81`. Ninguno nuevo detectado en toda la auditoría.

---

> ✅ **AUDIT-SEC-01 (CRÍTICO, Telegram filtraba `secretToken`) y AUDIT-SEC-03 (MEDIO, WhatsApp no omitía `verifyToken`)** — resueltos y verificados 2026-07-05. Detalle en `docs/COMPLETED.md` → "Auditoría Integral CONNEX — Cierre de CRÍTICO `AUDIT-SEC-01` y 14 hallazgos MEDIO (2026-07-05)".

> ✅ **AUDIT-SEC-02 — nodemailer con CVEs de SSRF/CRLF injection (ALTO)** — resuelto y verificado 2026-07-07. `nodemailer` actualizado a `9.0.3` (dependencia directa `backend/package.json:32` + `overrides:48`), 0 breaking changes aplicables a CONNEX (SMTP genérico, sin SES/OAuth2/proxy). La sanitización de `\r`/`\n` en `to`/`subject` ya existía en 2 capas independientes (`emailRoutes.js` schema + `emailController.js` defensa explícita) — no fue necesario código nuevo, solo el upgrade de versión. **Nota de reconciliación de ID:** este mismo hallazgo aparecía en `docs/SECURITY.md` (tabla Security Debt + encabezado) como `SEC-AUDIT-03` — ese ID ya estaba en uso en el código real (`whatsappService.js`, `instagramService.js`, `facebookService.js`, `channelConfigBase.js`, `channels.test.js`) para un hallazgo distinto y ya resuelto (omisión de `verifyToken` en respuestas de canal). `AUDIT-SEC-02` es el ID que queda vigente para nodemailer; `SEC-AUDIT-03` ya no aparece en ningún documento referido a este hallazgo. Detalle completo en `docs/COMPLETED.md` → "AUDIT-SEC-02 (nodemailer) y SEC-AUDIT-04 (HSTS) — cerrados 2026-07-07". **Nota viva resuelta 2026-07-07:** `seguridad--connex` no había podido correr `npm audit --production` contra el registro real por falta de conectividad en su sandbox — verificó vía el `CHANGELOG.md` del paquete instalado en su lugar. `tech--writer--connex` corrió `npm audit --production` de forma directa (con red disponible) durante el cierre de este mismo hallazgo: **0 vulnerabilidades** (antes: 8 advisories de SSRF/CRLF/SMTP injection). También confirmado `npm ls nodemailer` → una sola versión `9.0.3` en todo el árbol de dependencias, incluyendo la transitiva de `imapflow`. Sin acción pendiente.

> ✅ **AUDIT-QA-01** (3 tests de `phase4_crm.test.js`) y **AUDIT-QA-02** (2 tests de `Inbox.test.jsx`, reclasificado como detección correcta del bug real `AUDIT-CRIT-01`) — ambos resueltos como efecto colateral de `AUDIT-ALTO-05` y `AUDIT-CRIT-01` respectivamente. Sin acción pendiente.

> ✅ **DOC-04** (4 decisiones arquitectónicas sin ADR formal) — resuelto 2026-07-06. ADR-009 a ADR-012 agregados en `docs/ARCHITECTURE.md` → sección 12 (cacheManager, jobQueue, cryptoUtils, tenantUtils), redactados a partir de lectura directa del código real. El ADR de `tenantUtils.js` documentaba el comportamiento actual de `assertTenantScope()` (strict vs no-strict) pero remitía la decisión de si endurecer el modo no-strict a la tarea de `db--admin--connex` — ✅ **resuelta 2026-07-06 con ADR-013, ver "ADR de `AUDIT-MT-02`" abajo (ya cerrada).**

> ✅ **FE-02** (`SettingsMobileNav` con `<select>` nativo) — resuelto 2026-07-06. **Nota de precisión histórica:** al verificar el código real, el `<select>` nativo ya existía de un commit previo — la descripción original de este ítem (navegación con "componentes personalizados") estaba desactualizada. Lo que realmente faltaba y se corrigió fue accesibilidad: el `<select>` tenía `aria-label` suelto en vez de un `<label htmlFor>` correctamente asociado por `id`. Se agregó `<label htmlFor="settings-mobile-nav-select" className="sr-only">` enlazado al `id="settings-mobile-nav-select"` del `<select>` en `frontend/src/components/Settings.jsx`. No se tocó lógica de navegación ni el layout de escritorio. `npx vitest run` en `frontend/`: 32/32 pass.

---

## Plan de Trabajo Segmentado por Agente — Mesa de Trabajo 2026-07-03

> Fase 3 de la auditoría integral. La gran mayoría de las tareas de este plan ya se cerraron (`frontend--dev--connex` 5/5, `backend--dev--connex` 8/8, `data--engineer--connex` 4/4, `qa--tester--connex` 4/4, `code--reviewer--connex` 1/1, y la mayor parte de `db--admin--connex`) — ver `docs/COMPLETED.md` para el detalle completo de cada cierre. Abajo solo quedan los agentes con ítems genuinamente activos.

### `code--reviewer--connex`

> ✅ **AUDIT-DEAD-01** — completada 2026-07-06. Revisadas caso por caso las 8 funciones candidatas restantes tras descartar `softDeleteContact`/`addRecipients` (features incompletas, no cruft) y eliminar `getActiveAgent` (✅ 2026-07-05, sin caller). 4 confirmadas cruft y eliminadas, 3 confirmadas como features incompletas (promovidas a `AUDIT-DEAD-02/03/04` arriba, asignadas a `backend--dev--connex`). Detalle en `docs/COMPLETED.md`.

### `db--admin--connex`

> ✅ **ADR de `AUDIT-MT-02`** — resuelto 2026-07-06. ADR-013 agregado en `docs/ARCHITECTURE.md` → sección 12. Recomendación: el modo no-strict (solo `warning`) NO es aceptable como diseño permanente una vez existan tenants reales distintos en producción, pero además se encontró que `assertTenantScope()` **no tiene ningún caller en código de producción hoy** (solo se ejercita en su propio test unitario) — cablearla en los controllers/services que cargan recursos por ID es un prerrequisito, independiente de flags, que corresponde a `backend--dev--connex`. Detalle completo en `docs/COMPLETED.md`. Insumo entregado a `arquitecto--connex` (tarea "Veredicto AUDIT-MT-BLOCKER") y `seguridad--connex` (tarea 3).

### `devops--connex`

1. **No ejecutar el plan de deploy Fly.io+Vercel** de este mismo archivo (sección "Revisión Humana Pendiente") hasta que el propietario del negocio resuelva el checklist de decisión de persistencia de datos. Este es el único ítem de este agente que está formalmente bloqueado por decisión humana, no técnica.
2. **Corregir `deploy-staging.yml`** — hoy despliega por SSH a un VPS con `docker compose`, contradice tanto `DEPLOY-04` (que asumía que ya estaba listo para Fly.io/Vercel) como `DEPLOYMENT.md`. Reescribirlo para el destino que finalmente se decida (Fly.io+Vercel, o VPS si esa es la decisión), y marcar explícitamente cuál de los 4 documentos de deploy es la fuente de verdad.
   - Dependencias: bloqueado por la misma decisión humana del punto 1.

> ✅ **Ítems 3 (rollout de `nodemailer`, `AUDIT-SEC-02`) y 4 (HSTS explícito, `SEC-AUDIT-04`)** — cerrados y verificados 2026-07-07. De los 4 ítems originales de este agente, solo 1 y 2 siguen activos, ambos bloqueados por la misma decisión humana de infraestructura de deploy (Fly.io/Vercel/VPS). Detalle completo en `docs/COMPLETED.md`.

### `product-owner--architect-superior--connex`

> ✅ **3 decisiones tomadas 2026-07-07.** Ninguna cierra código todavía — ver estado individual de seguimiento en cada una.

1. ✅ **DECIDIDO — Destino de `addRecipients` (`backend/src/services/campaignService.js:587-664`, exportada línea 812).** Veredicto: SÍ, exponer como endpoint + paso de UI separado — no es limpieza de código muerto, es un bug de producto activo: hoy se puede crear una campaña en `Campaigns.jsx` y darle "Enviar" sin haber agregado un destinatario, y el sistema la marca como enviada sin error visible. Verificado con Grep: `campaignRoutes.js` no registra ninguna ruta de recipients; `CampaignForm.jsx` (líneas 11-16, 101-106) solo recoge `name`/`message`/`hourlyRateLimit`/`scheduledAt`; `createCampaign()` (línea 609) siempre inicializa `recipientCount: 0`. Contrato del endpoint nuevo: `POST /api/campaigns/:id/recipients`, body `{ contactIds: string[] }` (min 1, max 2000), valida tenant scope + estado draft, resuelve teléfono de WhatsApp por contacto antes de insertar (cierra de paso el bug de `phone: null` de `addRecipients()` línea 642), responde `{ recipientCount, added, skippedNoWhatsAppChannel }`. Flujo de UI: modal "Agregar destinatarios" tras crear el borrador de campaña, más ícono de acción en `CampaignRow.jsx` para reabrirlo en cualquier borrador existente; el botón "Enviar" debe deshabilitarse cuando `recipientCount === 0`.
   - **Estado:** 🔄 en curso — endpoint despachado a `backend--dev--connex` (verificar `npm test` en `backend/` y la existencia de `POST /api/campaigns/:id/recipients` en `campaignRoutes.js` antes de marcar como implementado). El modal + gating del botón "Enviar" en frontend aún no se despachó, queda pendiente para un sprint próximo (`frontend--dev--connex`).
   - **Hallazgo adyacente (no bloqueante, sprint futuro):** `getCampaignById()` del frontend (`frontend/src/services/campaignService.js:13-16`) llama a `GET /campaigns/:id`, ruta que tampoco existe en `campaignRoutes.js` — segundo gap de contrato API↔frontend en el mismo módulo. Pendiente de asignar a `backend--dev--connex` o `code--reviewer--connex`.

2. ✅ **RATIFICADO — Knowledge Base Entrenable sin frontend.** Condición de carrera detectada y ratificada: al momento de esta decisión, otra sesión de trabajo implementaba activamente esta feature en paralelo sobre el mismo repositorio (`git status --short` verificado: `backend/src/routes/kbRoutes.js`, `backend/src/services/knowledgeBaseDocumentService.js`, tests nuevos de backend, `frontend/src/components/Settings.jsx`, `frontend/src/components/settings/{KnowledgeBaseTraining,KbDocumentsTab,KbAgentsTab,AddDocumentModal,AgentFormModal}.jsx`, hooks `useKbDocuments.js`/`useKbAgents.js`, `frontend/src/services/knowledgeBaseTrainingService.js`). Veredicto: RATIFICAR — el alcance coincide con lo que el negocio necesitaba (cliente completo para `/api/kb/documents` y `/api/kb/agents`, nuevo ítem de navegación `kb-training` en `Settings.jsx` marcado `adminOnly: true` y gateado en runtime por `isAdminOrOwner`, estructura de 2 tabs con hooks propios siguiendo el patrón `cancelled` de cleanup). Sin conflicto de decisión de producto — respeta el principio de "IA como asistente, no reemplazo" (los agentes IA de esta pantalla son preview, no ejecutan aún contra conversaciones reales). Tests verificados de forma independiente por el product owner: `backend/test/kbRoutes.test.js` + `knowledgeBaseDocumentService.test.js` → 30/30 pass; `frontend/src/components/Settings.test.jsx` + `KnowledgeBaseTraining.test.jsx` → 22/22 pass.
   - **Estado:** ✅ **CERRADO 2026-07-07.** Las 3 tareas pendientes de verificación se completaron: (a) `code--reviewer--connex` revisó el diff completo y lo **aprobó**; (b) `qa--tester--connex` validó el flujo end-to-end manual completo (crear documento → aparece en lista → eliminar; crear agente IA → editar → activar/desactivar); (c) `tech--writer--connex` actualizó `docs/AGENTS_QUICK_REF.md`, `docs/API_REFERENCE.md` (el contrato de `/api/kb/*` sí cambió: las escrituras ahora requieren `requireRole(['owner','admin'])`, `SEC-KB-01`), `docs/ROLES_AND_PERMISSIONS.md` §3.8 y `docs/SECURITY.md`. Re-verificado en directo: backend **593/593 pass**, frontend **54/54 pass**. Detalle completo en `docs/COMPLETED.md`.

3. ✅ **DECIDIDO — Priorización MEDIO/BAJO de UX (no bloqueante).** Se verificó en `docs/COMPLETED.md` (`AUDIT-ALTO-07`) que la paginación real de `Contacts.jsx`/`Inbox.jsx` (`?page&pageSize`) ya está cerrada y verificada desde 2026-07-04 — no es deuda activa, es base ya sólida sobre la cual construir. Ítems con dependencia real de esa base: `UX-APP-18` (Inbox: Filtros Avanzados), `UX-APP-08` (Inbox: Acciones en Masa), `COMP-06` (Contactos: Segmentos dinámicos, prerrequisito ya documentado de `COMP-08`). Orden sugerido (top 5, explícitamente no bloqueante):
   1. `UX-APP-18` — Inbox: Filtros Avanzados (define el patrón filtro+paginación reutilizable)
   2. `UX-APP-08` — Inbox: Acciones en Masa (hereda el patrón de selección de #1 en vez de definir uno nuevo)
   3. `COMP-06` — Contactos: Segmentos dinámicos (aplica el mismo patrón a Contacts, prerrequisito de `COMP-08`)
   4. `UX-APP-20` — Contact 360°: Panel CRM Completo (spec ya aprobado en `docs/UX_SPEC_INBOX_CRM_PANEL.md`, sin dependencia de paginación — buen candidato para avanzar en paralelo)
   5. `COMP-08` — Campañas: Segmentación dinámica (depende funcionalmente de `COMP-06`, va al final de este grupo)
   - **Estado:** orientativo, no bloqueante. Esta secuencia no bloquea los ítems 🔴 Alta ya identificados (`UX-APP-01` a `04`), que mantienen prioridad de severidad y pueden avanzar en paralelo sin conflicto.

### `seguridad--connex`

> ✅ **Verificación final de `AUDIT-SEC-02`** (nodemailer) — completada 2026-07-07, de forma independiente (no confió en los reportes previos): leyó `node_modules/nodemailer/CHANGELOG.md` línea por línea y corrió directamente `node --test test/email_channel.test.js test/security_headers.test.js` → 19/19 pass. `AUDIT-SEC-01`/`SEC-03` ya verificados 2026-07-05.

> ✅ **Ítem 1 — `SEC-AUDIT-05`** (checklist visual de `Login.jsx` desalineado con la política real de password) — cerrado 2026-07-08. Junto con este mismo cierre se descubrió y resolvió `AUDIT-SEC-06` (nuevo, MEDIO — `register()` no validaba la política de contraseña). Ver "Deuda Técnica" arriba y `docs/COMPLETED.md` para el detalle completo.

> ✅ **Ítem 2 — Firma del veredicto final de `MULTI_TENANT_STRICT=true`** — cerrado 2026-07-08, junto con `arquitecto--connex`. `seguridad--connex` verificó por sí mismo las 3 dependencias (MT-01, MT-03, ADR-013/`assertTenantScope()`) y corrió `MULTI_TENANT_STRICT=true node --test test/multitenant.test.js` → 19/19 pass (creció de 16 a 19 por tests de aislamiento KB de otro sprint) y la suite completa en modo estricto → 518 pass / 88 fail, causa raíz confirmada como el comportamiento fail-fast INTENCIONAL contra el tenant legacy `'default'` (ya anticipado por el criterio G-08, no es una regresión). Ver "Deuda Técnica" arriba y `docs/COMPLETED.md` para el veredicto completo.

### `arquitecto--connex`

> ✅ **Ítem 1 — Veredicto `AUDIT-MT-BLOCKER`** — cerrado 2026-07-08. Veredicto formal conjunto con `seguridad--connex`: SÍ, el código de `MULTI_TENANT_STRICT=true` está arquitectónicamente listo para producción, con 1 condición no bloqueante (agregar `.statusCode = 400` a los 6 throws fail-fast antes del soak de staging de G-08). La activación real sigue bloqueada, sin cambios, por los criterios G-03 a G-10. Ver "Deuda Técnica" arriba y `docs/COMPLETED.md` para el detalle completo.

> ✅ **Ítem 2 — Regla `omitFields()` formalizada** — cerrado 2026-07-08. Verificado el patrón real en los 4 controllers de canal (`whatsappController.js:184`, `telegramController.js:130,181`, `instagramController.js:135`, `facebookController.js:156`) y decidido formalizarlo como regla obligatoria — ya editado directamente en `.claude/rules/reglas-backend-connex.instructions.md`. Ver `docs/COMPLETED.md` para el detalle.

3. Decidir la fuente de verdad única de infraestructura de deploy (ver "Revisión Humana Pendiente" en este archivo) — esta decisión es de negocio/producto primero, pero requiere el visto bueno arquitectónico de que la opción elegida (memoria vs Azure SQL vs otra) no contradice la decisión ya tomada de "SQL Server con fallback en memoria obligatorio". **Sigue bloqueado por decisión humana — sin cambios en este cierre (2026-07-08).**

### `tech--writer--connex`

1. Cuando `devops--connex` y el propietario del negocio resuelvan la decisión de infraestructura de deploy, consolidar `DEPLOYMENT.md`, `DEPLOY_CHECKLIST.md` y la sección "Revisión Humana Pendiente" de este archivo en una sola fuente de verdad, marcando lo obsoleto explícitamente — tal como pide el checklist de esa sección. **Sigue bloqueado por decisión humana — sin cambios en este cierre (2026-07-08).**

---

## Acciones Manuales (no son código)

> Las acciones de la fase de pruebas y pre-lanzamiento están en **## Cambios Temporales** (arriba).
> Esta sección contiene acciones estructurales independientes de esa fase.

### BILLING-DOC — Actualizar docs/BILLING.md con estructura de precios final

- **Descripción:** La inconsistencia entre planes legacy (`subscriptionPlan`) y activos (`plan`) debe resolverse antes del primer cobro real. Ver `docs/BILLING.md`. **Actualización 2026-07-04:** se aplicó un fix de bajo riesgo (`COALESCE(plan, subscriptionPlan, 'free')`, ver `AUDIT-CRIT-04` arriba) que corrige el síntoma funcional (rate limit/dashboard de uso desactualizado tras upgrade), pero la migración de datos y consolidación de columna sigue pendiente — ver "Decisiones Pendientes de Aprobación Humana" abajo.
- **Responsable:** Propietario del negocio + db--admin--connex (migración de valores en DB).

---

## Decisiones Pendientes de Aprobación Humana (agregado 2026-07-04, actualizado 2026-07-05)

> Las tres decisiones tienen el código de menor riesgo ya aplicado y verificado — lo que falta es una decisión explícita del propietario del negocio/arquitecto antes de ejecutar el paso final.

### Ejecutar el backfill de cifrado de credenciales de email

`emailService.js` ya cifra `smtpPass`/`imapPass` con AES-256-CBC para toda escritura nueva (ver `docs/DATABASE.md` → `email_configs`). El script `backend/src/scripts/backfillEmailConfigEncryption.js` (idempotente, testeado contra datos en memoria) cifra las filas existentes que aún están en texto plano — **no se ejecutó contra ninguna base de datos real**. Importante: una vez este código se despliegue, las configs de email existentes en texto plano dejarán de poder autenticar SMTP/IMAP hasta correr este backfill (el valor en texto plano no tiene el formato `iv:ciphertext`, se trata como "no cifrado" y se pasa tal cual, lo que hace fallar la autenticación real). El backfill debe ejecutarse como parte del mismo deploy que este cambio, con aprobación explícita del propietario del negocio.

### Migración completa `subscriptionPlan` → `plan` en `dbo.tenants`

`db--admin--connex` determinó que la columna `plan` es NULLABLE sin backfill retroactivo — migrar de golpe (`UPDATE dbo.tenants SET plan = subscriptionPlan WHERE plan IS NULL` + eliminación de la columna legado) sería peor que el bug actual si hay tenants existentes sin backfill. Se aplicó el fix de bajo riesgo (`COALESCE`, ver `AUDIT-CRIT-04` arriba), pero la migración completa de datos queda pendiente de decisión explícita del propietario del negocio — no se ejecutó.

### Activación de `MULTI_TENANT_STRICT=true`

El código ya está listo y verificado (16/16 tests en modo estricto, ver `AUDIT-MT-BLOCKER` arriba), pero la activación en cualquier entorno real sigue requiriendo completar el resto de los criterios Go/No-Go de `docs/MULTITENANT_ACTIVATION_CRITERIA.md` (migración de datos del tenant `'default'` a un tenant real, criterios G-03 a G-10) — no se activó en ningún entorno como parte de este trabajo.

---

## Criterios Go/No-Go para MULTI_TENANT_STRICT=true

> Ver criterios completos en `docs/MULTITENANT_ACTIVATION_CRITERIA.md`

| Criterio | Descripción | Estado (verificado 2026-07-04) |
|----------|-------------|------|
| G-01 | `multitenant.test.js` existe y pasa con `MULTI_TENANT_STRICT=true` | ✅ Cumple — 16/16 pass |
| G-02 | `npm test` incluye multitenant.test.js y pasa 100% | ✅ Cumple — 506/506 pass en modo normal |
| G-03 | Al menos un tenant real creado distinto de `'default'` | ⏳ Pendiente |
| G-04 | Usuarios operativos tienen fila activa en `tenant_members` | ⏳ Pendiente |
| G-05 | `POST /api/auth/switch-tenant` funciona para todos los roles | ⏳ Pendiente de verificación en staging/producción |
| G-06 | Migración de datos del tenant `'default'` ejecutada y verificada | ⏳ Pendiente |
| G-07 | `GET /api/channels/status` muestra estado correcto con nuevo tenantId | ⏳ Pendiente de verificación en staging/producción |
| G-08 | Suite completa pasa con `MULTI_TENANT_STRICT=true` en staging | ⏳ Pendiente (verificado en local/CI, no en staging) |
| G-09 | Bearer token solo activo en dev/test | ⏳ Pendiente |
| G-10 | assignmentController usa `request.tenantId` del middleware | ⏳ Pendiente |

---

## Próximos Pasos para Deploy a Producción

### Horizonte 1 — Desbloquear el primer cliente (acciones manuales)

> Los detalles de cada ítem están en **## Cambios Temporales → Acciones Manuales** (arriba).

1. Completar `frontend/src/data/companyInfo.js` con NIT, teléfono y dirección reales (TODO-LEGAL)
2. Crear productos en Stripe (Básico $19, Profesional $69, Business $149) y obtener Price IDs
3. Crear cuenta en Wompi con NIT real
4. Crear cuentas en Groq, Cloudflare Workers AI, Google AI, OpenAI, Anthropic
5. Configurar todas las variables en `.env` de producción (ver `backend/.env.example`)
6. Generar VAPID keys: `npx web-push generate-vapid-keys`
7. `cd backend && npm install` — instalar dependencias nuevas si el entorno es nuevo
8. Ejecutar migración del tenant `'default'` en producción (ya ejecutada y verificada en desarrollo, ver `docs/COMPLETED.md` → "Migración `subscriptionPlan→plan`..."; pasos 3.1-3.4 de `MULTITENANT_ACTIVATION_CRITERIA.md`)
9. Verificar criterios Go/No-Go y activar `MULTI_TENANT_STRICT=true` en staging

#### Horizonte 2 — Antes del lanzamiento público (~1-2 semanas de código)

> Ambos ítems de este horizonte (FE-02, DOC-04) ya se cerraron — ver "Deuda Técnica" arriba y `docs/COMPLETED.md`.

---

## Sprints de Identidad Visual y Experiencia de Usuario

> **Spec completo:** `docs/UX_SPEC_VISUAL_IDENTITY.md`  
> **Referencia principal:** respond.io (competidor #1 analizado)  
> **Decisión de sesión (2026-07-01):** Diseño completo aprobado. Implementar en 6 sprints independientes, cada uno es un PR separado.  
> **Agente responsable:** `frontend--dev--connex` + `ux-ui--designer--connex`

### VISUAL-01 — Base: Logo + Librerías + Tema Claro/Oscuro — ✅ COMPLETO (2026-07-06)

**Agente:** `frontend--dev--connex`
**Verificado por el orquestador (no solo reportado por el agente):** `cd frontend && npm test` → **32/32 tests pasando, 5 archivos de test, 0 fallos** (ejecución directa). El criterio de aceptación original de este sprint decía "19/19 tests frontend deben seguir pasando" — ese número quedó desactualizado por trabajo de otros sprints no relacionado a VISUAL-01; el número base real verificado hoy es 32.

**Entregado:**
- Nuevos: `frontend/src/context/ThemeContext.jsx` (exporta `ThemeContext` + `ThemeProvider`, provee `{ theme, toggleTheme }`, persiste en `localStorage('connex_theme')`; cuando no hay preferencia guardada usa la heurística `!!localStorage.getItem('connex_user')` para adivinar dashboard-dark vs landing/login-light, documentada en el propio archivo porque el Provider vive fuera del Router), `frontend/src/hooks/useTheme.js`, `frontend/src/components/ui/ThemeToggle.jsx` (36×36px, `rounded-lg`, iconos `Moon`/`Sun` de lucide-react), `frontend/src/components/ui/ConnexLogo.jsx` (SVG propio de nodos conectados en gama indigo; props `variant` 'full'|'symbol'|'favicon', `size`, `animated` con Framer Motion `whileHover`, `className`), `frontend/public/favicon.svg`
- Dependencias nuevas en `frontend/package.json`: `framer-motion ^11.18.2`, `@formkit/auto-animate ^0.8.4` (dependencies), `tailwindcss-animate ^1.0.7` (devDependency)
- `frontend/tailwind.config.js`: `darkMode: 'class'` + `plugins: [require('tailwindcss-animate')]`
- `frontend/index.html`: `<link rel="icon" href="/favicon.svg">`
- `frontend/src/index.jsx`: `<App />` envuelto en `<ThemeProvider>`
- Logo `MessageCircle` reemplazado por `<ConnexLogo />` en `Sidebar.jsx` (variant full), `Landing.jsx` (variant full + `<ThemeToggle />` en el nav, entre links y CTA), `Login.jsx` (panel de marca con variant symbol animado + logo compacto móvil con variant full), `Header.jsx` (variant full solo mobile, junto al botón hamburguesa + `<ThemeToggle />` junto a `NotificationsBell`)
- `Landing.test.jsx` actualizado para envolver el render en `<ThemeProvider>` (requerido porque `Landing.jsx` ahora consume `useTheme()` vía `ThemeToggle`); ninguna aserción de test se modificó
- El ícono `MessageCircle` de navegación (Sidebar ítem "inbox", `Inbox.jsx`, `Reports.jsx`, `Analytics.jsx`, páginas públicas, etc. — ícono funcional, no logo de marca) queda sin tocar, correctamente fuera de alcance de este sprint

**Siguiente sprint:** VISUAL-02 — Landing Page Rediseño Completo. Sin dependencias bloqueantes (VISUAL-01 ya cerrado).

### VISUAL-02 — Landing Page Rediseño Completo — ✅ COMPLETO (2026-07-07)

**Agente:** `frontend--dev--connex`
**Verificado:** `code--reviewer--connex` aprobó (tras un fix quirúrgico de límite de 30 líneas en `LandingNav.jsx`) y `qa--tester--connex` dio PASS explícito en los 7 puntos de su checklist. `npx vitest run` en `frontend/` → **32/32 tests pasando, sin regresión** respecto a la línea base de VISUAL-01 (ejecutado 3 veces de forma independiente por el orquestador y una vez más por QA).

**Entregado:**
- Nuevos en `frontend/src/components/landing/` (14 archivos): `HeroSection.jsx`, `HeroCopy.jsx`, `HeroCtas.jsx`, `HeroMockup.jsx`, `ChannelPills.jsx` — Hero split layout (55%/45%), badge, H1 problema→solución, 2 CTAs, nota de trial, pills de 5 canales, mini-mockup estático del dashboard con badge "IA sugiriendo…"
- `ClientLogosBar.jsx` — barra de social proof con carrusel CSS puro (`@keyframes logo-marquee-scroll` en `frontend/src/index.css`), 6 empresas placeholder ficticias (Nortex, Vela Labs, Aurora Retail, Kompas, Riko, Zentra — no hay logos de clientes reales todavía)
- `StatsSection.jsx` — 4 métricas (50+ empresas, 100K+ conversaciones/mes, <2s respuesta IA, 99.9% disponibilidad)
- `FeaturesSection.jsx` — grid 3×2 de 6 cards, con `id="features"` (target del scroll del botón "Ver demo en vivo" del Hero)
- `HowItWorksSection.jsx` — 3 pasos numerados
- `IntegrationsSection.jsx` — 10 logos `react-icons/si` (WhatsApp, Telegram, Instagram, Facebook, Shopify, HubSpot, Salesforce, Gmail, Zapier, Stripe)
- `FaqSection.jsx` — acordeón de 6 preguntas con `useState` (apertura única, sin animación de altura — eso es VISUAL-03)
- `CtaBanner.jsx` — banner gradiente indigo diagonal con malla de puntos CSS
- `LandingNav.jsx` — nav sticky con `backdrop-blur-md`, borde inferior condicional al hacer scroll (hook interno `useScrolledPastThreshold`), subcomponentes internos `DesktopNavLinks`/`MobileNavDrawer`/`NavActions`
- `LandingFooter.jsx` — 4 columnas (marca+descripción, Producto, Empresa, Legal) + redes sociales (enlaces deshabilitados con patrón `aria-disabled`, no hay cuentas reales todavía) + copyright dinámico "© {año} CONNEX · Hecho en Colombia 🇨🇴"
- `Landing.jsx` reescrito como orquestador delgado (~15 líneas en su función principal) que compone los 10 subcomponentes de arriba en el orden exacto de `docs/UX_SPEC_VISUAL_IDENTITY.md` §4.2
- `Landing.test.jsx` — el test del botón de demo se actualizó de buscar `'Ver Demo'` a `/Ver demo en vivo/i` (nuevo copy), la aserción de `scrollIntoView({ behavior: 'smooth' })` no se tocó
- `frontend/src/index.css` — nuevo `@keyframes logo-marquee-scroll` + clase `.animate-logo-marquee`
- **Cambio de diseño de fondo (no cosmético):** la Landing migró de ser 100% dark-only a **light-mode por defecto** con soporte `dark:` completo vía `ThemeContext`/`useTheme` (ya existente de VISUAL-01) — decisión explícita de `docs/UX_SPEC_VISUAL_IDENTITY.md` §0 y §3.2 (5/5 competidores analizados usan landing en modo claro)
- **Sección de Pricing removida de la Landing** (existía en la versión anterior, ya no aparece inline): el orden de secciones de la spec §4.2 no la incluye — ahora solo se accede a precios vía nav/footer (`/precios`), que ya existe como página pública independiente
- **No se creó** `TestimonialsSection.jsx` ni `AnnouncementBar.jsx` — son alcance de VISUAL-06, deliberadamente fuera de este sprint
- **Nomenclatura del CTA del nav:** el botón del nav sigue diciendo "Iniciar Sesión" (solo restilizado a light-default), mientras que Hero y CtaBanner usan el nuevo copy "Comenzar gratis →" — así lo muestra el diagrama ASCII de la spec §4.3 (nav) vs §4.4/§4.12 (Hero/CTA final). Ambos siguen llamando al mismo handler `onEnter` sin cambio de lógica de destino (ver corrección de la tabla "Cambios Temporales" arriba)

**Siguiente sprint:** VISUAL-03 — Animaciones de la Landing. Sin dependencias bloqueantes (VISUAL-02 ya cerrado).

### VISUAL-03 — Animaciones de la Landing — ✅ COMPLETO (2026-07-07)

**Agente:** `frontend--dev--connex`
**Verificado:** el orquestador corrió `npx vitest run` en `frontend/` de forma independiente → **54/54 tests pasando, sin regresión**.

**Entregado (11 archivos modificados, cero archivos nuevos):**
- `HeroSection.jsx` — orbes decorativos de fondo (`HeroBackgroundOrbs`), `relative overflow-hidden` + `z-10` en el grid de contenido
- `HeroCopy.jsx` — subcomponentes `HeroBadge`/`HeroHeadline`/`HeroSubtitle` con entrada coreografiada (delays 100/250/400ms) + punto verde `animate-pulse`
- `HeroCtas.jsx` — fadeUp delay 550ms
- `ChannelPills.jsx` — fadeUp delay 650ms
- `HeroMockup.jsx` — entrada scaleUp(0.93→1)+fadeUp delay 800ms + `whileHover={{ y: -4 }}` con spring
- `StatsSection.jsx` — `whileInView` stagger 150ms, `viewport={{ once: true, margin: '-50px' }}`
- `FeaturesSection.jsx` — `whileInView` stagger 120ms, mismo viewport
- `IntegrationsSection.jsx` — `whileInView` stagger 60ms, mismo viewport
- `FaqSection.jsx` — acordeón con `AnimatePresence` + `height: 'auto'` nativo (funcionó sin necesitar el patrón de fallback con `ref`/`scrollHeight`)
- `frontend/src/index.css` — keyframes `orbFloat` + `.animate-orb-float` con `@media (prefers-reduced-motion: reduce)`
- `frontend/src/test/setup.js` — stub de `IntersectionObserver` (no-op), requerido porque `whileInView` lo necesita y jsdom no lo implementa
- `ClientLogosBar.jsx` **no se tocó** — su carrusel ya era CSS puro (`@keyframes logo-marquee-scroll`) desde VISUAL-02, tal como pedía el alcance

**Decisiones de diseño:** constantes de delay descentralizadas (cada archivo define las suyas, ej. `HERO_BADGE_DELAY_MS`) en vez de centralizarlas y pasarlas por props; H1 con spring `stiffness: 120, damping: 18`; stagger de Features en 120ms (no 150ms como la tabla larga del spec §4.7, siguiendo la instrucción operativa del sprint); orbes `w-72 h-72 blur-3xl` en esquinas opuestas del hero, `-z-10 aria-hidden pointer-events-none`.

**Siguiente sprint:** VISUAL-04 — Dashboard: Transiciones y Micro-interacciones. Sin dependencias bloqueantes (VISUAL-01/02/03 ya cerrados).

### VISUAL-04 — Dashboard: Transiciones y Micro-interacciones — ✅ COMPLETO (2026-07-08)

**Agente:** `frontend--dev--connex`
**Verificado:** commiteado junto con VISUAL-05 en `7016def`. `npx vitest run` en `frontend/` → **54/54 tests pass, 7/7 archivos**, sin regresión (verificado 3 veces de forma independiente durante la implementación, 1 vez más por `tech--writer--connex` al documentar).

**Entregado:**
- `Dashboard.jsx`: switch de vistas envuelto en `AnimatePresence mode="wait"` + `motion.div` (opacity 0→1, y 12→0, duration 200ms, easing `[0.22, 1, 0.36, 1]`), con constantes nombradas para duración/easing/offset (no números mágicos inline)
- `Inbox.jsx`, `Contacts.jsx`, `Campaigns.jsx`: `useAutoAnimate()` en los contenedores de lista/tabla; `Pipeline.jsx`: `useAutoAnimate()` por columna kanban
- `Sidebar.jsx`: backdrop móvil con `AnimatePresence` (opacity 0→0.6) + drawer migrado de clases Tailwind `translate-x` a `motion.aside` con spring; `whileHover={{ x: 3 }}` + spring en items de nav; nuevo hook `useIsDesktopViewport()` para forzar `x: 0` en desktop (evita que el estilo inline de Framer Motion pise `md:translate-x-0`)
- `whileTap={{ scale: 0.97 }}` en botones de acción primaria de `Contacts.jsx`, `Campaigns.jsx` y `PQR.jsx` (`Pipeline.jsx` deliberadamente sin `whileTap` — no tiene CTA primario equivalente, solo drag&drop nativo)
- **Corrección de alcance respecto a la tarea original:** no se tocó `App.jsx` (el router de vistas real vive en `Dashboard.jsx` → función `renderView()`, no en `App.jsx`, que solo enruta Landing/Login/AuthenticatedLayout a nivel de React Router)
- **Hallazgo y fix de code review — doble-opacidad en el backdrop móvil:** la primera versión combinaba la clase `bg-black/60` con la animación `animate={{ opacity: 0.6 }}` de framer-motion; CSS compone el `opacity` de estilo sobre el canal alfa del color de forma multiplicativa, así que el backdrop quedaba a 0.6 × 0.6 = **0.36 efectivo** en vez del 0.6 esperado. `code--reviewer--connex` lo detectó, `frontend--dev--connex` lo corrigió quitando el alpha de la clase (`bg-black` sin `/60`, ver `Sidebar.jsx:106` y la constante `SIDEBAR_BACKDROP_OPACITY` en línea 19) dejando que framer-motion controle el 100% de la opacidad final, y `qa--tester--connex` lo verificó visualmente antes del PASS.

**Siguiente sprint:** ver nota en VISUAL-05 abajo.

### VISUAL-05 — Loading States Expresivos — ✅ COMPLETO (2026-07-08)

**Agente:** `frontend--dev--connex`
**Verificado:** commiteado junto con VISUAL-04 en `7016def` — "feat: agregar loading states expresivos y transiciones de vista (VISUAL-05 + VISUAL-04)", 22 archivos, +407/-82. `npx vitest run` en `frontend/` → **54/54 tests pass, 7/7 archivos**, sin regresión (verificado 3 veces de forma independiente durante la implementación, 1 vez más por `tech--writer--connex` al documentar).

**Entregado:**
- Nuevo `frontend/src/components/ui/Spinner.jsx` — 3 variants: `dots` (default, 3 círculos indigo-500 con bounce stagger 0.15s vía Framer Motion), `ring` (stroke-dashoffset animado), `pulse` (escala 1→1.5→1 con box-shadow expansivo). Props `size` ('sm'|'md'|'lg') y `variant`
- Nuevos `frontend/src/components/ui/SkeletonRow.jsx` y `SkeletonBlock.jsx` — primitivas reutilizables de skeleton (`animate-pulse`)
- Skeletons aplicados en `Inbox.jsx` (5 filas), `Contacts.jsx` (8 filas), `Analytics.jsx` (4 KPI cards + charts), `Reports.jsx` (barra de actividad)
- Reemplazo de "Cargando..." en texto plano por `<Spinner />` en: `Settings.jsx`, `ui/NotificationsBell.jsx`, `channels/{TelegramPanel,InstagramPanel,WhatsAppPanel}.jsx`, `Campaigns.jsx`, `KnowledgeBase.jsx`, `campaigns/{AntiSpamConfigPanel,OptOutsTable}.jsx`, `PQR.jsx`, `Pipeline.jsx`, `Workflows.jsx`
- **Corrección de alcance respecto a la tarea original:** el ticket decía "Dashboard.jsx: 4 cards skeleton + 2 charts skeleton", pero `Dashboard.jsx` resultó ser solo el router de vistas sin cards/charts propios — los KPIs reales viven en `Analytics.jsx`, donde se aplicaron los skeletons. El ticket también decía "Reports.jsx: chart skeleton + tabla skeleton", pero `Reports.jsx` no tiene tabla — el skeleton se aplicó al elemento real que existía (barra de actividad)

**Siguiente sprint:** VISUAL-06 — respond.io Feature Parity (Landing avanzada). **Nota de `tech--writer--connex` (2026-07-08):** al momento de redactar este cierre se detectó que VISUAL-03 (Animaciones de la Landing) todavía figuraba como cambios sin commitear de otra sesión concurrente en `frontend/src/components/landing/*.jsx` e `index.css`; una verificación posterior (misma sesión de documentación) confirmó que esa sesión concurrente terminó de commitear y documentar formalmente VISUAL-03 (commit `452a61d`, cierre documentado en `2b2da9f`, ver sección VISUAL-03 arriba) mientras este cierre estaba en curso. Con VISUAL-01 a VISUAL-05 completos, **VISUAL-06 queda sin dependencias bloqueantes**.

### VISUAL-06 — respond.io Feature Parity (Landing avanzada) — ✅ COMPLETO (2026-07-09)

**Agente:** `frontend--dev--connex` (implementación) + `code--reviewer--connex` (review, con 1 fix aplicado) + `qa--tester--connex` (QA end-to-end, 2 bugs encontrados y corregidos) — orquestado por `pm--orchestrator--connex`.
**Verificado:** commiteado en 2 commits — `73b3320` ("refactor: extraer useMediaQuery compartido entre Sidebar y TestimonialsSection") y `6b5e2c2` ("feat: implementar VISUAL-06 - respond.io feature parity en landing avanzada"). `npx vitest run` en `frontend/` → **55/55 tests pass, 7/7 archivos**, sin regresión.

**Entregado:**
- `frontend/src/components/landing/AnnouncementBar.jsx` — top bar fijo encima del nav, `bg-indigo-600`, texto blanco, botón X que cierra y persiste en `sessionStorage('connex_bar_closed')` (sobrevive a reloads en la misma sesión)
- `frontend/src/components/landing/TestimonialsSection.jsx` — carrusel con `drag="x"` de Framer Motion + auto-advance cada 5s, 3 cards en desktop / 1 en móvil, dots indicadores, flechas accesibles por teclado
- `frontend/src/components/landing/CaseStudiesSection.jsx` — 2 cards horizontales con logo + métrica + quote + link (`aria-disabled="true"`, sin caso real todavía)
- `frontend/src/components/landing/DemoVideoModal.jsx` — modal de video en el hero, botón "▶ Ver demo en vivo" abre `motion.div` con backdrop-blur y `<iframe>` de YouTube
- `frontend/src/components/landing/TrustBadges.jsx` — badges de confianza en el hero: "Meta Business Partner" (`SiMeta` de `react-icons/si`) y "SSL Certificado" (`Lock` de `lucide-react`) — sin emojis, según regla del proyecto
- Sistema de ratings propio: placeholder "Calificación de clientes — Próximamente" (sin reviews reales todavía)
- Todas las secciones integradas en `Landing.jsx` en el orden del spec (`docs/UX_SPEC_VISUAL_06_LANDING_ADVANCED.md`); rewiring quirúrgico de `HeroCopy.jsx`/`HeroCtas.jsx`/`HeroSection.jsx`/`LandingNav.jsx`/`LandingFooter.jsx` para conectar el CTA de video demo y el layout del hero
- Nuevo hook compartido `frontend/src/hooks/useMediaQuery.js` — extraído durante code review al detectar duplicación exacta con el `useIsDesktopViewport()` de `Sidebar.jsx` (VISUAL-04); ambos componentes ahora lo consumen con su propio breakpoint, sin cambio de comportamiento

**2 bugs encontrados por `qa--tester--connex` y corregidos antes de commitear (nunca llegaron a producción):**
1. **`TestimonialsSection.jsx`** — el intervalo de auto-advance no se reseteaba en interacción manual (clic en dot, flecha o drag): un timer viejo podía revertir la selección del usuario en menos de 1s, y un drag sostenido podía fallar porque el auto-advance desmontaba el track (`key={activeIndex}`) a mitad del gesto. Fix: `useAutoAdvance` ahora depende de `activeIndex` (cualquier cambio de slide reinicia la ventana completa de 5s) + nuevo estado `isDragging` que pausa el auto-advance mientras el gesto de drag está en curso.
2. **`DemoVideoModal.jsx`** — `Escape` dejaba de cerrar el modal si el foco entraba al iframe de YouTube (cross-origin: sus eventos de teclado no burbujean al documento padre). Fix: `tabIndex={-1}` en el `<iframe>` para que `Tab` nunca mueva el foco de un usuario que navega solo con teclado hacia adentro del iframe.

**Pendiente de datos reales (no bloqueante, ver "Cambios Temporales" abajo):**
- `DEMO_VIDEO_URL` en `DemoVideoModal.jsx` usa un placeholder intencional (`EXAMPLE_VIDEO_ID`) — falta la URL real del video demo (Loom o YouTube).
- `TESTIMONIALS` en `TestimonialsSection.jsx` son ficticios, reutilizan las 6 empresas placeholder de `ClientLogosBar.jsx` — reemplazar cuando haya testimonios reales de clientes.
- `CaseStudiesSection.jsx` usa 2 de esas mismas empresas con datos de ejemplo — reemplazar con casos de éxito reales cuando existan.
- Sistema de ratings sigue en placeholder — activar cuando haya reviews reales.

**Siguiente sprint:** ninguno asignado todavía — VISUAL-01 a VISUAL-06 completos. Ver `docs/FASE6_POST_PRODUCCION.md` para el roadmap de Fase 6 restante.

---

## Sprints de Paridad Competitiva — respond.io (Backend + IA + Canales existentes)

> **Origen:** Auditoría hands-on de una cuenta trial real de respond.io (2026-07-01) — dashboard completo, AI Agent probado en vivo con conversación real, DevTools (Network/Console/Storage), catálogo de canales, pricing público y páginas de producto (`respond.io/surveys`, `/lead-distribution`, `/send-promotions-and-newsletters`, `/conversational-support`, entre otras).
> **Detalle narrativo completo:** `docs/FASE6_POST_PRODUCCION.md` → "Plataforma 4: Respond.io" (actualizado 2026-07-01).
> **Alcance deliberado:** estas tareas solo cubren (a) mejoras a canales que CONNEX **ya tiene** — WhatsApp, Telegram, Instagram, Facebook Messenger, Email — y (b) funciones transversales (IA, asignación, CRM, reportes, campañas, seguridad) que no dependen de canales nuevos.
> **Explícitamente fuera de alcance:** no agregar TikTok, Viber, LINE, WeChat, SMS (Twilio/MessageBird/Vonage), Calls/VoIP (Telnyx), Salesforce/HubSpot nativos, SSO ni multi-workspace — son canales/integraciones que CONNEX no tiene implementados hoy.
> **Agente responsable por defecto:** `backend--dev--connex` · `ia--specialist--connex` para los ítems de IA · `db--admin--connex` para cambios de schema.

---

### COMP-01 — AI Agent: Acciones estructuradas configurables

**Prioridad:** 🔴 Alta
**Esfuerzo estimado:** 3-4 días
**Dependencias:** Ninguna (extiende `aiAgentService.js` existente)

**Contexto:** Hoy `aiAgentService.js` solo guarda `name` + `systemPrompt` (texto libre único) + `isActive`. respond.io separa el comportamiento en acciones discretas (cerrar conversación, asignar a agente/equipo, actualizar lifecycle stage, actualizar tags, disparar workflow, agregar comentario interno), cada una con su propio toggle on/off y su propia instrucción en texto libre. Probado en vivo: al publicar un agente con esta estructura y escribirle en español sin haber terminado de indexar la fuente de conocimiento, ejecutó exactamente la acción de escalación definida ("assign to anyone in the workspace") — el patrón funciona de verdad, no es solo marketing.

**Tareas:**
- Nueva tabla `ai_agent_actions` (o columna JSON `actions` en `ai_agents`): `{ actionType, isEnabled, instructions }` por agente
- `actionType` inicial: `close_conversation`, `assign_to_agent`, `update_lifecycle`, `update_tags`, `add_internal_comment` (usar servicios ya existentes: `pipelineService`, `tagsService`, `commentsService`, `chatService`)
- Extender `aiPipeline.js` para leer las acciones habilitadas del agente activo y ejecutar la que corresponda según la instrucción, no solo generar texto de respuesta
- UI en el editor de AI Agent: lista de acciones con toggle + textarea de instrucción (mismo patrón que el prompt principal)
- Test: conversación simulada donde el agente escala correctamente cuando no encuentra la respuesta en la KB

---

### COMP-02 — Knowledge Base: Ingesta por crawler de sitio web

**Prioridad:** 🟡 Media
**Esfuerzo estimado:** 2-3 días
**Dependencias:** Ninguna (extiende `knowledgeBaseDocumentService.js`)

**Contexto:** Hoy la Knowledge Base solo acepta documentos subidos manualmente. respond.io permite dar una URL con opción "cargar desde sitemap", profundidad máxima de crawling (default 3) e include/exclude URL globs, con resync programado.

**Tareas:**
- Nuevo tipo de fuente `website` en `knowledge_base` (junto al tipo documento existente)
- Job async (reusar `jobQueue.js`) que descarga el sitemap (o crawlea enlaces hasta `maxDepth`), extrae texto de cada página y lo pasa por el mismo chunking que ya usa `knowledgeBaseDocumentService.js` para RAG
- Campos: `sourceUrl`, `maxDepth` (default 3), `includeGlobs[]`, `excludeGlobs[]`, `resyncSchedule` (never/daily/weekly)
- Estado visible: `pending` / `in_progress` / `completed` / `failed` (mismo patrón que `jobsController.js`)
- UI: formulario "Agregar fuente" con las dos opciones (archivo / sitio web)

---

### COMP-03 — AI Suggestions: Persona configurable + fallback a conocimiento general

**Prioridad:** 🟡 Media
**Esfuerzo estimado:** 1 día
**Dependencias:** Ninguna (extiende `aiSuggestionsService.js`)

**Contexto:** `aiSuggestionsService.js` ya genera 3 sugerencias de respuesta con RAG + historial (Fase 3 Sprint 5). respond.io agrega 3 controles que faltan: una "persona" de marca en texto libre que se antepone al prompt, un toggle para permitir que la IA responda con conocimiento general cuando no hay match en la KB (vs. negarse), y un toggle para usar las respuestas rápidas (`quickRepliesService.js`) como fuente adicional de contexto.

**Tareas:**
- Agregar `aiPersona` (texto libre) y `allowGeneralKnowledge` (boolean) a `ai_configs`
- `aiSuggestionsService.js`: anteponer `aiPersona` al prompt del sistema; si `allowGeneralKnowledge=false` y no hay match en KB, devolver sugerencia de "no tengo información" en vez de inventar
- Toggle `useQuickRepliesAsSource`: al generar sugerencias, incluir el texto de los quick replies del tenant como contexto adicional para el RAG
- UI en Settings → IA: textarea de persona + 2 toggles

---

### COMP-04 — Composer: Acciones rápidas de IA (AI Prompts)

**Prioridad:** 🔵 Backlog
**Esfuerzo estimado:** 2 días
**Dependencias:** UX-APP-12 (Input Enriquecido, recomendado hacerlo junto)

**Contexto:** respond.io tiene 4 botones inline en el compositor del chat que aplican una transformación de IA al borrador actual: cambiar tono, traducir, corregir gramática, simplificar. Aplica igual sobre cualquier canal que CONNEX ya tenga conectado (WhatsApp, Telegram, Instagram, Facebook, Email) porque opera sobre el texto antes de enviarlo, no sobre el canal.

**Tareas:**
- Nuevo endpoint `POST /api/ai/transform-draft` — body `{ text, transformType }`, `transformType`: `change_tone` | `translate` | `fix_grammar` | `simplify`
- Reutilizar el cliente Claude/proveedor ya configurado en `aiService.js` con un prompt corto por tipo de transformación
- Toolbar en el input del chat (`Inbox.jsx`) con 4 botones que llaman al endpoint y reemplazan el borrador
- Throttle igual al de `suggest-reply` (1500ms) para evitar spam de requests

---

### COMP-05 — Asignación: Nuevas estrategias de ruteo

**Prioridad:** 🟡 Media
**Esfuerzo estimado:** 2-3 días
**Dependencias:** Ninguna (extiende `assignmentService.js`)

**Contexto:** `assignmentService.js` solo asigna por carga del agente (menos conversaciones abiertas). respond.io ofrece, además: round robin puro, por turno/horario (ya existe `businessHoursHelper.js` — reutilizable), por tipo de cliente (nuevo vs. recurrente, usando `lifecycle stage`), y por idioma (usando el campo de idioma del contacto). Skill-based ya está deliberadamente diferido a Fase 5 en `BUSINESS_RULES_ASSIGNMENT.md` — no tocar esa decisión aquí.

**Tareas:**
- Config por tenant: `assignmentStrategy` = `load_based` (actual, default) | `round_robin` | `shift_based` | `customer_type` | `language_based`
- `round_robin`: mantener puntero del último agente asignado por tenant, rotar al siguiente disponible
- `shift_based`: usar `isWithinBusinessHours()` de `businessHoursHelper.js` para filtrar agentes en turno antes de aplicar `load_based` entre ellos
- `customer_type`: si el contacto es nuevo (sin conversaciones previas) → equipo/agente configurado para "nuevos"; si ya es cliente (lifecycle stage avanzado) → agente configurado para "recurrentes"
- `language_based`: match entre el campo idioma del contacto y el/los idiomas configurados por agente (requiere nuevo campo `languages[]` en el perfil de agente)
- UI en Settings → Asignación: selector de estrategia + configuración específica de la elegida

---

### COMP-06 — Contactos: Segmentos dinámicos guardados

**Prioridad:** 🟡 Media
**Esfuerzo estimado:** 2 días
**Dependencias:** Ninguna

**Contexto:** respond.io permite guardar filtros de contacto como "segmentos" reutilizables: creados hace menos de 7 días, inactivos hace más de 30 días, con tags, país conocido, idioma conocido. Hoy `Contacts.jsx` solo tiene búsqueda/filtro puntual, sin guardar la definición.

**Tareas:**
- Nueva tabla `contact_segments`: `{ id, tenantId, name, filterDefinition (JSON), createdBy }`
- `filterDefinition` soporta: rango de fecha de creación, última actividad, presencia de tags, país conocido/desconocido, idioma conocido/desconocido — reusando campos que ya existen en `crmContactsService.js`
- Endpoint `GET/POST/DELETE /api/contacts/segments`
- Sidebar de `Contacts.jsx`: sección "Segmentos" con los guardados + botón "Guardar filtro actual como segmento"
- Los segmentos guardados deben poder reutilizarse como audiencia en Campañas (ver COMP-08)

---

### COMP-07 — Pipeline: Etapa "Perdido" distinta + flags Default/Ganada

**Prioridad:** 🔵 Backlog
**Esfuerzo estimado:** 1 día
**Dependencias:** Ninguna (ajuste a `pipelineService.js` / `Pipeline.jsx`)

**Contexto:** respond.io separa visualmente las etapas activas del pipeline de una sección aparte de "Lost Stages" (ej. "Cold Lead"), y marca una etapa como "Default stage" (donde caen los contactos nuevos) y otra como "Won stage" (cierre exitoso). El Kanban actual de `Pipeline.jsx` ya soporta `isDefault` en `POST /api/pipeline/stages` pero no distingue una etapa de "perdido" ni una de "ganado" con flags propios.

**Tareas:**
- Agregar `stageFlag` (nullable) a la tabla de stages: `'default' | 'won' | 'lost' | null`
- Sección visualmente separada en `Pipeline.jsx` para stages con `stageFlag='lost'` (fuera del flujo lineal principal)
- Badge visual en la columna con `stageFlag='won'` (verde) y `stageFlag='default'` (azul)
- Reportes de conversión deben excluir o mostrar aparte las etapas marcadas como `lost`

---

### COMP-08 — Campañas: Segmentación dinámica + Calendario + tipos de contenido

**Prioridad:** 🟡 Media
**Esfuerzo estimado:** 3-4 días
**Dependencias:** COMP-06 (Segmentos dinámicos) recomendado antes

**Contexto:** `campaignService.js` hoy hace bulk WhatsApp simple (batch 10, delay 300ms) sobre una lista fija de contactos. respond.io permite elegir un segmento dinámico como audiencia, ver una vista Calendario mensual de campañas programadas, y variar el tipo de contenido (texto / opción múltiple con botones / archivo / imagen-video), no solo texto plano.

**Tareas:**
- `CampaignForm.jsx`: selector de audiencia — lista fija actual **o** un segmento dinámico de COMP-06 (se recalcula el destinatario al momento de enviar, no al crear la campaña)
- Nueva vista Calendario en `Campaigns.jsx` (mes actual, campañas programadas como chips por día) — alternativa a la tabla existente, patrón similar a `UX-APP-05`
- Tipo de contenido de la campaña: `text` (actual) | `multiple_choice` (botones, solo en canales que lo soporten — ver COMP-09) | `file` | `media`
- Métricas ya existentes (`getCampaignStats()`) deben desglosar por tipo de contenido

---

### COMP-09 — Canales existentes: Botones de respuesta rápida nativos (WhatsApp/Telegram/Instagram/Facebook)

**Prioridad:** 🟡 Media
**Esfuerzo estimado:** 2-3 días
**Dependencias:** Ninguna

**Contexto:** Los 4 canales de mensajería que CONNEX ya tiene soportan nativamente mensajes con botones de respuesta rápida (WhatsApp: `interactive` reply buttons; Telegram: `inline_keyboard`; Instagram/Facebook: quick replies de la Messenger Platform). Hoy `whatsappService.js`, `telegramService.js` y `facebookService.js` solo envían texto plano. Esto habilita de una vez COMP-10 (CSAT) y mejora COMP-08 (multiple choice en campañas) sin agregar canales nuevos.

**Tareas:**
- `channelBase.js`: función común `buildQuickReplyPayload(channel, text, options[])` que arma el payload específico de cada canal (WhatsApp interactive buttons máx. 3, Telegram inline_keyboard, Messenger quick_replies)
- Extender `whatsappService.js`, `telegramService.js`, `facebookService.js` con un método `sendQuickReply(to, text, options[])` que use el payload correspondiente
- Webhook de cada canal: capturar la respuesta del botón presionado (`button_reply` en WhatsApp, `callback_query` en Telegram, `postback`/`quick_reply` en Messenger) y normalizarla igual que un mensaje de texto
- Instagram no soporta quick replies de la misma forma que Messenger — verificar límite real de la Graph API antes de implementar (documentar en `WHATSAPP_SETUP.md`/`TELEGRAM_SETUP.md` si aplica una limitación)

---

### COMP-10 — Encuestas CSAT/NPS automáticas post-cierre

**Prioridad:** 🟡 Media
**Esfuerzo estimado:** 2 días
**Dependencias:** COMP-09 (botones de respuesta rápida) — sin esto, la encuesta es solo texto

**Contexto:** respond.io envía automáticamente una encuesta de satisfacción (CSAT 1-5 o NPS) por el mismo canal justo después de cerrar una conversación, y guarda el resultado para reportar. CONNEX no tiene esto hoy; aplica directo sobre WhatsApp/Telegram ya implementados.

**Tareas:**
- Nueva tabla `csat_responses`: `{ id, tenantId, conversationId, contactId, channel, score, respondedAt }`
- Al cerrar una conversación (mismo punto donde se dispara `conversationSummaryService.js`), si el tenant tiene CSAT habilitado, enviar mensaje con botones 1-5 usando `sendQuickReply()` de COMP-09
- Webhook normalizado captura la respuesta del botón y la guarda en `csat_responses`
- Config por tenant: habilitar/deshabilitar, texto del mensaje, canal(es) donde aplica
- Nuevo reporte en `Reports.jsx`/`Analytics.jsx`: CSAT promedio, distribución de respuestas, tasa de respuesta

---

### COMP-11 — Reportes: Buckets de tiempo de respuesta/resolución + comparación de periodo

**Prioridad:** 🟡 Media
**Esfuerzo estimado:** 2 días
**Dependencias:** Ninguna (extiende `analyticsService.js`)

**Contexto:** `analyticsService.js` hoy da un promedio global y por agente de tiempo de primera respuesta. respond.io desglosa en buckets (<30s, 30s-2m, 2m-5m, 5m-10m, 10m-30m, 30m-1h, >1h) como % de conversaciones, y compara el periodo actual contra el periodo anterior equivalente.

**Tareas:**
- `analyticsService.js`: nueva función `getResponseTimeBreakdown(tenantId, range)` que devuelve el % de conversaciones en cada bucket
- Misma lógica para tiempo de resolución (`getResolutionTimeBreakdown`)
- Endpoint(s) nuevos o extender `GET /api/analytics/response-time` con query param `?breakdown=true`
- Calcular automáticamente el "periodo anterior equivalente" (si el rango es "últimos 14 días", comparar contra los 14 días previos a esos)
- UI: tabla de buckets + variación porcentual vs. periodo anterior (ver UX-APP-19, hacerlos juntos si es posible)

---

### COMP-12 — Reportes: Log de auditoría de asignaciones

**Prioridad:** 🔵 Backlog
**Esfuerzo estimado:** 1-2 días
**Dependencias:** Ninguna

**Contexto:** respond.io mantiene un log completo de cada cambio de asignación: timestamp, conversación, contacto, asignado anterior, asignado nuevo, quién hizo el cambio, origen (manual/automático). CONNEX asigna (`assignmentController.js`) pero no deja rastro histórico consultable.

**Tareas:**
- Nueva tabla `assignment_audit_log`: `{ id, tenantId, conversationId, contactId, previousAssignee, newAssignee, assignedBy, source ('manual'|'auto'), createdAt }`
- Insertar una fila cada vez que se ejecuta una reasignación (tanto manual vía endpoint existente como automática vía `assignmentService.js`)
- Nuevo endpoint `GET /api/reports/assignment-log` con paginación y filtros por fecha/agente
- Vista de tabla en `Reports.jsx`

---

### COMP-13 — Reportes: Leaderboard de agentes (humano + IA)

**Prioridad:** 🔵 Backlog
**Esfuerzo estimado:** 1-2 días
**Dependencias:** COMP-01 (para que el AI Agent tenga actividad medible)

**Contexto:** respond.io mide a los AI Agents como una entidad más en su leaderboard de rendimiento, junto a los agentes humanos (conversaciones asignadas, cerradas, etc.). Esto es coherente con que CONNEX ya trata a los agentes IA como registros propios en `ai_agents`.

**Tareas:**
- Extender `getAgentPerf()` de `analyticsService.js` para incluir filas de tipo `ai_agent` junto a las de usuarios humanos (mismo shape: assigned/closed/resolutionRate)
- UI: tabla combinada ordenable, con un ícono distinto para filas de tipo IA

---

### COMP-14 — Seguridad: Consentimiento explícito para acceso de soporte

**Prioridad:** 🔵 Backlog
**Esfuerzo estimado:** 1 día
**Dependencias:** Ninguna

**Contexto:** respond.io tiene un toggle explícito en Organization → Security: "Grant [empresa] team permission to access account for support" — el cliente decide si el equipo de soporte puede entrar a su cuenta, en vez de tener acceso implícito. Es un patrón de confianza barato de implementar.

**Tareas:**
- Campo `supportAccessGranted` (boolean, default false) en la tabla de organización/tenant
- Toggle en Settings → Seguridad (solo visible para owner/admin)
- Cualquier acceso futuro de "impersonation" por soporte (si se construye) debe verificar este flag antes de permitirse — documentar la regla en `SECURITY.md` aunque el impersonation en sí no exista todavía

---

### COMP-15 — Evaluación futura: Workflows multi-paso (NO iniciar sin aprobación)

**Prioridad:** 🔵 Backlog — solo para evaluación, no para implementar directo
**Esfuerzo estimado:** N/A (requiere spec nuevo si se aprueba)
**Dependencias:** Decisión explícita de `arquitecto--connex` + `product-owner--architect-superior--connex`

**Contexto:** respond.io permite encadenar hasta 100 pasos por workflow con 11 tipos de trigger y 19 tipos de acción (incluyendo branch condicional, wait, jump to step, HTTP request saliente). CONNEX tomó la decisión deliberada y documentada (`UX_SPEC_WORKFLOW_BUILDER.md`) de soportar exactamente 1 trigger + 1 acción por workflow, tras descartar un canvas libre sobre-diseñado. **No se recomienda revertir esa decisión solo por paridad con un competidor.**

**Tareas (solo si se decide avanzar):**
- Sesión de brainstorming con `product-owner--architect-superior--connex` para definir si el dolor real de los usuarios justifica el salto de complejidad
- Si se aprueba: nuevo spec en `docs/UX_SPEC_WORKFLOW_BUILDER_V2.md` antes de tocar código
- Referencia de paleta de nodos observada en respond.io (para inspiración, no como lista de requisitos): Branch, Wait, Jump to Step, Update Contact Field/Tag, HTTP Request, Trigger Another Workflow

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

**Contexto:** 22 de 53 componentes tienen `aria-*`/`role=` (conteo real verificado 2026-07-04 con grep recursivo — la estimación previa de 8/53 era incorrecta). Requerido para clientes enterprise y mercados regulados (sector salud, gobierno, banca).

**Tareas:**

> ✅ Ya cerrados 2026-07-04 (detalle en `docs/COMPLETED.md` → "Los 8 hallazgos 🟠 ALTO..."): `aria-label` en botones de `Inbox.jsx` (queda por revisar el resto de botones-ícono fuera de `Inbox.jsx`), focus trap en los 3 modales, contraste WCAG AA de footer y sidebar (solo cubrió los 2 casos reportados en el audit — falta una pasada completa sobre el resto de la UI).

- Agregar `<SkipToContent />` — link invisible que aparece al hacer Tab desde el inicio, salta al contenido principal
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

---

## Revisión Humana Pendiente — Infraestructura de Deploy (Vercel, Fly.io, Azure SQL)

> **Estado:** en pausa, a propósito. No tocar código ni docs de deploy hasta que el propietario del negocio decida.
> **Agregado:** 2026-07-02.

### Contexto del problema

Hay 4 documentos describiendo infraestructuras de deploy distintas sin que ninguno esté marcado como obsoleto:

- `docs/DEPLOYMENT.md` §2-3 — Railway o VPS+Docker Compose, ambos con SQL Server obligatorio.
- `.github/workflows/deploy-staging.yml` — VPS vía SSH + GHCR + `docker compose`. No es Railway ni Fly.io.
- El plan Fly.io + Vercel (movido íntegro a esta sección más abajo, ver "Plan de deploy Fly.io + Vercel") — sin SQL Server (fallback en memoria).
- `docs/DEPLOY_CHECKLIST.md` (actualizado 2026-07-01) — vuelve a asumir SQL Server + Docker Compose, no menciona Fly.io ni Vercel.

Contradicción adicional detectada: el paso **DEPLOY-04** (ver "Plan de deploy Fly.io + Vercel" más abajo en esta misma sección) decía originalmente que `deploy-staging.yml` "ya está configurado" para el plan Fly.io+Vercel, pero ese workflow en realidad despliega por SSH a un VPS con `docker compose` — la infraestructura vieja que este plan reemplaza, no Fly.io/Vercel. Ya se corrigió la nota de DEPLOY-04 abajo para reflejar esto.

### El problema de fondo (no es solo documentación)

El plan Fly.io+Vercel usa fallback en memoria: los datos (cuentas, conversaciones, feedback de testers) se pierden en cada reinicio del contenedor. Para una fase de pruebas abierta de varios días con testers externos, eso puede borrar el feedback antes de poder revisarlo.

### Opciones evaluadas (sin decidir todavía)

1. **Mantener Fly.io + Vercel + memoria** — $0, cero esfuerzo extra, pero se pierde el estado entre reinicios.
2. **Fly.io + Vercel + Azure SQL free tier** — $0, T-SQL real compatible con el driver `mssql` actual, sin tocar código del backend. Resuelve la pérdida de datos sin abrir una migración.
3. **Migrar a Supabase/Postgres** — NO recomendado para esta fase. Contradice la decisión de arquitectura ya tomada ("Base de datos: SQL Server con fallback en memoria", ver `.claude/rules/roadmap-features-connex.instructions.md`). Requeriría reescribir queries T-SQL → Postgres en todos los services. Es un proyecto de arquitectura aparte, no un ajuste de deploy.

### Pendiente de decisión humana

- [ ] Confirmar si el free tier de Fly.io sigue sin pedir tarjeta (las políticas cambian; verificar en fly.io antes de usarlo).
- [ ] Decidir si la fase de pruebas necesita persistencia real (Azure SQL) o si alcanza con fallback en memoria para sesiones cortas.
- [ ] Decidir si Supabase/Postgres se evalúa a futuro como cambio de arquitectura para producción (cuando haya presupuesto/clientes), no como parte de esta fase.
- [ ] Una vez decidido, consolidar `DEPLOYMENT.md`, `DEPLOY_CHECKLIST.md`, `deploy-staging.yml` y esta sección de `PENDING.md` en una sola fuente de verdad, marcando lo obsoleto explícitamente.
- [ ] **HSTS `preload` (nota viva ligada a esta decisión, agregada 2026-07-07 al cerrar `SEC-AUDIT-04`):** `backend/src/middleware/securityHeaders.js` ya declara HSTS explícito (`maxAge` 1 año + `includeSubDomains`) pero con `preload: false` a propósito. `seguridad--connex` fijó 3 condiciones simultáneas para revisar `preload: true` en el futuro: (1) dominio de producción fijado y estable (no en evaluación entre proveedores), (2) todo subdominio existente y previsible (`api.`, `app.`, `www.`) sirviendo HTTPS de forma permanente sin plan de downgrade, (3) el header `Strict-Transport-Security` corriendo en producción sin incidentes durante al menos un ciclo completo (recomendado: unas semanas). No evaluar `preload: true` hasta que la decisión de infraestructura de arriba esté resuelta. Detalle completo en `docs/COMPLETED.md`.

### Plan de deploy Fly.io + Vercel (movido aquí desde "Deploy Pre-Producción", en pausa)

> **Objetivo original:** Tener la app accesible públicamente para pruebas con testers usando el fallback en memoria (sin SQL Server).
> **Costo:** $0/mes. Sin base de datos persistente — los datos se reinician con el servidor.
> **Agente responsable:** `devops--connex`
> **No ejecutar** hasta resolver el checklist de decisiones de arriba (persistencia de datos durante pruebas).

#### DEPLOY-01 — Setup Vercel (frontend) — una sola vez

- [ ] Crear cuenta en [vercel.com](https://vercel.com) con la cuenta de GitHub
- [ ] Nuevo proyecto → importar repo `CONNEX` desde GitHub
- [ ] Configurar root directory: `frontend/`
- [ ] Framework preset: **Vite** (Vercel lo detecta automáticamente)
- [ ] Agregar variable de entorno: `VITE_API_URL` = `https://<nombre-app>.fly.dev` (se obtiene en DEPLOY-02)
- [ ] Deploy → Vercel genera URL pública tipo `connex-abc123.vercel.app`
- [ ] Desde ese momento: cada `git push` a `main` redespliega el frontend automáticamente

#### DEPLOY-02 — Setup Fly.io (backend) — una sola vez

**Prerequisitos (instalar una vez en la máquina local):**
```
# Windows PowerShell
iwr https://fly.io/install.ps1 -useb | iex
```

**Pasos:**
- [ ] Crear cuenta en [fly.io](https://fly.io) (gratis, no pide tarjeta para el free tier — verificar vigencia, ver checklist arriba)
- [ ] `flyctl auth login` — abre el navegador para autenticar
- [ ] `cd backend && flyctl launch` — detecta Node.js automáticamente, genera `fly.toml`
  - App name: elegir (ej. `connex-backend`)
  - Region: `iad` (Virginia, USA) o `gru` (São Paulo) — el más cercano
  - No configurar PostgreSQL cuando pregunte (usamos fallback en memoria)
- [ ] Configurar los secrets (variables de entorno) con el comando:
  ```
  flyctl secrets set NODE_ENV=production JWT_SECRET=<openssl rand -hex 32>
  ```
- [ ] Ver lista completa de variables mínimas en **DEPLOY-03** abajo
- [ ] `flyctl deploy` — primer deploy (~3-4 min)
- [ ] `flyctl status` — verificar que la app está `running`
- [ ] Copiar la URL pública (`https://connex-backend.fly.dev`) y usarla en DEPLOY-01 como `VITE_API_URL`

#### DEPLOY-03 — Variables de entorno mínimas en Fly.io

Configurar con `flyctl secrets set NOMBRE=valor` o desde el dashboard de Fly.io → Secrets:

| Variable | Descripción | Valor de ejemplo |
|----------|-------------|-----------------|
| `NODE_ENV` | Modo producción | `production` |
| `JWT_SECRET` | Clave de firma JWT — generar aleatoria | `openssl rand -hex 32` |
| `CORS_ORIGIN` | URL del frontend en Vercel | `https://connex-abc123.vercel.app` |
| `SEED_ADMIN_EMAIL` | Email del usuario admin | `admin@connex.io` |
| `SEED_ADMIN_PASSWORD` | Password del usuario admin | `AdminConnex2025++` |
| `SEED_SUBADMIN_EMAIL` | — | `subadmin@connex.io` |
| `SEED_SUBADMIN_PASSWORD` | — | `SubAdminConnex2025++` |
| `SEED_BACKUP_EMAIL` | — | `backup.admin@connex.io` |
| `SEED_BACKUP_PASSWORD` | — | `BackupAdminConnex2025++` |
| `SEED_TESTER1_EMAIL` | — | `tester1@connex.io` |
| `SEED_TESTER1_PASSWORD` | — | `Tester1Connex2025++` |
| `SEED_TESTER2_EMAIL` | — | `tester2@connex.io` |
| `SEED_TESTER2_PASSWORD` | — | `Tester2Connex2025++` |
| `SEED_DEMO_EMAIL` | — | `demo@connex.io` |
| `SEED_DEMO_PASSWORD` | — | `DemoConnex2025++` |
| `SEED_TESTUSER_EMAIL` | — | `test.user@connex.io` |
| `SEED_TESTUSER_PASSWORD` | — | `TestUserConnex2025++` |

> **Sin SQL Server:** no configurar `MSSQL_*`. El backend arranca en modo fallback en memoria automáticamente.
> **Verificar nombres exactos** de las variables SEED en `backend/.env.example` antes de configurarlas.

#### DEPLOY-04 — Deploy automático con GitHub Actions (opcional pero recomendado)

Permite que cada `git push` redeploy tanto el frontend como el backend automáticamente:

- [ ] Obtener token de Fly.io: `flyctl tokens create deploy` → copiar el token
- [ ] En GitHub: Settings → Secrets and variables → Actions → New repository secret
  - `FLY_API_TOKEN` = token de Fly.io
  - `VERCEL_TOKEN` = token de Vercel (Settings → Tokens en vercel.com)
  - `VERCEL_ORG_ID` y `VERCEL_PROJECT_ID` (se obtienen con `vercel link` en la carpeta `frontend/`)
- [ ] **Corregir antes de usar:** `.github/workflows/deploy-staging.yml` actualmente despliega por SSH a un VPS con `docker compose` (infraestructura vieja), NO a Fly.io/Vercel. Hay que reescribirlo o crear un workflow nuevo.

#### DEPLOY-05 — Verificación post-deploy

Después de que ambos estén arriba, verificar en orden:

- [ ] `https://connex-backend.fly.dev/api/health` → debe devolver `{ "status": "ok" }`
- [ ] Abrir `https://connex-abc123.vercel.app` → debe cargar el Landing
- [ ] Login con `admin@connex.io` / `AdminConnex2025++` → debe entrar al dashboard
- [ ] Inbox carga sin errores en consola
- [ ] Socket.IO conecta (ícono de estado en el dashboard)
- [ ] Compartir URL con los testers y confirmar que pueden loguear
