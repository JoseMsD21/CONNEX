---
name: project-connex-state
description: Estado actual de implementación de CONNEX — qué está hecho, qué está pendiente, bugs activos y decisiones tomadas
metadata:
  type: project
---

CONNEX es una plataforma omnichannel SaaS en construcción activa. Fases 1 y 2 CERRADAS y completas. Fase actual: **Fase 3 — IA y Automatización (pendiente de inicio)**.

**Stack confirmado:** Fastify 4 + SQL Server (mssql 9) + React 18 + Vite + Socket.IO 4.7 + JWT + bcryptjs + uuid v4 + Tailwind + React Router v6 + Axios.

**Auth:** Cookies HttpOnly `connex_access` (15 min) + `connex_refresh` (7 días). JWT ya NO está en localStorage. El interceptor de `api.js` usa `withCredentials: true` y llama a `/api/auth/refresh` silenciosamente cuando el access token expira.

**Base de datos activa — 14 tablas en SQL Server:**
- `tenants` (id='default' pre-insertado)
- `users` (id, username, email, passwordHash, role, createdAt)
- `agents` (legacy — sustituida funcionalmente por tenant_members)
- `tenant_members` (id, tenantId FK, userId FK, role, permissions, isActive, joinedAt)
- `conversations` (id, name, channel, status, assignedTo FK→agents legacy, assignedToMember, tenantId, priority, participantId, lastMessage, createdAt, updatedAt)
- `messages` (id, conversationId FK, senderId, content, messageType, deliveryStatus, metadata, tenantId, createdAt)
- `whatsapp_channels` (id, tenantId, phoneNumberId, accessToken⚠️, verifyToken, appSecret, lastMessageAt, lastError)
- `telegram_channels` (id, tenantId, botUsername, botToken⚠️, webhookUrl, secretToken, lastMessageAt, lastError)
- `contacts` (id, tenantId FK, name, email, phone, whatsappPhone, telegramId, company, tags, channel, channelUserId)
- `notification_prefs` (id, userId FK, emailAlerts, newConversation, messageReceived, agentAssigned)
- `conversation_audit` (id, conversationId FK, userId, action, oldValue, newValue, createdAt)
- `roles` (id, tenantId FK, name, permissions, isSystem)
- `tenant_invitations` (id, tenantId FK, email, role, token único, expiresAt, acceptedAt, createdBy)
- `api_tokens` (id, tenantId FK, name, tokenHash⚠️, lastUsedAt, expiresAt, createdBy, isActive)

**Seed:** 7 usuarios con roles. Contraseñas derivadas de variables de entorno SEED_*_PASSWORD.

**Implementado en backend (Fase 1 + Fase 2 completas):**
- Auth: register + login + refresh + logout + change-password + rate limiting 5/IP/15min
- Chat: conversations CRUD + mensajes + búsqueda + paginación + asignación (PATCH assignedToMember) + exportación CSV + Socket.IO real-time
- WhatsApp: webhook HMAC-SHA256 + config GET/PUT + sendReply + retry backoff + lastMessageAt/lastError
- Telegram: webhook secretToken + config GET/PUT + getBotInfo + setWebhook + sendReply + retry backoff + lastMessageAt/lastError
- Contacts: GET/POST/PUT/DELETE + tests de integración
- Reports: GET /api/reports/stats?range= con SQL + fallback
- Notifications: GET/PUT /api/notifications/prefs
- Channels: GET /api/channels/status (estado unificado WA + TG)
- Socket.IO: rooms por conversación, cleanup correcto, re-join tras reconexión, todos los eventos implementados
- webhookQueue.js: cola in-process FIFO sin Redis
- channelBase.js: findOrCreateConversationByParticipant + normalizeIncomingMessage + retryWithBackoff
- webhookHelper.js: emitToRoom + emitBroadcast centralizados
- OnboardingWizard: modal 4 pasos, flag en localStorage

**Tests de integración:** 52/52 pasando. Suites: auth, chat, contacts, channels.

**Deuda técnica activa:**
- `trustServerCertificate: true` hardcodeado en sqlServer.js (cambiar en prod)
- No hay migrations versionadas (solo IF NOT EXISTS)
- No hay CI/CD configurado

**Próximas fases:**
- Fase 3: IA (Claude/OpenAI), RAG, workflows
- Fase 4: CRM avanzado, PQR Colombia, asignación automática (T22 especificado en BUSINESS_RULES_ASSIGNMENT.md), CRM 360° (T23 especificado en CRM_CONTACT_MODEL.md)
- Fase 5: Multi-tenant completo (diseño aprobado en ARCHITECTURE_MULTITENANT.md, tareas MT-01 a MT-10 en PENDING.md)

**Documentos de referencia:**
- `docs/AGENTS_QUICK_REF.md` — punto de entrada principal para agentes IA
- `docs/PENDING.md` — bugs activos y backlog completo
- `docs/ARCHITECTURE_MULTITENANT.md` — leer antes de cualquier tarea multi-tenant
- `docs/BUSINESS_RULES_ASSIGNMENT.md` — leer antes de implementar asignación automática (T22)
- `docs/CRM_CONTACT_MODEL.md` — leer antes de extender el módulo de contactos (T23)
