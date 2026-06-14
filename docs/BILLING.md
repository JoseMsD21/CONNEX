# BILLING — Modelo de Facturación CONNEX

> Fase 5 — Bloque 7. Sistema simple de límites por plan sin integración externa de pagos en la versión inicial.

---

## Planes disponibles

| Campo                  | Free    | Pro     | Enterprise |
|------------------------|---------|---------|------------|
| `maxMessagesPerMonth`  | 1 000   | 10 000  | 999 999    |
| `maxKnowledgeBaseItems`| 20      | 100     | 999 999    |
| `maxAgents`            | 2       | 10      | 999        |
| Precio referencia      | $0/mes  | $29/mes | Negociado  |

El valor `999999` actúa como "sin límite práctico" — no es infinito, pero ningún tenant PYME lo alcanzará en un ciclo normal.

La columna `plan` en la tabla `tenants` almacena uno de tres valores literales: `'free'`, `'pro'`, `'enterprise'`.

---

## Columnas de control en tabla `tenants`

Estas cuatro columnas ya existen en producción (agregadas por `migrateTenantLimits()` en `initDb.js`):

| Columna                  | Tipo        | Default  | Descripción |
|--------------------------|-------------|----------|-------------|
| `maxMessagesPerMonth`    | INT         | 10000    | Límite mensual de mensajes salientes para el plan actual |
| `maxKnowledgeBaseItems`  | INT         | 100      | Límite de artículos en la base de conocimiento |
| `currentMonthMessages`   | INT         | 0        | Contador acumulado del ciclo activo |
| `billingCycleResetAt`    | DATETIME2   | NULL     | Fecha UTC del próximo reset del contador |

La columna `subscriptionPlan` ya existía en el schema original de `tenants` (creada como `subscriptionPlan NVARCHAR(50) DEFAULT 'free'`). La columna `plan` referenciada en la documentación de producto es un alias lógico de este campo.

---

## Tabla `billing_events`

Tabla de auditoría inmutable. Cada fila registra un evento de billing que ocurrió para un tenant.

```sql
CREATE TABLE dbo.billing_events (
  id           NVARCHAR(50)  NOT NULL PRIMARY KEY,
  tenantId     NVARCHAR(50)  NOT NULL,
  eventType    NVARCHAR(50)  NOT NULL,
  messageCount INT           DEFAULT 0,
  metadata     NVARCHAR(MAX) NULL,
  createdAt    DATETIME2     DEFAULT GETUTCDATE(),
  CONSTRAINT FK_BillingEvents_Tenant FOREIGN KEY (tenantId) REFERENCES dbo.tenants(id)
);
CREATE INDEX IX_BillingEvents_Tenant_Date ON dbo.billing_events(tenantId, createdAt);
```

### Campos

| Campo          | Tipo          | Descripción |
|----------------|---------------|-------------|
| `id`           | NVARCHAR(50)  | UUID v4 generado por la aplicación |
| `tenantId`     | NVARCHAR(50)  | FK al tenant propietario del evento |
| `eventType`    | NVARCHAR(50)  | Tipo de evento (ver valores permitidos abajo) |
| `messageCount` | INT           | Mensajes del ciclo al momento del evento (snapshot) |
| `metadata`     | NVARCHAR(MAX) | JSON libre con contexto adicional del evento |
| `createdAt`    | DATETIME2     | Timestamp UTC del evento (inmutable) |

### Valores permitidos para `eventType`

| Valor           | Cuándo se registra |
|-----------------|--------------------|
| `message_sent`  | Cada mensaje saliente exitoso procesado por el middleware |
| `cycle_reset`   | Cuando `currentMonthMessages` se reinicia a 0 |
| `limit_reached` | Cuando un mensaje es bloqueado por haber alcanzado el límite |
| `plan_changed`  | Cuando el plan de un tenant cambia (ej: free -> pro) |

No se eliminan registros de esta tabla. Es un log de auditoría append-only.

---

## Flujo de conteo de mensajes

### Cuándo incrementa `currentMonthMessages`

El middleware `checkUsageLimits` (a implementar en Fase 5) intercepta cada mensaje saliente por WhatsApp o Telegram. El flujo correcto es:

1. El middleware evalúa si `currentMonthMessages >= maxMessagesPerMonth`.
2. Si el límite se alcanzó, bloquea el mensaje y registra un evento `limit_reached` en `billing_events`.
3. Si hay cupo disponible, llama a `next()` para permitir el paso.
4. DESPUES de que el canal confirma el envío exitoso, el middleware (o el service del canal) incrementa `currentMonthMessages` en 1.

El incremento ocurre DESPUES del envío exitoso, no antes. Un mensaje fallido no consume cuota.

### Cuándo resetea `billingCycleResetAt`

`billingCycleResetAt` marca la fecha UTC del próximo reset. La lógica de reset es simple en Fase 5:

1. Si `billingCycleResetAt` es NULL o la fecha actual supera `billingCycleResetAt`, se ejecuta el reset.
2. El reset establece `currentMonthMessages = 0`.
3. El reset actualiza `billingCycleResetAt` a 30 días desde hoy (no desde el inicio del mes calendario).
4. Se registra un evento `cycle_reset` en `billing_events` con un snapshot de los mensajes del ciclo anterior en `messageCount`.

En Fase 5 el reset es lazy — se evalúa en el momento que llega el primer mensaje del nuevo ciclo, no por un cron job. Un cron job de reset mensual queda para Fase 6 si el volumen lo justifica.

---

## Fallback in-memory para billing

Cuando SQL Server no está disponible, el middleware `checkUsageLimits` aplica la política de desarrollo:

- Siempre llama `next()` sin verificar límites.
- No registra eventos en `billing_events`.
- Emite un `console.warn` indicando que el check de billing fue omitido por modo fallback.

Esta política es correcta para desarrollo local. En producción SQL Server debe estar disponible; si no lo está, el sistema general ya falla antes de llegar al middleware de billing.

---

## Dependencias del sistema de billing

| Componente                        | Estado en Fase 5                  |
|-----------------------------------|-----------------------------------|
| Columnas en `tenants`             | Implementadas (`migrateTenantLimits`) |
| Tabla `billing_events`            | Implementada (`createBillingEventsTable`) |
| Middleware `checkUsageLimits`     | Pendiente (Bloque 7)              |
| Reset automático (cron)           | Pendiente — lazy reset en Bloque 7 |
| Integración Stripe/pagos          | Fuera de scope Fase 5             |
| Dashboard de uso para tenant      | Pendiente (Bloque 7)              |

---

## Invariantes de negocio

- Un tenant en plan `free` con `currentMonthMessages >= 1000` no puede enviar mensajes por WhatsApp ni Telegram hasta el próximo reset.
- El plan `enterprise` tiene `maxMessagesPerMonth = 999999` — el check de límite sigue ejecutándose pero nunca bloquea en condiciones normales.
- Los registros en `billing_events` son inmutables. No hay endpoint DELETE para esta tabla.
- El campo `metadata` es JSON libre pero debe contener al mínimo `{ "channel": "whatsapp|telegram" }` en eventos `message_sent`.
- `currentMonthMessages` nunca puede ser negativo. Si una actualización lo llevaría a negativo, se fija en 0.
