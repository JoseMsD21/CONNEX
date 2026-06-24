# CONNEX — Frontend Developer Guide

> **Version:** 1.6  
> **Last updated:** 2026-06-14 — Directory structure actualizada con todos los componentes y servicios de Fase 3-5 (Analytics, KnowledgeBase, Workflows, PQR, Settings tabs completos, TenantSwitcher, AcceptInvitation, OnboardingWizard; servicios ai, knowledgeBase, workflows, tags, agentStatus, pqr, apiTokens; hooks useAiConfig, useAnalytics).  
> **Stack:** React 18 + Vite + Tailwind CSS + React Router 6 + axios + Socket.IO

---

## Table of Contents

- [Architecture Pattern](#architecture-pattern)
- [Directory Structure](#directory-structure)
- [Environment Variables](#environment-variables)
- [Scripts](#scripts)
- [Navigation & Routing](#navigation--routing)
- [Authentication Flow](#authentication-flow)
- [How to Add a New Feature](#how-to-add-a-new-feature)
- [Service Pattern](#service-pattern)
- [Hook Pattern](#hook-pattern)
- [Component Pattern](#component-pattern)
- [Design System (Tailwind)](#design-system-tailwind)
- [Socket.IO Integration](#socketio-integration)
- [State Management](#state-management)
- [Code Quality Rules](#code-quality-rules)
- [Common Pitfalls](#common-pitfalls)

---

## Architecture Pattern

```
User interaction
    │
    ▼
Component (components/*.jsx)
    │ calls
    ▼
Hook (hooks/use*.js)           ← estado + side effects complejos
    │ calls
    ▼
Service (services/*Service.js) ← llamadas HTTP encapsuladas
    │ uses
    ▼
api.js (axios instance)        ← interceptor JWT automático
    │ HTTP
    ▼
Backend API
```

**Regla fundamental:** Los componentes nunca importan `apiClient` directamente. Siempre a través de un service.

---

## Directory Structure

```
frontend/src/
├── App.jsx                      — Router principal + isAuthenticated state (lee connex_user de localStorage)
│                                  showLanding resuelto. Rutas: /inbox, /contacts, /reports, /knowledge-base,
│                                  /automations, /analytics, /pqr, /settings, /accept-invitation
├── index.jsx                    — Punto de entrada, monta App en #root
├── index.css                    — Tailwind base + estilos globales
│
├── components/
│   ├── Landing.jsx              — Página pública principal con hero y CTA
│   ├── Login.jsx                — Form login/register → POST /api/auth/*, guarda connex_user en localStorage
│   ├── Dashboard.jsx            — Contenedor autenticado: Sidebar + Header + vista activa
│   ├── Inbox.jsx                — Conversaciones + chat real-time + badge IA + banner conversationEscalated + Tags
│   ├── Contacts.jsx             — Gestión de contactos (contactsService funcional, 12 tests)
│   ├── Reports.jsx              — Métricas conectadas a /api/reports/stats (useReportsStats hook)
│   ├── Analytics.jsx            — Dashboard analytics avanzado con recharts (4 gráficos) — Bloque 5
│   ├── KnowledgeBase.jsx        — CRUD artículos + búsqueda debounced — Fase 3
│   ├── Workflows.jsx            — CRUD automatizaciones + toggle on/off — Fase 3
│   ├── PQR.jsx                  — Lista + formulario + detalle de tickets PQR — Fase 4
│   ├── Settings.jsx             — tabs: General, Seguridad, Integraciones, Brain (IA config), Equipo, API Tokens
│   ├── Sidebar.jsx              — Navegación + logout + items: BookOpen (KB), Zap (Automations), FileText (PQR)
│   ├── Header.jsx               — Barra superior + AgentStatusDropdown + TenantSwitcher
│   ├── TenantSwitcher.jsx       — Dropdown de cambio de tenant (oculto si < 2 membresías) — Fase 5
│   ├── AcceptInvitation.jsx     — Página de aceptación de invitaciones por token — Fase 5
│   ├── OnboardingWizard.jsx     — Modal 4 pasos para setup inicial del tenant — Fase 2
│   ├── EmptyStateWithCTA.jsx    — Componente reutilizable de estado vacío con CTA
│   └── pages/                   — Páginas públicas del landing
│       ├── CaracteristicasPage.jsx
│       ├── PreciosPage.jsx
│       ├── SeguridadPage.jsx
│       ├── AcercaDePage.jsx
│       ├── BlogPage.jsx
│       ├── ContactoPage.jsx
│       ├── TerminosPage.jsx
│       ├── PrivacidadPage.jsx
│       └── PageLayout.jsx       — Layout wrapper para páginas públicas
│
├── hooks/
│   ├── useReportsStats.js       — Llama a /api/reports/stats; maneja loading/error
│   ├── useAiConfig.js           — Carga y guarda config IA + usage — Fase 3
│   ├── useAnalytics.js          — Carga datos de /api/analytics/* — Bloque 5
│   └── useToast.jsx             — Sistema de notificaciones toast (ToastProvider)
│
├── services/
│   ├── api.js                   — axios instance + interceptor JWT automático (TOKEN_EXPIRED → refresh silencioso)
│   │                              baseURL: VITE_API_URL; withCredentials: true
│   ├── authService.js           — login(), register(), logout(), refresh(), changePassword(), getTenants(), switchTenant()
│   │                              Guarda solo connex_user (objeto no sensible) en localStorage — el JWT vive en cookie HttpOnly
│   ├── chatService.js           — getConversations(), getConversation(), sendMessage(), createConversation(),
│   │                              assignAgent(), updateStatus()
│   ├── contactsService.js       — getContacts(), getContact(), createContact(), updateContact(), deleteContact()
│   ├── socketService.js         — connect(), disconnect(), joinConversation(), leaveConversation(),
│   │                              onMessage(), sendMessage() + cleanup off() para evitar memory leaks
│   ├── whatsappService.js       — getConfig(), saveConfig(), sendReply()
│   ├── telegramService.js       — getConfig(), saveConfig(), getInfo(), sendReply()
│   ├── reportsService.js        — getStats(range) → res.data.data
│   ├── aiService.js             — getAiConfig(), updateAiConfig(), getAiUsage() — Fase 3
│   ├── knowledgeBaseService.js  — CRUD + search artículos — Fase 3
│   ├── workflowsService.js      — CRUD + toggle workflows — Fase 3
│   ├── tagsService.js           — getTags(), getConversationTags(), addTag(), removeTag() — Fase 4
│   ├── agentStatusService.js    — updateStatus(status), getStoredStatus() — Fase 5 FE-02
│   ├── pqrService.js            — listTickets(), createTicket(), getTicket(), updateStatus() — Fase 4
│   └── apiTokensService.js      — listTokens(), createToken(), revokeToken() — Fase 5 FE-03
│
├── context/
│   └── SettingsContext.jsx      — Idioma, timezone, tema (persiste en localStorage connex_user_prefs)
│
└── data/
    ├── mockConversations.js     — Datos demo para Inbox cuando el backend está vacío
    ├── i18n.js                  — Traducciones ES/EN/PT para la UI (3 idiomas)
    ├── plans.js                 — Definición de planes de precios (Landing)
    └── timezones.js             — Lista de zonas horarias para Settings
```

---

## Environment Variables

Todas las variables de Vite deben empezar con `VITE_`:

| Variable | Default | Descripción |
|----------|---------|-------------|
| `VITE_API_URL` | `http://localhost:4000` | URL base del backend para axios |
| `VITE_WS_URL` | `http://localhost:4000` | URL para Socket.IO |

**Acceder en código:**
```js
const apiUrl = import.meta.env.VITE_API_URL;
```

---

## Scripts

```bash
npm run dev        # Vite dev server en http://localhost:5173 (hot-reload)
npm run build      # Build de producción → dist/
npm run preview    # Previsualizar el build de producción
```

---

## Navigation & Routing

```
/ (Landing.jsx)
  ├── /login               → Login.jsx (login + registro)
  ├── /accept-invitation   → AcceptInvitation.jsx (token en query param)
  ├── /caracteristicas     → CaracteristicasPage.jsx
  ├── /precios             → PreciosPage.jsx
  ├── /seguridad           → SeguridadPage.jsx
  ├── /acerca              → AcercaDePage.jsx
  ├── /blog                → BlogPage.jsx
  ├── /contacto            → ContactoPage.jsx
  ├── /terminos            → TerminosPage.jsx
  └── /privacidad          → PrivacidadPage.jsx

[Autenticado] → Dashboard (fuera del Router, renderizado en App.jsx)
  ├── /inbox              → Inbox.jsx
  ├── /contacts           → Contacts.jsx
  ├── /reports            → Reports.jsx
  ├── /knowledge-base     → KnowledgeBase.jsx
  ├── /automations        → Workflows.jsx
  ├── /analytics          → Analytics.jsx
  ├── /pqr                → PQR.jsx
  └── /settings           → Settings.jsx
```

**El Dashboard no usa React Router** — es controlado por `activeView` state en `Dashboard.jsx`. Para navegar entre secciones del dashboard, el Sidebar llama `setActiveView('inbox')`.

---

## Authentication Flow

```
App.jsx inicializa:
  isAuthenticated = !!localStorage.getItem('connex_user')
  // connex_user contiene el objeto user (no el token — no es sensible)
  // El JWT real vive en la cookie HttpOnly connex_access (inaccesible desde JS)
  
  ┌─────────────────────────────────────────────────────┐
  │ Si isAuthenticated=true                             │
  │   → render <Dashboard /> con Sidebar                │
  │   → (no pasa por React Router)                     │
  └─────────────────────────────────────────────────────┘
  
  ┌─────────────────────────────────────────────────────┐
  │ Si isAuthenticated=false                            │
  │   → render <BrowserRouter>                         │
  │   → / muestra <Landing />                          │
  │   → /login muestra <Login />                       │
  └─────────────────────────────────────────────────────┘
  
Login.jsx (authService.js):
  1. POST /api/auth/login { email, password }
  2. El backend emite cookies HttpOnly: connex_access (15 min) + connex_refresh (7 días)
  3. localStorage.setItem('connex_user', JSON.stringify(user))  ← solo el objeto user
  4. setIsAuthenticated(true) → App.jsx re-renderiza Dashboard
  
Logout (Sidebar.jsx):
  1. POST /api/auth/logout → servidor invalida refreshTokenStore + borra cookies vía Set-Cookie Max-Age=0
  2. localStorage.removeItem('connex_user')
  3. setIsAuthenticated(false) → App.jsx re-renderiza Landing/Router
  
Axios (api.js):
  withCredentials: true  ← el navegador envía la cookie connex_access automáticamente
  // No se lee localStorage para el JWT — las cookies HttpOnly son gestionadas por el navegador
  // Interceptor: si el servidor responde 401 con code: TOKEN_EXPIRED →
  //   llama POST /api/auth/refresh silenciosamente → reintenta el request original
```

> **Importante:** El JWT **nunca** se guarda en localStorage. Las cookies HttpOnly son inaccesibles desde JavaScript y resisten ataques XSS.

---

## How to Add a New Feature

### Caso 1: Vista nueva en el Dashboard

1. Crear `components/NuevaVista.jsx`
2. Crear `services/nuevaVistaService.js`
3. Crear `hooks/useNuevaVista.js` (si tiene estado complejo)
4. En `Sidebar.jsx`: agregar botón con `onClick={() => setActiveView('nueva-vista')}`
5. En `Dashboard.jsx`: agregar `case 'nueva-vista': return <NuevaVista />`

### Caso 2: Endpoint nuevo que ya existe en el backend

1. Agregar método en el service correspondiente
2. Crear o actualizar el hook que lo consume
3. Usar el hook en el componente

### Paso a paso completo

**1. Service (`services/articulosService.js`):**
```js
import apiClient from './api';

const articulosService = {
  getAll: async () => {
    const response = await apiClient.get('/api/articulos');
    return response.data.data;
  },

  getById: async (id) => {
    const response = await apiClient.get(`/api/articulos/${id}`);
    return response.data.data;
  },

  create: async (payload) => {
    const response = await apiClient.post('/api/articulos', payload);
    return response.data.data;
  },

  update: async (id, payload) => {
    const response = await apiClient.put(`/api/articulos/${id}`, payload);
    return response.data.data;
  },

  remove: async (id) => {
    const response = await apiClient.delete(`/api/articulos/${id}`);
    return response.data.data;
  },
};

export default articulosService;
```

**2. Hook (`hooks/useArticulos.js`):**
```js
import { useState, useEffect, useCallback } from 'react';
import articulosService from '../services/articulosService';

export function useArticulos() {
  const [articulos, setArticulos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadArticulos = useCallback(async () => {
    let cancelled = false;
    setLoading(true);
    try {
      const data = await articulosService.getAll();
      if (!cancelled) {
        setArticulos(data);
        setLoading(false);
      }
    } catch (err) {
      if (!cancelled) {
        setError(err.message);
        setLoading(false);
      }
    }
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    const cleanup = loadArticulos();
    return cleanup;
  }, [loadArticulos]);

  const createArticulo = async (payload) => {
    const nuevo = await articulosService.create(payload);
    setArticulos(prev => [nuevo, ...prev]);
    return nuevo;
  };

  return { articulos, loading, error, createArticulo, reload: loadArticulos };
}
```

**3. Component (`components/Articulos.jsx`):**
```jsx
import { useState } from 'react';
import { Plus, Loader } from 'lucide-react';
import { useArticulos } from '../hooks/useArticulos';

export default function Articulos() {
  const { articulos, loading, error, createArticulo } = useArticulos();
  const [formError, setFormError] = useState('');
  const [newName, setNewName] = useState('');

  const handleCreate = async () => {
    if (!newName.trim()) {
      setFormError('El nombre es requerido');
      return;
    }
    try {
      await createArticulo({ name: newName });
      setNewName('');
      setFormError('');
    } catch (err) {
      setFormError('Error al crear artículo: ' + err.message);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader className="animate-spin text-blue-500" size={32} />
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-4 bg-red-900/20 border border-red-700 rounded-lg text-red-400">
        Error: {error}
      </div>
    );
  }

  return (
    <div className="p-6 space-y-4">
      <h1 className="text-2xl font-bold text-white">Artículos</h1>

      {/* Form */}
      <div className="flex gap-2">
        <input
          type="text"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="Nombre del artículo"
          className="flex-1 bg-gray-800 border border-gray-700 rounded px-3 py-2 text-white"
        />
        <button
          onClick={handleCreate}
          className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded flex items-center gap-2"
        >
          <Plus size={16} /> Crear
        </button>
      </div>
      {formError && <p className="text-red-400 text-sm">{formError}</p>}

      {/* List */}
      <div className="space-y-2">
        {articulos.map((art) => (
          <div key={art.id} className="bg-gray-800 border border-gray-700 rounded p-3 text-white">
            {art.name}
          </div>
        ))}
        {articulos.length === 0 && (
          <p className="text-gray-400 text-center py-8">No hay artículos todavía</p>
        )}
      </div>
    </div>
  );
}
```

---

## Service Pattern

Patrón estándar para cualquier service del frontend:

```js
// services/miEntidadService.js
import apiClient from './api';

const miEntidadService = {
  // GET lista
  getAll: async (params = {}) => {
    const response = await apiClient.get('/api/mi-entidad', { params });
    return response.data.data;
  },

  // GET por ID
  getById: async (id) => {
    const response = await apiClient.get(`/api/mi-entidad/${id}`);
    return response.data.data;
  },

  // POST crear
  create: async (payload) => {
    const response = await apiClient.post('/api/mi-entidad', payload);
    return response.data.data;
  },

  // PUT actualizar
  update: async (id, payload) => {
    const response = await apiClient.put(`/api/mi-entidad/${id}`, payload);
    return response.data.data;
  },

  // DELETE
  remove: async (id) => {
    const response = await apiClient.delete(`/api/mi-entidad/${id}`);
    return response.data.data;
  },
};

export default miEntidadService;
```

**Reglas del service:**
- Siempre devolver `response.data.data` (unwrap del envelope `{ success, data }`)
- No manejar errores aquí — dejar que el hook/componente los maneje
- No guardar estado aquí — solo llamadas HTTP
- Siempre usar `apiClient` de `./api` (tiene el interceptor JWT)

---

## Hook Pattern

```js
// hooks/useMiEntidad.js
import { useState, useEffect } from 'react';
import miEntidadService from '../services/miEntidadService';

export function useMiEntidad() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    // Variable cancelled: evita setState en componentes desmontados
    let cancelled = false;

    const load = async () => {
      try {
        const data = await miEntidadService.getAll();
        if (!cancelled) {
          setItems(data);
          setLoading(false);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message || 'Error al cargar datos');
          setLoading(false);
        }
      }
    };

    load();
    return () => { cancelled = true; };
  }, []);

  return { items, loading, error };
}
```

**Cuándo crear un hook:**
- El estado es complejo (loading + data + error + reload)
- El mismo estado se usa en múltiples componentes
- Hay efectos secundarios al montar/desmontar

**Cuándo no necesitas un hook:**
- Una llamada puntual en un event handler (solo llama el service directo)
- Estado muy simple (un boolean local)

---

## Component Pattern

```jsx
// components/MiComponente.jsx
import { useState } from 'react';
import { SomeIcon } from 'lucide-react';

// Props siempre documentadas con destructuring claro
export default function MiComponente({ titulo, onAccion }) {
  const [estado, setEstado] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async () => {
    // 1. Validar antes de llamar a la API
    if (!estado.trim()) {
      setErrorMsg('El campo es requerido');
      return;
    }

    try {
      // 2. Llamar al service (no al apiClient directo)
      await miService.create({ campo: estado });
      setEstado('');
      setErrorMsg('');
      onAccion?.();
    } catch (err) {
      // 3. Mostrar error al usuario (no solo console.error)
      setErrorMsg('Error: ' + (err.response?.data?.message || err.message));
    }
  };

  return (
    <div className="bg-gray-800 border border-gray-700 rounded-lg p-4">
      <h2 className="text-white text-lg font-semibold mb-4">{titulo}</h2>
      
      <input
        type="text"
        value={estado}
        onChange={(e) => setEstado(e.target.value)}
        className="w-full bg-gray-900 border border-gray-700 rounded px-3 py-2 text-white"
      />
      
      {errorMsg && (
        <p className="text-red-400 text-sm mt-1">{errorMsg}</p>
      )}
      
      <button
        onClick={handleSubmit}
        className="mt-3 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded flex items-center gap-2"
      >
        <SomeIcon size={16} />
        Acción
      </button>
    </div>
  );
}
```

---

## Design System (Tailwind)

### Colores base

| Elemento | Clase Tailwind |
|----------|---------------|
| Fondo principal | `bg-gray-900` |
| Superficies / cards | `bg-gray-800` |
| Bordes | `border-gray-700` |
| Texto principal | `text-white` |
| Texto secundario | `text-gray-400` |
| Texto deshabilitado | `text-gray-600` |
| Acción primaria | `bg-blue-600 hover:bg-blue-700` |
| Acción peligrosa | `bg-red-600 hover:bg-red-700` |
| Éxito | `bg-green-600` o `text-green-400` |
| Advertencia | `text-yellow-400` |

### Componentes comunes

```jsx
{/* Input estándar */}
<input className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-2 text-white placeholder-gray-500 focus:outline-none focus:border-blue-500" />

{/* Botón primario */}
<button className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded transition-colors">
  Acción
</button>

{/* Botón peligroso */}
<button className="bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded transition-colors">
  Eliminar
</button>

{/* Card */}
<div className="bg-gray-800 border border-gray-700 rounded-lg p-4">
  contenido
</div>

{/* Badge de estado */}
<span className="px-2 py-0.5 rounded-full text-xs bg-green-900/30 text-green-400 border border-green-700">
  Activo
</span>

{/* Loading spinner */}
<Loader className="animate-spin text-blue-500" size={24} />

{/* Mensaje de error */}
<p className="text-red-400 text-sm">{errorMsg}</p>
```

### Íconos

Solo usar íconos de `lucide-react`. Nunca emojis como íconos:

```jsx
import { MessageSquare, Users, BarChart2, Settings, LogOut, Plus, X } from 'lucide-react';

<MessageSquare size={20} className="text-gray-400" />
```

---

## Socket.IO Integration

```js
// services/socketService.js
import { io } from 'socket.io-client';

let socket = null;

const socketService = {
  connect: () => {
    if (socket?.connected) return socket;
    socket = io(import.meta.env.VITE_WS_URL || 'http://localhost:4000');
    return socket;
  },

  disconnect: () => {
    socket?.disconnect();
    socket = null;
  },

  joinConversation: (conversationId) => {
    socket?.emit('joinConversation', { conversationId });
  },

  leaveConversation: (conversationId) => {
    socket?.emit('leaveConversation', { conversationId });
  },

  // Cada on* devuelve una función off() para cleanup en useEffect
  onMessage: (callback) => {
    socket?.on('message', callback);
    return () => socket?.off('message', callback);
  },

  onNewWhatsAppMessage: (callback) => {
    socket?.on('newWhatsAppMessage', callback);
    return () => socket?.off('newWhatsAppMessage', callback);
  },

  onNewTelegramMessage: (callback) => {
    socket?.on('newTelegramMessage', callback);
    return () => socket?.off('newTelegramMessage', callback);
  },

  onConversationAssigned: (callback) => {
    socket?.on('conversationAssigned', callback);
    return () => socket?.off('conversationAssigned', callback);
  },
};
```

**Patrón de uso en un componente (con cleanup correcto — BUG-RT-01 resuelto):**

```jsx
useEffect(() => {
  socketService.connect();
  socketService.joinConversation(conversationId);
  // Los on* devuelven off() — invocarlos en el cleanup evita acumulación de listeners
  const offMessage = socketService.onMessage((data) => {
    setMessages(prev => [...prev, data.message]);
  });

  return () => {
    offMessage();
    socketService.leaveConversation(conversationId);
  };
}, [conversationId]);
```

---

## State Management

CONNEX no usa Redux ni Zustand. El estado se maneja con:

| Mecanismo | Cuándo usarlo |
|-----------|--------------|
| `useState` en componente | Estado local de la UI (forms, toggles) |
| Custom hooks | Estado compartido entre renders del mismo componente |
| React Context (`SettingsContext`) | Configuraciones globales del usuario (idioma, tema) |
| `localStorage` | Solo `connex_user` (objeto user no sensible) para persistir sesión en recarga. El JWT vive en cookie HttpOnly gestionada por el navegador. |

**No guardar en localStorage:** contraseñas, tokens JWT, datos de tarjetas, información personal.

---

## Code Quality Rules

| Regla | Detalle |
|-------|---------|
| Solo functional components | Nunca `class extends Component` |
| Iconos de lucide-react | Nunca emojis como íconos en la UI |
| Errores al usuario | Siempre mostrar en pantalla. Nunca solo en `console.error`. |
| Loading states | Siempre mostrar un indicador visual. Nunca pantalla en blanco. |
| Cancelled variable | En todos los useEffect con llamadas async — previene memory leaks |
| Sin apiClient directo | Los componentes solo llaman services |
| Validar antes de enviar | El formulario valida antes de llamar a la API |
| Nombres descriptivos | `loading` no `l`, `conversations` no `data` |

---

## Common Pitfalls

### 1. Llamar apiClient directamente en el componente

```jsx
// MAL
import apiClient from '../services/api';
const data = await apiClient.get('/api/conversations'); // ← NUNCA

// BIEN
import chatService from '../services/chatService';
const data = await chatService.getConversations();
```

### 2. Olvidar la variable cancelled en useEffect

```js
// MAL — puede actualizar estado en componente desmontado
useEffect(() => {
  const load = async () => {
    const data = await service.getAll();
    setData(data); // si el componente se desmontó → error
  };
  load();
}, []);

// BIEN
useEffect(() => {
  let cancelled = false;
  const load = async () => {
    const data = await service.getAll();
    if (!cancelled) setData(data);
  };
  load();
  return () => { cancelled = true; };
}, []);
```

### 3. No mostrar el error al usuario

```jsx
// MAL — el usuario no sabe qué pasó
try {
  await service.create(payload);
} catch (err) {
  console.error(err); // solo para el dev
}

// BIEN
try {
  await service.create(payload);
} catch (err) {
  setErrorMsg('No se pudo crear: ' + (err.response?.data?.message || err.message));
}
// Y en el render:
{errorMsg && <p className="text-red-400 text-sm">{errorMsg}</p>}
```

### 4. No mostrar loading state

```jsx
// MAL — pantalla en blanco mientras carga
if (loading) return null;

// BIEN — indicador visual
if (loading) return (
  <div className="flex justify-center p-8">
    <Loader className="animate-spin text-blue-500" size={24} />
  </div>
);
```

### 5. No unwrappear la respuesta del API

```js
// MAL — devuelve { success: true, data: [...] }
const getAll = async () => {
  const response = await apiClient.get('/api/endpoint');
  return response.data; // ← contiene { success, data }
}

// BIEN — devuelve el array directamente
const getAll = async () => {
  const response = await apiClient.get('/api/endpoint');
  return response.data.data; // ← el array/objeto real
}
```

---

### Inbox: Three-Panel Layout

> **Tarea:** ARQU-03 — Panel lateral derecho del Inbox (CRM 360°)
> **Diseñado por:** UX/UI CONNEX — 2026-06-24
> **Implementar en:** `frontend/src/components/Inbox.jsx` + nuevo `frontend/src/components/ContactContextPanel.jsx`

---

#### 1. Mockup ASCII del layout

```
┌──────────────────────────────────────────────────────────────────────────────────┐
│ Header (h-16, bg-slate-900, border-b border-slate-700)                           │
├──────────────────────────────────────────────────────────────────────────────────┤
│ [DemoBanner opcional — full width cuando isMockData]                             │
├──────────────────┬──────────────────────────────────┬───────────────────────────┤
│ ConversationList │ ChatPanel                        │ ContactContextPanel        │
│ w-[280px]        │ flex-1 (min-w-0)                 │ w-[320px]                  │
│ shrink-0         │                                  │ shrink-0                   │
│ bg-slate-800     │ bg-slate-800/50                  │ bg-slate-800               │
│ border-r         │                                  │ border-l                   │
│ border-slate-700 │                                  │ border-slate-700           │
│                  │                                  │                            │
│ ┌──────────────┐ │ ┌──────────────────────────────┐ │ ┌────────────────────────┐ │
│ │ FilterTabs   │ │ │ ConversationHeader (h-[60px]) │ │ │ ContactHeader          │ │
│ └──────────────┘ │ └──────────────────────────────┘ │ │ avatar + nombre + canal│ │
│ ┌──────────────┐ │ ┌──────────────────────────────┐ │ └────────────────────────┘ │
│ │ UnreadBadge  │ │ │ EscalationAlert (condicional) │ │ ┌────────────────────────┐ │
│ └──────────────┘ │ └──────────────────────────────┘ │ │ Datos del contacto     │ │
│                  │ ┌──────────────────────────────┐ │ │ (phone, email, created)│ │
│  lista items     │ │ TagsPanel (condicional)       │ │ └────────────────────────┘ │
│  overflow-y-auto │ └──────────────────────────────┘ │ ┌────────────────────────┐ │
│                  │ ┌──────────────────────────────┐ │ │ Canales vinculados     │ │
│                  │ │ Messages (flex-1 overflow)    │ │ └────────────────────────┘ │
│                  │ └──────────────────────────────┘ │ ┌────────────────────────┐ │
│                  │ ┌──────────────────────────────┐ │ │ Conversaciones previas │ │
│                  │ │ AiSuggestionsPanel            │ │ └────────────────────────┘ │
│                  │ │ MessageInput + SendButton     │ │ ┌────────────────────────┐ │
│                  │ └──────────────────────────────┘ │ │ Etiquetas del contacto │ │
│                  │                                  │ └────────────────────────┘ │
│                  │                                  │ ┌────────────────────────┐ │
│                  │                                  │ │ Notas internas         │ │
│                  │                                  │ └────────────────────────┘ │
│                  │                                  │ ┌────────────────────────┐ │
│                  │                                  │ │ Métricas rápidas       │ │
│                  │                                  │ └────────────────────────┘ │
└──────────────────┴──────────────────────────────────┴───────────────────────────┘
```

**Anchos definitivos:**
- ConversationList: `w-[280px] shrink-0` (fijo — no cambia con el contenido del chat)
- ChatPanel: `flex-1 min-w-0` (absorbe el espacio restante)
- ContactContextPanel: `w-[320px] shrink-0` (fijo — suficiente para dos columnas de dato/valor)

**Wrapper del contenedor de 3 paneles:**
```
className="flex flex-1 min-h-0 overflow-hidden"
```

---

#### 2. Especificación del componente ContactContextPanel

**Archivo:** `frontend/src/components/ContactContextPanel.jsx`

**Props:**
```jsx
ContactContextPanel({
  conversationId,   // string | null — ID de la conversación activa
  contactId,        // string | null — ID del contacto vinculado (puede ser null)
  isVisible,        // boolean — controla si se renderiza (responsive)
  onClose,          // () => void — callback para cerrar en tablet (1024-1279px)
  onNavigateToConversation, // (conversationId: string) => void — navega a otra conv
  onFilterByTag,    // (tagId: string) => void — filtra lista por tag
})
```

**Estado interno que el componente maneja:**
```js
const [contactData, setContactData]           = useState(null);
const [linkedChannels, setLinkedChannels]     = useState([]);
const [previousConversations, setPreviousConversations] = useState([]);
const [contactStats, setContactStats]         = useState(null);
const [contactTags, setContactTags]           = useState([]);
const [notes, setNotes]                       = useState('');
const [loadingContact, setLoadingContact]     = useState(false);
const [loadingHistory, setLoadingHistory]     = useState(false);
const [loadingStats, setLoadingStats]         = useState(false);
const [noteSaveStatus, setNoteSaveStatus]     = useState('idle'); // 'idle' | 'saving' | 'saved' | 'error'
const [errorContact, setErrorContact]         = useState(null);
```

**Contenedor principal:**
```
className="w-[320px] shrink-0 bg-slate-800 border-l border-slate-700
           flex flex-col overflow-hidden"
```

**Header del panel (sticky, no hace scroll):**
```
className="flex items-center justify-between px-4 h-[60px] border-b border-slate-700 shrink-0"
```
- Título: `text-sm font-semibold text-slate-100` — texto: "Contexto del contacto"
- Botón cerrar (solo visible en tablet 1024-1279px):
  `className="p-1.5 rounded-lg hover:bg-slate-700 text-slate-400 hover:text-slate-200 transition-colors duration-150 lg:hidden"`
  Icono: `X` de lucide-react, size={16}

**Área de scroll (todo lo demás):**
```
className="flex-1 overflow-y-auto"
```

---

##### Sección A — Datos del contacto

```
Nombre:   "Contacto"
Icono:    User (lucide-react)
Endpoint: GET /api/contacts/:id
```

**Header de sección (patrón repetido en todas las secciones):**
```jsx
className="flex items-center gap-2 px-4 py-2.5 border-b border-slate-700/50"
// Icono: size={13} className="text-slate-500 shrink-0"
// Label: className="text-xs font-medium text-slate-400 uppercase tracking-wide"
```

**Campos que se muestran (en orden vertical):**

| Campo | Dato fuente | Ícono | Fallback |
|-------|------------|-------|---------|
| Nombre completo | `contact.name` | — | Avatar inicial + `text-base font-semibold text-slate-100` |
| Teléfono | `contact.phone` | `Phone` size=12 | "Sin teléfono" en `text-slate-500` |
| Email | `contact.email` | `Mail` size=12 | "Sin email" en `text-slate-500` |
| Empresa | `contact.company` | `Building2` size=12 | omitir si null |
| Cliente desde | `contact.createdAt` | `Calendar` size=12 | fecha formateada `dd MMM yyyy` |

**Layout de cada campo:**
```
className="flex items-center gap-2.5 px-4 py-1.5"
// Ícono: text-slate-500 shrink-0
// Valor: text-sm text-slate-300 truncate
```

**Avatar del contacto (al tope de la sección):**
```jsx
className="w-12 h-12 rounded-full bg-indigo-600 flex items-center justify-center
           text-white font-semibold text-base shrink-0"
// Muestra: contact.name[0].toUpperCase() o "?" si no hay nombre
```
Avatar + nombre en row horizontal con `gap-3 px-4 py-3`:
```
[avatar 48x48] [nombre text-base font-semibold text-slate-100]
               [canal badge — mismo CHANNEL_META que Inbox.jsx   ]
```

---

##### Sección B — Canales vinculados

```
Nombre:   "Canales vinculados"
Icono:    Link2 (lucide-react)
Endpoint: GET /api/contacts/:id/channels
```

Lista de chips de canal. Reutiliza `CHANNEL_META` de `Inbox.jsx` para colores.
El canal activo de la conversación lleva un dot indicador:

```jsx
// Chip de canal
className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${meta.color}`}
// Dot canal activo: w-1.5 h-1.5 rounded-full bg-current opacity-70
```

Chips en `flex flex-wrap gap-2 px-4 py-3`.

Si `linkedChannels.length === 0`: texto `text-xs text-slate-500 px-4 py-3` — "Sin canales vinculados"

---

##### Sección C — Conversaciones previas

```
Nombre:   "Historial"
Icono:    MessageSquare (lucide-react)
Endpoint: GET /api/contacts/:id/conversations  (limit=3, excluye la conversación activa)
```

Header muestra el total: `(${total})` en `text-xs text-slate-500 ml-auto`

Cada item de historial:
```
className="flex items-start gap-2.5 px-4 py-2.5 cursor-pointer
           hover:bg-slate-700/50 transition-colors duration-100"
```

Estructura de cada item:
```
[StatusDot 8x8] [columna flex-col]
                  [primera línea: texto truncado text-xs text-slate-300]
                  [segunda línea: timestamp text-xs text-slate-500 + badge estado]
```

Click en item: llama `onNavigateToConversation(conv.id)`.
La conversación activa actual lleva `bg-indigo-600/10 border-l-2 border-indigo-500` en el item.

Si `previousConversations.length === 0`: `text-xs text-slate-500 px-4 py-3` — "Sin conversaciones previas"

---

##### Sección D — Etiquetas del contacto

```
Nombre:   "Etiquetas"
Icono:    Tag (lucide-react)
Fuente:   Estado local de Inbox — conversationTags (ya cargados)
```

Reutiliza los mismos chips de tag del panel de chat (mismo estilo con `tag.color`).
Click en un tag: llama `onFilterByTag(tag.id)`.
Tooltip visible en hover: "Filtrar por esta etiqueta" (atributo `title`).

Si no hay tags: `text-xs text-slate-500 px-4 py-3` — "Sin etiquetas"

```
className="flex flex-wrap gap-2 px-4 py-3"
```

---

##### Sección E — Notas internas del agente

```
Nombre:   "Notas internas"
Icono:    StickyNote (lucide-react)
Fuente:   GET /api/contacts/:id (campo contact.notes) + PATCH /api/contacts/:id { notes }
```

Textarea inline con guardado automático por debounce:

```jsx
className="w-full bg-slate-900/60 border border-slate-600 rounded-lg
           px-3 py-2 text-sm text-slate-200 placeholder-slate-600
           focus:outline-none focus:ring-1 focus:ring-indigo-500
           focus:border-indigo-500 resize-none min-h-[80px] max-h-[160px]"
placeholder="Escribe notas internas sobre este contacto..."
```

Indicador de estado de guardado (debajo del textarea, alineado a la derecha):
- `'idle'`: nada visible
- `'saving'`: `text-xs text-slate-500` — "Guardando..."
- `'saved'`: `text-xs text-emerald-500` — "Guardado" (desaparece a 'idle' tras 2s)
- `'error'`: `text-xs text-red-400` — "Error al guardar"

Debounce: 1000ms desde el último keystroke antes de llamar PATCH.
El campo siempre es editable — no requiere modo "editar/guardar" explícito.

Wrapper de la sección:
```
className="px-4 py-3 space-y-2"
```

---

##### Sección F — Métricas rápidas

```
Nombre:   "Métricas"
Icono:    BarChart2 (lucide-react)
Endpoint: GET /api/contacts/:id/stats
```

Grid de 2x2 con 4 métricas:

```jsx
className="grid grid-cols-2 gap-2 px-4 py-3"
```

Cada celda de métrica:
```jsx
className="bg-slate-900/50 rounded-lg p-2.5 flex flex-col gap-0.5"
```

| Métrica | Campo fuente | Ícono |
|---------|------------|-------|
| Conversaciones totales | `stats.totalConversations` | `MessageSquare` |
| Resueltas | `stats.resolvedConversations` | `CheckCircle2` |
| Tiempo prom. respuesta | `stats.avgResponseTimeMinutes` + "min" | `Clock` |
| Última actividad | `stats.lastActivityAt` formateado | `Activity` |

Estructura de celda:
```
[ícono size=12 text-slate-500]
[valor: text-lg font-bold text-slate-100]
[label: text-xs text-slate-500 leading-tight]
```

Si `contactStats` es null y no cargando: ocultar la sección completa (no mostrar celdas vacías).

---

#### 3. Comportamiento en estados

##### Estado: sin conversación seleccionada

El panel derecho muestra un estado vacío centrado verticalmente:

```jsx
// Contenido del panel cuando !conversationId
className="flex flex-col items-center justify-center h-full gap-3 px-6"

// Ícono
<User size={32} className="text-slate-600" />

// Texto
<p className="text-sm text-slate-500 text-center">
  Selecciona una conversación para ver el contexto del contacto
</p>
```

El panel sigue siendo visible en desktop (no desaparece). Esto evita el layout shift al seleccionar una conversación.

##### Estado: sin contacto vinculado a la conversación

Cuando `conversationId` existe pero `contactId` es null (conversación sin contacto en el CRM):

```jsx
className="flex flex-col items-center justify-center h-full gap-3 px-6"

<UserX size={32} className="text-slate-600" />

<p className="text-sm text-slate-500 text-center leading-relaxed">
  Esta conversación no tiene un contacto vinculado en el CRM
</p>

<button className="bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-2
                   rounded-lg font-medium text-sm transition-colors duration-150">
  Vincular contacto
</button>
```

El botón "Vincular contacto" abre un modal de búsqueda (fuera del scope de ARQU-03 — marcar como pendiente).

##### Estado: cargando datos del contacto

Skeleton en lugar de los datos reales. El skeleton NO reemplaza todo el panel — solo reemplaza el contenido de cada sección mientras carga:

**Skeleton de avatar + nombre (sección A):**
```jsx
className="flex items-center gap-3 px-4 py-3"
// avatar: w-12 h-12 rounded-full bg-slate-700 animate-pulse
// nombre: h-4 w-32 rounded bg-slate-700 animate-pulse
// canal badge: h-3 w-16 rounded bg-slate-700 animate-pulse mt-1
```

**Skeleton de campo (repetir 3 veces):**
```jsx
className="flex items-center gap-2.5 px-4 py-1.5"
// icono placeholder: w-3 h-3 rounded bg-slate-700 animate-pulse shrink-0
// valor placeholder: h-3 rounded bg-slate-700 animate-pulse (w varía: w-24, w-32, w-20)
```

**Skeleton de historial (repetir 3 veces):**
```jsx
className="flex items-start gap-2.5 px-4 py-2.5"
// dot: w-2 h-2 rounded-full bg-slate-700 animate-pulse mt-1
// línea 1: h-3 w-full rounded bg-slate-700 animate-pulse
// línea 2: h-2 w-20 rounded bg-slate-700 animate-pulse mt-1
```

**Skeleton de métrica (4 celdas):**
```jsx
className="bg-slate-900/50 rounded-lg p-2.5"
// valor: h-6 w-8 rounded bg-slate-700 animate-pulse
// label: h-2 w-16 rounded bg-slate-700 animate-pulse mt-1
```

---

#### 4. Comportamiento responsive

##### >= 1280px (desktop amplio) — los 3 paneles visibles simultáneamente

```jsx
// Wrapper del layout de 3 paneles en Inbox.jsx
<div className="flex flex-1 min-h-0 overflow-hidden">
  <ConversationList />   {/* w-[280px] shrink-0 — siempre visible */}
  <ChatPanel />          {/* flex-1 min-w-0 */}
  <ContactContextPanel
    isVisible={true}
    className="hidden xl:flex"  {/* visible desde 1280px */}
  />
</div>
```

##### 1024px - 1279px (tablet landscape) — panel derecho colapsado por defecto

El panel derecho se colapsa a un botón de icono en el borde derecho del ChatPanel.

**Botón de expansión** (posición: absoluta en el borde derecho del ChatPanel):
```jsx
// Clases base (posición y dimensiones):
//   "absolute right-0 top-1/2 -translate-y-1/2 z-10
//    flex items-center justify-center
//    w-6 h-12 bg-slate-700 hover:bg-slate-600
//    border border-slate-600 border-r-0
//    rounded-l-lg cursor-pointer transition-colors duration-150"
//
// Visibilidad por breakpoint (tres reglas separadas — no combinar en un string):
//   < 1024px  → no se renderiza (condicional en JSX, no CSS)
//   1024-1279px → visible  (lg:flex)
//   >= 1280px → no se renderiza (condicional en JSX, no CSS)
//
// Renderizar solo cuando: width >= 1024px && width < 1280px
// Implementar con: className="... lg:flex" + renderizado condicional según breakpoint

// Icono: ChevronLeft size={14} className="text-slate-400"
// Cuando el panel está abierto: ChevronRight
// aria-label="Abrir panel de contacto" / "Cerrar panel de contacto"
```

El ChatPanel necesita `position: relative` cuando el botón está activo.

Cuando el panel está abierto en tablet: se superpone sobre el ChatPanel con `position: absolute right-0 top-0 bottom-0 z-20 shadow-xl` — no hace shrink del ChatPanel.

Estado del toggle: `const [contextPanelOpen, setContextPanelOpen] = useState(false)` en `Inbox.jsx`.

##### < 1024px (móvil y tablet portrait) — panel oculto, accesible via drawer

El panel derecho no se renderiza en la jerarquía del layout. Se accede mediante un botón en la toolbar del header del ChatPanel.

**Botón en el header del ChatPanel (solo visible en < 1024px):**
```jsx
className="p-1.5 rounded-lg hover:bg-slate-700 text-slate-400 hover:text-slate-200
           transition-colors duration-150 lg:hidden"
aria-label="Ver contexto del contacto"
// Icono: Info size={18}
```

Al hacer click: el `ContactContextPanel` se renderiza como drawer desde la derecha:

```jsx
// Overlay
className="fixed inset-0 bg-black/60 z-40 lg:hidden"

// Drawer
className="fixed right-0 top-0 bottom-0 w-[320px] bg-slate-800
           border-l border-slate-700 z-50 flex flex-col
           shadow-2xl lg:hidden"
// Animación: translate-x-0 (abierto) / translate-x-full (cerrado)
// transition: transform 200ms ease-out
```

El botón `onClose` del `ContactContextPanel` cierra el drawer.

---

#### 5. Interacciones clave

##### Click en conversación del historial

```
onNavigateToConversation(conv.id)
  → Inbox.jsx recibe el callback
  → setSelectedConversation(targetConversation)
  → si targetConversation no está en la lista cargada:
      chatService.getConversation(conv.id) → setSelectedConversation(result)
  → sin recarga de página, sin push a history
```

No hay navegación React Router — el Inbox usa estado local (`selectedConversation`), igual que la selección normal de conversación en la lista izquierda.

##### Click en tag del panel derecho

```
onFilterByTag(tag.id)
  → Inbox.jsx recibe el callback
  → el filtro activo de la lista se actualiza para mostrar conversaciones con ese tag
  → visualmente: el tag queda resaltado en el panel derecho indicando "filtro activo"
  → click de nuevo en el mismo tag: desactiva el filtro
```

Esto es un filtro adicional a los FilterTabs existentes — se aplica en la función `filteredConversations` como condición AND.

##### Editar notas con guardado automático

```
Usuario escribe en el textarea
  → onChange: setNotes(value), setNoteSaveStatus('idle')
  → debounce 1000ms: si el componente no se desmontó y contactId existe
      → setNoteSaveStatus('saving')
      → PATCH /api/contacts/:id { notes: value }
      → éxito: setNoteSaveStatus('saved'), setTimeout 2000ms → setNoteSaveStatus('idle')
      → error: setNoteSaveStatus('error')
  → cleanup del useEffect: clearTimeout(debounceTimer)
```

Si `contactId` es null: el textarea se muestra en modo disabled con placeholder "Vincula un contacto para agregar notas".

---

#### 6. Lo que el frontend NO debe decidir

- El orden de las secciones es el especificado en este documento. No reordenar.
- Las notas NO tienen un botón "Guardar" explícito — el guardado es 100% automático con debounce.
- El panel derecho en desktop (>= 1280px) está SIEMPRE visible aunque no haya conversación seleccionada. Muestra el estado vacío, no desaparece.
- Los colores de canal en "Canales vinculados" usan el mismo objeto `CHANNEL_META` de `Inbox.jsx` — no se redefinen.
- En tablet (1024-1279px), el panel colapsado NO hace shrink del ChatPanel. Se superpone con z-index.
- La navegación entre conversaciones desde el historial NO usa React Router `navigate()`. Solo modifica el estado de `selectedConversation` en `Inbox.jsx`.
- El contacto de demostración (`isMockData === true`) muestra el panel derecho en estado vacío con el mensaje "Sin conversación seleccionada". No fabricar datos mock del contacto.

---

#### 7. Accesibilidad

- El botón de cierre del panel lleva `aria-label="Cerrar panel de contacto"`.
- El botón de expansión en tablet lleva `aria-label` dinámico: "Abrir panel de contacto" / "Cerrar panel de contacto".
- El textarea de notas lleva `aria-label="Notas internas del contacto"`.
- Los chips de tag llevan `title="Filtrar por [nombre del tag]"`.
- El overlay del drawer lleva `role="presentation"` y captura el click para cerrar.
- Orden de Tab en desktop: ConversationList → ChatPanel (header → mensajes → input) → ContactContextPanel (secciones en orden A→F).
- Contraste verificado: `text-slate-300` sobre `bg-slate-800` = ratio 7.5:1 (pasa WCAG AA). `text-slate-400` sobre `bg-slate-800` = ratio 4.6:1 (pasa WCAG AA).
