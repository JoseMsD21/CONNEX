---
description: Reglas globales para todos los agentes del proyecto CONNEX
---

## Contexto del proyecto
Antes de iniciar cualquier tarea no trivial, lee `docs/AGENTS_QUICK_REF.md`. Contiene el stack, estructura, patrones, endpoints, tablas y estado del proyecto en un solo archivo. Esto evita tener que explorar el código fuente.

Para detalles adicionales, usa los docs específicos:
- Endpoints detallados con curl → `docs/API_REFERENCE.md`
- Schema completo de tablas → `docs/DATABASE.md`
- Cómo agregar features al backend → `docs/BACKEND_GUIDE.md`
- Cómo agregar features al frontend → `docs/FRONTEND_GUIDE.md`
- Modelo de seguridad → `docs/SECURITY.md`
- Setup del entorno → `docs/DEVELOPMENT.md`
- Deploy a producción → `docs/DEPLOYMENT.md`
- Arquitectura completa → `docs/ARCHITECTURE.md`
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