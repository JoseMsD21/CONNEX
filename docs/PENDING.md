# CONNEX — Pendientes y Backlog

> **Propósito:** Solo tareas futuras, deuda técnica activa y próximos pasos.
> El historial de lo resuelto está en `docs/COMPLETED.md`.
> **Última actualización:** 2026-06-29 — BILLING-IA-08 BYOK implementado: cryptoUtils AES-256, customApiKey en ai_configs, panel Enterprise en Settings. Sin tareas residuales en Fase 6B.
> **Fase actual:** Fases 1-5 + Sprint Escalabilidad + Fases 6A-6E completados. Pendiente genuino detallado abajo.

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

## Deuda Técnica Activa

> No hay deuda técnica activa. DT-MT-09-WH resuelto el 2026-06-29.

---

## Tareas Arquitectónicas

> No hay tareas arquitectónicas pendientes. ARQU-02 completado el 2026-06-29.

---

## Acciones Manuales (no son código)

### TODO-LEGAL — Datos legales de la empresa

- **Componente:** `frontend/src/data/companyInfo.js`
- **Fix:** Completar `nit`, `phone`, `address` con valores reales antes del primer deploy a producción (requisito Ley 1581 Colombia).
- **Responsable:** Propietario del negocio.

### ACCION MANUAL — Rotar contraseña SQL Server

- **Descripción:** La contraseña `***REMOVED***` del usuario `connex_user` en SQL Server SQLEXPRESS estuvo expuesta en el commit `103d271` desde 2026-02-22.
- **Fix:** Rotar la contraseña en SQL Server Management Studio antes de cualquier deploy o exposición del repositorio.
- **Urgencia:** Alta si el repo se hace público o se expone.

### BILLING-DOC — Actualizar docs/BILLING.md con estructura de precios final

- **Descripción:** `docs/BILLING.md` puede no reflejar la estructura de precios definitiva implementada en `plans.js`. Es documentación de negocio, no código.
- **Responsable:** Propietario del negocio / tech writer.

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

1. **ACCIÓN MANUAL** — Configurar credenciales reales en `.env`: `STRIPE_SECRET_KEY`, `WOMPI_PRIVATE_KEY`, `VAPID_PUBLIC_KEY`/`VAPID_PRIVATE_KEY`, `GROQ_API_KEY`, `GOOGLE_AI_KEY`, `GLITCHTIP_DSN`, `AXIOM_TOKEN`, `MEILISEARCH_URL`
2. Completar datos legales en `frontend/src/data/companyInfo.js` (TODO-LEGAL)
3. Rotar contraseña `***REMOVED***` en SQL Server
4. Activar `MULTI_TENANT_STRICT=true` — verificar criterios Go/No-Go arriba
5. `cd backend && npm install` — instalar dependencias nuevas (`web-push`, `@google/generative-ai`, `stripe`, `nodemailer`, `imapflow`)
6. Generar VAPID keys: `npx web-push generate-vapid-keys`
7. Deploy con checklist devops: Docker, nginx, CORS, SSL, backup DB — ver `docs/DEPLOYMENT.md`
