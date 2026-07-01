# BILLING — Modelo de Facturación CONNEX

> Actualizado 2026-06-25 — Fase 6B. Se agregó IA a todos los planes, prueba gratuita 7 días, y análisis de costos de IA por plan. Ver tareas de implementación en `docs/PENDING.md` sección "Fase 6B".

---

## Modelo de cuentas con proveedores de IA

**CONNEX posee una sola cuenta con cada proveedor de IA.** Los tenants nunca crean cuentas propias con Claude, Groq, Google, etc.

```
CONNEX .env:
  GROQ_API_KEY             → plan Trial + Básico
  CLOUDFLARE_AI_TOKEN      → embeddings de todos los planes (gratuito)
  GOOGLE_AI_KEY            → plan Profesional
  OPENAI_API_KEY           → plan Business
  ANTHROPIC_API_KEY        → plan Enterprise
```

Cuando un tenant activa IA, CONNEX usa su propia clave del proveedor asignado al plan. El costo va a la factura de CONNEX y está amortizado en el precio del plan. El tenant solo ve "IA de CONNEX".

**Excepción BYOK (Enterprise):** Clientes Enterprise pueden opcionalmente proporcionar su propia API key para un proveedor específico. Se guarda encriptada en `ai_configs.customApiKey`. Tarea BILLING-IA-08.

### Seguimiento de uso por tenant

La tabla `ai_interactions` registra `(tenantId, tokensUsed, modelUsed)` por cada llamada. El campo `ai_configs.monthlyTokenLimit` define el límite mensual del tenant según su plan. Si supera el límite, `generateResponse()` retorna `null` (demo mode) hasta el próximo ciclo.

---

## Prueba gratuita 7 días

Los usuarios nuevos entran automáticamente a un período de prueba de 7 días con acceso al plan Básico completo incluyendo IA (Groq). No requiere tarjeta de crédito.

- Al registrarse: `tenants.plan = 'trial'`, `trialStartedAt = NOW`, `trialEndsAt = NOW + 7d`
- Durante el trial: features de plan Básico + IA Groq Llama 3.1 70B
- Al vencer: middleware `checkTrialStatus` responde 402 `TRIAL_EXPIRED` → UI redirige a `/pricing`
- Columnas necesarias en `tenants`: `trialStartedAt DATETIME2 NULL`, `trialEndsAt DATETIME2 NULL` (BILLING-IA-05)

---

## Planes con IA

| Campo                    | Trial (7d) | Free     | Pro         | Business   | Enterprise |
| *(id en código)*         | `trial`    | `free`   | `pro`       | `business` | `enterprise` |
|--------------------------|------------|----------|-------------|------------|------------|
| **Precio**               | $0         | $19/mes  | $69/mes     | $149/mes   | Negociado  |
| **Precio COP referencia**| —          | ~$78K    | ~$283K      | ~$611K     | —          |
| **IA incluida**          | ✅ básica   | ✅ básica | ✅ avanzada  | ✅ premium  | ✅ máxima  |
| **Proveedor IA**         | Groq       | Groq     | Gemini Flash| GPT-4o-mini| Claude Sonnet |
| **Modelo IA**            | llama-3.1-8b-instant | llama-3.1-70b-versatile | gemini-1.5-flash | gpt-4o-mini | claude-sonnet-4-6 |
| **Tokens/mes**           | 50,000     | 100,000  | 500,000     | 2,000,000  | 10,000,000 |
| **Auto-reply IA**        | ❌         | ❌       | ✅          | ✅         | ✅         |
| **Sugerencias IA**       | ✅         | ✅       | ✅          | ✅         | ✅         |
| **Análisis sentimiento** | ✅         | ✅       | ✅          | ✅         | ✅         |
| **RAG Knowledge Base**   | ❌         | ❌       | ✅          | ✅         | ✅         |
| **BYOK (clave propia)**  | ❌         | ❌       | ❌          | ❌         | ✅ opcional|
| `maxMessagesPerMonth`    | 500        | 2,000    | 10,000      | 25,000     | 999,999    |
| `maxKnowledgeBaseItems`  | 5          | 20       | 100         | 500        | 999,999    |
| `maxAgents`              | 1          | 3        | 10          | 25         | 999        |

---

## Análisis de costos de IA por plan (estimado por tenant activo)

Supuesto: 30% de conversaciones activan IA. Promedio 300 tokens por interacción (200 entrada + 100 salida).

| Plan       | Interacciones IA/mes | Tokens IA/mes | Costo API para CONNEX | Revenue del plan | Margen bruto |
|------------|---------------------|---------------|----------------------|-----------------|-------------|
| Trial      | ~150                | ~45,000       | **$0** (Groq free)   | $0              | —           |
| Básico     | ~600                | ~180,000      | **$0** (Groq free)   | $19             | >$18        |
| Profesional| ~3,000              | ~900,000      | **$0** (Gemini free tier: 1,500 req/día = 45,000 req/mes. 3,000 < 45,000) | $69 | >$67 |
| Business   | ~7,500              | ~2,250,000    | **~$0.60** (GPT-4o-mini: $0.15/1M×1.5M + $0.60/1M×750K) | $149 | >$147 |
| Enterprise | ~30,000+            | ~9,000,000+   | **~$27** (Claude Sonnet: $3/1M×6M + $15/1M×3M) | negociado ≥$499 | >$470 |

> **Conclusión:** Los costos de IA son marginales vs. revenue. El punto crítico es Enterprise con Claude Sonnet. A $499/mes de contrato mínimo, la IA cuesta ~$27 = 5.4% del revenue. Aceptable.

---

---

## Sistema de pagos

### Modelo de cobro

CONNEX usa dos procesadores de pago complementarios:

| Procesador | Para qué | Costo por transacción |
|---|---|---|
| **Stripe** | Tarjetas internacionales, débito, suscripciones automáticas | 2.9% + $0.30 USD |
| **Wompi** (Bancolombia) | PSE, Nequi, Daviplata, tarjetas colombianas, facturación con NIT | ~2.49% PSE / ~2.95% tarjeta |

### Setup manual (una vez, antes del deploy)

**Stripe:**
1. Crear cuenta en stripe.com
2. Crear 3 Productos en Stripe Dashboard: Básico $19, Profesional $69, Business $149
3. Anotar los `Price ID` (`price_xxxxx`) de cada uno
4. Agregar al `.env`: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_BASICO`, `STRIPE_PRICE_PROFESIONAL`, `STRIPE_PRICE_BUSINESS`
5. Configurar webhook en Stripe → URL: `https://tu-dominio.com/api/billing/stripe-webhook`
6. Eventos a escuchar: `checkout.session.completed`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.payment_failed`

**Wompi:**
1. Crear cuenta en wompi.co (requiere NIT de empresa — ver TODO-LEGAL)
2. Agregar al `.env`: `WOMPI_PUBLIC_KEY`, `WOMPI_PRIVATE_KEY`
3. Configurar webhook → URL: `https://tu-dominio.com/api/billing/wompi-webhook`

**Cuentas de IA (una vez, sin tarjeta inicialmente):**
1. groq.com → crear cuenta → generar API key → `GROQ_API_KEY`
2. dash.cloudflare.com → Workers AI → `CLOUDFLARE_ACCOUNT_ID` + `CLOUDFLARE_AI_TOKEN`
3. aistudio.google.com → crear API key → `GOOGLE_AI_KEY`
4. platform.openai.com → crear cuenta + depositar $5 mínimo → `OPENAI_API_KEY`
5. console.anthropic.com → crear cuenta + depositar $5 mínimo → `ANTHROPIC_API_KEY`

> Groq y Cloudflare son 100% gratis. Google tiene free tier generoso. OpenAI y Anthropic requieren depósito mínimo pero cobran solo por uso real — si nadie usa Business o Enterprise, no se consume nada.

### ¿Cuándo se crea qué en el sistema?

| Evento | CONNEX crea en DB | Stripe crea | El cliente recibe |
|---|---|---|---|
| Registro nuevo | `tenants` (plan=trial, trialEndsAt=+7d) | `Customer` con email | Email de bienvenida + 7 días de prueba |
| Contrata plan | Actualiza `tenants.plan`, guarda `stripeCustomerId` | `Subscription` activa, cobra mes 1 | Recibo por email (Stripe lo envía) |
| Cada mes | Actualiza `billingCycleResetAt`, reinicia `currentMonthMessages` | Cobra automáticamente | Recibo mensual |
| Cancela | `tenants.plan = 'free'` al vencer el período | Cancela suscripción | Acceso hasta fin del mes pagado |

### Columnas adicionales en `tenants` (a migrar — BILLING-PAGOS-01)

```sql
-- Migración zero-downtime via initDb.js
IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.tenants') AND name = 'stripeCustomerId')
  ALTER TABLE dbo.tenants ADD stripeCustomerId NVARCHAR(100) NULL

IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.tenants') AND name = 'stripeSubscriptionId')
  ALTER TABLE dbo.tenants ADD stripeSubscriptionId NVARCHAR(100) NULL

IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.tenants') AND name = 'trialStartedAt')
  ALTER TABLE dbo.tenants ADD trialStartedAt DATETIME2 NULL

IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('dbo.tenants') AND name = 'trialEndsAt')
  ALTER TABLE dbo.tenants ADD trialEndsAt DATETIME2 NULL
```

---

## Estructura de planes activa en el código

La tabla `tenants` tiene dos columnas de plan que coexisten:

| Columna | Default en DB | Quién la lee | Valores válidos |
|---------|--------------|--------------|-----------------|
| `subscriptionPlan` | `'free'` | `authApiToken.js`, `tenantMembersController.js` | `'free'`, `'pro'`, `'enterprise'` |
| `plan` | `'trial'` | `stripeService.js`, `plansService.js`, `trialService.js` | `'trial'`, `'free'`, `'pro'`, `'business'`, `'enterprise'` |

La columna `plan` es la activa para todo el módulo de billing de Fase 6E. La columna `subscriptionPlan` es la original de Fase 5 y aún es leída por el middleware de API tokens y la vista de miembros del tenant.

Los valores de string son compatibles entre ambas columnas para los planes comunes (`'free'`, `'pro'`, `'enterprise'`). Los planes `'trial'` y `'business'` solo existen en `plan`.

### Nota de migración — antes del primer cobro real

Antes de activar pagos en producción, sincronizar ambas columnas para evitar inconsistencias entre el rate limiting de API tokens (que lee `subscriptionPlan`) y el billing (que lee `plan`):

```sql
-- Sincronizar subscriptionPlan desde plan para tenants que ya tienen plan activo
UPDATE dbo.tenants
SET subscriptionPlan = plan
WHERE plan IN ('free', 'pro', 'business', 'enterprise')
  AND subscriptionPlan != plan;

-- Verificar que no quedan inconsistencias
SELECT id, name, subscriptionPlan, plan
FROM dbo.tenants
WHERE subscriptionPlan != plan
  AND plan != 'trial'; -- trial no tiene equivalente en subscriptionPlan, es normal
```

A largo plazo, consolidar en una sola columna (`plan`) y actualizar `authApiToken.js` y `tenantMembersController.js` para leerla en lugar de `subscriptionPlan`.

---

## Columnas de control en tabla `tenants`

Estas cuatro columnas ya existen en producción (agregadas por `migrateTenantLimits()` en `initDb.js`):

| Columna                  | Tipo        | Default  | Descripción |
|--------------------------|-------------|----------|-------------|
| `maxMessagesPerMonth`    | INT         | 10000    | Límite mensual de mensajes salientes para el plan actual |
| `maxKnowledgeBaseItems`  | INT         | 100      | Límite de artículos en la base de conocimiento |
| `currentMonthMessages`   | INT         | 0        | Contador acumulado del ciclo activo |
| `billingCycleResetAt`    | DATETIME2   | NULL     | Fecha UTC del próximo reset del contador |

La columna `subscriptionPlan` existe desde el schema original (`NVARCHAR(50) DEFAULT 'free'`). La columna `plan` fue agregada por la migración `migrateTenantTrialColumns()` en `initDb.js` (`NVARCHAR(50) DEFAULT 'trial'`). Son columnas distintas — ver sección "Nota de migración" más arriba.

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

- Un tenant en plan `free` con `currentMonthMessages >= maxMessagesPerMonth` (2,000 en el catálogo activo de Fase 6E) no puede enviar mensajes por WhatsApp ni Telegram hasta el próximo reset.
- El plan `enterprise` tiene `maxMessagesPerMonth = 999999` — el check de límite sigue ejecutándose pero nunca bloquea en condiciones normales.
- Los registros en `billing_events` son inmutables. No hay endpoint DELETE para esta tabla.
- El campo `metadata` es JSON libre pero debe contener al mínimo `{ "channel": "whatsapp|telegram" }` en eventos `message_sent`.
- `currentMonthMessages` nunca puede ser negativo. Si una actualización lo llevaría a negativo, se fija en 0.
