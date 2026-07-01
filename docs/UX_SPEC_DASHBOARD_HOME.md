# UX Spec — Dashboard Home: Vista de KPIs del Día

> **Sprint:** UX-APP-13  
> **Estado:** Spec aprobado — listo para implementar  
> **Diseñado:** 2026-07-01  
> **Implementar en:** `frontend/src/components/DashboardHome.jsx` (nuevo) + `frontend/src/components/Dashboard.jsx` (agregar case 'home') + `frontend/src/components/Sidebar.jsx` (agregar ítem Inicio)  
> **Referencia técnica:** `docs/AGENTS_QUICK_REF.md` → sección Analytics

---

## Objetivo UX

Dar al agente y al administrador una vista de resumen ejecutivo del día que cargue en menos de 1 segundo y responda la pregunta "¿Cómo vamos hoy?" sin tener que navegar a tres vistas distintas. La vista Home reemplaza el aterrizaje directo al Inbox que existe actualmente.

---

## 1. Mockup ASCII — Layout completo

```
VIEWPORT >= 1280px
┌──────────────────────────────────────────────────────────────────────────────────────┐
│ Header global  h-16  bg-slate-900  border-b border-slate-700                         │
├──────────────────────────────────────────────────────────────────────────────────────┤
│ DemoBanner (condicional, si isMockData === true)                                      │
├───────────────┬──────────────────────────────────────────────────────────────────────┤
│ Sidebar       │ Main content area  flex-1  overflow-y-auto                            │
│ w-[240px]     │ bg-slate-900  px-6 py-6                                               │
│               │                                                                       │
│  ► Inicio  ◄  │  Buenos días, [Nombre] 👋          Martes 1 de julio, 2026            │
│    Inbox      │  ─────────────────────────────────────────────────────────────────── │
│    Contactos  │                                                                       │
│    Pipeline   │  ┌──────────────────────────────────────────────────────────────┐    │
│    Campañas   │  │ SECCIÓN 1 — KPIs DEL DÍA (4 cards en grid 2×2 / lg:4×1)    │    │
│    Reportes   │  │                                                              │    │
│    ...        │  │  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐ ┌────┐ │    │
│               │  │  │ Activas ahora│ │ T. respuesta │ │ Resueltas hoy│ │CSAT│ │    │
│               │  │  │              │ │ promedio     │ │              │ │    │ │    │
│               │  │  │    [N]       │ │  [Xm Ys]     │ │    [N]       │ │[N%]│ │    │
│               │  │  │  conversac.  │ │  primer resp.│ │  conversac.  │ │    │ │    │
│               │  │  └──────────────┘ └──────────────┘ └──────────────┘ └────┘ │    │
│               │  └──────────────────────────────────────────────────────────────┘    │
│               │                                                                       │
│               │  ┌────────────────────────┐  ┌─────────────────────────────────┐    │
│               │  │ SECCIÓN 2              │  │ SECCIÓN 3                       │    │
│               │  │ Mi Actividad           │  │ Alertas del Sistema             │    │
│               │  │ (para el agente)       │  │ (condicional, solo si hay)      │    │
│               │  │                        │  │                                 │    │
│               │  │ • X asignadas          │  │ ⚠ 2 conv. con SLA vencido       │    │
│               │  │ • Y sin responder      │  │ ⚠ Canal WhatsApp desconectado   │    │
│               │  │ • Z menciones          │  │ ⚠ 1 webhook con error           │    │
│               │  │                        │  │                                 │    │
│               │  │ [Ir a mi Inbox →]      │  │                                 │    │
│               │  └────────────────────────┘  └─────────────────────────────────┘    │
│               │                                                                       │
│               │  ┌──────────────────────────────────────────────────────────────┐    │
│               │  │ SECCIÓN 4 — Actividad Reciente del Equipo (timeline)        │    │
│               │  │                                                              │    │
│               │  │  ● hace 2 min  Ana resolvió la conv. #4521 de María López   │    │
│               │  │  ● hace 5 min  Carlos se conectó                            │    │
│               │  │  ● hace 12 min Campaña "Black Friday" enviada (243 mensajes)│    │
│               │  │  ● hace 18 min Pedro fue asignado a conv. #4519             │    │
│               │  │  ...  [Ver más actividad →]                                 │    │
│               │  └──────────────────────────────────────────────────────────────┘    │
└───────────────┴──────────────────────────────────────────────────────────────────────┘
```

---

## 2. Sidebar — Ítem "Inicio"

### Posición

Primer ítem del sidebar, antes de "Inbox". Ícono: `Home` de lucide-react.

```jsx
// En Sidebar.jsx — agregar al principio de navItems[]
{ id: 'home', label: 'Inicio', icon: Home }
```

### Estado activo

Cuando `currentView === 'home'`: el ítem lleva `bg-indigo-600 text-white`. Igual que el resto del sidebar.

### Default al login

En `Dashboard.jsx`, cambiar el estado inicial:
```jsx
const [currentView, setCurrentView] = useState('home');
```

---

## 3. Sección 1 — KPIs del Día

### Layout

Grid de 4 cards. Clases Tailwind: `grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6`

### Cada KPI card

```
┌─────────────────────────────────────┐
│  bg-slate-800  rounded-xl  p-5      │
│  border border-slate-700            │
│                                     │
│  [ícono lucide 20px text-indigo-400]│
│  [label] text-xs text-slate-400     │
│  uppercase tracking-wider mb-3      │
│                                     │
│  [valor] text-3xl font-bold         │
│  text-white                         │
│                                     │
│  [delta vs ayer] text-xs            │
│  ↑ text-emerald-400 / ↓ text-red-400│
└─────────────────────────────────────┘
```

### Las 4 métricas

| # | Ícono lucide | Label | Valor ejemplo | Delta |
|---|---|---|---|---|
| 1 | `MessageSquare` | Conversaciones activas | 24 | "+3 vs ayer" en emerald |
| 2 | `Clock` | Tiempo 1ª respuesta | 4m 32s | "−1m 10s" en emerald |
| 3 | `CheckCircle` | Resueltas hoy | 18 | "+5 vs ayer" en emerald |
| 4 | `Star` | Satisfacción (CSAT) | 92% | "−2%" en red-400 |

### Esqueleto de carga

Mientras `isLoading === true`: cada card muestra `animate-pulse bg-slate-700 rounded h-6 w-16` en lugar del valor. El label y el ícono sí se muestran para reducir el "layout shift".

### Fuente de datos

```js
GET /api/analytics/summary
// responde: { activeConversations, avgFirstResponseMs, resolvedToday, csatPercent, deltas: {...} }
```

Auto-refresh cada 60 segundos con `setInterval` limpiado en el `return` del `useEffect`.

---

## 4. Sección 2 — Mi Actividad

### Condición de visibilidad

Siempre visible para todos los roles (owner, admin, agent, viewer).

### Layout

Card `bg-slate-800 rounded-xl p-5 border border-slate-700` que ocupa `col-span-1` en un grid `grid-cols-1 lg:grid-cols-2 gap-4 mb-6`.

### Contenido

```
┌────────────────────────────────────────┐
│ Mi Actividad                           │
│ text-sm font-semibold text-white mb-4  │
│                                        │
│ ┌──────────────────────────────────┐   │
│ │ 🟠 12 conversaciones asignadas  │   │
│ │    text-slate-300               │   │
│ ├──────────────────────────────────┤   │
│ │ 🔴  4 sin responder > 30 min    │   │
│ ├──────────────────────────────────┤   │
│ │ 🔵  2 menciones sin leer        │   │
│ └──────────────────────────────────┘   │
│                                        │
│ [Ir a mi Inbox →]                      │
│ text-indigo-400 text-sm hover:underline│
└────────────────────────────────────────┘
```

### Color del contador según urgencia

- Conversaciones asignadas: `text-slate-300` (neutro)
- Sin responder > 30 min: `text-red-400` si > 0, `text-slate-400` si 0
- Menciones: `text-indigo-400` si > 0, `text-slate-400` si 0

### Fuente de datos

```js
GET /api/chat/conversations?assignedTo=me&status=open
// Filtrar en cliente para contar sin-responder > 30min
```

---

## 5. Sección 3 — Alertas del Sistema

### Condición de visibilidad

Solo se renderiza cuando `alerts.length > 0`. Si no hay alertas, el espacio lo ocupa la sección 2 con `col-span-2`.

### Layout

Card `bg-amber-950/30 border border-amber-700/50 rounded-xl p-5` — mismo col-span que "Mi Actividad".

### Tipos de alerta y cómo detectarlos

| Tipo | Cómo detectar | Mensaje |
|---|---|---|
| SLA vencido | Conversaciones `status=open` con `updatedAt` > `sla_threshold` configurado | "X conv. con SLA vencido" |
| Canal desconectado | `GET /api/channels` → filtrar `status !== 'active'` | "[Canal] desconectado" |
| Error de webhook | `GET /api/webhooks/logs?status=error&last=1h` (si endpoint existe) | "X errores en webhooks" |

### Render de cada alerta

```
⚠ [mensaje] text-amber-300 text-sm
  [acción secundaria] text-amber-400/60 text-xs "→ Revisar"
```

### Visibilidad por rol

- `alerts` de SLA y canales: visibles para owner y admin.
- Para agent: solo SLA de sus conversaciones asignadas.

---

## 6. Sección 4 — Actividad Reciente del Equipo

### Layout

Card de ancho completo `col-span-full`. `bg-slate-800 rounded-xl p-5 border border-slate-700`.

### Título

`text-sm font-semibold text-white mb-4` — "Actividad reciente del equipo"

### Timeline

Lista vertical, máximo 10 ítems visibles, con botón "Ver más →" que navega a una futura vista de actividad completa.

```
● hace 2 min    Ana resolvió conv. con María López (#4521)    [Abrir →]
● hace 5 min    Carlos se conectó al workspace
● hace 12 min   Campaña "Black Friday" enviada — 243 mensajes
● hace 18 min   Pedro asignado a conv. con Juan Ríos (#4519)
● hace 1h       Nuevo contacto: Felipe Mora (WhatsApp)
```

### Formato de cada ítem

```jsx
<div className="flex items-start gap-3 py-2 border-b border-slate-700/50 last:border-0">
  <div className="w-2 h-2 rounded-full bg-indigo-500 mt-1.5 shrink-0" />
  <div className="flex-1 min-w-0">
    <p className="text-sm text-slate-300">[descripción]</p>
    <p className="text-xs text-slate-500 mt-0.5">[tiempo relativo]</p>
  </div>
  {hasLink && <button className="text-xs text-indigo-400 hover:underline shrink-0">Abrir →</button>}
</div>
```

### Tipos de evento y su descripción

| Evento (del sistema) | Descripción en UI |
|---|---|
| `conversation.resolved` | `[Agente] resolvió conv. con [Contacto]` |
| `conversation.assigned` | `[Agente] asignado a conv. con [Contacto]` |
| `agent.online` | `[Agente] se conectó al workspace` |
| `campaign.sent` | `Campaña "[Nombre]" enviada — [N] mensajes` |
| `contact.created` | `Nuevo contacto: [Nombre] ([Canal])` |

### Fuente de datos

Construir desde el historial de Socket.IO emitido durante la sesión del usuario + `GET /api/analytics/activity?limit=20`. Si el endpoint no existe aún, mostrar solo los eventos del Socket.IO de la sesión actual.

### Tiempo relativo

```js
// Usar toLocaleDateString no es suficiente — hacer un helper
const timeAgo = (date) => {
  const diff = Date.now() - new Date(date).getTime();
  if (diff < 60_000) return 'ahora mismo';
  if (diff < 3_600_000) return `hace ${Math.floor(diff / 60_000)} min`;
  if (diff < 86_400_000) return `hace ${Math.floor(diff / 3_600_000)}h`;
  return `hace ${Math.floor(diff / 86_400_000)}d`;
};
```

---

## 7. Saludo dinámico

```
Buenos días, [firstName] 👋       →  05:00–11:59
Buenas tardes, [firstName] 👋     →  12:00–18:59
Buenas noches, [firstName] 👋     →  19:00–04:59
```

`[firstName]` viene de `user.name.split(' ')[0]` desde el contexto de auth.

Subtítulo: fecha completa en español — `new Date().toLocaleDateString('es-CO', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })`.

---

## 8. Animaciones de entrada

Al montar el componente (primera carga del día):

```jsx
// Sección 1 (KPIs): stagger de cards
<motion.div
  initial={{ opacity: 0, y: 16 }}
  animate={{ opacity: 1, y: 0 }}
  transition={{ delay: index * 0.08 }}
/>

// Secciones 2, 3, 4: fade-in secuencial
<motion.div
  initial={{ opacity: 0 }}
  animate={{ opacity: 1 }}
  transition={{ delay: 0.4 + sectionIndex * 0.1 }}
/>
```

Los números de los KPIs hacen "count-up" desde 0 hasta el valor real en 600ms al montar.

---

## 9. Responsive

| Breakpoint | KPI grid | Secciones 2+3 |
|---|---|---|
| `sm` (<768px) | `grid-cols-1` — 4 cards apiladas | `grid-cols-1` — apiladas |
| `md` (768–1024px) | `grid-cols-2` | `grid-cols-1` |
| `lg` (≥1024px) | `grid-cols-4` en una fila | `grid-cols-2` |

---

## 10. Roles y visibilidad de datos

| Sección | owner | admin | agent | viewer |
|---|---|---|---|---|
| KPIs del Día (todos los agentes) | ✅ | ✅ | ✅ solo propios | ✅ |
| Mi Actividad | ✅ | ✅ | ✅ | ✅ |
| Alertas — SLA del equipo | ✅ | ✅ | SLA propios | ✅ |
| Alertas — canales desconectados | ✅ | ✅ | ❌ | ❌ |
| Actividad del equipo | ✅ | ✅ | ✅ | ✅ |

Para distinguir qué KPIs mostrar al agente (propios vs globales), usar `user.role` del contexto de auth.

---

## 11. Estado vacío

Si el sistema lleva menos de 1 hora activo (no hay datos del día), mostrar:

```
🌅 Nuevo día, nueva oportunidad.
Aquí verás el resumen de actividad a medida que el equipo trabaje.
[Ir al Inbox →]
```

Centrado con el mismo `EmptyState` spec descrito en UX-APP-01.
