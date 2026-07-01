# CONNEX — Pendientes y Backlog

> **Propósito:** Solo tareas futuras, deuda técnica activa y próximos pasos.
> El historial de lo resuelto está en `docs/COMPLETED.md`.
> **Última actualización:** 2026-06-30 — AUD-01 a AUD-04, BC-01 a BC-05, FIX-01 a FIX-09, SEC-02 y acción SQL Server movidos a COMPLETED.md. Solo permanecen en este archivo los pendientes activos.
> **Fase actual:** Fases 1-5 + Sprint Escalabilidad + Fases 6A-6E completados.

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

#### DOC-02 — `API_REFERENCE.md`: response shapes de billing incorrectos
- **Archivo:** `docs/API_REFERENCE.md`
- **Agente:** `backend--dev--connex`
- **Fix:**
  - `GET /api/billing/trial-status`: `isInTrial` → `active`, agregar `expired`
  - `POST /api/billing/checkout`: `{ checkoutUrl }` → `{ url, sessionId }`
  - `POST /api/campaigns/:id/send`: `{ dispatched: true }` → `{ started: true, recipientCount: N }`
  - `GET /api/campaigns/:id/stats`: corregir campos (`recipientCount`, `sentCount`, `failedCount` sin wrapper `stats`)

#### DOC-03 — `API_REFERENCE.md`: sección Pipeline con encoding corrupto
- **Archivo:** `docs/API_REFERENCE.md:1872-1919`
- **Agente:** `backend--dev--connex`
- **Fix:** Regenerar documentación de los 5 endpoints de pipeline con campos correctos.

#### DOC-05 — `BACKEND_GUIDE.md`: directorio y conteo de tests desactualizados
- **Archivo:** `docs/BACKEND_GUIDE.md`
- **Agente:** `backend--dev--connex`
- **Fix:** Actualizar directorio con todos los controllers/services/routes de Fase 6. Actualizar `229/229 tests` → `365/365 tests`. Agregar sección "Raw body parser para webhooks" como patrón estándar.

#### DOC-06 — `DEVELOPMENT.md`: tabla de variables de entorno desactualizada
- **Archivo:** `docs/DEVELOPMENT.md`
- **Agente:** `devops--connex`
- **Fix:** Agregar las variables de Fase 6 a la tabla: `ENCRYPTION_KEY`, `STRIPE_SECRET_KEY`, `WOMPI_PRIVATE_KEY`, `VAPID_PUBLIC_KEY/PRIVATE_KEY/EMAIL`, `GROQ_API_KEY`, `GOOGLE_AI_KEY`, `GLITCHTIP_DSN`, `AXIOM_TOKEN`, `MEILISEARCH_URL`. Actualizar conteo de tests a 365.

#### DOC-07 — `DEPLOYMENT.md`: checklist pre-deploy sin items de Fase 6
- **Archivo:** `docs/DEPLOYMENT.md`
- **Agente:** `devops--connex`
- **Fix:** Agregar al checklist: VAPID keys, ENCRYPTION_KEY, MEILISEARCH_MASTER_KEY en producción, Redis con auth, GLITCHTIP_SECRET_KEY.

#### DOC-08 — `BILLING.md`: inconsistencia entre planes legacy y nuevos
- **Archivo:** `docs/BILLING.md`
- **Agente:** `product-owner--architect-superior--connex`
- **Descripción:** El documento tiene dos estructuras contradictorias: Free/Pro/Enterprise (legacy) vs Trial/Básico/Profesional/Business/Enterprise (nuevo). La columna `subscriptionPlan` en DB usa los valores legacy.
- **Fix:** Elegir una estructura, migrar los valores en DB, eliminar la sección legacy de `BILLING.md`. Hacerlo antes del primer cobro real.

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

#### NEG-01 — Sin onboarding guiado post-registro
- **Agente:** `product-owner--architect-superior--connex`
- **Descripción:** Un usuario nuevo llega a un Inbox vacío sin guía. Time-to-value mínimo para la demo.
- **Fix:** Wizard de 3 pasos: conectar canal → invitar agente → crear primera respuesta rápida. ~3 días frontend + 1 día backend.

#### NEG-02 — Sin emails transaccionales
- **Agente:** `product-owner--architect-superior--connex`
- **Descripción:** No se envían emails de bienvenida, invitación de miembros, alerta de trial venciendo, ni notificación de SLA incumplido. `nodemailer` ya está en dependencias.
- **Fix:** Templates HTML + integración con hooks existentes (register, invite, trialService). ~2 días.

#### NEG-03 — Campañas WhatsApp sin protecciones anti-spam
- **Agente:** `product-owner--architect-superior--connex`
- **Impacto:** Meta suspende números con >2% de tasa de bloqueo. Un cliente puede perder su número de WhatsApp Business por usar campañas agresivas.
- **Fix:** (a) Validación de plantillas aprobadas por Meta antes de enviar, (b) límite de velocidad configurable (default: ≤1,000 msg/hora), (c) opt-out automático ante respuestas de rechazo, (d) alerta cuando tasa de bloqueo supera 1.5%.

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

### TODO-LEGAL — Datos legales de la empresa

- **Componente:** `frontend/src/data/companyInfo.js`
- **Fix:** Completar `nit`, `phone`, `address` con valores reales antes del primer deploy a producción (requisito Ley 1581 Colombia).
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

1. **NEG-01** — Wizard de onboarding post-registro (3 días frontend + 1 día backend)
2. **NEG-02** — Emails transaccionales mínimos: bienvenida, invitación, trial expiring (2 días)
3. **FE-02** — `SettingsMobileNav` con `<select>` nativo (1 día)
4. **DE-02** — Timeouts en llamadas de IA (2 horas)
5. **QA-01** — `cryptoUtils.test.js` (medio día — código de seguridad crítico sin tests)

### Horizonte 3 — Estabilización post-primer cliente (3-6 semanas)

1. **DE-01** — Limitar `searchRelevant` con TOP N
2. **DE-03** — Bulk INSERT en `insertRecipientsToDb`
3. **DE-04** — Límite de filas en exportación CSV
4. **DE-05** — Cancelación de campañas
5. **NEG-03** — Protecciones anti-spam para campañas WhatsApp
6. **DOC-01 a DOC-08** — Actualizar toda la documentación técnica
7. **QA-02 a QA-07** — Tests faltantes de Fase 6
8. **FE-03, FE-04** — Accesibilidad ARIA en modales y tabs
9. **OPS-01 a OPS-04** — Hardening de infraestructura
