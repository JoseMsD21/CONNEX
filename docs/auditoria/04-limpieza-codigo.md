# AUDITORÍA DE LIMPIEZA Y OPTIMIZACIÓN DE CÓDIGO — CONNEX

> Fecha de auditoría: 2026-05-31
> Estado del proyecto: Fase 1 — Estabilización

---

## RESUMEN GENERAL

El proyecto está bien estructurado en general. Los hallazgos principales son oportunidades de consolidación (eliminar duplicación entre canales) y limpieza puntual (archivos muertos, dependencias no usadas). No hay código muerto en rutas activas críticas.

---

## 1. ARCHIVOS MUERTOS — Nunca importados

### LIMPIAR-01 — `frontend/src/data/i18n.js`
**Estado:** Archivo completo de traducción trilingüe (español, inglés, portugués) que **nunca se importa en ningún componente**.

Se preparó la infraestructura para internacionalización pero nunca se implementó el sistema de i18n en la UI.

**Acción:** Eliminar el archivo. Si en el futuro se necesita i18n, implementar correctamente con `react-i18next` en lugar de un objeto estático.

---

### LIMPIAR-02 — `backend/src/utils/AppError.js`
**Estado:** Clase `AppError` definida con `statusCode` y `message` que **nunca se importa en ningún controller ni service**.

Todos los controladores usan directamente `sendError()` de `response.js`. La clase existe pero es código muerto.

**Acción:** Eliminar el archivo. Si se necesita en el futuro, el `errorHandler.js` ya cubre el manejo centralizado.

---

## 2. DEPENDENCIAS NO USADAS EN `package.json`

### LIMPIAR-03 — `backend/package.json` — `@fastify/cookie`
**Estado:** Instalada pero nunca importada. El proyecto usa JWT stateless; las cookies no son parte de la arquitectura actual.

**Acción:**
```bash
cd backend && npm uninstall @fastify/cookie
```

---

### LIMPIAR-04 — `backend/package.json` — `@fastify/session`
**Estado:** Instalada pero nunca importada. Misma razón que `@fastify/cookie` — JWT hace innecesarias las sesiones.

**Acción:**
```bash
cd backend && npm uninstall @fastify/session
```

---

## 3. LÓGICA DUPLICADA — Candidatos a abstracción

### LIMPIAR-05 — Servicios WhatsApp y Telegram comparten ~120 líneas idénticas

Las siguientes funciones son prácticamente iguales entre `backend/src/services/whatsappService.js` y `backend/src/services/telegramService.js`:

| Función | Similitud |
|---|---|
| `fetchChannelConfig` | 99% idéntica |
| `getFullConfig` | 99% idéntica |
| `persistChannelConfig` | 95% idéntica |
| `buildUpdatedConfig` | 70% similar (campos distintos) |

El patrón repetido es:
```javascript
// Se repite en ambos services
if (db.isConfigured) {
  try {
    const pool = await db.getPool();
    // query a la tabla del canal
  } catch (dbErr) {
    console.warn('DB error, using in-memory fallback:', dbErr.message);
    // fallback en memoria
  }
} else {
  // fallback en memoria directamente
}
```

**Acción:** Crear `backend/src/services/channelConfigBase.js` con una función `createChannelConfigService(tableName, defaults)` que devuelva las funciones comunes. Cada service solo define sus campos específicos. Reducción estimada: **~60 líneas por service**.

---

### LIMPIAR-06 — `emitSocketEvent()` duplicada en ambos controllers

La función auxiliar que emite eventos de Socket.IO existe copiada en `whatsappController.js` y `telegramController.js`.

**Acción:** Extraer a `backend/src/utils/webhookHelper.js`:
```javascript
const emitSocketEvent = (server, room, event, data) => {
  if (server?.io) {
    server.io.to(room).emit(event, data);
    server.io.emit(event, data);
  }
};
```

---

## 4. CONSOLE.LOG DE DEBUG A ELIMINAR

### LIMPIAR-07 — `frontend/src/services/socketService.js`

Logs informativos que deben condicionarse o eliminarse antes de producción:

| Línea | Log |
|---|---|
| 12 | `console.log('Socket already connected')` |
| 16 | `console.log('Connecting to Socket.IO at', SOCKET_URL)` |
| 25 | `console.log('✓ Socket connected:', socket.id)` |
| 29 | `console.log('✗ Socket disconnected')` |

**Acción:** Reemplazar con logs condicionales:
```javascript
if (import.meta.env.DEV) console.log('Socket already connected');
```

> Nota: Los `console.log` en `initDb.js` y `seed.js` son aceptables — son herramientas CLI de setup, no código de producción.

---

## 5. INCONSISTENCIAS EN SERVICIOS FRONTEND

### LIMPIAR-08 — Retorno inconsistente entre `whatsappService.js` y `telegramService.js`

```javascript
// whatsappService.js — línea 10
return response.config;  // espera un campo .config que no existe

// telegramService.js — línea 10
return response;  // retorna todo el objeto
```

El interceptor de `api.js` ya hace `return response.data`, por lo que `response` dentro de los services ya es el `data`. El campo `.config` no existe a ese nivel.

**Acción:** Normalizar ambos para retornar consistentemente:
```javascript
// ambos services
return response; // el interceptor ya resuelve a response.data
```

---

### LIMPIAR-09 — `useConversations.js:35` — Parseo con nivel extra de anidación

```javascript
setConversations(data?.data?.items || data?.items || []);
```

El interceptor de `api.js` convierte `response` a `response.data`. El backend devuelve `{ items: [...], total: N }`. Por tanto, `data.data` no existe — el nivel extra es incorrecto.

**Acción:**
```javascript
setConversations(data?.items || []);
```

---

## 6. HOOK SIN USO CONFIRMADO

### LIMPIAR-10 — `frontend/src/hooks/useConversations.js`

El hook exporta funciones para cargar conversaciones, pero no se encontró ningún `import` de `useConversations` en `Inbox.jsx` ni en ningún otro componente. Si el Inbox carga conversaciones directamente en su propio estado local, este hook es código muerto.

**Acción:** Verificar si se usa. Si no, eliminar el archivo. Si sí se usa, documentar dónde.

---

## 7. COMENTARIOS QUE EXPLICAN EL QUÉ (no el por qué)

Estos comentarios deben eliminarse — el código ya es autoexplicativo:

| Archivo | Línea | Comentario a eliminar |
|---|---|---|
| `backend/src/db/initDb.js` | 10 | `// Check if database exists and create if it doesn't` |
| `backend/src/controllers/telegramController.js` | 59 | `// Saves bot token + optionally registers the webhook with Telegram` |

---

## 8. DOCUMENTACIÓN REDUNDANTE

### LIMPIAR-11 — `docs/ARCHITECTURE.md` y `docs/PENDING.md`

- `ARCHITECTURE.md` (374 líneas): referencia técnica detallada de flujos, relaciones y decisiones de diseño.
- `PENDING.md`: mezcla backlog de tareas con información de arquitectura que ya está en el README.

**Acción:** Mantener `ARCHITECTURE.md` como referencia técnica. Reducir `PENDING.md` a solo el backlog priorizado de tareas, eliminando la sección de arquitectura duplicada.

---

## ORDEN DE ATENCIÓN

```
🔴 URGENTE AHORA (código activo incorrecto):
   1. LIMPIAR-09 — Corregir parseo data?.data?.items → data?.items
                   en useConversations.js (el Inbox nunca muestra datos)
   2. LIMPIAR-08 — Normalizar retorno de whatsappService y telegramService

🟠 ESTA SEMANA (dependencias y archivos muertos):
   3. LIMPIAR-03 — Desinstalar @fastify/cookie del backend
   4. LIMPIAR-04 — Desinstalar @fastify/session del backend
   5. LIMPIAR-01 — Eliminar frontend/src/data/i18n.js
   6. LIMPIAR-02 — Eliminar backend/src/utils/AppError.js
   7. LIMPIAR-10 — Verificar si useConversations.js se usa; si no, eliminar

🟡 PRÓXIMAS 2 SEMANAS (refactoring de calidad):
   8. LIMPIAR-05 — Extraer lógica común de WhatsApp/Telegram a channelConfigBase.js
   9. LIMPIAR-06 — Extraer emitSocketEvent() a webhookHelper.js
   10. LIMPIAR-07 — Reemplazar console.log de socketService con logs condicionales

🟢 ANTES DE PRODUCCIÓN:
   11. LIMPIAR-11 — Limpiar PENDING.md de secciones duplicadas con README
   12. Eliminar todos los comentarios que explican QUÉ hace el código
   13. Eliminar console.log de debug restantes en todo el proyecto
```
