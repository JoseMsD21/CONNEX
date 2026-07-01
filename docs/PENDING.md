# CONNEX — Pendientes y Backlog

> **Propósito:** Solo tareas futuras, deuda técnica activa y próximos pasos.
> El historial de lo resuelto está en `docs/COMPLETED.md`.
> **Última actualización:** 2026-07-01 — NEG-01/02/03 resueltos. Cambios temporales para fase de pruebas con testers activados.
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

## Mesa de Trabajo 2026-06-29 — Hallazgos Nuevos

### BASE DE DATOS

### SEGURIDAD


~~#### SEC-03 — `ENCRYPTION_KEY` ausente en secrets de GitHub Actions CI — RESUELTO 2026-06-30~~
~~`ENCRYPTION_KEY: ${{ secrets.ENCRYPTION_KEY }}` agregado en el step "Run test suite" de `.github/workflows/ci.yml`. Si el secret no está configurado en GitHub, Actions pasa string vacío y `cryptoUtils.js` lanza error descriptivo en vez del 500 opaco anterior. Acción manual pendiente: crear el secret `ENCRYPTION_KEY` en GitHub Settings > Secrets and variables > Actions con `openssl rand -hex 32`.~~

### TESTS

#### QA-01 — Falta `cryptoUtils.test.js` (CRÍTICO — código de seguridad sin tests)
- **Agente:** `qa--tester--connex`
- **Cobertura faltante:** Round-trip encrypt/decrypt, key corrupta lanza error descriptivo, `ENCRYPTION_KEY` ausente lanza error.

#### QA-02 — Falta `facebook.test.js`
- **Agente:** `qa--tester--connex`
- **Cobertura faltante:** GET config excluye `pageAccessToken`/`appSecret`/`verifyToken`, PUT config, webhook HMAC-SHA256.

#### QA-03 — Falta `campaigns.test.js`
- **Agente:** `qa--tester--connex`
- **Cobertura faltante:** CRUD campañas, addRecipients, send (202), stats shape.

#### QA-04 — Falta cobertura BYOK en `ai.test.js`
- **Agente:** `qa--tester--connex`
- **Cobertura faltante:** PUT con `customApiKey` → GET devuelve `hasCustomKey: true` sin exponer la key. PUT con `customApiKey: null` → `hasCustomKey: false`.

#### QA-05 — `rate_limiting.test.js` existe pero está excluido de `npm test`
- **Archivo:** `backend/package.json`
- **Agente:** `qa--tester--connex`
- **Fix:** Agregar `rate_limiting.test.js` al array de archivos en el script `npm test`.

#### QA-06 — `channels.test.js` hardcodea exactamente 4 canales
- **Archivo:** `backend/tests/channels.test.js`
- **Agente:** `qa--tester--connex`
- **Impacto:** Agregar Email como canal rompe el test `assert.equal(status.channels.length, 4)`.
- **Fix:** Cambiar a `assert.ok(status.channels.length >= 4)` y validar presencia de canales específicos individualmente.

#### QA-07 — Falta verificación de campos sensibles en GET WhatsApp y Telegram
- **Agente:** `qa--tester--connex`
- **Cobertura faltante:** `GET /api/whatsapp/config` → `accessToken` no en response. `GET /api/telegram/config` → `botToken` no en response. (Instagram sí lo verifica explícitamente).

### FRONTEND / UX

~~#### FE-01 — `conversationStatuses.js` usa clases `blue-*` y `gray-*` (paleta legacy)~~
~~**RESUELTO 2026-06-30** — `conversationStatuses.js`: `bg-blue-500/text-blue-400` → `bg-indigo-500/text-indigo-400` (active) y `bg-gray-500/text-gray-400` → `bg-slate-500/text-slate-400` (closed). `Inbox.jsx:BUILTIN_STATUS_COLORS`: `active` y `open` de `'#3B82F6'` (blue-500) → `'#6366F1'` (indigo-500) para consistencia con `ContactContextPanel.jsx`.~~

~~#### FE-02 — `ConfirmModal` sin semántica de diálogo ARIA (WCAG 2.1 nivel A)~~
~~**RESUELTO 2026-06-30** — `ConfirmModal.jsx`: div contenedor con `role="dialog"`, `aria-modal="true"`, `aria-labelledby="confirm-modal-title"`; `<h2>` con `id="confirm-modal-title"`.~~

~~#### FE-03 — `ContactContextPanel` tabs sin semántica ARIA~~
~~**RESUELTO 2026-06-30** — `ContactContextPanel.jsx`: `TabBar` con `role="tablist"` + `aria-label`; cada botón con `role="tab"`, `aria-selected`, `id`, `aria-controls`; cada panel con `role="tabpanel"`, `id`, `aria-labelledby`.~~

~~#### FE-04 — `CHANNEL_META` duplicado en `ContactContextPanel`~~
~~**RESUELTO 2026-06-30** — `Inbox.jsx` exporta `CHANNEL_META` como named export. `ContactContextPanel.jsx` importa desde `./Inbox` eliminando la definición local duplicada.~~

~~#### FE-05 — `WorkflowBuilder` diverge en paleta de nodos vs spec~~
~~**RESUELTO 2026-06-30** — Paleta extendida APROBADA como canónica: trigger → indigo, condition → amber, action → emerald. Comentario en `WorkflowBuilder.jsx:STEP_STYLES` actualizado para reflejar la decisión. No revertir.~~

~~#### FE-06 — Services de Fase 6 faltantes en el frontend~~
~~**RESUELTO 2026-06-30** — Creados 5 services nuevos en `frontend/src/services/`:~~
~~- `facebookService.js`: getConfig, saveConfig, getStatus, sendReply~~
~~- `emailService.js`: getConfig, saveConfig, sendEmail~~
~~- `campaignService.js`: getCampaigns, getCampaignById, createCampaign, updateCampaign, deleteCampaign, sendCampaign, getCampaignStats~~
~~- `searchService.js`: searchGlobal, searchConversations, searchContacts, searchMessages, searchKnowledgeBase~~
~~- `pushService.js`: getNotificationPrefs, saveNotificationPrefs, subscribePush, unsubscribePush~~

### DOCUMENTACIÓN

~~#### DOC-02 — `API_REFERENCE.md`: response shapes de billing incorrectos~~
~~**RESUELTO 2026-07-01** — Corregidos response shapes en `docs/API_REFERENCE.md`: `GET /api/billing/trial-status` ahora muestra `active/expired/daysRemaining/trialEndsAt`; `POST /api/billing/checkout` devuelve `{ url, sessionId }`; `POST /api/campaigns/:id/send` devuelve `{ started: true, recipientCount: N }`; `GET /api/campaigns/:id/stats` devuelve campos directos sin wrapper `stats`. Commit: `1a803fd`.~~

~~#### DOC-03 — `API_REFERENCE.md`: sección Pipeline con encoding corrupto~~
~~**RESUELTO 2026-07-01** — Regenerada la sección Pipeline de Ventas con 7 endpoints documentados correctamente: GET/POST/PUT/DELETE /api/pipeline/stages, PATCH /api/pipeline/conversations/:id/stage, POST /api/pipeline/contacts/:contactId/move, GET /api/pipeline/board. Todos los response shapes verificados contra `pipelineController.js`. Commit: `1a803fd`.~~

~~#### DOC-05 — `BACKEND_GUIDE.md`: directorio y conteo de tests desactualizados~~
~~**RESUELTO 2026-07-01** — Directorio actualizado con todos los archivos de Fase 6. Conteo de tests actualizado a 421/45 suites (418 passing). Sección "Raw body parser para webhooks" agregada como patrón estándar. Commits: `1a803fd`, `docs: test-count 2026-07-01`.~~

~~#### DOC-06 — `DEVELOPMENT.md`: tabla de variables de entorno desactualizada~~
~~**RESUELTO 2026-07-01** — Variables de Fase 6 ya estaban en la tabla (ENCRYPTION_KEY, STRIPE_SECRET_KEY, WOMPI_PRIVATE_KEY, VAPID_*, GROQ_API_KEY, GOOGLE_AI_KEY, GLITCHTIP_DSN, AXIOM_TOKEN, MEILISEARCH_URL/MASTER_KEY). Conteo de tests actualizado de 365 → 421. Commit: `1969884`.~~

~~#### DOC-07 — `DEPLOYMENT.md`: checklist pre-deploy sin items de Fase 6~~
~~**RESUELTO 2026-07-01** — Agregada sección "Fase 6 — Billing, Push, Búsqueda y Observabilidad" al checklist con items para: ENCRYPTION_KEY, VAPID keys, MEILISEARCH_MASTER_KEY, Redis con auth (OPS-02), GLITCHTIP_DSN, STRIPE/WOMPI claves de producción y webhooks. Commit: `1969884`.~~

~~#### DOC-08 — `BILLING.md`: inconsistencia entre planes legacy y nuevos~~
~~**RESUELTO 2026-07-01** — Eliminada la sección "Planes disponibles (legacy)" con la estructura Free/Pro/Enterprise. Reemplazada con "Estructura de planes activa en el código" que documenta las dos columnas DB (`subscriptionPlan` legacy + `plan` activo), sus valores válidos y la nota de migración pre-cobro. Nombres de plan en la tabla principal actualizados a los IDs del código: Trial/Free/Pro/Business/Enterprise. Commit: `1969884`.~~

### DEVOPS / INFRAESTRUCTURA

~~#### OPS-01 — `MEILISEARCH_MASTER_KEY` tiene fallback inseguro en docker-compose~~
~~**RESUELTO 2026-07-01** — Eliminado el fallback `:-masterkey_dev` en `docker-compose.yml`. La variable `MEILI_MASTER_KEY` ahora es `${MEILISEARCH_MASTER_KEY}` sin default. Si la var no está definida, Meilisearch no arranca con auth. Comentario en el servicio y checklist de `DEPLOYMENT.md` actualizado para instrucción de generación de la clave.~~

~~#### OPS-02 — Redis sin autenticación en docker-compose para producción~~
~~**RESUELTO 2026-07-01** — Documentado en `docs/DEPLOYMENT.md`: nueva sección "Redis con autenticación en producción" con ejemplo de `docker-compose.override.yml` usando `--requirepass ${REDIS_PASSWORD}` y patrón de `REDIS_URL` con contraseña. Ítem agregado al checklist pre-deploy de la sección 5.~~

~~#### OPS-03 — Puerto 7700 de Meilisearch expuesto públicamente~~
~~**RESUELTO 2026-07-01** — `docker-compose.yml`: servicio `meilisearch` cambiado de `ports: ['7700:7700']` a `expose: ['7700']`. El puerto solo es accesible dentro de la red Docker interna. Comentario en el servicio explica cómo re-exponer en dev local con `docker-compose.override.yml`.~~

~~#### OPS-04 — `deploy-staging.yml` tiene step de deploy como placeholder~~
~~**RESUELTO 2026-07-01** — Job `build` renombrado a `build-and-deploy` con 3 steps reales: (1) login a GHCR con `GITHUB_TOKEN`, (2) build + push con `docker/build-push-action@v5` taggeando `ghcr.io/<owner>/connex-backend:<sha>` y `:staging`, (3) deploy SSH con `appleboy/ssh-action@v1.0.3` ejecutando `docker compose pull && docker compose up -d --no-deps backend`. Secrets requeridos documentados en el encabezado del workflow.~~

### NEGOCIO / PRODUCTO

~~#### NEG-01 — Sin onboarding guiado post-registro~~
~~**RESUELTO 2026-07-01** — Wizard de 3 pasos: canal → invitar agente → primera respuesta rápida. Endpoint `GET /api/onboarding/status` implementado. `OnboardingWizard.jsx` rediseñado y activado desde `App.jsx`. 16 tests nuevos en `test/onboarding.test.js`.~~

~~#### NEG-02 — Sin emails transaccionales~~
~~**RESUELTO 2026-07-01** — `transactionalEmailService.js` con 4 funciones (bienvenida, invitación, trial, SLA). No-op silencioso si SMTP no configurado. Hooks en `authController.js` (register) y `tenantMembersController.js` (invite). 12 tests nuevos en `test/transactionalEmail.test.js`.~~

~~#### NEG-03 — Campañas WhatsApp sin protecciones anti-spam~~
~~**RESUELTO 2026-07-01** — Tabla `campaign_optouts` + columnas `hourlyRateLimit`/`blockRate`/`templateName` en `campaigns` + `isOptedOut` en `campaign_recipients`. Rate limiting por hora, auto opt-out ante error Meta 131026, alerta `blockRate >1.5%`. Job `campaignBlockRateChecker.js` (cada 5 min). Endpoints: `GET/PUT /api/campaigns/anti-spam-config`, `GET /api/campaigns/optouts`, `DELETE /api/campaigns/optouts/:phone`. Frontend: `CampaignBlockRateAlert.jsx`, `OptOutsTable.jsx`, `AntiSpamConfigPanel.jsx`. 10 tests nuevos en `test/campaignAntiSpam.test.js`.~~

---

## Deuda Técnica Activa

Ninguna deuda técnica activa de severidad crítica. Los hallazgos de la mesa de trabajo 2026-06-29 están catalogados arriba con su prioridad.

---

## Tareas Arquitectónicas

> No hay tareas arquitectónicas pendientes. ARQU-02 completado el 2026-06-29.
>
> Pendiente: Documentar 4 decisiones arquitectónicas sin ADR (cacheManager, jobQueue, cryptoUtils, tenantUtils) — ver DOC-04.

---

## Acciones Manuales (no son código)

> Las acciones manuales de la fase de pruebas están en **## Cambios Temporales — Fase de Pruebas con Testers** (arriba).
> Esta sección contiene acciones estructurales independientes de la fase de pruebas.

### TODO-LEGAL — Datos legales de la empresa

- **Componente:** `frontend/src/data/companyInfo.js`
- **Estado actual:** Tiene valores demo ficticios temporales desde 2026-07-01 (ver sección Cambios Temporales).
- **Fix:** Reemplazar `nit`, `phone`, `address` con valores reales antes del lanzamiento público (requisito Ley 1581 Colombia).
- **Responsable:** Propietario del negocio.

### BILLING-DOC — Actualizar docs/BILLING.md con estructura de precios final

- **Descripción:** Ver DOC-08. La inconsistencia legacy/nuevo debe resolverse antes del primer cobro real.
- **Responsable:** Propietario del negocio / tech writer + db--admin--connex (migración de valores en DB).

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

### Horizonte 1 — Desbloquear el primer cliente (acciones manuales, sin código)

1. Rotar contraseña `***REMOVED***` en SQL Server Management Studio
2. Completar `frontend/src/data/companyInfo.js` con NIT, teléfono y dirección reales (TODO-LEGAL)
3. Crear productos en Stripe (Básico $19, Profesional $69, Business $149) y obtener Price IDs
4. Crear cuenta en Wompi con NIT real
5. Crear cuentas en Groq, Cloudflare Workers AI, Google AI, OpenAI, Anthropic
6. Configurar todas las variables en `.env` de producción (ver `backend/.env.example`)
7. Generar VAPID keys: `npx web-push generate-vapid-keys`
8. `cd backend && npm install` — instalar dependencias nuevas
9. Ejecutar migración del tenant `'default'` (pasos 3.1-3.4 de `MULTITENANT_ACTIVATION_CRITERIA.md`)
10. Verificar criterios Go/No-Go y activar `MULTI_TENANT_STRICT=true` en staging

### Horizonte 2 — Demo convincente (código, ~1-2 semanas)

1. ~~**NEG-01**~~ — ✅ RESUELTO — Wizard de onboarding post-registro
2. ~~**NEG-02**~~ — ✅ RESUELTO — Emails transaccionales mínimos
3. **FE-02** — `SettingsMobileNav` con `<select>` nativo (1 día)
4. **DE-02** — Timeouts en llamadas de IA (2 horas)
5. **QA-01** — `cryptoUtils.test.js` (medio día — código de seguridad crítico sin tests)

### Horizonte 3 — Estabilización post-primer cliente (3-6 semanas)

1. **DE-01** — Limitar `searchRelevant` con TOP N
2. **DE-03** — Bulk INSERT en `insertRecipientsToDb`
3. **DE-04** — Límite de filas en exportación CSV
4. **DE-05** — Cancelación de campañas
5. ~~**NEG-03**~~ — ✅ RESUELTO — Protecciones anti-spam para campañas WhatsApp
6. ~~**DOC-01 a DOC-08**~~ — ✅ RESUELTO (DOC-02/03/05/06/07/08 completados 2026-07-01; DOC-01 y DOC-04 pendientes si existen)
7. ~~**QA-02 a QA-07**~~ — ✅ RESUELTO (commit `4c5335a`)
8. **FE-03, FE-04** — Accesibilidad ARIA en modales y tabs
9. ~~**OPS-01 a OPS-04**~~ — ✅ RESUELTO (commit `f9e968e`)
