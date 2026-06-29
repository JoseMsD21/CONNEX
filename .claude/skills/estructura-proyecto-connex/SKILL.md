---
name: estructura-proyecto-connex
description: Árbol completo de archivos del proyecto CONNEX con la responsabilidad de cada uno. Úsala cuando no sepas dónde crear un archivo nuevo o dónde está una funcionalidad específica.
---

Lee el archivo `docs/AGENTS_QUICK_REF.md` del proyecto, sección **"Estructura de Carpetas"**, y úsala para responder.

Para guías de ubicación más detalladas:
- Agregar feature al backend → `docs/BACKEND_GUIDE.md`
- Agregar feature al frontend → `docs/FRONTEND_GUIDE.md`

No uses la estructura de conversaciones anteriores — el proyecto ha crecido significativamente e incluye controllers, services y routes para múltiples canales, fases y módulos que no estaban documentados antes.

**Archivos añadidos desde la última actualización (Fases 3-6A y Sprints recientes):**

**Backend — Controllers:**
- `backend/src/controllers/quickRepliesController.js` — CRUD de respuestas rápidas (Fase 6A)
- `backend/src/controllers/conversationStatusesController.js` — CRUD de estados personalizados (Fase 6A)
- `backend/src/controllers/pipelineController.js` — gestión del tablero Kanban/pipeline (Sprint 6)

**Backend — Services:**
- `backend/src/services/quickRepliesService.js` — lógica de negocio para quick replies con fallback en memoria (Fase 6A)
- `backend/src/services/conversationStatusesService.js` — lógica de estados personalizados con fallback en memoria (Fase 6A)
- `backend/src/services/pipelineService.js` — lógica del pipeline de etapas con fallback en memoria (Sprint 6)

**Backend — Routes:**
- `backend/src/routes/quickRepliesRoutes.js` — rutas REST para quick replies (Fase 6A)
- `backend/src/routes/conversationStatusesRoutes.js` — rutas REST para estados de conversación (Fase 6A)
- `backend/src/routes/pipelineRoutes.js` — rutas REST para pipeline (Sprint 6)

**Backend — Jobs y Utils:**
- `backend/src/jobs/slaBreachChecker.js` — job periódico de verificación de incumplimiento SLA (Fase 4)
- `backend/src/utils/businessHoursHelper.js` — cálculo de horas hábiles para SLA (Sprint 4)
- `backend/src/utils/aiPipeline.js` — pipeline de procesamiento IA (clasificación, sentiment, embeddings) (Fase 3)
- `backend/src/utils/sentimentAnalyzer.js` — análisis de sentimiento de mensajes entrantes (Fase 3)
- `backend/src/utils/embeddingHelper.js` — generación y búsqueda de embeddings para IA (Fase 3)
- `backend/src/utils/cacheManager.js` — caché LRU in-process + Redis opcional; exports: get, set, invalidate, invalidatePattern y constantes TTL_* (Sprint Escalabilidad)
- `backend/src/utils/tenantUtils.js` — helpers RLS: assertTenantScope(), validateTenantId() (Sprint Escalabilidad)
- `backend/src/queues/jobQueue.js` — cola general async: registerWorker, enqueueJob, getJobStatus, startJobWorker, closeJobQueue (Sprint Escalabilidad)
- `backend/src/controllers/jobsController.js` — controller para GET /api/jobs/:jobId/status (Sprint Escalabilidad)
- `backend/src/routes/jobsRoutes.js` — rutas /api/jobs (Sprint Escalabilidad)
- `backend/src/db/migrations/001_performance_indexes.sql` — 19 índices de performance para SQL Server (Sprint Escalabilidad)

**Frontend — Components:**
- `frontend/src/components/Pipeline.jsx` — tablero Kanban de etapas de pipeline (Sprint 6)
- `frontend/src/components/NotificationsBell.jsx` — campana de notificaciones en tiempo real (FE-BAJA-01)
- `frontend/src/components/AcceptInvitation.jsx` — pantalla de aceptación de invitación a tenant (Fase 5)
- `frontend/src/components/channels/TelegramConnectWizard.jsx` — wizard de conexión de canal Telegram (Fase 2.5)

**Frontend — Services:**
- `frontend/src/services/quickRepliesService.js` — cliente API para quick replies (Fase 6A)
- `frontend/src/services/conversationStatusesService.js` — cliente API para estados de conversación (Fase 6A)
- `frontend/src/services/pipelineService.js` — cliente API para pipeline (Sprint 6)
- `frontend/src/services/businessHoursService.js` — cliente API para horarios de atención (Sprint 4)

**Convenciones del proyecto para nuevos archivos:**
- Controllers van en `backend/src/controllers/` — nunca contienen lógica de negocio directa.
- Services van en `backend/src/services/` — siempre incluyen fallback en memoria (array en JS).
- Routes van en `backend/src/routes/` — solo mapeo de método+ruta → handler del controller.
- Jobs periódicos van en `backend/src/jobs/` — se registran en el arranque del servidor.
- Helpers reutilizables de backend van en `backend/src/utils/`.
- Componentes React van en `frontend/src/components/` — sin lógica de negocio compleja.
- Servicios de frontend van en `frontend/src/services/` — solo llamadas axios al backend.
