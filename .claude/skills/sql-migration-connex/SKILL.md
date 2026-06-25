---
name: sql-migration-connex
description: Guia definitiva para escribir migraciones SQL Server en CONNEX. Cubre patrones zero-downtime, tipos de datos, naming conventions, verificacion y checklist de produccion.
---

# SQL Migrations — CONNEX

## Regla fundamental: todo es idempotente

Cada migración se ejecuta al arrancar el servidor (`initDb.js`). Deben poder correr N veces sin error y sin duplicar datos.
Nunca escribas `CREATE TABLE` o `ALTER TABLE` sin su guard de existencia.

---

## Donde agregar una migración nueva

El archivo central es `backend/src/db/initDb.js`. La función `initDb()` llama a las funciones de cada fase en orden:

```js
async function initDb() {
  const pool = await db.connect();
  await createCoreTables(pool);            // Phase 1 — core tables
  await migratePhase2(pool);              // Phase 2 — additional columns
  await migrateTenantPhase5(pool);        // Phase 5 — multi-tenant tables
  await migrateTenantPhase5Indexes(pool); // Phase 5 — performance indexes
  await migratePhase6(pool);             // <-- agregar nueva fase aqui
}
```

Pasos para agregar una migración:
1. Crea la función `async function migratePhaseN(pool)` con todos sus guards.
2. Llama a `migratePhaseN(pool)` desde `initDb()` al final del bloque.
3. Mantén el orden cronológico — las funciones posteriores pueden depender de columnas creadas por las anteriores.

---

## Patrones de migración

### 1. Crear tabla nueva

```js
async function createMiTabla(pool) {
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='mi_tabla' AND xtype='U')
    CREATE TABLE dbo.mi_tabla (
      id            NVARCHAR(50)  PRIMARY KEY,
      tenantId      NVARCHAR(50)  NOT NULL,
      name          NVARCHAR(200) NOT NULL,
      isActive      BIT           DEFAULT 1,
      createdAt     DATETIME2     DEFAULT SYSUTCDATETIME()
    )
  `);
}
```

Columnas obligatorias en cualquier tabla multi-tenant:
- `id NVARCHAR(50) PRIMARY KEY` — siempre UUID v4
- `tenantId NVARCHAR(50) NOT NULL` — aislamiento de tenant
- `createdAt DATETIME2 DEFAULT SYSUTCDATETIME()` — timestamp UTC

### 2. ADD COLUMN IF NOT EXISTS

SQL Server no tiene `ADD COLUMN IF NOT EXISTS`; usar `sys.columns`:

```js
await pool.request().query(`
  IF NOT EXISTS (
    SELECT * FROM sys.columns
    WHERE object_id = OBJECT_ID('dbo.conversations') AND name = 'priority'
  )
  ALTER TABLE dbo.conversations ADD priority NVARCHAR(20) DEFAULT 'normal'
`);
```

### 3. CREATE INDEX IF NOT EXISTS

```js
await pool.request().query(`
  IF NOT EXISTS (
    SELECT * FROM sys.indexes
    WHERE object_id = OBJECT_ID('dbo.mi_tabla') AND name = 'IX_MiTabla_TenantId'
  )
  CREATE INDEX IX_MiTabla_TenantId ON dbo.mi_tabla(tenantId)
`);
```

### 4. DROP INDEX IF EXISTS

```js
await pool.request().query(`
  IF EXISTS (
    SELECT * FROM sys.indexes
    WHERE object_id = OBJECT_ID('dbo.conversations') AND name = 'IX_OldIndex'
  )
  DROP INDEX IX_OldIndex ON dbo.conversations
`);
```

### 5. ADD COLUMN con backfill de valor default retroactivo

Agregar primero como nullable para compatibilidad con filas existentes, luego backfill:

```js
// Step 1: add nullable column so existing rows are not blocked
await pool.request().query(`
  IF NOT EXISTS (
    SELECT * FROM sys.columns
    WHERE object_id = OBJECT_ID('dbo.users') AND name = 'isActive'
  )
  ALTER TABLE dbo.users ADD isActive BIT NULL
`);

// Step 2: backfill existing rows before enforcing NOT NULL
await pool.request().query(`
  UPDATE dbo.users SET isActive = 1 WHERE isActive IS NULL
`);
```

Si luego necesitas NOT NULL, agrega un tercer paso con `ALTER COLUMN` una vez que el backfill esté confirmado en producción.

### 6. Cambiar tipo de columna

SQL Server no permite cambiar directamente un tipo con restricciones. Patrón seguro: columna nueva → migrar datos → DROP vieja → renombrar:

```js
await pool.request().query(`
  IF EXISTS (
    SELECT * FROM sys.columns
    WHERE object_id = OBJECT_ID('dbo.tabla') AND name = 'old_col'
      AND system_type_id = 56  -- 56 = INT; ver sys.types para otros
  ) BEGIN
    ALTER TABLE dbo.tabla ADD new_col NVARCHAR(50) NULL;
    UPDATE dbo.tabla SET new_col = CAST(old_col AS NVARCHAR(50));
    ALTER TABLE dbo.tabla DROP COLUMN old_col;
    EXEC sp_rename 'dbo.tabla.new_col', 'old_col', 'COLUMN';
  END
`);
```

Verifica `system_type_id` en `sys.types`: INT=56, NVARCHAR=231, BIT=104, DATETIME2=61.

### 7. Indice UNIQUE con filtro (permite NULLs multiples)

SQL Server trata NULL como duplicado en índices UNIQUE. Un filtered index resuelve esto:

```js
await pool.request().query(`
  IF NOT EXISTS (
    SELECT * FROM sys.indexes
    WHERE object_id = OBJECT_ID('dbo.contacts') AND name = 'UQ_Contacts_ChannelIdentity'
  )
  CREATE UNIQUE INDEX UQ_Contacts_ChannelIdentity
  ON dbo.contacts(channel, channelUserId, tenantId)
  WHERE channel IS NOT NULL AND channelUserId IS NOT NULL
`);
```

---

## Tipos SQL Server en CONNEX

| Tipo | Uso |
|------|-----|
| `NVARCHAR(50)` | IDs (UUID v4), enums cortos, slugs, roles |
| `NVARCHAR(200)` | Nombres, titulos, etiquetas |
| `NVARCHAR(500)` | URLs, tokens externos, mensajes de error |
| `NVARCHAR(MAX)` | Contenido de mensajes, articulos KB, JSONs grandes |
| `BIT` | Booleanos — almacenar 0/1, nunca strings 'true'/'false' |
| `DATETIME2` | Timestamps — default siempre `SYSUTCDATETIME()` |
| `INT` | Contadores, sortOrder, paginacion por offset |

Criterio de eleccion de NVARCHAR:
- Datos de usuario (nombre, apellido) → `NVARCHAR(200)` — espacio para caracteres Unicode
- Enums internos (status, role, channel) → `NVARCHAR(50)` — nunca VARCHAR, CONNEX es multi-idioma
- Nunca usar `TEXT` — obsoleto en SQL Server; usar `NVARCHAR(MAX)`
- Nunca usar `CHAR` o `VARCHAR` — CONNEX usa NVARCHAR en todo el schema para consistencia Unicode

---

## Regla de timestamps: SYSUTCDATETIME() siempre

| Funcion | Usar | Motivo |
|---------|------|--------|
| `SYSUTCDATETIME()` | SI | UTC, alta precision (100ns) |
| `GETUTCDATE()` | NO | UTC pero baja precision (ms) |
| `GETDATE()` | NUNCA | Hora local del servidor — inconsistente entre entornos |

En columnas de tabla:
```sql
createdAt DATETIME2 DEFAULT SYSUTCDATETIME(),
updatedAt DATETIME2 DEFAULT SYSUTCDATETIME()
```

En queries de backfill o insert manual desde JS:
```js
// Usar .input() con Date de JS — el driver mssql convierte a UTC
pool.request().input('createdAt', sql.DateTime2, new Date()).query(...)
```

---

## Naming conventions

### Tablas
- snake_case en plural: `conversations`, `tenant_members`, `channel_configs`
- Prefijo del dominio si es subtabla: `kb_articles`, `kb_categories`
- Nunca usar prefijo `tbl_`

### Columnas
- camelCase: `tenantId`, `isActive`, `createdAt`, `externalId`
- Booleanos con prefijo `is` o `has`: `isActive`, `isRead`, `hasAttachment`
- Foreign keys terminan en `Id`: `tenantId`, `conversationId`, `assignedAgentId`
- Timestamps terminan en `At`: `createdAt`, `updatedAt`, `closedAt`, `resolvedAt`

### Indices
| Patron | Ejemplo |
|--------|---------|
| `IX_Tabla_Columna` | `IX_Conversations_TenantId` |
| `IX_Tabla_Col1_Col2` | `IX_Conversations_Tenant_Status` |
| `UQ_Tabla_Descripcion` | `UQ_Contacts_ChannelIdentity` |
| `FK_TablaHija_TablaPadre` | (referencia conceptual — CONNEX no declara FK constraints) |

Regla de orden en indices compuestos: columna de mayor cardinalidad primero, luego la de filtro mas comun.
Ejemplo correcto: `IX_Messages_ConversationId_CreatedAt` (primero conversationId que filtra, luego createdAt que ordena).

---

## Checklist zero-downtime antes de ALTER TABLE en produccion

Antes de ejecutar un ALTER en una tabla con datos existentes, verifica cada punto:

- [ ] La operacion esta envuelta en guard de existencia (`IF NOT EXISTS / IF EXISTS`)
- [ ] La nueva columna es nullable o tiene DEFAULT — nunca ADD NOT NULL sin DEFAULT en tabla con datos
- [ ] Si el backfill puede tardar (tabla > 100k filas), planificar ventana de mantenimiento o hacerlo en lotes
- [ ] No hay indices que referencien la columna siendo modificada sin haberlos dropeado antes
- [ ] Si cambias tipo de columna, verificaste que todos los valores existentes son convertibles sin truncacion
- [ ] El codigo de la aplicacion es compatible con AMBOS estados (antes y despues del ALTER) — deploy de app antes o junto con la migracion, nunca despues
- [ ] La funcion de migracion tiene try/catch o el error de SQL llega al log de arranque con detalle suficiente
- [ ] Probaste la funcion en el entorno de desarrollo con `initDb()` corriendo dos veces seguidas (debe ser idempotente)

---

## Verificar que la migracion funciono

Despues de arrancar el servidor con la migracion nueva, corre estas queries en SQL Server Management Studio o desde el cliente `mssql`:

### Verificar que una tabla existe
```sql
SELECT * FROM sysobjects WHERE name = 'mi_tabla' AND xtype = 'U';
```

### Verificar que una columna existe
```sql
SELECT name, max_length, is_nullable, object_id
FROM sys.columns
WHERE object_id = OBJECT_ID('dbo.conversations') AND name = 'priority';
```

### Verificar que un indice existe
```sql
SELECT name, type_desc, is_unique, filter_definition
FROM sys.indexes
WHERE object_id = OBJECT_ID('dbo.mi_tabla') AND name = 'IX_MiTabla_TenantId';
```

### Verificar backfill completo (sin NULLs residuales)
```sql
SELECT COUNT(*) AS pendingBackfill
FROM dbo.users
WHERE isActive IS NULL;
-- Debe retornar 0
```

### Ver todas las columnas de una tabla
```sql
SELECT c.name, t.name AS tipo, c.max_length, c.is_nullable, c.is_identity
FROM sys.columns c
JOIN sys.types t ON c.system_type_id = t.system_type_id
WHERE c.object_id = OBJECT_ID('dbo.mi_tabla')
ORDER BY c.column_id;
```

### Ver todos los indices de una tabla
```sql
SELECT i.name, i.type_desc, i.is_unique, i.filter_definition,
       STRING_AGG(c.name, ', ') WITHIN GROUP (ORDER BY ic.key_ordinal) AS columns
FROM sys.indexes i
JOIN sys.index_columns ic ON i.object_id = ic.object_id AND i.index_id = ic.index_id
JOIN sys.columns c ON ic.object_id = c.object_id AND ic.column_id = c.column_id
WHERE i.object_id = OBJECT_ID('dbo.mi_tabla')
GROUP BY i.name, i.type_desc, i.is_unique, i.filter_definition;
```

---

## Estructura de una funcion de migracion completa

Template para agregar una fase nueva a `initDb.js`:

```js
// backend/src/db/initDb.js

/**
 * Phase N migrations — brief description of what this phase adds.
 * Adds: table mi_tabla, column conversations.priority, index IX_...
 */
async function migratePhaseN(pool) {
  // Create new table
  await pool.request().query(`
    IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='mi_tabla' AND xtype='U')
    CREATE TABLE dbo.mi_tabla (
      id        NVARCHAR(50)  PRIMARY KEY,
      tenantId  NVARCHAR(50)  NOT NULL,
      label     NVARCHAR(200) NOT NULL,
      isActive  BIT           DEFAULT 1,
      createdAt DATETIME2     DEFAULT SYSUTCDATETIME()
    )
  `);

  // Add column to existing table
  await pool.request().query(`
    IF NOT EXISTS (
      SELECT * FROM sys.columns
      WHERE object_id = OBJECT_ID('dbo.conversations') AND name = 'priority'
    )
    ALTER TABLE dbo.conversations ADD priority NVARCHAR(20) DEFAULT 'normal'
  `);

  // Backfill existing rows
  await pool.request().query(`
    UPDATE dbo.conversations SET priority = 'normal' WHERE priority IS NULL
  `);

  // Create performance index
  await pool.request().query(`
    IF NOT EXISTS (
      SELECT * FROM sys.indexes
      WHERE object_id = OBJECT_ID('dbo.mi_tabla') AND name = 'IX_MiTabla_TenantId'
    )
    CREATE INDEX IX_MiTabla_TenantId ON dbo.mi_tabla(tenantId)
  `);
}

// Luego en initDb():
async function initDb() {
  const pool = await db.connect();
  await createCoreTables(pool);
  await migratePhase2(pool);
  await migrateTenantPhase5(pool);
  await migrateTenantPhase5Indexes(pool);
  await migratePhaseN(pool); // <-- nueva fase al final
}
```

---

## Anti-patrones — nunca hacer esto

```js
// MAL: sin guard de existencia — falla en segundo arranque
await pool.request().query(`CREATE TABLE dbo.mi_tabla (...)`);

// MAL: ADD NOT NULL sin DEFAULT en tabla con datos — bloquea la tabla
ALTER TABLE dbo.users ADD email NVARCHAR(200) NOT NULL;

// MAL: usar GETDATE() — hora local del servidor
createdAt DATETIME2 DEFAULT GETDATE()

// MAL: usar VARCHAR en lugar de NVARCHAR — rompe caracteres Unicode
name VARCHAR(200)

// MAL: IDs incrementales — CONNEX usa UUID v4 puro en todo el schema
id INT IDENTITY(1,1) PRIMARY KEY

// MAL: logica de migracion fuera de initDb.js — crea desincronizacion
// Nunca corras migraciones manuales sin agregarlas al archivo central
```
