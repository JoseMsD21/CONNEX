---
description: Contexto del roadmap de CONNEX para que los agentes sepan en qué fase está el proyecto y qué viene
---

CONNEX es una plataforma omnichannel de atención al cliente en transición de Fase 2 a Fase 3. La Fase 1 (Estabilización) y Fase 2 (Canales) están CERRADAS y completamente implementadas.

No hay bugs críticos ni altos activos. Antes de cualquier tarea nueva, verifica `docs/PENDING.md` para el estado real de bugs.

FASE 1 — ESTABILIZACIÓN: CERRADA
- Auth completo (register, login, refresh, logout, change-password, rate limiting)
- JWT via cookies HttpOnly (connex_access 15min + connex_refresh 7d)
- Chat: conversaciones CRUD + mensajes + Socket.IO real-time autenticado
- WhatsApp webhook + config + send con HMAC-SHA256
- Telegram webhook + config + send con secretToken
- Landing + Login + Dashboard UI
- Reports backend + frontend
- Notifications backend
- Tests de integración 52/52
- @fastify/helmet headers de seguridad HTTP
- Socket.IO autenticado: verifica JWT en handshake, persiste mensajes antes de broadcast
- BUG-MIN01..04 resueltos (Recuérdame, links, OAuth, companyName wizard)

FASE 2 — CANALES: CERRADA
- webhookQueue.js (cola in-process FIFO)
- channelBase.js (findOrCreate + normalizeMessage + retryWithBackoff)
- webhookHelper.js (emitToRoom + emitBroadcast)
- GET /api/channels/status con panel de estado
- lastMessageAt + lastError en tablas de canales
- Asignación PATCH /api/chat/conversations/:id/assign + Socket.IO conversationAssigned
- Exportación CSV GET /api/chat/conversations/export
- OnboardingWizard modal 4 pasos

FASE 3 — IA Y AUTOMATIZACIÓN (pendiente):
- Integración Claude API / OpenAI para respuestas automáticas
- Sistema RAG con base de conocimiento por empresa (tabla knowledge_base)
- Workflows visuales: "si X entonces Y" (tabla workflows)
- Detección de intención y análisis de sentimiento

FASE 4 — CRM AVANZADO (pendiente):
- Asignación automática de conversaciones por carga de agente (T22 — especificado en BUSINESS_RULES_ASSIGNMENT.md)
- CRM contactos 360° unificado por canal (T23 — especificado en CRM_CONTACT_MODEL.md)
- PQR colombiano automatizado
- Etiquetas y segmentación en conversaciones

FASE 5 — EMPRESARIAL / MULTI-TENANT (pendiente):
- Multi-tenant completo: diseño APROBADO en ARCHITECTURE_MULTITENANT.md. Tareas MT-01 a MT-10 en PENDING.md.
  Las tablas tenants, tenant_members y columnas tenantId ya existen. Solo falta activar el flujo end-to-end.
- Roles y permisos granulares por tenant (roles: owner, admin, agent, viewer)
- API pública REST + Swagger/OpenAPI protegida por api_tokens
- Facturación y planes (Stripe o similar)
- Analytics avanzado con SLA y métricas de tiempo de respuesta

DECISIONES DE ARQUITECTURA TOMADAS (no cambiar sin aprobación del arquitecto):
- Backend: Fastify (no Express)
- Base de datos: SQL Server con fallback en memoria (obligatorio en todos los services)
- Real-time: Socket.IO (no WebSockets puros)
- Auth: JWT stateless con cookies HttpOnly (connex_access 15min + connex_refresh 7d)
- Frontend: React + Vite (no Next.js)
- IDs: UUID v4 (nunca incrementales)
- Cola de mensajes: in-process (Fase 2); BullMQ se evalúa en Fase 3 si volumen > 500 msg/min sostenido
