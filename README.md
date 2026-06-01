# CONNEX — Plataforma Omnichannel de Atención al Cliente

> **Conecta, Atiende, Crece**

CONNEX centraliza conversaciones de múltiples canales (WhatsApp, Telegram, web y más) en un solo dashboard para equipos de soporte. Es un proyecto SaaS personal en construcción activa, orientado a escalar hacia multi-tenant empresarial.

---

## Stack Tecnológico

| Capa | Tecnología | Versión |
|------|-----------|---------|
| Backend framework | Fastify | 4.24 |
| Runtime | Node.js | ≥16 |
| Base de datos | SQL Server (mssql) | 9.x |
| Fallback desarrollo | In-memory store | — |
| Autenticación | JWT (jsonwebtoken) | 9.x |
| Hash de contraseñas | bcryptjs | 2.4 |
| Real-time | Socket.IO | 4.7 |
| IDs únicos | uuid v4 | 9.x |
| Frontend framework | React | 18 |
| Bundler | Vite | — |
| Estilos | Tailwind CSS | — |
| Iconos | lucide-react | — |
| HTTP client | Axios | — |
| Routing frontend | React Router v6 | — |

---

## Estructura de Carpetas

```
CONNEX/
├── backend/
│   ├── package.json
│   ├── nodemon.json
│   ├── .env                          ← Variables de entorno (NO commitear)
│   ├── .env.example                  ← Template de variables
│   └── src/
│       ├── index.js                  ← Entry point: Fastify + Socket.IO + rutas
│       ├── controllers/
│       │   ├── authController.js     ← register, login (SQL Server + fallback memoria)
│       │   ├── chatController.js     ← CRUD conversaciones, mensajes, asignación agente
│       │   ├── whatsappController.js ← Webhook Meta, config, sendReply
│       │   └── telegramController.js ← Webhook Telegram, config, sendReply
│       ├── routes/
│       │   ├── authRoutes.js         ← POST /register, POST /login
│       │   ├── chatRoutes.js         ← GET/POST conversations y messages
│       │   ├── whatsappRoutes.js     ← GET|PUT /config, GET|POST /webhook, POST /send
│       │   └── telegramRoutes.js     ← GET|PUT /config, POST /webhook, POST /send
│       ├── services/
│       │   ├── chatService.js        ← fetchConversations, addMessage, assignAgent…
│       │   ├── agentService.js       ← getAllAgents, createAgent, getAgentById…
│       │   ├── whatsappService.js    ← processIncomingWebhook, sendWhatsAppMessage…
│       │   └── telegramService.js    ← processIncomingWebhook, sendTelegramMessage…
│       ├── middleware/
│       │   ├── auth.js               ← Verifica JWT Bearer token en headers
│       │   └── errorHandler.js       ← Manejador centralizado de errores Fastify
│       ├── db/
│       │   ├── sqlServer.js          ← Pool de conexión + isConfigured flag
│       │   ├── initDb.js             ← Crea las 6 tablas con IF NOT EXISTS + migraciones
│       │   └── seed.js               ← Crea 7 usuarios iniciales (admin, subadmin, testers…)
│       └── utils/
│           ├── AppError.js           ← Clase de error con statusCode
│           └── response.js           ← sendSuccess() y sendError()
│
├── frontend/
│   ├── package.json
│   ├── vite.config.js
│   ├── tailwind.config.js
│   └── src/
│       ├── App.jsx                   ← BrowserRouter + estado auth + rutas públicas/privadas
│       ├── components/
│       │   ├── Landing.jsx           ← Página marketing con hero, features y CTA
│       │   ├── Login.jsx             ← Formulario login/registro conectado a la API
│       │   ├── Dashboard.jsx         ← Contenedor del panel autenticado
│       │   ├── Header.jsx            ← Barra superior: título + search + filtros
│       │   ├── Sidebar.jsx           ← Navegación lateral: inbox/contacts/reports/settings
│       │   ├── Inbox.jsx             ← Lista de conversaciones + chat en tiempo real
│       │   ├── Contacts.jsx          ← Vista de contactos (UI sin backend aún)
│       │   ├── Reports.jsx           ← Vista de métricas (UI sin backend aún)
│       │   ├── Settings.jsx          ← Configuración: General, Seguridad, Notif, Integraciones
│       │   └── pages/                ← Páginas públicas de la landing
│       │       ├── PageLayout.jsx    ← Layout compartido para todas las páginas públicas
│       │       ├── CaracteristicasPage.jsx
│       │       ├── PreciosPage.jsx
│       │       ├── SeguridadPage.jsx
│       │       ├── AcercaDePage.jsx
│       │       ├── BlogPage.jsx
│       │       ├── ContactoPage.jsx
│       │       ├── TerminosPage.jsx
│       │       └── PrivacidadPage.jsx
│       ├── services/
│       │   ├── api.js                ← Axios instance + interceptores + token JWT auto-attach
│       │   ├── chatService.js        ← getConversations, sendMessage, createConversation
│       │   ├── whatsappService.js    ← getConfig, saveConfig, sendReply
│       │   ├── telegramService.js    ← getConfig, saveConfig, sendReply
│       │   └── socketService.js      ← connect, onMessage, joinConversation
│       └── hooks/
│           └── useConversations.js   ← Estado de conversaciones con loading/error
│
├── docs/
│   ├── ARCHITECTURE.md               ← Flujos de datos, relaciones, decisiones de diseño
│   └── PENDING.md                    ← Backlog priorizado y bugs activos
│
├── .claude/
│   ├── agents/                       ← Agentes especializados de Claude Code
│   ├── rules/                        ← Instrucciones por área (backend, frontend, DB, seguridad)
│   └── skills/                       ← Skills reutilizables (estructura, endpoints, esquema DB)
│
├── .gitignore
└── README.md
```

---

## Variables de Entorno

### backend/.env

```env
# Server
NODE_ENV=development
PORT=4000
HOST=127.0.0.1

# SQL Server — si no se define MSSQL_SERVER, el backend corre en modo in-memory
MSSQL_SERVER=localhost\SQLEXPRESS
MSSQL_DATABASE=connex_dev
MSSQL_USER=sa
MSSQL_PASSWORD=tu_password
# MSSQL_INSTANCE=SQLEXPRESS   ← alternativa a poner \INSTANCIA en MSSQL_SERVER
# MSSQL_PORT=1433             ← solo para instancias por defecto (sin nombre)

# Auth
JWT_SECRET=cambia_esto_en_produccion

# CORS
CORS_ORIGIN=http://localhost:5173

# Passwords de seed (opcionales — tienen fallback hardcodeado solo para dev)
SEED_ADMIN_PASSWORD=
SEED_SUBADMIN_PASSWORD=
SEED_BACKUP_ADMIN_PASSWORD=
SEED_TESTER1_PASSWORD=
SEED_TESTER2_PASSWORD=
SEED_DEMO_PASSWORD=
SEED_TEST_USER_PASSWORD=
```

### frontend/.env

```env
VITE_API_URL=http://localhost:4000/api
```

---

## Instalación y Arranque

### Desarrollo local (comando único)

> **Nota de limpieza:** El `package.json` raíz y `concurrently` son herramientas exclusivas de desarrollo local.
> Cuando el proyecto se despliegue en producción (backend en servidor + frontend en CDN/Vercel),
> este archivo deja de ser necesario y puede eliminarse junto con `node_modules/` en la raíz.
> **Condición para eliminar:** El proyecto esté desplegado y no haya necesidad de correr ambos
> servicios localmente desde un solo comando. Ver Fase 5 — Empresarial del roadmap.

```bash
# 1. Clonar
git clone <repo-url>
cd CONNEX

# 2. Instalar todas las dependencias de una vez
npm run install:all

# 3. Levantar backend y frontend en paralelo (una sola terminal)
npm run dev
#  [backend]  http://localhost:4000
#  [frontend] http://localhost:5173
```

### Alternativa manual (dos terminales separadas)

```bash
# Terminal 1 — Backend
cd backend
npm install
npm run dev          # http://localhost:4000

# Terminal 2 — Frontend
cd frontend
npm install
npm run dev          # http://localhost:5173
```

### Inicialización de base de datos (solo primera vez con SQL Server)

```bash
cd backend
npm run db:init   # Crea las tablas
npm run seed      # Inserta usuarios iniciales
```

**Sin SQL Server configurado**, el backend arranca automáticamente en modo in-memory con datos demo. El seed crea los usuarios en memoria al iniciar el proceso.

---

## API Endpoints

### Auth — `/api/auth`

| Método | Ruta | Auth | Descripción |
|--------|------|------|-------------|
| POST | `/register` | No | Registro de usuario nuevo |
| POST | `/login` | No | Login — devuelve JWT |

### Chat — `/api/chat`

| Método | Ruta | Auth | Descripción |
|--------|------|------|-------------|
| GET | `/conversations` | No* | Listar conversaciones (search, status, page, pageSize) |
| GET | `/conversations/:id` | No* | Obtener conversación con sus mensajes |
| POST | `/conversations` | JWT | Crear conversación |
| POST | `/conversations/:id/messages` | JWT | Enviar mensaje |
| POST | `/conversations/:id/assign-agent` | JWT | Asignar agente a conversación |

> *En producción estos deben protegerse con JWT.

### WhatsApp — `/api/whatsapp`

| Método | Ruta | Auth | Descripción |
|--------|------|------|-------------|
| GET | `/webhook` | No | Verificación de webhook (Meta) |
| POST | `/webhook` | No | Recibir mensajes entrantes de Meta |
| GET | `/config` | JWT | Obtener configuración del canal |
| PUT | `/config` | JWT | Guardar phoneNumberId, accessToken, verifyToken |
| POST | `/send` | JWT | Enviar respuesta al número de WhatsApp |

### Telegram — `/api/telegram`

| Método | Ruta | Auth | Descripción |
|--------|------|------|-------------|
| POST | `/webhook` | No* | Recibir updates de Telegram |
| GET | `/config` | JWT | Obtener configuración del bot |
| PUT | `/config` | JWT | Guardar botToken, webhookUrl, secretToken |
| POST | `/send` | JWT | Enviar mensaje al chatId de Telegram |

> *Telegram protege el webhook con el header `x-telegram-bot-api-secret-token`.

### Utilidades

| Método | Ruta | Auth | Descripción |
|--------|------|------|-------------|
| GET | `/api/health` | No | Estado del servicio |

---

## Base de Datos

### Tablas activas

| Tabla | Descripción |
|-------|-------------|
| `users` | Usuarios del sistema con roles (admin, subadmin, tester, user) |
| `agents` | Agentes de soporte asignables a conversaciones |
| `conversations` | Conversaciones por canal (web, whatsapp, telegram…) |
| `messages` | Mensajes dentro de cada conversación |
| `whatsapp_channels` | Config del canal WhatsApp (una fila por tenant) |
| `telegram_channels` | Config del canal Telegram (una fila por tenant) |

### Usuarios seed (desarrollo)

| Email | Rol | Propósito |
|-------|-----|-----------|
| admin@connex.io | admin | Acceso completo a la plataforma |
| subadmin@connex.io | subadmin | Gestión de agentes y conversaciones |
| backup.admin@connex.io | admin | Acceso de emergencia |
| tester1@connex.io | tester | Validación de features |
| tester2@connex.io | tester | Validación de features |
| demo@connex.io | user | Testing de frontend |
| test.user@connex.io | user | Testing de integración |

---

## Flujo de Autenticación

```
Usuario → Landing → /login → POST /api/auth/login
                           → JWT guardado en localStorage('connex_token')
                           → isAuthenticated = true → Dashboard
```

El token JWT se adjunta automáticamente a cada request via interceptor de Axios.

---

## Real-time con Socket.IO

```
Cliente conecta → socket.emit('joinConversation', { conversationId })
                → únete a room 'conversation:{id}'

Agente envía mensaje → POST /api/chat/conversations/:id/messages
                     → server emite 'message' al room

WhatsApp/Telegram recibe mensaje entrante
  → webhook → service.processIncomingWebhook()
  → server emite 'message' al room
  → server emite 'newWhatsAppMessage' / 'newTelegramMessage' a todos (para badges)
```

---

## Fallback In-Memory

Todos los servicios del backend implementan el patrón dual:

```
db.isConfigured === true  →  intenta SQL Server  →  si falla  →  fallback memoria
db.isConfigured === false →  usa memoria directamente
```

Esto garantiza que el desarrollo funciona sin SQL Server instalado.

---

## Seguridad

- Contraseñas hasheadas con **bcrypt 10 rounds**
- JWT expira en **7 días** (access token futuro: 15min + refresh token)
- Mensajes de error de auth siempre genéricos: `"Credenciales inválidas"`
- CORS configurado para el origen exacto del frontend
- Tokens de canales (WhatsApp, Telegram) nunca se retornan en respuestas GET (se omiten)
- `JWT_SECRET` vacío en producción lanza error y aborta el arranque

---

## Fases del Proyecto

| Fase | Estado | Descripción |
|------|--------|-------------|
| 1 — Estabilización | En progreso | Auth real, conversaciones, mensajes, WebSocket |
| 2 — Canales | Parcial | WhatsApp y Telegram integrados a nivel backend |
| 3 — IA | Pendiente | Claude/OpenAI para respuestas automáticas, RAG |
| 4 — CRM Avanzado | Pendiente | Contactos, historial unificado, PQR |
| 5 — Empresarial | Pendiente | Multi-tenant, roles granulares, facturación |

Ver [docs/PENDING.md](docs/PENDING.md) para el backlog detallado.

---

## Scripts disponibles

### Raíz (desarrollo local — ver nota de limpieza en Instalación)

```bash
npm run dev          # Levanta backend + frontend en paralelo
npm run install:all  # Instala dependencias de ambos proyectos
```

### Backend

```bash
npm run dev      # Nodemon — recarga automática
npm start        # Producción
npm run db:init  # Crea tablas en SQL Server
npm run seed     # Inserta/actualiza usuarios iniciales
```

### Frontend

```bash
npm run dev      # Vite dev server — http://localhost:5173
npm run build    # Build de producción → /dist
npm run preview  # Previsualizar build
```

---

*CONNEX — Proyecto personal SaaS en construcción activa. Stack: Fastify + SQL Server + React + Socket.IO + JWT.*
