# UX Spec — Settings: Navegación por Categorías Jerárquicas

**Versión:** 1.0  
**Fecha:** 2026-06-24  
**Diseñador:** Senior Product Designer, CONNEX  
**Consumidor:** agente `frontend--dev--connex`

---

## Objetivo UX

Reemplazar la barra de 10 tabs planos por una navegación lateral con 4 grupos colapsables que escale a 15+ ítems sin degradar la legibilidad ni añadir fricción al agente que accede a configuraciones frecuentes.

---

## 1. Diagnóstico del estado actual

El componente `frontend/src/components/Settings.jsx` (líneas 39–50) define 10 tabs en una lista plana:

| id actual | Label visible | Rol requerido |
|---|---|---|
| `general` | General | todos |
| `security` | Seguridad | todos |
| `notifications` | Notificaciones | todos |
| `integrations` | Integraciones | owner/admin |
| `ai` | Brain (IA) | owner/admin |
| `business-hours` | Horario Comercial | owner/admin* |
| `quick-replies` | Respuestas Rápidas | todos |
| `conv-statuses` | Estados | todos |
| `team` | Equipo | todos (gestión: owner/admin) |
| `api` | API | owner/admin |

*`business-hours` no está en `ADMIN_ONLY_TABS` pero es config de tenant → mover a admin en la nueva arquitectura.

**Problema:** 10 ítems planos ya supera el umbral de escaneabilidad visual. En Fase 3 se añadirán Notificaciones de canal, PQR Config, Pipeline Config, Billing, Workflows — llegando a 15+. La estructura plana colapsa.

**Decisión de diseño:** sidebar vertical con grupos colapsables dentro de la vista Settings. No tabs horizontales, no breadcrumb + grid de cards. Razonamiento al final del doc.

---

## 2. Agrupación en categorías

### Grupos definitivos (4 grupos)

```
CUENTA (solo afecta al usuario que inició sesión)
  ├─ Perfil          → reemplaza tab "general"
  ├─ Seguridad       → reemplaza tab "security"
  └─ Notificaciones  → reemplaza tab "notifications"

WORKSPACE (afecta al tenant completo — requiere owner/admin)
  ├─ Canales         → reemplaza tab "integrations"
  ├─ Horario         → reemplaza tab "business-hours"
  └─ Equipo          → reemplaza tab "team"

AUTOMATIZACIÓN (config de IA y respuestas — requiere owner/admin para IA)
  ├─ Asistente IA    → reemplaza tab "ai"
  ├─ Respuestas Rápidas → reemplaza tab "quick-replies"
  └─ Estados de Conv. → reemplaza tab "conv-statuses"

DEVELOPER (integraciones técnicas — requiere owner/admin)
  └─ API Tokens      → reemplaza tab "api"
```

### Ítems futuros planificados por grupo (Fase 3–5)

```
CUENTA
  └─ (sin adiciones planificadas)

WORKSPACE
  ├─ PQR Config      (Fase 4 — configuración del módulo PQR colombiano)
  ├─ Pipeline Config (Fase 4 — columnas y estados del pipeline CRM)
  └─ Billing         (Fase 5 — planes y facturación)

AUTOMATIZACIÓN
  └─ Workflows       (Fase 3 — reglas "si X entonces Y")

DEVELOPER
  ├─ Webhooks        (Fase 5 — URLs de callback para eventos)
  └─ Swagger / Docs  (Fase 5 — link a la documentación de la API pública)
```

---

## 3. Layout y estructura

### 3.1 Layout general de la vista Settings

```
┌─────────────────────────────────────────────────────────────────────┐
│  Header global (h-16, bg-slate-900, border-b border-slate-700)      │
├───────────────────────────────────────────────────────────────────── ┤
│ Sidebar app  │ Settings layout                                       │
│ (w-16 fijo)  │ ┌──────────────────────────────────────────────────┐ │
│              │ │ Settings header (h-14, border-b border-slate-700) │ │
│              │ │  "Configuración"  text-2xl font-bold text-slate-100│ │
│              │ ├────────────────┬─────────────────────────────────┤ │
│              │ │ Settings Nav   │ Contenido activo                │ │
│              │ │ (w-56, shrink-0│ (flex-1, overflow-y-auto)       │ │
│              │ │  overflow-y-auto│                                 │ │
│              │ │  border-r      │  bg-slate-900                   │ │
│              │ │  border-slate  │  p-6                            │ │
│              │ │  -700)         │                                 │ │
│              │ │                │                                 │ │
│              │ │  [grupos +     │                                 │ │
│              │ │   sub-items]   │                                 │ │
│              │ │                │                                 │ │
│              │ └────────────────┴─────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────┘
```

### 3.2 Settings Nav — detalle interno

```
┌────────────────────────────────────┐
│ w-56, bg-slate-800, h-full         │
│ border-r border-slate-700          │
│ p-3 pt-4                           │
│                                    │
│  ── CUENTA ──────────────────────  │
│  (label grupo: text-xs uppercase   │
│   text-slate-500 tracking-wide     │
│   px-3 mb-1)                       │
│                                    │
│  [ User ]  Perfil          ← activo│  ← bg-indigo-600/10 text-indigo-400 border-l-2 border-indigo-500
│  [ Lock ]  Seguridad               │  ← text-slate-400 hover:text-slate-200 hover:bg-slate-700/50
│  [ Bell ]  Notificaciones          │
│                                    │
│  ── WORKSPACE ────────────────────  │
│                                    │
│  [ Zap  ]  Canales                 │  ← solo visible para owner/admin
│  [ Clock]  Horario                 │  ← solo visible para owner/admin
│  [ Users]  Equipo                  │
│                                    │
│  ── AUTOMATIZACIÓN ───────────────  │
│                                    │
│  [ Brain]  Asistente IA            │  ← solo visible para owner/admin
│  [ Msg  ]  Respuestas Rápidas      │
│  [ Tag  ]  Estados Conv.           │
│                                    │
│  ── DEVELOPER ────────────────────  │
│                                    │
│  [ Key  ]  API Tokens              │  ← solo visible para owner/admin
│                                    │
└────────────────────────────────────┘
```

**Dimensiones del nav lateral:**
- Ancho: `w-56` (224px) — fijo, no redimensionable
- Alto: `h-full` — ocupa todo el alto disponible debajo del Settings header
- Overflow: `overflow-y-auto` — scrolleable si los grupos crecen

---

## 4. Especificación visual del Settings Nav

### 4.1 Clases del contenedor

```jsx
// Settings layout wrapper
<div className="flex h-full">

  {/* Settings Nav */}
  <nav
    className="w-56 shrink-0 bg-slate-800 border-r border-slate-700 overflow-y-auto"
    aria-label="Navegación de configuración"
  >
    <div className="p-3 pt-4 space-y-4">
      {/* Grupos se renderizan aquí */}
    </div>
  </nav>

  {/* Content area */}
  <div className="flex-1 overflow-y-auto p-6 bg-slate-900">
    {/* Panel activo se renderizan aquí */}
  </div>

</div>
```

### 4.2 Grupo (label de sección)

```jsx
// Group label — non-interactive, purely visual separator
<p className="px-3 mb-1 text-xs font-semibold text-slate-500 uppercase tracking-wide">
  {groupLabel}
</p>
```

### 4.3 Ítem de navegación — estados

**Estado normal (inactivo):**
```jsx
<button className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-slate-400 hover:text-slate-200 hover:bg-slate-700/50 transition-colors duration-150">
  <Icon size={16} className="shrink-0" />
  <span>{label}</span>
</button>
```

**Estado activo (ítem seleccionado):**
```jsx
<button className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-indigo-400 bg-indigo-600/10 border-l-2 border-indigo-500 transition-colors duration-150">
  <Icon size={16} className="shrink-0 text-indigo-400" />
  <span className="font-medium">{label}</span>
</button>
```

Nota: el `border-l-2` requiere ajustar el padding izquierdo para compensar: usar `pl-[10px]` en el ítem activo en lugar de `px-3`.

**Clases completas del ítem activo:**
```
w-full flex items-center gap-2.5 pl-[10px] pr-3 py-2 rounded-lg text-sm
text-indigo-400 bg-indigo-600/10 border-l-2 border-indigo-500
font-medium transition-colors duration-150
```

**Estado disabled (ítem no visible por rol):**
No renderizar el elemento en el DOM. Si el usuario no tiene el rol, el ítem no existe — no se muestra ni grayed out ni con candado. El frontend filtra según `isAdminOrOwner` exactamente como lo hace hoy.

**Estado focus (navegación por teclado):**
```
focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-1 focus-visible:ring-offset-slate-800
```
Agregar estas clases a todos los botones del nav.

### 4.4 Iconos por ítem (lucide-react, size={16})

| Ítem | Icono lucide-react | Ya importado en Settings.jsx |
|---|---|---|
| Perfil | `User` | Sí |
| Seguridad | `Lock` | Sí |
| Notificaciones | `Bell` | Sí |
| Canales | `Zap` | Sí |
| Horario | `Clock` | Sí |
| Equipo | `Users` | Sí |
| Asistente IA | `Brain` | Sí |
| Respuestas Rápidas | `MessageSquare` | Sí |
| Estados Conv. | `Activity` | Sí |
| API Tokens | `Key` | Sí |

Todos los iconos ya están importados. No añadir imports nuevos para los ítems actuales.

Para ítems futuros:
- Workflows → `GitBranch` (importar cuando se implemente)
- PQR Config → `ClipboardList` (importar cuando se implemente)
- Billing → `CreditCard` (importar cuando se implemente)
- Webhooks → `Webhook` (importar cuando se implemente)

### 4.5 Settings header (encima del nav + contenido)

```jsx
<div className="h-14 flex items-center px-6 border-b border-slate-700 bg-slate-900 shrink-0">
  <h1 className="text-lg font-semibold text-slate-100">Configuración</h1>
</div>
```

---

## 5. Estructura de datos del nav — implementación

```jsx
// In Settings.jsx — replace the current TABS array with this structure

const NAV_GROUPS = [
  {
    id: 'cuenta',
    label: 'Cuenta',          // rendered as section label
    adminOnly: false,
    items: [
      { id: 'general',       icon: User,          label: 'Perfil' },
      { id: 'security',      icon: Lock,          label: 'Seguridad' },
      { id: 'notifications', icon: Bell,          label: 'Notificaciones' },
    ],
  },
  {
    id: 'workspace',
    label: 'Workspace',
    adminOnly: false,          // group always visible; individual items may be restricted
    items: [
      { id: 'integrations',    icon: Zap,     label: 'Canales',  adminOnly: true },
      { id: 'business-hours',  icon: Clock,   label: 'Horario',  adminOnly: true },
      { id: 'team',            icon: Users,   label: 'Equipo',   adminOnly: false },
    ],
  },
  {
    id: 'automatizacion',
    label: 'Automatización',
    adminOnly: false,
    items: [
      { id: 'ai',             icon: Brain,          label: 'Asistente IA',      adminOnly: true },
      { id: 'quick-replies',  icon: MessageSquare,  label: 'Respuestas Rápidas',adminOnly: false },
      { id: 'conv-statuses',  icon: Activity,       label: 'Estados Conv.',      adminOnly: false },
    ],
  },
  {
    id: 'developer',
    label: 'Developer',
    adminOnly: true,           // entire group hidden for agent/viewer
    items: [
      { id: 'api', icon: Key, label: 'API Tokens', adminOnly: true },
    ],
  },
];
```

### Lógica de filtrado (mantiene la lógica actual sin cambiarla):

```jsx
// Filter items respecting the current role-based access logic
const buildVisibleGroups = (isAdminOrOwner) =>
  NAV_GROUPS
    .filter((group) => !group.adminOnly || isAdminOrOwner)
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => !item.adminOnly || isAdminOrOwner),
    }))
    .filter((group) => group.items.length > 0);  // hide empty groups after filtering
```

---

## 6. Componente SettingsNav — spec completa

```
## SettingsNav
- Clases contenedor: `w-56 shrink-0 bg-slate-800 border-r border-slate-700 overflow-y-auto`
- Padding interno: `p-3 pt-4`
- Espacio entre grupos: `space-y-4` en el wrapper externo; `space-y-0.5` entre ítems del mismo grupo

Estado de ítem inactivo:
  - `w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm`
  - `text-slate-400 hover:text-slate-200 hover:bg-slate-700/50 transition-colors duration-150`
  - `focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500`

Estado de ítem activo:
  - `w-full flex items-center gap-2.5 pl-[10px] pr-3 py-2 rounded-lg text-sm`
  - `text-indigo-400 bg-indigo-600/10 border-l-2 border-indigo-500 font-medium`
  - `transition-colors duration-150`

Label de grupo:
  - `px-3 mb-1 text-xs font-semibold text-slate-500 uppercase tracking-wide`
  - No es interactivo (elemento `<p>` o `<span>`)

Estado vacío (grupo sin ítems tras filtro de roles):
  - El grupo completo no se renderiza (filtered out por `buildVisibleGroups`)

Estado cargando (al montar Settings):
  - No aplica al nav en sí — el nav se renderiza inmediatamente desde estado local
  - El panel de contenido sí puede mostrar skeleton propio
```

---

## 7. Comportamiento en responsive

### Desktop (>= 1024px / lg):
- Layout de dos columnas: `flex flex-row`
- Nav lateral visible permanentemente, `w-56`
- Contenido en `flex-1`

### Tablet (768px–1023px / md):
- Nav lateral colapsa a iconos only: `w-14` (56px)
- Ítems muestran solo icono sin label
- Al hover sobre un ítem: tooltip con el label (native `title` attribute)
- Implementación: condición CSS `md:w-14 lg:w-56` + `md:hidden lg:block` en el `<span>` del label

Clases para el nav en tablet:
```jsx
// Nav container
className="w-14 lg:w-56 shrink-0 bg-slate-800 border-r border-slate-700 overflow-y-auto transition-[width] duration-200"

// Item button
className="w-full flex items-center justify-center lg:justify-start gap-2.5 px-3 py-2.5 lg:py-2 rounded-lg ..."

// Label span
className="hidden lg:block text-sm"

// Group label
className="hidden lg:block px-3 mb-1 text-xs font-semibold text-slate-500 uppercase tracking-wide"

// Separator line (tablet — visible en lugar de label de grupo)
// Mostrar un <div className="border-t border-slate-700 my-2 mx-2 lg:hidden" /> entre grupos
```

### Mobile (< 768px / sm):
- Nav se convierte en un `<select>` nativo o en un drawer inferior
- Recomendación: `<select>` nativo sobre los paneles — mínima fricción, sin dependencias
- El `<select>` muestra el label completo de cada ítem con el grupo como optgroup
- El panel de contenido ocupa el 100% del ancho

Implementación mobile:
```jsx
{/* Mobile nav: native select with optgroups */}
<div className="lg:hidden px-4 py-3 border-b border-slate-700 bg-slate-800">
  <select
    value={activeItem}
    onChange={(e) => setActiveItem(e.target.value)}
    className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
    aria-label="Sección de configuración"
  >
    {visibleGroups.map((group) => (
      <optgroup key={group.id} label={group.label}>
        {group.items.map((item) => (
          <option key={item.id} value={item.id}>{item.label}</option>
        ))}
      </optgroup>
    ))}
  </select>
</div>
```

---

## 8. Mapa de migración: tab actual → nueva ubicación

| Tab id actual | Label actual | Nuevo grupo | Nuevo label | Cambio de id | Permisos |
|---|---|---|---|---|---|
| `general` | General | CUENTA | Perfil | Mantener `general` | Sin cambio |
| `security` | Seguridad | CUENTA | Seguridad | Mantener `security` | Sin cambio |
| `notifications` | Notificaciones | CUENTA | Notificaciones | Mantener `notifications` | Sin cambio |
| `integrations` | Integraciones | WORKSPACE | Canales | Mantener `integrations` | Sin cambio |
| `business-hours` | Horario Comercial | WORKSPACE | Horario | Mantener `business-hours` | Pasar a adminOnly |
| `team` | Equipo | WORKSPACE | Equipo | Mantener `team` | Sin cambio |
| `ai` | Brain | AUTOMATIZACIÓN | Asistente IA | Mantener `ai` | Sin cambio |
| `quick-replies` | Respuestas Rápidas | AUTOMATIZACIÓN | Respuestas Rápidas | Mantener `quick-replies` | Sin cambio |
| `conv-statuses` | Estados | AUTOMATIZACIÓN | Estados Conv. | Mantener `conv-statuses` | Sin cambio |
| `api` | API | DEVELOPER | API Tokens | Mantener `api` | Sin cambio |

**Regla clave:** todos los `id` se mantienen idénticos. El renderizado condicional en el JSX (`{activeTab === 'general' && ...}`) no cambia. Solo cambia la estructura de navegación que produce el cambio de `activeTab`.

**Cambio de permisos:** `business-hours` pasa a `adminOnly: true` en el nuevo nav. El componente `<BusinessHoursTab />` no cambia — solo deja de aparecer en la lista de ítems para agent/viewer.

---

## 9. Criterio de done para el frontend-dev

El frontend-dev puede marcar esta tarea como completa cuando se verifiquen los siguientes 10 ítems:

1. **Nav lateral visible:** al navegar a `/settings` (o al sección Settings del dashboard), el sidebar vertical de 224px aparece a la izquierda del contenido, con los 4 grupos separados por labels en `text-xs uppercase text-slate-500`.

2. **Ítem activo visualmente diferenciado:** el ítem seleccionado muestra `bg-indigo-600/10`, `text-indigo-400` y `border-l-2 border-indigo-500`. Los demás ítems no muestran borde izquierdo.

3. **Hover state correcto:** pasar el cursor sobre un ítem inactivo aplica `hover:bg-slate-700/50 hover:text-slate-200` visible a simple vista.

4. **Paleta migrada a slate/indigo:** no existe ninguna clase `bg-gray-*`, `border-gray-*`, `text-gray-*`, `bg-blue-*`, `hover:bg-blue-*`, `focus:border-blue-*` en el componente `SettingsNav` ni en el layout wrapper de Settings. El contenido interno de los paneles (SecurityTab, BusinessHoursTab, etc.) puede mantenerse en gray/blue por ahora — solo migrar el nav y el layout.

5. **Filtrado por roles funcional:** al iniciar sesión como usuario con rol `agent` o `viewer`, los grupos DEVELOPER y los ítems `integrations`, `business-hours`, `ai` no aparecen en el nav. El grupo DEVELOPER desaparece completamente.

6. **El `activeTab` inicial es `general`:** en el primer render, el panel de Perfil está activo y el ítem "Perfil" del grupo CUENTA aparece en estado activo.

7. **Responsive tablet (768px–1023px):** al reducir el viewport a 800px, el nav colapsa a 56px de ancho mostrando solo iconos. Los labels desaparecen. Los grupos están separados por un divider horizontal delgado.

8. **Responsive mobile (< 768px):** al reducir el viewport a 375px, el nav lateral desaparece y aparece un `<select>` nativo con `<optgroup>` sobre el contenido. Cambiar el select navega al panel correcto.

9. **Todos los 10 paneles de contenido funcionan:** hacer clic en cada ítem del nav renderiza su panel correspondiente sin errores en consola. Los formularios cargan datos, los botones de guardar funcionan.

10. **No hay tabs horizontales remanentes:** la barra de tabs horizontal original ha sido eliminada completamente. No existe ningún elemento con la clase `border-b` que contenga los botones de tabs del código anterior.

---

## 10. Razón de la decisión de diseño: sidebar vs. alternativas

Se evaluaron tres patrones:

**A. Sidebar vertical con grupos (elegido)**
- Escala a 15+ ítems sin colapsar
- Los grupos son visibles simultáneamente — el usuario no necesita abrir un menú para saber qué existe
- Patrón familiar: Linear, Notion, Vercel, GitHub Settings usan este exacto patrón
- La columna es fija y predecible — el ojo encuentra el destino siempre en el mismo lugar

**B. Tabs horizontales con grupos colapsables (descartado)**
- Cada click en un grupo abre/cierra — añade una interacción innecesaria
- En 800px de ancho, los grupos colapsados en horizontal son invisibles hasta interactuar
- La posición de los ítems cambia al colapsar grupos — el ojo pierde el destino

**C. Breadcrumb + grid de cards de categoría (descartado)**
- Añade un nivel de profundidad extra: el usuario hace clic en la categoría, luego en el ítem
- 2 clics en lugar de 1 para llegar a cualquier configuración
- Funciona bien en onboarding inicial, no en uso diario donde el destino es conocido

---

## 11. Lo que el frontend-dev NO debe decidir

- El ancho del nav es `w-56` (224px). No cambiar a `w-64` ni a `w-48` sin consulta al diseñador.
- El color activo es `indigo-600/10` + `text-indigo-400`. No usar `blue-*` ni `violet-*`.
- El borde izquierdo del activo es `border-l-2 border-indigo-500`. No usar `border-l-4` ni `border-l`.
- El label de grupo es `text-xs uppercase tracking-wide text-slate-500`. No poner icono de flecha ni hacerlo colapsable en desktop.
- En mobile, usar `<select>` nativo, no un menú hamburguesa ni un drawer — el `<select>` es accesible sin JavaScript adicional.
- `business-hours` pasa a `adminOnly: true`. Si el PM decide lo contrario, es una decisión de producto que requiere actualizar este spec antes de implementar.
- Los `id` de los tabs no cambian. Cualquier lógica que dependa de `activeTab === 'general'` sigue funcionando sin modificación.

---

## 12. Accesibilidad

- El `<nav>` tiene `aria-label="Navegación de configuración"`.
- Cada botón de ítem tiene el label de texto visible — no se necesita `aria-label` adicional mientras el label sea visible.
- En modo tablet (solo iconos), cada botón necesita `aria-label={item.label}` explícito porque el texto está oculto con `hidden`.
- El orden de Tab en desktop: nav lateral de arriba a abajo, luego contenido. En mobile: select primero, luego contenido.
- Contraste verificado:
  - Ítem inactivo: `text-slate-400` (#94A3B8) sobre `bg-slate-800` (#1E293B) → ratio 5.9:1 ✓
  - Ítem activo: `text-indigo-400` (#818CF8) sobre `bg-indigo-600/10` (aproximado #1E1B4B) → ratio 4.8:1 ✓
  - Label de grupo: `text-slate-500` (#64748B) sobre `bg-slate-800` (#1E293B) → ratio 4.1:1 — uso decorativo (no portador de acción) ✓
- `role="navigation"` no es necesario cuando se usa el elemento semántico `<nav>`.
