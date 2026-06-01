---
name: project-connex-state
description: Estado actual de implementación de CONNEX — qué está hecho, qué está pendiente, bugs activos y decisiones tomadas
metadata:
  type: project
---

CONNEX es una plataforma omnichannel SaaS en construcción activa. Fase actual: **Estabilización (Fase 1)**.

**Stack confirmado:** Fastify 4 + SQL Server (mssql 9) + React 18 + Vite + Socket.IO 4.7 + JWT + bcryptjs + uuid v4 + Tailwind + React Router v6 + Axios.

**Base de datos activa — 6 tablas en SQL Server:**
- `users` (id, username, email, passwordHash, role, createdAt)
- `agents` (id, name, email, status, createdAt)
- `conversations` (id, name, participantId, channel, lastMessage, assignedTo FK→agents, assignedAt, status, createdAt)
- `messages` (id, conversationId FK→conversations, senderId, content, createdAt)
- `whatsapp_channels` (id='default', phoneNumberId, businessAccountId, accessToken, verifyToken, isConnected, timestamps)
- `telegram_channels` (id='default', botToken, botUsername, webhookUrl, secretToken, isConnected, timestamps)

**Seed:** 7 usuarios con roles (admin@connex.io, subadmin@connex.io, backup.admin@connex.io, tester1/2@connex.io, demo@connex.io, test.user@connex.io). Contraseñas vienen de variables de entorno SEED_*_PASSWORD o fallback hardcodeado.

**Implementado en backend:**
- Auth (register + login) con fallback in-memory
- Chat: conversations CRUD + mensajes + búsqueda + paginación + asignación de agente
- WhatsApp: webhook verification + receive + config GET/PUT + sendReply
- Telegram: webhook receive + config GET/PUT + getBotInfo + setWebhook + sendReply
- Socket.IO: rooms por conversación, eventos: message, agentAssigned, newWhatsAppMessage, newTelegramMessage

**Implementado en frontend:**
- React Router con rutas públicas: /, /login, /caracteristicas, /precios, /seguridad, /acerca, /blog, /contacto, /terminos, /privacidad
- Landing con hero, features y CTA
- Login/Registro conectado a API real (JWT en localStorage como 'connex_token')
- Dashboard: Sidebar + Inbox (conversaciones + chat) + Settings (General, Seguridad UI, Notif UI, Integraciones)
- Settings → Integraciones → Telegram: panel funcional completo
- Settings → Integraciones → WhatsApp: placeholder "próximamente" (el backend SÍ existe)
- services: api.js (axios + interceptor JWT), chatService.js, telegramService.js, whatsappService.js, socketService.js
- Contacts.jsx y Reports.jsx: solo UI, sin backend

**Bugs activos prioritarios:**
1. UI de WhatsApp en Settings — el panel no está conectado al backend (falta el form real)
2. agentService.js usa `db.mssql.TYPES.NVarChar` en lugar de `db.mssql.NVarChar` — puede fallar
3. GET /conversations sin auth en producción
4. No hay rate limiting en auth
5. No hay refresh token — access token dura 7 días

**Próxima tarea recomendada:** Crear el WhatsApp panel en Settings.jsx (igual al TelegramPanel) conectado a /api/whatsapp/config.

**Why:** El proyecto es un portafolio personal que apunta a convertirse en SaaS multi-tenant. La arquitectura ya está preparada para multi-tenant (columna tenantId pendiente de agregar).
**How to apply:** Al sugerir features, siempre considerar compatibilidad con multi-tenant futuro y el patrón fallback in-memory obligatorio.
