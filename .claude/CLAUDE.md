---
description: Reglas globales para todos los agentes del proyecto CONNEX
---

## Contexto del proyecto
Antes de iniciar cualquier tarea no trivial, lee `docs/AGENTS_QUICK_REF.md`. Contiene el stack, estructura, patrones, endpoints, tablas y estado del proyecto en un solo archivo. Esto evita tener que explorar el código fuente.

Para detalles adicionales, usa los docs específicos (`docs/` está organizado en subcarpetas temáticas; `AGENTS_QUICK_REF.md`, `PENDING.md` y `COMPLETED.md` son los únicos que quedan en la raíz de `docs/`):
- Endpoints detallados con curl → `docs/reference/API_REFERENCE.md`
- Schema completo de tablas → `docs/reference/DATABASE.md`
- Cómo agregar features al backend → `docs/guides/BACKEND_GUIDE.md`
- Cómo agregar features al frontend → `docs/guides/FRONTEND_GUIDE.md`
- Modelo de seguridad → `docs/security/SECURITY.md`
- Setup del entorno → `docs/guides/DEVELOPMENT.md`
- Deploy a producción → `docs/deployment/DEPLOYMENT.md` (checklist ejecutable en `docs/deployment/DEPLOY_CHECKLIST.md`, criterios multi-tenant en `docs/deployment/MULTITENANT_ACTIVATION_CRITERIA.md`)
- Arquitectura completa → `docs/architecture/ARCHITECTURE.md` (multi-tenant histórico en `docs/architecture/ARCHITECTURE_MULTITENANT.md`, roles y permisos en `docs/architecture/ROLES_AND_PERMISSIONS.md`, reglas de asignación en `docs/architecture/BUSINESS_RULES_ASSIGNMENT.md`, modelo CRM de contactos en `docs/architecture/CRM_CONTACT_MODEL.md`)
- Setup de canales de mensajería → `docs/channel-setup/WHATSAPP_SETUP.md`, `docs/channel-setup/TELEGRAM_SETUP.md`
- Facturación y planes → `docs/business/BILLING.md`
- Roadmap post-producción (histórico) → `docs/roadmap/FASE6_POST_PRODUCCION.md`
- Specs de UX pendientes o implementadas → `docs/ux-specs/UX_SPEC_*.md`
- Tareas pendientes y deuda técnica → `docs/PENDING.md`
- Historial de features implementadas y bugs resueltos → `docs/COMPLETED.md`

## Reglas de trabajo
Responde siempre en español.
Los comentarios dentro del código van en inglés.
Siempre muestra archivos completos, nunca fragmentos con "..." o "// resto del código".
Antes de modificar cualquier service del backend, verifica que el fallback en memoria siga funcionando.
Al terminar una tarea, siempre sugiere el mensaje de git commit en formato: feat/fix/refactor: descripción breve.
Nunca sobreescribas el archivo .env con valores de ejemplo.
Si un cambio puede romper algo existente, avisa antes de proceder.