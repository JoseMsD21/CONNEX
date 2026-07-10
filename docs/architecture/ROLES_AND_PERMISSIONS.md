# CONNEX — Roles y Permisos Granulares

> **Versión:** 1.1 — 2026-07-07
> **Autor:** product-owner--architect-superior--connex
> **Estado:** IMPLEMENTADO Y COMPLETO — requireRole.js (R-02) y UI de roles en Settings (R-03) completados. 8 tests de roles.
> **Prerequisito para:** R-02 (middleware), R-03 (UI de roles en Settings)
> **Actualización 2026-07-07:** §3.8 agrega `/api/kb/documents` y `/api/kb/agents` (Conocimiento Base Entrenable, Fase 6B) — escritura restringida a owner/admin vía `requireRole` (`SEC-KB-01`).

---

## 1. Definición de Roles

CONNEX define cuatro roles por tenant. Cada usuario tiene exactamente un rol dentro de un tenant
(columna `role` en `tenant_members`). El rol es por-tenant: el mismo usuario puede ser `owner`
en el Tenant A y `viewer` en el Tenant B.

| Rol | Descripción | Quién lo tiene |
|-----|-------------|----------------|
| `owner` | Dueño del tenant. Control total incluyendo eliminar el tenant y transferir ownership. | El usuario que creó el tenant (asignado automáticamente en `register()`). |
| `admin` | Administrador. Control operativo completo. NO puede eliminar el tenant ni transferir ownership. | Designado por el `owner`. |
| `agent` | Agente de atención al cliente. Puede atender conversaciones y ver contactos. NO puede configurar el sistema. | Miembro del equipo de soporte. |
| `viewer` | Solo lectura. Puede ver conversaciones, contactos y reportes. No puede modificar nada. | Auditores, supervisores sin intervención, stakeholders externos. |

---

## 2. Reglas de Negocio Transversales

1. Solo el `owner` puede transferir el ownership del tenant (no implementado en Fase 5 inicial — reservado para versión futura).
2. Solo el `owner` puede eliminar el tenant (endpoint no expuesto en Fase 5 inicial).
3. `owner` y `admin` pueden invitar nuevos miembros y cambiar roles de miembros existentes, excepto que nadie puede degradar al `owner` sin transferir primero el ownership.
4. Un `agent` no puede ver ni modificar la configuración de canales (WhatsApp, Telegram), configuración IA, ni gestionar miembros del workspace.
5. Un `viewer` nunca ejecuta métodos POST, PUT, PATCH ni DELETE — solo puede hacer GET.
6. El superadmin de plataforma (role `admin` en tabla `users`) NO es un rol de tenant — opera en capa de infraestructura, nunca accede a conversaciones ni contactos de ningún tenant.

---

## 3. Matriz de Permisos

La matriz usa las siguientes convenciones:
- `✓` — Permitido sin restricciones adicionales
- `✗` — Denegado — el middleware `requireRole` retorna 403
- `solo propio` — Permitido solo sobre recursos propios del usuario (ej: cambiar su propio estado)
- `—` — Endpoint no aplica para este grupo (webhooks públicos, endpoints sin auth)

### 3.1 Autenticación (`/api/auth/*`)

| Endpoint | owner | admin | agent | viewer | Notas |
|----------|-------|-------|-------|--------|-------|
| POST /api/auth/login | — | — | — | — | Público — sin auth requerida |
| POST /api/auth/register | — | — | — | — | Público |
| POST /api/auth/refresh | — | — | — | — | Usa cookie, no verifica rol |
| POST /api/auth/logout | — | — | — | — | Usa cookie, no verifica rol |
| POST /api/auth/change-password | ✓ | ✓ | ✓ | ✓ | Cualquier miembro autenticado puede cambiar su propia contraseña |
| POST /api/auth/switch-tenant | ✓ | ✓ | ✓ | ✓ | Disponible para cualquier miembro — el middleware verifica membresía |
| POST /api/auth/accept-invitation | — | — | — | — | Público (token de invitación) |

### 3.2 Chat / Conversaciones (`/api/chat/*`)

| Endpoint | owner | admin | agent | viewer | Notas |
|----------|-------|-------|-------|--------|-------|
| GET /api/chat/conversations | ✓ | ✓ | ✓ | ✓ | Todos los roles pueden listar |
| GET /api/chat/conversations/:id | ✓ | ✓ | ✓ | ✓ | Todos pueden ver el detalle |
| POST /api/chat/conversations | ✓ | ✓ | ✓ | ✗ | Viewer no puede crear |
| POST /api/chat/conversations/:id/messages | ✓ | ✓ | ✓ | ✗ | Solo agentes activos responden |
| PATCH /api/chat/conversations/:id/assign | ✓ | ✓ | ✗ | ✗ | Asignar requiere admin o superior |
| PUT /api/chat/conversations/:id/status | ✓ | ✓ | ✓ | ✗ | El agente puede cambiar estado de su conversación |
| GET /api/chat/conversations/export | ✓ | ✓ | ✗ | ✗ | Exportar CSV: solo owner/admin |
| GET /api/chat/conversations/:id/tags | ✓ | ✓ | ✓ | ✓ | Ver tags: todos |
| POST /api/chat/conversations/:id/tags | ✓ | ✓ | ✓ | ✗ | Agregar tag: agente puede |
| DELETE /api/chat/conversations/:id/tags/:tagId | ✓ | ✓ | ✓ | ✗ | Quitar tag: agente puede |

### 3.3 Contactos (`/api/contacts/*`)

| Endpoint | owner | admin | agent | viewer | Notas |
|----------|-------|-------|-------|--------|-------|
| GET /api/contacts | ✓ | ✓ | ✓ | ✓ | Todos pueden listar |
| GET /api/contacts/:id | ✓ | ✓ | ✓ | ✓ | Todos pueden ver |
| POST /api/contacts | ✓ | ✓ | ✓ | ✗ | Crear contacto: cualquier agente activo |
| PUT /api/contacts/:id | ✓ | ✓ | ✓ | ✗ | Editar: agente puede |
| DELETE /api/contacts/:id | ✓ | ✓ | ✗ | ✗ | Eliminar: solo owner/admin |
| GET /api/contacts/:id/channels | ✓ | ✓ | ✓ | ✓ | Ver canales del contacto |
| POST /api/contacts/:id/channels | ✓ | ✓ | ✓ | ✗ | Vincular canal: agente puede |
| DELETE /api/contacts/:id/channels/:channelId | ✓ | ✓ | ✗ | ✗ | Desvincular canal: owner/admin |
| GET /api/contacts/:id/conversations | ✓ | ✓ | ✓ | ✓ | Historial 360°: todos |
| GET /api/contacts/:id/stats | ✓ | ✓ | ✓ | ✓ | Métricas: todos |

### 3.4 Canales — WhatsApp (`/api/whatsapp/*`)

| Endpoint | owner | admin | agent | viewer | Notas |
|----------|-------|-------|-------|--------|-------|
| GET /api/whatsapp/webhook | — | — | — | — | Público — verificación Meta |
| POST /api/whatsapp/webhook | — | — | — | — | Público — mensajes entrantes |
| GET /api/whatsapp/config | ✓ | ✓ | ✗ | ✗ | Config de canal: solo owner/admin |
| PUT /api/whatsapp/config | ✓ | ✓ | ✗ | ✗ | Guardar config: solo owner/admin |
| POST /api/whatsapp/send | ✓ | ✓ | ✓ | ✗ | Enviar mensaje: agentes pueden |

### 3.5 Canales — Telegram (`/api/telegram/*`)

| Endpoint | owner | admin | agent | viewer | Notas |
|----------|-------|-------|-------|--------|-------|
| POST /api/telegram/webhook | — | — | — | — | Público |
| GET /api/telegram/config | ✓ | ✓ | ✗ | ✗ | Config: solo owner/admin |
| PUT /api/telegram/config | ✓ | ✓ | ✗ | ✗ | Guardar config: solo owner/admin |
| GET /api/telegram/info | ✓ | ✓ | ✗ | ✗ | Info del bot: solo owner/admin |
| POST /api/telegram/send | ✓ | ✓ | ✓ | ✗ | Enviar: agentes pueden |

### 3.6 Estado de Canales (`/api/channels/*`)

| Endpoint | owner | admin | agent | viewer | Notas |
|----------|-------|-------|-------|--------|-------|
| GET /api/channels/status | ✓ | ✓ | ✓ | ✓ | Panel de estado: todos pueden ver |

### 3.7 Reportes (`/api/reports/*`)

| Endpoint | owner | admin | agent | viewer | Notas |
|----------|-------|-------|-------|--------|-------|
| GET /api/reports/stats | ✓ | ✓ | ✓ | ✓ | Todos pueden ver métricas del tenant |

### 3.8 IA, Knowledge Base y Workflows (`/api/ai/*`, `/api/knowledge-base/*`, `/api/workflows/*`, `/api/kb/*`)

| Endpoint | owner | admin | agent | viewer | Notas |
|----------|-------|-------|-------|--------|-------|
| GET /api/ai/config | ✓ | ✓ | ✗ | ✗ | Config IA: solo owner/admin |
| PUT /api/ai/config | ✓ | ✓ | ✗ | ✗ | Modificar config IA: solo owner/admin |
| GET /api/ai/usage | ✓ | ✓ | ✓ | ✓ | Ver uso de tokens: todos |
| GET /api/knowledge-base | ✓ | ✓ | ✓ | ✓ | Listar artículos: todos |
| GET /api/knowledge-base/:id | ✓ | ✓ | ✓ | ✓ | Ver artículo: todos |
| POST /api/knowledge-base | ✓ | ✓ | ✗ | ✗ | Crear artículo: owner/admin |
| PUT /api/knowledge-base/:id | ✓ | ✓ | ✗ | ✗ | Editar artículo: owner/admin |
| DELETE /api/knowledge-base/:id | ✓ | ✓ | ✗ | ✗ | Eliminar artículo: owner/admin |
| POST /api/knowledge-base/search | ✓ | ✓ | ✓ | ✓ | Buscar: todos |
| GET /api/workflows | ✓ | ✓ | ✓ | ✓ | Listar workflows: todos |
| GET /api/workflows/:id | ✓ | ✓ | ✓ | ✓ | Ver workflow: todos |
| POST /api/workflows | ✓ | ✓ | ✗ | ✗ | Crear workflow: owner/admin |
| PUT /api/workflows/:id | ✓ | ✓ | ✗ | ✗ | Editar workflow: owner/admin |
| PATCH /api/workflows/:id/toggle | ✓ | ✓ | ✗ | ✗ | Activar/desactivar: owner/admin |
| DELETE /api/workflows/:id | ✓ | ✓ | ✗ | ✗ | Eliminar workflow: owner/admin |
| GET /api/kb/documents | ✓ | ✓ | ✓ | ✓ | Listar documentos KB entrenable: todos (Fase 6B) |
| POST /api/kb/documents | ✓ | ✓ | ✗ | ✗ | Agregar documento KB: owner/admin (`SEC-KB-01`, cerrado 2026-07-07) |
| DELETE /api/kb/documents/:id | ✓ | ✓ | ✗ | ✗ | Eliminar documento KB: owner/admin (`SEC-KB-01`) |
| GET /api/kb/agents | ✓ | ✓ | ✓ | ✓ | Listar agentes IA: todos (Fase 6B) |
| POST /api/kb/agents | ✓ | ✓ | ✗ | ✗ | Crear agente IA: owner/admin (`SEC-KB-01`) |
| PUT /api/kb/agents/:id | ✓ | ✓ | ✗ | ✗ | Editar agente IA: owner/admin (`SEC-KB-01`) |
| DELETE /api/kb/agents/:id | ✓ | ✓ | ✗ | ✗ | Eliminar agente IA: owner/admin (`SEC-KB-01`) |

### 3.9 Tags (`/api/tags/*`)

| Endpoint | owner | admin | agent | viewer | Notas |
|----------|-------|-------|-------|--------|-------|
| GET /api/tags | ✓ | ✓ | ✓ | ✓ | Listar tags: todos |
| POST /api/tags | ✓ | ✓ | ✗ | ✗ | Crear tag (definición): solo owner/admin |
| PUT /api/tags/:id | ✓ | ✓ | ✗ | ✗ | Editar tag: solo owner/admin |
| DELETE /api/tags/:id | ✓ | ✓ | ✗ | ✗ | Eliminar tag: solo owner/admin |
| GET /api/tags/:id/conversations | ✓ | ✓ | ✓ | ✓ | Conversaciones con tag: todos |

### 3.10 Asignación y Estado de Agente (`/api/agent/*`, `/api/tenants/:id/assignment-config`, `/api/tenants/:id/agent-load`)

| Endpoint | owner | admin | agent | viewer | Notas |
|----------|-------|-------|-------|--------|-------|
| PUT /api/agent/status | ✓ | ✓ | solo propio | ✗ | Viewer no tiene estado de agente. Agent solo puede cambiar su propio status |
| GET /api/tenants/:id/assignment-config | ✓ | ✓ | ✗ | ✗ | Config de asignación: solo owner/admin |
| PUT /api/tenants/:id/assignment-config | ✓ | ✓ | ✗ | ✗ | Modificar config: solo owner/admin |
| GET /api/tenants/:id/agent-load | ✓ | ✓ | ✓ | ✓ | Ver carga de agentes: todos (supervisión) |

### 3.11 CRM 360° — Campos Custom (`/api/tenants/:id/contact-fields`)

| Endpoint | owner | admin | agent | viewer | Notas |
|----------|-------|-------|-------|--------|-------|
| GET /api/tenants/:id/contact-fields | ✓ | ✓ | ✓ | ✓ | Ver definiciones: todos |
| POST /api/tenants/:id/contact-fields | ✓ | ✓ | ✗ | ✗ | Crear campo custom: solo owner/admin |
| PUT /api/tenants/:id/contact-fields/:fieldId | ✓ | ✓ | ✗ | ✗ | Editar campo: solo owner/admin |

### 3.12 PQR (`/api/pqr/*`)

| Endpoint | owner | admin | agent | viewer | Notas |
|----------|-------|-------|-------|--------|-------|
| POST /api/pqr | ✓ | ✓ | ✓ | ✗ | Crear ticket: agente puede |
| GET /api/pqr | ✓ | ✓ | ✓ | ✓ | Listar tickets: todos |
| GET /api/pqr/:radicado | — | — | — | — | Público — consulta ciudadana sin auth |
| PATCH /api/pqr/:id/status | ✓ | ✓ | ✓ | ✗ | Cambiar estado: agente puede |

### 3.13 Gestión de Miembros del Tenant (`/api/tenants/:id/members/*`)

> Endpoints implementados en MT-06. Esta sección define los permisos cuando estén disponibles.

| Endpoint | owner | admin | agent | viewer | Notas |
|----------|-------|-------|-------|--------|-------|
| GET /api/tenants/:id/members | ✓ | ✓ | ✗ | ✗ | Listar miembros: owner/admin |
| POST /api/tenants/:id/members/invite | ✓ | ✓ | ✗ | ✗ | Invitar: owner/admin |
| DELETE /api/tenants/:id/members/:membId | ✓ | ✓ | ✗ | ✗ | Remover miembro: owner/admin |
| PUT /api/tenants/:id/members/:membId | ✓ | ✓ | ✗ | ✗ | Cambiar rol: owner/admin. Restricción: nadie puede degradar al owner |

### 3.14 API Tokens (`/api/tokens/*`)

> Endpoints implementados en API-02. Esta sección define los permisos cuando estén disponibles.

| Endpoint | owner | admin | agent | viewer | Notas |
|----------|-------|-------|-------|--------|-------|
| GET /api/tokens | ✓ | ✓ | ✗ | ✗ | Listar tokens activos: owner/admin |
| POST /api/tokens | ✓ | ✗ | ✗ | ✗ | Crear token: solo owner. Los tokens tienen acceso de sistema. |
| DELETE /api/tokens/:id | ✓ | ✓ | ✗ | ✗ | Revocar token: owner/admin |

---

## 4. Resumen Visual — Acceso por Rol

| Capacidad | owner | admin | agent | viewer |
|-----------|:-----:|:-----:|:-----:|:------:|
| Ver conversaciones y mensajes | ✓ | ✓ | ✓ | ✓ |
| Responder conversaciones | ✓ | ✓ | ✓ | ✗ |
| Asignar conversaciones a agentes | ✓ | ✓ | ✗ | ✗ |
| Exportar CSV de conversaciones | ✓ | ✓ | ✗ | ✗ |
| Ver y crear contactos | ✓ | ✓ | ✓ | solo ver |
| Eliminar contactos | ✓ | ✓ | ✗ | ✗ |
| Configurar canales (WA, TG) | ✓ | ✓ | ✗ | ✗ |
| Enviar mensajes por canal | ✓ | ✓ | ✓ | ✗ |
| Configurar IA y workflows | ✓ | ✓ | ✗ | ✗ |
| Ver knowledge base | ✓ | ✓ | ✓ | ✓ |
| Editar knowledge base | ✓ | ✓ | ✗ | ✗ |
| Ver reportes | ✓ | ✓ | ✓ | ✓ |
| Configurar asignación automática | ✓ | ✓ | ✗ | ✗ |
| Cambiar propio estado (online/away) | ✓ | ✓ | ✓ | ✗ |
| Crear/cerrar tickets PQR | ✓ | ✓ | ✓ | ✗ |
| Gestionar miembros del tenant | ✓ | ✓ | ✗ | ✗ |
| Crear API tokens | ✓ | ✗ | ✗ | ✗ |
| Revocar API tokens | ✓ | ✓ | ✗ | ✗ |
| Eliminar el tenant | ✓ | ✗ | ✗ | ✗ |
| Transferir ownership | ✓ | ✗ | ✗ | ✗ |

---

## 5. Implementación en Código

### 5.1 Uso de `requireRole` en una ruta Fastify

```javascript
const auth         = require('../middleware/auth');
const resolveTenant = require('../middleware/resolveTenant'); // implementado en MT-01
const requireRole  = require('../middleware/requireRole');

// Solo owner y admin pueden configurar WhatsApp
fastify.put('/config', {
  preHandler: [auth, resolveTenant, requireRole(['owner', 'admin'])],
}, controller.saveConfig);

// Agente puede enviar mensajes
fastify.post('/send', {
  preHandler: [auth, resolveTenant, requireRole(['owner', 'admin', 'agent'])],
}, controller.sendMessage);
```

### 5.2 Jerarquía de dependencias del middleware

```
auth.js               → inyecta request.user (sub, email, role)
resolveTenant.js      → inyecta request.tenantId, request.tenantRole  (MT-01)
requireRole.js        → verifica request.tenantRole contra allowedRoles  (R-02)
```

`requireRole` SIEMPRE va después de `resolveTenant` en el array `preHandler`.
Si `request.tenantRole` es `undefined` (resolveTenant no corrió), `requireRole` retorna 403.

### 5.3 Roles válidos del sistema

```javascript
const VALID_TENANT_ROLES = ['owner', 'admin', 'agent', 'viewer'];
```

Estos valores son los únicos permitidos en `tenant_members.role`.

---

## 6. Criterios de Aceptación para R-02

El middleware `requireRole.js` está completo cuando:

1. `requireRole(['owner', 'admin'])` + `request.tenantRole = 'agent'` → 403 `{ success: false, error: 'Acceso denegado. Rol requerido: owner, admin' }`
2. `requireRole(['owner', 'admin'])` + `request.tenantRole = 'owner'` → pasa al siguiente handler
3. `request.tenantRole = undefined` → 403 `{ success: false, error: 'Tenant no seleccionado' }`
4. `requireRole(['agent', 'admin', 'owner'])` + `request.tenantRole = 'viewer'` → 403
5. Todos los tests en `backend/test/roles.test.js` pasan
6. `npm test` pasa todos los tests existentes (159+) sin regresiones

---

## 7. Criterios de Aceptación para R-03 (UI — prerequisito: R-02 completo)

La UI de roles en Settings está completa cuando:

1. Usuario con `tenantRole='viewer'` no ve el botón "Invitar miembro" ni "Cambiar rol"
2. Usuario con `tenantRole='agent'` no ve la sección de configuración de canales en Settings
3. Usuario con `tenantRole='admin'` ve todos los controles excepto "Eliminar tenant" y "Transferir ownership"
4. Usuario con `tenantRole='owner'` ve todos los controles sin excepción
5. Los badges de rol son visibles en la lista de miembros del workspace

---

## 8. Notas de Deuda Técnica

| ID | Descripción | Impacto | Plan |
|----|-------------|---------|------|
| DT-R-01 | La implementación inicial de R-02 no modifica las rutas existentes (eso es trabajo de MT-04 + R-02 integrado). El middleware existe como standalone. | Las restricciones de rol no se aplican hasta que las rutas incluyan `requireRole` en `preHandler`. | Integrar en rutas durante MT-04 o en sprint post-MT-06. |
| DT-R-02 | `PUT /api/agent/status` tiene restricción "solo propio" para el rol `agent` — no es simplemente allow/deny. Esta granularidad requiere lógica adicional en el controller, no solo en `requireRole`. | Sin impacto en Fase 5 inicial (todos son del mismo tenant). | Implementar en R-02 versión 2 cuando MT-08 esté completo. |
| DT-R-03 | Crear API tokens solo puede hacerlo el `owner`. Esta restricción no está implementada en los endpoints actuales de Fase 5 (API-02 pendiente). | Sin impacto hasta que API-02 esté implementado. | Aplicar `requireRole(['owner'])` al `POST /api/tokens` en API-02. |
