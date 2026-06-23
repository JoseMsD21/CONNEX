# CHANNEL_CATALOG_SPEC — Especificación Técnica del Catálogo de Canales

> Registrado: 2026-06-17  
> Autor: PM Orchestrator / product-owner--architect-superior--connex  
> Estado: IMPLEMENTADO — CC-01 a CC-07 completados 2026-06-18/2026-06-19. CC-08, CC-09, CC-10 completados 2026-06-18.  
> Referencia: Análisis competitivo respond.io (Fase 6A)

---

## 1. Contexto y Objetivo

La sección actual "Configuración → Integraciones" muestra WhatsApp y Telegram como formularios largos apilados verticalmente. Es funcional pero no transmite la idea de un ecosistema de canales expansible.

El objetivo es reemplazar esa vista por un **catálogo visual de tarjetas** (estilo respond.io) que:

1. Comunica inmediatamente qué canales existen y cuáles están conectados.
2. Permite añadir nuevos canales con un wizard guiado (no formulario crudo).
3. Es extensible: agregar un tercer canal en el futuro solo requiere un entry en `CHANNEL_CATALOG` y un componente wizard.

---

## 2. Alcance del MVP

| Incluido | Excluido |
|----------|----------|
| WhatsApp Business (card + estado) | Facebook Messenger, Instagram, Viber, etc. |
| Telegram (card + wizard de conexión) | Buscador del catálogo |
| Filtros por categoría (Todos / Mensajería Empresarial) | Badges "Beta" interactivos |
| Estado visual "Conectado / Sin conectar" | Animaciones de onboarding |
| Wizard de Telegram (2 flujos: nuevo / existente) | Wizard de WhatsApp (flujo ya existe en docs) |
| Botón "Gestionar" → panel config existente como modal | Página de canal dedicada (route separada) |

---

## 3. Decisiones de Diseño

### 3.1 Librería de iconos: react-icons/si (Simple Icons)

**Decisión:** Instalar `react-icons@5.x` y usar el sub-paquete `react-icons/si` (Simple Icons).

**Justificación:**
- `lucide-react` (ya instalado) NO tiene logos de marcas (WhatsApp, Telegram, Google, etc.). Solo tiene iconos genéricos de UI.
- `simple-icons` standalone requiere SVG manual por cada icono.
- `react-icons` expone Simple Icons como componentes React listos, con tree-shaking por importación nombrada. Un solo `npm install react-icons` cubre WhatsApp, Telegram, Google, Facebook, Instagram y cualquier marca futura.
- Alternativas descartadas: `@fortawesome/react-fontawesome` (pesado, requiere kit), `react-simple-icons` (wrapper no oficial), SVGs inline propios (mantenimiento).

**Instalación:**
```bash
cd frontend && npm install react-icons@5
```

**Uso:**
```js
import { SiWhatsapp } from 'react-icons/si';
import { SiTelegram } from 'react-icons/si';
// Futuro: SiMeta, SiInstagram, SiViber, SiLine, SiWechat, SiGmail
```

**Nota de compatibilidad:** react-icons@5 es compatible con React 18 y Vite 8. No requiere configuración adicional.

---

### 3.2 Estructura de archivos nuevos

```
frontend/src/
├── data/
│   └── channelCatalog.js          ← definición estática de canales disponibles
├── services/
│   └── channelsService.js         ← wrapper de GET /api/channels/status
└── components/
    └── channels/                  ← nuevo directorio para esta feature
        ├── ChannelCatalogPage.jsx ← orquestador principal (reemplaza el bloque en Settings.jsx)
        ├── ChannelCard.jsx        ← tarjeta individual de canal
        ├── ChannelCatalogFilters.jsx ← tabs de categoría
        └── TelegramConnectWizard.jsx ← modal wizard para conectar Telegram
```

No se crean rutas nuevas. Todo vive dentro del tab "Integraciones" de `Settings.jsx`.

---

### 3.3 Sin cambios en backend ni en base de datos

El MVP no requiere endpoints nuevos. Los endpoints existentes cubren todo:

| Necesidad | Endpoint existente |
|-----------|--------------------|
| Estado de canales (isConnected) | `GET /api/channels/status` |
| Guardar config Telegram | `PUT /api/telegram/config` |
| Leer config Telegram | `GET /api/telegram/config` |
| Guardar config WhatsApp | `PUT /api/whatsapp/config` |
| Leer config WhatsApp | `GET /api/whatsapp/config` |

Si en el futuro se necesita un endpoint `GET /api/channels/catalog` que devuelva los canales disponibles desde el backend (para multi-tenant con canales variables por plan), eso se plantea como CC-11 fuera del MVP.

---

### 3.4 Integración con Settings.jsx

El bloque actual en `Settings.jsx` (líneas ~1437-1465) que renderiza WhatsAppPanel y TelegramPanel directamente se reemplaza por:

```jsx
{activeTab === 'integrations' && isAdminOrOwner && (
  <ChannelCatalogPage />
)}
```

`ChannelCatalogPage` importa `WhatsAppPanel` y `TelegramPanel` como antes, pero los envuelve en un `<Dialog>` modal que se abre solo cuando el usuario hace clic en "Gestionar".

Los paneles existentes (`WhatsAppPanel`, `TelegramPanel`) no se modifican — son reutilizados sin cambios.

---

## 4. Especificación de Componentes

### 4.1 `channelCatalog.js` — Datos estáticos

```js
// frontend/src/data/channelCatalog.js

/**
 * Static definition of all channels available in CONNEX.
 * Add new channels here. The catalog page reads this array — no backend call needed.
 */
export const CHANNEL_CATALOG = [
  {
    id: 'whatsapp',
    name: 'WhatsApp Business',
    description: 'Conecta tu número de WhatsApp Business API para recibir y responder mensajes de clientes en tiempo real.',
    category: 'messaging',
    categoryLabel: 'Mensajería Empresarial',
    iconName: 'SiWhatsapp',       // react-icons/si key
    iconColor: '#25D366',          // brand color for icon background tint
    badge: 'Popular',
    badgeColor: 'indigo',          // 'indigo' | 'yellow' | null
    isAvailable: true,
    wizardType: 'form',            // 'form' = usa panel existente; 'wizard' = abre wizard propio
    docsPath: 'WHATSAPP_SETUP',
  },
  {
    id: 'telegram',
    name: 'Telegram',
    description: 'Conecta un bot de Telegram para gestionar conversaciones directamente desde el inbox de CONNEX.',
    category: 'messaging',
    categoryLabel: 'Mensajería Empresarial',
    iconName: 'SiTelegram',
    iconColor: '#26A5E4',
    badge: null,
    badgeColor: null,
    isAvailable: true,
    wizardType: 'wizard',          // abre TelegramConnectWizard
    docsPath: 'TELEGRAM_SETUP',
  },
];

/** Categories derived dynamically in the UI — only categories with isAvailable channels appear */
export const CHANNEL_CATEGORIES = [
  { id: 'all',       label: 'Todos' },
  { id: 'messaging', label: 'Mensajería Empresarial' },
];
```

---

### 4.2 `channelsService.js`

```js
// frontend/src/services/channelsService.js
import apiClient from './api';

/**
 * Wraps GET /api/channels/status.
 * Returns { whatsapp: { isConnected, lastMessageAt, lastError },
 *           telegram: { isConnected, lastMessageAt, lastError },
 *           sharedQueueDepth }
 */
const channelsService = {
  getStatus: async () => {
    const res = await apiClient.get('/api/channels/status');
    return res.data.data;
  },
};

export default channelsService;
```

---

### 4.3 `ChannelCard.jsx` — Props y responsabilidades

```
Props:
  channel      {Object}   — entrada de CHANNEL_CATALOG
  isConnected  {boolean}  — del resultado de channelsService.getStatus()
  onConnect    {Function} — callback cuando el usuario hace clic en "Conectar"
  onManage     {Function} — callback cuando el usuario hace clic en "Gestionar"

Responsabilidades:
  - Renderizar el icono de la marca usando react-icons/si (importación dinámica por nombre)
  - Mostrar badge si channel.badge !== null
  - Mostrar pill de estado: verde "Conectado" / slate "Sin conectar"
  - Botón único: "Gestionar" si isConnected, "Conectar" si no
  - No hace llamadas a la API — es un componente puramente presentacional

Restricción de icono: usar objeto de mapeo estático para los iconos (no eval ni require dinámico):
  const ICON_MAP = { SiWhatsapp, SiTelegram };
  const IconComponent = ICON_MAP[channel.iconName];
```

---

### 4.4 `ChannelCatalogFilters.jsx`

```
Props:
  categories      {Array}    — de CHANNEL_CATEGORIES, solo las que tienen canales
  activeCategory  {string}   — id de la categoría activa
  onCategoryChange {Function} — callback (categoryId) => void

Comportamiento:
  - Fila horizontal de botones pill
  - Máximo ~6 categorías visibles (scroll horizontal en móvil si hay más)
  - Transición de color 150ms al cambiar de tab activo
```

---

### 4.5 `ChannelCatalogPage.jsx`

```
Estado interno:
  activeCategory   {string}  — 'all' por defecto
  channelStatus    {Object}  — resultado de channelsService.getStatus()
  isLoading        {boolean} — true mientras carga channelStatus
  openPanel        {string|null} — id del canal cuyo panel de config está abierto ('whatsapp'|'telegram'|null)
  openWizard       {string|null} — id del canal cuyo wizard está abierto

Hooks:
  useEffect (mount) — carga channelStatus con patrón cancelled

Lógica de filtrado:
  const visibleChannels = activeCategory === 'all'
    ? CHANNEL_CATALOG.filter(c => c.isAvailable)
    : CHANNEL_CATALOG.filter(c => c.isAvailable && c.category === activeCategory);

Manejo de onConnect(channelId):
  Si channel.wizardType === 'wizard' → setOpenWizard(channelId)
  Si channel.wizardType === 'form'  → setOpenPanel(channelId)

Manejo de onManage(channelId):
  Siempre → setOpenPanel(channelId)  (abre el panel de config existente)

Loading state:
  3 ChannelCardSkeleton con animate-pulse mientras isLoading === true
```

---

### 4.6 `TelegramConnectWizard.jsx`

```
Props:
  isOpen    {boolean}
  onClose   {Function}
  onSuccess {Function}  — llamado tras guardar exitosamente; recarga channelStatus

Estado interno:
  step       {1|2}   — 1=selección de flujo, 2=formulario
  flowType   {'new'|'existing'|null}
  botToken   {string}
  saving     {boolean}
  error      {string|null}

Flujo:
  Paso 1: Dos cards de selección:
    "Crear un bot nuevo"       → flowType = 'new'
    "Conectar un bot existente" → flowType = 'existing'
    Botón "Siguiente" (deshabilitado si flowType === null)

  Paso 2 (flujo 'new'):
    Instrucciones numeradas de BotFather (texto estático, no editable)
    Campo input para pegar el token
    Botón "Conectar" → llama telegramService.saveConfig({ botToken }) → onSuccess()

  Paso 2 (flujo 'existing'):
    Instrucciones cortas de /mybots
    Campo input para pegar el token
    Botón "Conectar" → igual que arriba

  Error handling:
    Muestra mensaje inline en rojo bajo el input si el guardado falla
    El token nunca se loguea en consola

  Tamaño del modal: max-w-lg, centrado, con overlay oscuro
```

---

## 5. Diseño Visual — Clases Tailwind Exactas

### ChannelCard

```
Contenedor: bg-slate-800 border border-slate-700 rounded-2xl p-6
            hover:border-slate-500 transition-colors duration-150
            flex flex-col gap-4

Icono wrapper: w-14 h-14 rounded-2xl flex items-center justify-center
               (background: color de marca al 15% opacity con bg-[colorHex]/15)

Icono: size={28} color={channel.iconColor}

Badge: absolute top-4 right-4
       bg-indigo-600/20 text-indigo-400 text-xs font-medium px-2 py-0.5 rounded-full
       (si badgeColor === 'yellow': bg-yellow-600/20 text-yellow-400)

Nombre: text-white font-semibold text-base

Descripción: text-slate-400 text-sm leading-relaxed line-clamp-2

Pill conectado: bg-emerald-500/15 text-emerald-400 text-xs px-2.5 py-1 rounded-full
                flex items-center gap-1.5
                Punto: w-1.5 h-1.5 bg-emerald-400 rounded-full

Pill no conectado: bg-slate-700 text-slate-400 text-xs px-2.5 py-1 rounded-full

Botón "Conectar": bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium
                  px-4 py-2 rounded-lg transition-colors w-full text-center

Botón "Gestionar": bg-slate-700 hover:bg-slate-600 text-white text-sm font-medium
                   px-4 py-2 rounded-lg transition-colors w-full text-center
```

### Grid del catálogo

```
grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4
```

### Header del catálogo

```
Título: text-2xl font-bold text-white
Subtítulo: text-slate-400 text-sm mt-1 max-w-xl
```

### Skeleton de carga

```
bg-slate-800 border border-slate-700 rounded-2xl p-6 animate-pulse
  → div w-14 h-14 bg-slate-700 rounded-2xl
  → div h-4 w-3/4 bg-slate-700 rounded mt-4
  → div h-3 w-full bg-slate-700 rounded mt-2
  → div h-3 w-2/3 bg-slate-700 rounded mt-1
  → div h-9 w-full bg-slate-700 rounded-lg mt-4
```

### Filtros de categoría

```
Contenedor: flex gap-2 flex-wrap

Tab activo: bg-indigo-600 text-white text-sm font-medium px-4 py-2 rounded-full

Tab inactivo: bg-slate-800 border border-slate-700 text-slate-400 text-sm
              px-4 py-2 rounded-full hover:bg-slate-700 transition-colors
```

---

## 6. Orden de Implementación

```
CC-08 (Diseño UX/UI — define clases exactas)
  ↓
CC-01 (instalar react-icons + channelCatalog.js)
CC-07 (channelsService.js)    ← paralelo con CC-01
  ↓
CC-03 (ChannelCatalogFilters) ← depende de channelCatalog.js
CC-02 (ChannelCard)           ← depende de channelCatalog.js + diseño CC-08
  ↓
CC-05 (TelegramConnectWizard) ← depende de CC-02
CC-04 (ChannelCatalogPage)    ← depende de CC-02, CC-03, CC-07
  ↓
CC-06 (integrar en Settings.jsx)
  ↓
CC-09 (Code review + QA)
  ↓
CC-10 (Documentación)
```

---

## 7. Criterios de Aceptación del MVP Completo

| Criterio | Cómo verificar |
|----------|---------------|
| Catálogo visible en Settings → Integraciones | Navegar a la tab y confirmar el grid de tarjetas |
| Logo de WhatsApp verde y logo de Telegram azul visibles | Inspeccionar componentes en browser |
| Pill "Conectado" en canal con credenciales reales | Backend con WhatsApp/Telegram configurados |
| Pill "Sin conectar" en canal sin credenciales | Backend en modo in-memory o sin config |
| Filtro "Mensajería Empresarial" muestra solo WhatsApp y Telegram | Hacer clic en la tab |
| Botón "Conectar" de Telegram abre el wizard | Hacer clic y confirmar el modal |
| Wizard Telegram: flujo "bot nuevo" guía los pasos | Seleccionar opción y avanzar |
| Wizard Telegram: flujo "bot existente" muestra campo de token | Seleccionar opción y avanzar |
| Guardar token en wizard actualiza el estado de la card | Ingresar token válido y confirmar |
| Botón "Gestionar" abre el formulario de configuración existente | Hacer clic en canal conectado |
| Loading skeleton visible durante la carga inicial | Throttle de red en DevTools |
| Grid responsive: 1 col móvil, 2 tablet, 3 desktop | Resize del browser |
| Sin console.log de debug en código entregado | Inspeccionar Console en DevTools |
| Funciona con backend en modo in-memory (fallback) | Iniciar backend sin SQL Server |

---

## 8. Extensibilidad — Cómo Agregar un Canal Futuro

Para agregar Facebook Messenger en Fase 6B:

1. Agregar entry en `frontend/src/data/channelCatalog.js` con `iconName: 'SiFacebook'`
2. Agregar `'SiFacebook'` al `ICON_MAP` estático en `ChannelCard.jsx`
3. Crear `FacebookConnectWizard.jsx` si el flujo es complejo, o reutilizar el wizard de Telegram como base
4. Agregar la lógica de backend correspondiente (webhooks, config, etc.)
5. El catálogo y los filtros se actualizan automáticamente — no hay que tocar ChannelCatalogPage ni los filtros

---

## 9. Bugs Bloqueantes Activos

Ninguno. Los bugs activos registrados en `PENDING.md` (BE-MEDIO-01, DB-MEDIO-03/04/05/06, etc.) no afectan la sección de Integraciones ni los endpoints que usa esta feature.

El único item de deuda relacionado:
- **DT-MT-09-WH** (BAJA): `getConfig`/`saveConfig` WhatsApp/Telegram no están scopeados por tenant. Para el MVP de catálogo esto no es bloqueante — la config sigue siendo singleton por instalación, igual que hoy.

---

*Fin del documento. Referencia cruzada: `docs/PENDING.md` sección "FASE 2.5 — UX CANALES".*
