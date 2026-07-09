---
description: Reglas específicas para todo el código backend de CONNEX
paths:
  - "backend/**"
---

Siempre sigue el patrón: routes → controllers → services → db. Nunca pongas lógica de negocio en controllers ni queries directas en controllers.

Todo controller debe tener try/catch y usar sendSuccess() o sendError() de utils/response.js. Nunca uses reply.send() directo.

Todo service debe verificar db.isConfigured antes de intentar conectar a SQL Server. Si la conexión falla, usa el fallback en memoria y registra el warning con console.warn().

Los IDs siempre se generan con uuidv4() del paquete uuid. Nunca uses IDs incrementales ni Math.random().

Las fechas siempre en formato ISO string: new Date().toISOString(). Nunca pases objetos Date directamente en respuestas JSON.

Valida el body antes de usarlo: const { campo } = request.body || {}. Nunca confíes en que request.body existe.

Las rutas privadas siempre llevan { preHandler: auth } como segundo argumento en la definición de la ruta.

Socket.IO se inicializa una sola vez en index.js. Para emitir eventos desde controllers, usa emitToRoom() o emitBroadcast() de utils/webhookHelper.js — nunca llames request.server?.io directamente en controllers nuevos. Nunca importes io directamente en services.

Si agregas una tabla nueva, actualiza initDb.js con el bloque IF NOT EXISTS correspondiente.

Nunca hardcodees credenciales. Todo valor sensible va en variables de entorno con un fallback explícito solo para desarrollo, no para producción.

Todo controller que devuelva una configuración persistida con campos sensibles (credenciales de canal, API keys, tokens, passwords) debe filtrarlos con `omitFields(config, servicio.SENSITIVE_FIELDS)` de `utils/channelConfigBase.js` antes de enviarla en la respuesta HTTP. Nunca reconstruyas el filtrado a mano destructurando u omitiendo campos uno por uno en el controller — usa siempre la utilidad compartida y la lista `SENSITIVE_FIELDS` exportada por el service del canal. Ejemplo (patrón ya usado en whatsappController.js, telegramController.js, instagramController.js y facebookController.js):
```js
const { omitFields } = require('../utils/channelConfigBase');
// ...
const safeConfig = omitFields(saved, whatsappService.SENSITIVE_FIELDS);
sendSuccess(reply, { config: safeConfig }, 200);
```
Esta regla aplica a cualquier controller de canal nuevo (mensajería o no) y a cualquier otro controller futuro que exponga configuración con secretos.

Los logs de producción nunca deben incluir passwords, tokens, ni datos personales de usuarios.

Cuando implementes un endpoint nuevo, incluye al final el comando curl de prueba correspondiente.