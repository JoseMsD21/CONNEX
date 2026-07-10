---
description: Contexto del roadmap de CONNEX para que los agentes sepan en qué fase está el proyecto y qué viene
---

CONNEX es una plataforma omnichannel de atención al cliente. Las Fases 1, 2, 2.5, 3, 4 y 5 están CERRADAS y completamente implementadas. El historial detallado de cada fase está en `docs/COMPLETED.md`.

No hay bugs activos de severidad ALTA, MEDIA o BAJA. Antes de cualquier tarea nueva, verifica `docs/PENDING.md` para deuda técnica activa y próximos pasos.

FASES 1-5 — COMPLETADAS (353/353 tests):
- Ver `docs/COMPLETED.md` para el historial detallado de cada fase.
- Ver `docs/AGENTS_QUICK_REF.md` → sección "Estado del Proyecto" para el resumen ejecutivo.

FASE 6 — POST-PRODUCCIÓN (en curso):
- Roadmap completo en `docs/roadmap/FASE6_POST_PRODUCCION.md`
- UX Specs pendientes de implementar: `docs/ux-specs/UX_SPEC_*.md`
- Tareas arquitectónicas con entregables listos: `docs/PENDING.md` → sección "Tareas Arquitectónicas"
- Criterios para activar MULTI_TENANT_STRICT=true: `docs/deployment/MULTITENANT_ACTIVATION_CRITERIA.md`

DECISIONES DE ARQUITECTURA TOMADAS (no cambiar sin aprobación del arquitecto):
- Backend: Fastify 5.x (no Express)
- Base de datos: SQL Server con fallback en memoria (obligatorio en todos los services)
- Real-time: Socket.IO 4.7 (no WebSockets puros)
- Auth: JWT stateless con cookies HttpOnly (connex_access 15min + connex_refresh 7d)
- Frontend: React 18 + Vite 8 (no Next.js)
- IDs: UUID v4 puro — uuidv4() (nunca incrementales, nunca Math.random())
- Paleta CSS: slate (no gray), indigo (no blue para primario)
- Cola de mensajes: in-process (webhookQueue.js) + BullMQ si REDIS_URL definido; segunda cola ai-pipeline cuando volumen > 180 msg/min sostenido con IA activa
- IA: Claude API (Anthropic) como primario; OpenAI como secundario configurable
- Iconos: lucide-react para UI genérica + react-icons/si (Simple Icons) para logos de marcas
- Multi-tenant: resolveTenant middleware + rooms Socket.IO prefijados tenant:{id}:conversation:{id}
- Roles: 4 roles por tenant en tenant_members (owner/admin/agent/viewer)
