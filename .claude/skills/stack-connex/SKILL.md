---
name: stack-connex
description: Versiones exactas del stack tecnológico de CONNEX. Úsala cuando necesites saber qué versión de una dependencia usar o verificar compatibilidad.
---

Lee el archivo `docs/AGENTS_QUICK_REF.md` del proyecto, sección **"Stack Exacto"**, y úsala para responder.

La tabla incluye: tecnología, versión exacta y rol de cada dependencia tanto del backend como del frontend.

Para comandos de inicio y scripts disponibles, también está en `docs/DEVELOPMENT.md` → sección "Scripts".

**Versiones clave actualizadas (a 2026-06-24):**

**Runtime y plataforma:**
- Node.js: >=18.19.0

**Backend (Fastify + SQL Server):**
- fastify: 5.8.5 (no 4.x — API de plugins y hooks cambió en v5)
- @fastify/cookie: 10.x
- @fastify/cors: 11.x
- @fastify/helmet: 13.x
- @fastify/rate-limit: 10.x
- @fastify/swagger: 9.x
- @fastify/swagger-ui: 5.x
- mssql: 12.5.5 (no 9.x — driver actualizado)
- socket.io: 4.7.x
- jsonwebtoken: 9.x
- bcryptjs: 2.x
- uuid: 9.x (usar siempre `uuidv4()`, nunca v3/v5/v6 con buffer externo)
- ioredis: 5.x (para refresh token store y BullMQ cuando REDIS_URL está definido)
- bullmq: 4.x (cola de mensajes; activa si REDIS_URL definido)
- axios: 1.x (cliente HTTP para webhooks de WhatsApp/Telegram)
- dotenv: 16.x

**Frontend (React + Vite):**
- react: 18.x
- react-dom: 18.x
- vite: 8.0 (no 4.x — configuración de plugins cambió)
- socket.io-client: 4.8.x
- lucide-react: último (iconos UI genéricos)
- react-icons/si: último (Simple Icons — logos de marcas: WhatsApp, Telegram, etc.)
- recharts: último (gráficas en Analytics.jsx)
- axios: 1.x
- framer-motion: ^11.18.2 (animaciones — VISUAL-01)
- @formkit/auto-animate: ^0.8.4 (animación automática de listas/reorder — VISUAL-01)
- tailwindcss-animate: ^1.0.7, devDependency (plugin Tailwind, requiere `darkMode: 'class'` en `tailwind.config.js` — VISUAL-01)

**Testing:**
- backend: Node.js test runner nativo (`node --test`) — ver conteo actualizado en `docs/AGENTS_QUICK_REF.md`, no en esta skill, para evitar desincronización
- frontend: vitest + @testing-library/react — ver conteo actualizado en `docs/AGENTS_QUICK_REF.md`, no en esta skill, para evitar desincronización (mismo criterio ya aplicado a backend arriba)
- socket.io-client: 4.8.3 (devDependency para tests de sockets)

**MCPs disponibles en el workspace:**
- sequential-thinking, memory, github, docker, fetch

**Plugins Claude Code activos:**
- superpowers, frontend-design, playwright, ralph-loop, context7

**Reglas de versiones del proyecto:**
- Nunca usar versiones `*` o `latest` en package.json — siempre fijar versión exacta o rango semver.
- IDs: `uuidv4()` puro. Nunca incrementales ni `Math.random()`.
- Paleta CSS: `slate` (no `gray`), `indigo` (no `blue`) para primario.
- Iconos UI: `lucide-react`. Logos de marcas: `react-icons/si`.
