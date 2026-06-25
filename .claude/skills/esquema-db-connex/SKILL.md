---
name: esquema-db-connex
description: Esquema completo de la base de datos de CONNEX. Úsala cuando necesites crear queries, agregar tablas, o entender las relaciones entre entidades.
---

Lee el archivo `docs/DATABASE.md` del proyecto y usa su contenido para responder.

Este archivo es la fuente de verdad actualizada del schema. Incluye:
- Las 29 tablas activas con todas sus columnas, tipos SQL, constraints y defaults
- Diagrama ER en ASCII
- Índices existentes
- Convención de tipos SQL del proyecto
- Estrategia de migraciones (patrón IF NOT EXISTS)
- Política de campos sensibles (qué nunca exponer)
- Tablas planeadas para fases futuras

**Total de tablas activas (a 2026-06-24): 29**

Tablas del core (Fases 1-2):
- `tenants` — organización / empresa cliente
- `users` — usuarios del sistema (agentes, admins)
- `agents` — perfil de agente vinculado a user
- `tenant_members` — membresía de usuario en tenant (roles: owner/admin/agent/viewer)
- `roles` — catálogo de roles
- `conversations` — conversaciones con clientes (+columnas `pipelineStageId`, `statusId` agregadas en Sprint 6 y Fase 6A)
- `messages` — mensajes dentro de conversaciones
- `contacts` — contactos/clientes

Canales (Fases 2 y 2.5):
- `whatsapp_channels` — configuración de canal WhatsApp por tenant
- `telegram_channels` — configuración de canal Telegram por tenant

Seguridad y acceso (Fases 3-5):
- `tenant_invitations` — invitaciones pendientes a tenant por email
- `api_tokens` — tokens de API para integraciones externas
- `notification_prefs` — preferencias de notificación por usuario
- `conversation_audit` — log de auditoría de cambios en conversaciones

Automatización y SLA (Fase 4):
- `pqr_notes` — notas internas y externas en tickets PQR (id, ticketId, tenantId, authorId, authorName, content, isInternal, createdAt)

Personalización por tenant (Fase 6A y Sprint 6):
- `quick_replies` — respuestas rápidas reutilizables (id, tenantId, shortcut, content, createdAt)
- `conversation_statuses` — estados personalizados de conversación por tenant (id, tenantId, name, color, isDefault, sortOrder, createdAt)
- `pipeline_stages` — etapas del pipeline de ventas/soporte por tenant (id, tenantId, name, color, sortOrder, isDefault, createdAt)
- `notifications` — centro de notificaciones por usuario (id, userId, tenantId, type, title, body, isRead, resourceId, resourceType, createdAt)

**Columnas añadidas a tablas existentes:**
- `conversations.pipelineStageId` → FK a `pipeline_stages.id` (nullable)
- `conversations.statusId` → FK a `conversation_statuses.id` (nullable)

**Relaciones clave:**
- `tenant_members(userId, tenantId)` vincula users con tenants a través de roles
- `conversations(tenantId, contactId, assignedAgentId)`
- `messages(conversationId, tenantId)`
- `pqr_notes(ticketId)` donde ticketId es el id de una conversación de tipo PQR
- `pipeline_stages` y `conversation_statuses` son configurables por tenant
- `notifications(userId, tenantId)` permite filtrar por usuario y tenant

**Estrategia de migraciones:** todas las DDL usan el patrón `IF NOT EXISTS` / `IF NOT EXISTS (SELECT * FROM sys.columns ...)` para ser idempotentes y re-ejecutables sin riesgo.

No uses el schema de conversaciones anteriores — la información puede estar desactualizada.
