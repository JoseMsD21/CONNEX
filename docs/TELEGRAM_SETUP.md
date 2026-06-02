# CONNEX — Configuración de Telegram Bot API

> Guía paso a paso para conectar CONNEX con Telegram Bot API y hacer pruebas reales
> de recepción y envío de mensajes desde la interfaz web.
>
> Tiempo estimado: 10–15 minutos.

---

## Requisitos previos

- Cuenta de Telegram activa (puede ser la misma que usas normalmente)
- CONNEX backend corriendo localmente: `npm run dev` en `/backend` (puerto 4000)
- CONNEX frontend corriendo: `npm run dev` en `/frontend` (puerto 5173)
- ngrok instalado y autenticado (ver Paso 2)

---

## Paso 1 — Crear el bot en Telegram con BotFather

1. Abre Telegram y busca `@BotFather`
2. Escribe `/newbot`
3. BotFather pregunta el nombre del bot → escribe el nombre visible (ejemplo: `CONNEX Dev`)
4. BotFather pregunta el username → debe terminar en `bot` (ejemplo: `connex_dev_bot`)
5. BotFather entrega el **Bot Token** con este formato:
   ```
   1234567890:AABBccDDeeFFggHHiiJJkkLLmmNNooP
   ```
6. **Guarda ese token** — lo necesitas más adelante

> Si necesitas recuperar el token: abre `@BotFather` → `/mybots` → selecciona tu bot → **API Token**

---

## Paso 2 — Instalar y configurar ngrok

Telegram necesita una URL HTTPS pública para enviar los mensajes a tu backend local.
ngrok crea ese túnel en segundos.

### Instalación (Windows)

```powershell
winget install ngrok.ngrok
```

> Si aparece error de versión antigua, actualiza con: `ngrok update`

### Registro (una sola vez)

1. Crea cuenta gratuita en [dashboard.ngrok.com/signup](https://dashboard.ngrok.com/signup)
2. Ve a **Getting Started → Your Authtoken**
3. Copia el authtoken y ejecuta:

```powershell
ngrok config add-authtoken TU_AUTHTOKEN_AQUI
```

Respuesta esperada: `Authtoken saved to configuration file: C:\Users\...\ngrok.yml`

### Levantar el túnel

Con el backend corriendo en el puerto 4000, abre una terminal separada:

```powershell
ngrok http 4000
```

Verás una pantalla similar a esta:

```
Session Status    online
Account           Tu Nombre (Plan: Free)
Version           3.39.6
Forwarding        https://abc123.ngrok-free.app -> http://localhost:4000
```

**Copia la URL `https://...ngrok-free.app`** — la usarás como base del webhook.

> La URL cambia cada vez que reinicias ngrok (plan gratuito). Mientras la terminal esté abierta, la URL es fija.

### Verificar que el backend es accesible

```powershell
curl https://TU_URL.ngrok-free.app/api/health
```

Respuesta esperada:
```json
{"status":"OK","service":"CONNEX Backend","timestamp":"..."}
```

---

## Paso 3 — Configurar Telegram en CONNEX

1. Abre CONNEX en el navegador: `http://localhost:5173`
2. Inicia sesión
3. Ve a **Configuración** → tab **Integraciones** → panel **Telegram**
4. Llena los campos:

| Campo | Valor |
|-------|-------|
| **Bot Token** | El token de BotFather (formato `números:letras`) |
| **URL del Webhook** | `https://TU_URL_NGROK/api/telegram/webhook` |
| **Token Secreto** | Cualquier string aleatorio (ejemplo: `connex_secret_2026`) — protege el webhook |

5. Haz clic en **Guardar y activar webhook**

**Resultado esperado:**
```
✓ Conectado — @connex_dev_bot
✓ Bot @connex_dev_bot conectado. Webhook registrado.
```

Si aparece `Token inválido: Telegram API error: Unauthorized`:
- El token fue copiado con un dígito incorrecto
- Ve a `@BotFather` → `/mybots` → tu bot → **API Token** y cópialo de nuevo

---

## Paso 4 — Probar recepción de mensajes

1. Abre Telegram → busca `@tu_bot_username`
2. Escribe cualquier mensaje (ejemplo: `Hola, necesito ayuda`)
3. En CONNEX → **Bandeja de Entrada**, la conversación aparece en tiempo real con badge **Telegram**
4. El header del Inbox muestra: `Telegram Conectado hace un momento`

---

## Paso 5 — Probar envío de respuestas

1. En el Inbox de CONNEX, selecciona la conversación de Telegram
2. El campo de texto muestra el placeholder `Responder por Telegram...`
3. Escribe una respuesta y presiona enviar
4. El usuario en Telegram recibe el mensaje del bot

---

## Comandos de referencia rápida

```powershell
# Levantar ngrok (mantener esta terminal abierta)
ngrok http 4000

# Levantar backend (terminal separada)
cd backend && npm run dev

# Levantar frontend (terminal separada)
cd frontend && npm run dev

# Verificar estado del webhook de Telegram (reemplaza TOKEN)
curl https://api.telegram.org/botTOKEN/getWebhookInfo
```

La respuesta de `getWebhookInfo` debe mostrar:
```json
{
  "ok": true,
  "result": {
    "url": "https://TU_URL.ngrok-free.app/api/telegram/webhook",
    "has_custom_certificate": false,
    "pending_update_count": 0
  }
}
```

---

## Variables de entorno necesarias (backend/.env)

```env
# Telegram — se guarda en DB, no se necesita en .env
# El bot token se configura desde la UI de CONNEX (Settings → Integraciones)
# Solo ngrok es necesario para desarrollo local
```

El bot token se persiste en la tabla `telegram_channels` (SQL Server) o en memoria (fallback).
No se necesita variable de entorno para Telegram.

---

## Troubleshooting

| Problema | Causa probable | Solución |
|----------|---------------|----------|
| `Token inválido: Unauthorized` | Token mal copiado | Obtener token fresco de BotFather → `/mybots` |
| El webhook se registra pero no llegan mensajes | ngrok cerrado o backend caído | Verificar que ambos estén corriendo |
| `403 Forbidden` al recibir webhook | Secret Token no coincide | Volver a guardar la config con el mismo Secret Token |
| Mensajes llegan al bot pero no aparecen en el Inbox | Socket.IO desconectado | Recargar el frontend y verificar conexión |
| URL del webhook expiró | ngrok reiniciado (plan free) | Copiar nueva URL de ngrok y guardar de nuevo en Settings |

---

## Estado en producción

Para producción se necesita:
- Un dominio HTTPS real (no ngrok)
- El webhook se registra una sola vez con la URL de producción
- El bot token se almacena en la tabla `telegram_channels` de SQL Server (cifrado en tránsito)
- El Secret Token debe ser un UUID o string criptográficamente aleatorio
