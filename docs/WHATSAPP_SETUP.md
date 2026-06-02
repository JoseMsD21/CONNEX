# CONNEX — Configuracion de WhatsApp Business Cloud API

> Guia paso a paso para conectar CONNEX con WhatsApp Business Cloud API y hacer pruebas reales de recepcion y envio de mensajes desde la interfaz web.
>
> Tiempo estimado: 30–45 minutos (mas si es la primera vez en Meta for Developers).

---

## Requisitos previos

- Cuenta en [Meta for Developers](https://developers.facebook.com) (puede ser la misma cuenta de Facebook)
- Numero de telefono real para registrar en WhatsApp Business (no puede ser el mismo numero que ya tiene WhatsApp instalado)
- CONNEX backend corriendo localmente: `npm run dev` en `/backend` (puerto 4000)
- [ngrok](https://ngrok.com) instalado para exponer el backend a internet

---

## Paso 1 — Crear la App en Meta for Developers

1. Abre [https://developers.facebook.com/apps](https://developers.facebook.com/apps) e inicia sesion
2. Haz clic en **Crear app**
3. Selecciona el tipo **Business** y haz clic en Siguiente
4. Ponle un nombre (ejemplo: "CONNEX Local Dev") y selecciona tu Business Account si tienes una; si no, puedes crearla en el mismo flujo
5. Una vez creada la app, en el panel de la app busca el producto **WhatsApp** y haz clic en **Configurar**

---

## Paso 2 — Obtener las credenciales de WhatsApp

Dentro del panel de tu app, ve a **WhatsApp → Configuracion de la API**. Encontraras:

| Campo en CONNEX | Donde lo encuentras en Meta |
|-----------------|----------------------------|
| Phone Number ID | Panel de API Setup — "ID de numero de telefono" (ejemplo: `123456789012345`) |
| Business Account ID | Panel de API Setup — "ID de cuenta de WhatsApp Business" (ejemplo: `987654321098765`) |
| Access Token | Panel de API Setup — "Token de acceso temporal" (expira en 24h; para produccion usa tokens permanentes) |

**Guardalos** — los necesitas en el siguiente paso.

> El token de acceso temporal es suficiente para pruebas. Para produccion se necesita un System User Token permanente via Business Manager.

---

## Paso 3 — Exponer el backend con ngrok

CONNEX corre en `localhost:4000`. Meta necesita una URL publica con HTTPS para llamar al webhook. ngrok crea un tunel seguro.

### Instalacion de ngrok (si no lo tienes)

```
# macOS (Homebrew)
brew install ngrok/ngrok/ngrok

# Windows (winget)
winget install ngrok

# O descarga el binario desde https://ngrok.com/download
```

Registrate en [ngrok.com](https://ngrok.com) para obtener un authtoken gratuito y luego configuralo:

```
ngrok config add-authtoken TU_AUTHTOKEN
```

### Levantar el tunel

Con el backend de CONNEX corriendo, en otra terminal ejecuta:

```
ngrok http 4000
```

La salida mostrara algo como:

```
Forwarding   https://abc123.ngrok-free.app -> http://localhost:4000
```

**Copia la URL HTTPS** (ejemplo: `https://abc123.ngrok-free.app`). La necesitas en los siguientes pasos.

> Cada vez que reinicias ngrok obtienes una URL diferente. En planes gratuitos la URL cambia al reiniciar. Cuando la URL cambia debes actualizar el webhook en Meta (Paso 5).

---

## Paso 4 — Configurar WhatsApp en CONNEX

1. Abre CONNEX en el navegador y ve a **Configuracion → Integraciones**
2. En el panel de **WhatsApp Business**, completa los campos:

| Campo | Valor |
|-------|-------|
| Phone Number ID | El ID obtenido en el Paso 2 |
| Business Account ID | El ID obtenido en el Paso 2 (opcional pero recomendado) |
| Access Token | El token temporal obtenido en el Paso 2 |
| Verify Token | Un string que TU defines — puede ser cualquier cosa (ejemplo: `mi_token_secreto_connex_2026`) |

3. Haz clic en **Guardar configuracion**
4. El estado del canal debe cambiar de "No configurado" a "Conectado"

> El **Verify Token** es un string que defines tu y usas en Meta para que Meta pueda verificar que el webhook pertenece a tu servidor. No es el Access Token de Meta.

---

## Paso 5 — Configurar el Webhook en Meta

1. En el panel de tu app en Meta, ve a **WhatsApp → Configuracion**
2. Haz clic en **Editar** en la seccion de Webhook
3. Completa los campos:

| Campo en Meta | Valor |
|---------------|-------|
| URL de devolucion de llamada | `https://TU_URL_NGROK/api/whatsapp/webhook` (ejemplo: `https://abc123.ngrok-free.app/api/whatsapp/webhook`) |
| Token de verificacion | El mismo Verify Token que pusiste en CONNEX (ejemplo: `mi_token_secreto_connex_2026`) |

4. Haz clic en **Verificar y guardar**

Meta hara un GET a tu webhook con los parametros `hub.mode=subscribe`, `hub.verify_token` y `hub.challenge`. CONNEX verificara que el token coincide y respondera con el challenge. Si el proceso es exitoso, Meta mostrara el webhook como verificado.

### Verificacion manual (opcional)

Puedes probar la verificacion del webhook directamente con curl antes de configurarlo en Meta:

```bash
curl "https://TU_URL_NGROK/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=mi_token_secreto_connex_2026&hub.challenge=test123"
```

Debe responder `test123` en texto plano.

5. Despues de verificar, **suscribete a los campos de mensajes**:
   - Haz clic en **Gestionar** junto al webhook
   - Activa la suscripcion al campo **messages**

---

## Paso 6 — Agregar el numero de telefono de prueba

En el panel de WhatsApp → Configuracion de la API, Meta te proporciona un numero de prueba gratuito que puedes usar para enviar y recibir mensajes de test.

1. En la seccion **Enviar y recibir mensajes**, selecciona el numero de telefono de prueba
2. En **Para**, agrega el numero de telefono real desde el que quieres hacer pruebas (el que tiene WhatsApp instalado)
3. Haz clic en **Enviar mensaje** para enviar un mensaje de prueba desde la API al telefono

> En el plan gratuito de la API, solo puedes enviar mensajes a numeros previamente verificados. Agrega hasta 5 numeros de prueba en el panel de Meta.

---

## Paso 7 — Enviar un mensaje de prueba y verlo en el Inbox

1. Desde el telefono que agregaste en el Paso 6, envia un mensaje de WhatsApp al numero de prueba de Meta
2. Meta recibira el mensaje y llamara al webhook de CONNEX: `POST https://TU_URL_NGROK/api/whatsapp/webhook`
3. CONNEX procesara el mensaje y creara una conversacion nueva (o la agrega a una existente)
4. El mensaje aparece en tiempo real en **Inbox** de CONNEX via Socket.IO

Si el Inbox muestra datos de demo (banner azul "Vista de demostracion"), significa que aun no hay conversaciones reales. Una vez que llegue el primer mensaje real el banner desaparece y aparece la conversacion.

---

## Paso 8 — Responder desde el Inbox

1. En el Inbox de CONNEX, selecciona la conversacion de WhatsApp
2. Escribe tu respuesta en el campo de texto y presiona Enviar (o Enter)
3. CONNEX llama a `POST /api/whatsapp/send` con las credenciales guardadas
4. Meta envia el mensaje al numero de WhatsApp del cliente
5. El mensaje aparece en el telefono del cliente

---

## Diagnostico de problemas comunes

### El webhook no se verifica en Meta ("Token invalido")

- Verifica que el Verify Token en CONNEX y el Token de verificacion en Meta sean exactamente iguales (sin espacios extra)
- Verifica que ngrok este corriendo y la URL sea correcta
- Prueba el curl de verificacion manual del Paso 5 antes de intentar desde Meta

### Los mensajes entrantes no aparecen en el Inbox

- Verifica que la suscripcion al campo `messages` este activada en Meta (Paso 5, punto 5)
- Verifica que ngrok este mostrando trafico en la terminal (debe aparecer un POST al recibir un mensaje)
- Si ngrok muestra el POST pero el mensaje no llega al Inbox, revisa los logs del backend: `npm run dev` imprime los logs de Fastify
- Si el backend muestra `WhatsApp appSecret not configured — skipping HMAC verification`, es normal en modo de prueba (el appSecret esta vacio, la verificacion HMAC se salta intencionalmente)

### Error 403 en el webhook

- Significa que el `appSecret` esta configurado en CONNEX pero la firma HMAC no coincide
- Solucion: deja el campo `appSecret` en blanco en la configuracion de CONNEX para pruebas iniciales, o configura el App Secret real de Meta en el campo correspondiente

### El Access Token expira

- El token temporal de Meta expira en 24 horas
- Para renovarlo: vuelve al panel de Meta → WhatsApp → Configuracion de la API y copia el nuevo token
- Actualiza el Access Token en CONNEX → Configuracion → Integraciones → WhatsApp → Guardar configuracion

### La URL de ngrok cambio

- Cada reinicio de ngrok genera una URL nueva
- Actualiza la URL del webhook en Meta (Paso 5) con la nueva URL de ngrok
- No es necesario volver a verificar el token — solo actualizar la URL de devolucion de llamada

---

## Configuracion de produccion (cuando salgas de pruebas)

Para produccion se necesita:

1. **App Secret real**: en el panel de Meta → Configuracion → Basica, copia el App Secret y guardalo en el campo correspondiente de CONNEX. Esto activa la verificacion HMAC-SHA256 (SEC-06) para validar la autenticidad de cada mensaje.
2. **Token permanente**: crea un System User en Meta Business Manager con rol de administrador de la app, genera un token sin expiracion y usalo en lugar del token temporal.
3. **URL HTTPS permanente**: en produccion CONNEX corre detras de un servidor con certificado TLS valido (Nginx + Let's Encrypt, Railway, Render, etc.). Reemplaza la URL de ngrok por la URL permanente del servidor.
4. **Numero de telefono real verificado**: en el plan gratuito la API solo permite numeros de prueba. Para clientes reales se necesita un plan de pago de WhatsApp Business API.

---

## Referencia rapida de endpoints

| Endpoint | Metodo | Auth | Descripcion |
|----------|--------|------|-------------|
| `/api/whatsapp/webhook` | GET | No | Verificacion del webhook por Meta |
| `/api/whatsapp/webhook` | POST | No | Mensajes entrantes de Meta |
| `/api/whatsapp/config` | GET | JWT | Obtener config guardada (sin tokens) |
| `/api/whatsapp/config` | PUT | JWT | Guardar credenciales de WhatsApp |
| `/api/whatsapp/send` | POST | JWT | Enviar mensaje a un numero |

**Body de PUT /api/whatsapp/config:**

```json
{
  "phoneNumberId": "123456789012345",
  "businessAccountId": "987654321098765",
  "accessToken": "EAAx...",
  "verifyToken": "mi_token_secreto_connex_2026",
  "appSecret": ""
}
```

**Body de POST /api/whatsapp/send:**

```json
{
  "conversationId": "uuid-de-la-conversacion",
  "toPhone": "573001234567",
  "content": "Hola, ¿en que te puedo ayudar?"
}
```

> El numero de telefono debe incluir el codigo de pais sin el signo `+` (ejemplo: `573001234567` para Colombia).
