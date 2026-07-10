# UX Spec — Inbox: Panel lateral derecho CRM 360° (ContactContextPanel)

> **Tarea:** ARQU-03  
> **Estado:** Spec aprobado — listo para implementar  
> **Diseñado:** 2026-06-24  
> **Implementar en:** `frontend/src/components/ContactContextPanel.jsx` + ajustes en `frontend/src/components/Inbox.jsx`  
> **Referencia técnica:** `docs/guides/FRONTEND_GUIDE.md` → sección `### Inbox: Three-Panel Layout` (línea 821)

---

## Objetivo UX

Dar al agente de soporte el contexto completo del contacto (datos, canales, historial, notas y métricas) sin abandonar la conversación activa, de forma que pueda resolver el 90% de las consultas sin abrir otra pestaña ni cambiar de vista.

---

## 1. Mockup ASCII — Layout de 3 paneles

```
VIEWPORT >= 1280px (xl) — los 3 paneles coexisten sin superposición
┌────────────────────────────────────────────────────────────────────────────────────────────────┐
│ Header global  h-16  bg-slate-900  border-b border-slate-700                                   │
├──────────────────────────────────────────────────────────────────────────────────────────────  ┤
│ [DemoBanner — full width, solo cuando isMockData === true]                                      │
├─────────────────────┬───────────────────────────────────────────┬──────────────────────────────┤
│ ConversationList    │ ChatPanel                                 │ ContactContextPanel           │
│ w-[280px] shrink-0  │ flex-1  min-w-0                          │ w-[320px] shrink-0            │
│ ~22% del viewport   │ ~53% del viewport                        │ ~25% del viewport             │
│ bg-slate-800        │ bg-slate-800/50                          │ bg-slate-800                  │
│ border-r            │                                          │ border-l                      │
│ border-slate-700    │                                          │ border-slate-700              │
│                     │ ┌─────────────────────────────────────┐  │                               │
│ ┌─────────────────┐ │ │ ConversationHeader  h-[60px]        │  │ ┌───────────────────────────┐ │
│ │ FilterTabs      │ │ │ nombre + canal + status + botones   │  │ │ PanelHeader  h-[60px]     │ │
│ └─────────────────┘ │ └─────────────────────────────────────┘  │ │ "Contexto del contacto"   │ │
│                     │ ┌─────────────────────────────────────┐  │ └───────────────────────────┘ │
│ unread badge        │ │ EscalationAlert (condicional)       │  │ ┄┄┄ scroll area ┄┄┄           │
│                     │ └─────────────────────────────────────┘  │                               │
│ ┌─────────────────┐ │ ┌─────────────────────────────────────┐  │ ┌───────────────────────────┐ │
│ │ ConvItem        │ │ │ TagsPanel (condicional)             │  │ │ Sección A — Contacto      │ │
│ │ ConvItem ◄ sel  │ │ └─────────────────────────────────────┘  │ │ avatar + nombre + canal   │ │
│ │ ConvItem        │ │ ┌─────────────────────────────────────┐  │ │ phone / email / empresa   │ │
│ │ ...             │ │ │ Messages  flex-1  overflow-y-auto   │  │ └───────────────────────────┘ │
│ │ overflow-y-auto │ │ │                                     │  │ ┌───────────────────────────┐ │
│ └─────────────────┘ │ │                                     │  │ │ Sección B — Canales       │ │
│                     │ └─────────────────────────────────────┘  │ │ chips por canal vinculado │ │
│                     │ ┌─────────────────────────────────────┐  │ └───────────────────────────┘ │
│                     │ │ AiSuggestionsPanel                  │  │ ┌───────────────────────────┐ │
│                     │ │ MessageInput  +  SendButton         │  │ │ Sección C — Historial     │ │
│                     │ └─────────────────────────────────────┘  │ │ últimas 3 conversaciones  │ │
│                     │                                          │ └───────────────────────────┘ │
│                     │                                          │ ┌───────────────────────────┐ │
│                     │                                          │ │ Sección D — Etiquetas     │ │
│                     │                                          │ └───────────────────────────┘ │
│                     │                                          │ ┌───────────────────────────┐ │
│                     │                                          │ │ Sección E — Notas internas│ │
│                     │                                          │ │ textarea autoguardado     │ │
│                     │                                          │ └───────────────────────────┘ │
│                     │                                          │ ┌───────────────────────────┐ │
│                     │                                          │ │ Sección F — Métricas      │ │
│                     │                                          │ │ grid 2×2                  │ │
│                     │                                          │ └───────────────────────────┘ │
└─────────────────────┴───────────────────────────────────────────┴──────────────────────────────┘

SCROLL: solo el área de contenido del panel derecho hace scroll (flex-1 overflow-y-auto).
        El PanelHeader (h-[60px]) es sticky — no hace scroll.
        La ConversationList y el ChatPanel tienen su propio scroll independiente.
        Los 3 paneles comparten el mismo alto (flex-1 min-h-0 overflow-hidden en el wrapper).
```

### Anchos y proporciones

| Panel | Clase Tailwind | Ancho real (viewport 1440px) | Comportamiento |
|---|---|---|---|
| ConversationList | `w-[280px] shrink-0` | 280px fijo | No crece ni encoge |
| ChatPanel | `flex-1 min-w-0` | Restante (~840px en 1440px) | Absorbe todo el espacio libre |
| ContactContextPanel | `w-[320px] shrink-0` | 320px fijo | No crece ni encoge |

**Wrapper del contenedor de 3 paneles en `Inbox.jsx`:**
```jsx
// Replace the current "flex flex-1 min-h-0" wrapper
<div className="flex flex-1 min-h-0 overflow-hidden">
  <ConversationList ... />
  <ChatPanel ... />
  <ContactContextPanel isVisible={true} className="hidden xl:flex" ... />
</div>
```

---

## 2. Especificación visual de cada sección

### PanelHeader (sticky — no hace scroll)

```
┌──────────────────────────────────────────────────────┐
│ Contexto del contacto                            [X] │  ← X solo en tablet 1024-1279px
│ text-sm font-semibold text-slate-100          lg:hidden
└──────────────────────────────────────────────────────┘
```

**Clases del contenedor:**
```jsx
className="flex items-center justify-between px-4 h-[60px]
           border-b border-slate-700 shrink-0 bg-slate-800"
```

**Botón cerrar (solo en tablet):**
```jsx
className="p-1.5 rounded-lg hover:bg-slate-700 text-slate-400 hover:text-slate-200
           transition-colors duration-150 lg:hidden"
// Icono: X from 'lucide-react'  size={16}
// aria-label="Cerrar panel de contacto"
```

**Estado de hover del botón X:** `hover:bg-slate-700` — cambio de color en 150ms, sin desplazamiento.

---

### Patrón de header de sección (reutilizado en A, B, C, D, E, F)

```
┌──────────────────────────────────────────────────────┐
│ [icono size=13 text-slate-500]  NOMBRE SECCIÓN  (n) │  ← el (n) solo en historial
└──────────────────────────────────────────────────────┘
```

**Clases:**
```jsx
className="flex items-center gap-2 px-4 py-2.5 border-b border-slate-700/50"
// Icono: size={13} className="text-slate-500 shrink-0"
// Label: className="text-xs font-medium text-slate-400 uppercase tracking-wide"
// Total (solo sección C): className="text-xs text-slate-500 ml-auto"
```

**Iconos por sección (todos de `lucide-react`):**

| Sección | Nombre | Icono lucide |
|---|---|---|
| A | Contacto | `User` |
| B | Canales vinculados | `Link2` |
| C | Historial | `MessageSquare` |
| D | Etiquetas | `Tag` |
| E | Notas internas | `StickyNote` |
| F | Métricas | `BarChart2` |

---

### Sección A — Datos del contacto

**Endpoint:** `GET /api/contacts/:id`

**Layout:**
```
┌──────────────────────────────────────────────────────┐
│ [USER] Contacto                                       │  ← header de sección
├──────────────────────────────────────────────────────┤
│                                                      │
│  [AV]  Juan García                ● whatsapp         │  ← avatar + nombre + badge canal
│        text-base font-semibold                        │
│                                                      │
│  [Phone sz12]  +57 300 123 4567                      │
│  [Mail  sz12]  juan@empresa.com                      │
│  [Building2]   Empresa S.A.S.      ← omitir si null  │
│  [Calendar]    Cliente desde 12 Mar 2025             │
│                                                      │
└──────────────────────────────────────────────────────┘
```

**Avatar del contacto:**
```jsx
// Primeras letras del nombre, hasta 2 caracteres
className="w-12 h-12 rounded-full bg-indigo-600 flex items-center justify-center
           text-white font-semibold text-base shrink-0"
// Contenido: contact.name ? contact.name.slice(0,2).toUpperCase() : '?'
```

**Fila avatar + nombre + badge canal:**
```jsx
className="flex items-center gap-3 px-4 py-3"
// nombre: className="flex flex-col gap-0.5"
//   text-base font-semibold text-slate-100 truncate
//   badge canal: mismo CHANNEL_META de Inbox.jsx
//     className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium ${meta.color}`}
```

**Cada campo de datos:**
```jsx
className="flex items-center gap-2.5 px-4 py-1.5"
// Icono: size={12} className="text-slate-500 shrink-0"
// Valor: className="text-sm text-slate-300 truncate"
// Fallback vacío: className="text-sm text-slate-500 italic"
//   Texto fallback teléfono: "Sin teléfono"
//   Texto fallback email:    "Sin email"
```

**Última fila (padding-bottom extra para separar de la siguiente sección):**
```jsx
className="flex items-center gap-2.5 px-4 py-1.5 pb-3"
```

**Estado cargando (skeleton):**
```jsx
// Fila avatar + nombre
<div className="flex items-center gap-3 px-4 py-3">
  <div className="w-12 h-12 rounded-full bg-slate-700 animate-pulse shrink-0" />
  <div className="flex flex-col gap-1.5">
    <div className="h-4 w-32 rounded bg-slate-700 animate-pulse" />
    <div className="h-3 w-16 rounded bg-slate-700 animate-pulse" />
  </div>
</div>
// Campos x3
<div className="flex items-center gap-2.5 px-4 py-1.5">
  <div className="w-3 h-3 rounded bg-slate-700 animate-pulse shrink-0" />
  <div className="h-3 rounded bg-slate-700 animate-pulse" style={{ width: '7rem' }} />
</div>
// Variar el ancho del placeholder: w-24 / w-32 / w-20 para romper uniformidad
```

---

### Sección B — Canales vinculados

**Endpoint:** `GET /api/contacts/:id/channels`

**Layout:**
```
┌──────────────────────────────────────────────────────┐
│ [Link2] CANALES VINCULADOS                            │
├──────────────────────────────────────────────────────┤
│                                                      │
│  ● whatsapp   ● telegram   ● email                   │  ← chips inline
│                                                      │
└──────────────────────────────────────────────────────┘
```

**Contenedor de chips:**
```jsx
className="flex flex-wrap gap-2 px-4 py-3"
```

**Chip de canal (reutiliza CHANNEL_META de Inbox.jsx — no redefinir):**
```jsx
// canal activo (coincide con conversation.channel):
className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium
            ${meta.color} ring-1 ring-current ring-opacity-30`}
// Dot indicador en canal activo:
<span className="w-1.5 h-1.5 rounded-full bg-current opacity-70" />

// canal vinculado pero no activo:
className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium
            ${meta.color} opacity-60`}
```

**Estado vacío:**
```jsx
<p className="text-xs text-slate-500 px-4 py-3">Sin canales vinculados</p>
```

**Estado cargando:** Un solo chip skeleton:
```jsx
<div className="flex gap-2 px-4 py-3">
  <div className="h-6 w-20 rounded-full bg-slate-700 animate-pulse" />
  <div className="h-6 w-20 rounded-full bg-slate-700 animate-pulse" />
</div>
```

---

### Sección C — Historial de conversaciones

**Endpoint:** `GET /api/contacts/:id/conversations` con `limit=3`, excluir la conversación activa

**Layout:**
```
┌──────────────────────────────────────────────────────┐
│ [MessageSquare] HISTORIAL                       (7)  │  ← total en ml-auto
├──────────────────────────────────────────────────────┤
│                                                      │
│  ● Hola, necesito ayuda con mi pedi...               │  ← conversación previa
│    12 Mar 2025 · Cerrada                             │
│                                                      │
│  ● Mi factura tiene un error...                      │
│    05 Feb 2025 · Resuelta                            │
│                                                      │
│  ● [item activo resaltado con borde izquierdo]       │
│                                                      │
└──────────────────────────────────────────────────────┘
```

**Item de historial — estado normal:**
```jsx
className="flex items-start gap-2.5 px-4 py-2.5 cursor-pointer
           hover:bg-slate-700/50 transition-colors duration-100"
// Primera línea: className="text-xs text-slate-300 truncate"
// Segunda línea: className="flex items-center gap-1.5 mt-0.5"
//   timestamp:   className="text-xs text-slate-500"
//   badge estado: mismo statusColors del sistema de diseño
```

**Item activo (la conversación actualmente abierta en el chat):**
```jsx
className="flex items-start gap-2.5 px-4 py-2.5 cursor-pointer
           bg-indigo-600/10 border-l-2 border-indigo-500
           hover:bg-indigo-600/15 transition-colors duration-100"
```

**StatusDot (w-2 h-2) — colores por estado:**
```jsx
// open      → bg-blue-400
// pending   → bg-amber-400
// closed    → bg-emerald-400
// resolved  → bg-emerald-400
// escalated → bg-red-400
className="w-2 h-2 rounded-full shrink-0 mt-1"
```

**Estado vacío:**
```jsx
<p className="text-xs text-slate-500 px-4 py-3">Sin conversaciones previas</p>
```

**Estado cargando (skeleton x3):**
```jsx
<div className="flex items-start gap-2.5 px-4 py-2.5">
  <div className="w-2 h-2 rounded-full bg-slate-700 animate-pulse shrink-0 mt-1" />
  <div className="flex flex-col gap-1.5 flex-1">
    <div className="h-3 w-full rounded bg-slate-700 animate-pulse" />
    <div className="h-2 w-20 rounded bg-slate-700 animate-pulse" />
  </div>
</div>
```

---

### Sección D — Etiquetas del contacto

**Fuente:** Estado local de `Inbox.jsx` — `conversationTags` (ya cargados, no requiere fetch extra)

**Layout:**
```
┌──────────────────────────────────────────────────────┐
│ [Tag] ETIQUETAS                                       │
├──────────────────────────────────────────────────────┤
│                                                      │
│  [venta]  [premium]  [soporte-técnico]               │  ← chips clickeables
│                      ↑ hover: "Filtrar por esta etiqueta"
│                                                      │
└──────────────────────────────────────────────────────┘
```

**Contenedor:**
```jsx
className="flex flex-wrap gap-2 px-4 py-3"
```

**Chip de tag (usa el color del tag, mismo patrón del ChatPanel del Inbox actual):**
```jsx
// tag.color viene de la DB — puede ser cualquier hex
<button
  key={tag.id}
  title="Filtrar por esta etiqueta"
  onClick={() => onFilterByTag(tag.id)}
  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium
             cursor-pointer transition-opacity duration-150 hover:opacity-80"
  style={{
    backgroundColor: `${tag.color || '#6B7280'}30`,
    color: tag.color || '#9CA3AF',
    border: `1px solid ${tag.color || '#6B7280'}60`,
  }}
>
  {tag.name}
</button>

// Tag con filtro activo (activeTagFilter === tag.id):
style={{
  backgroundColor: `${tag.color || '#6B7280'}50`,  // ← más opaco que el normal
  color: tag.color || '#9CA3AF',
  border: `1px solid ${tag.color || '#6B7280'}`,    // ← borde más sólido
}}
```

**Estado vacío:**
```jsx
<p className="text-xs text-slate-500 px-4 py-3">Sin etiquetas</p>
```

---

### Sección E — Notas internas del agente

**Fuente:** `contact.notes` via `GET /api/contacts/:id` + `PATCH /api/contacts/:id { notes }`

**Layout:**
```
┌──────────────────────────────────────────────────────┐
│ [StickyNote] NOTAS INTERNAS                           │
├──────────────────────────────────────────────────────┤
│                                                      │
│  ┌──────────────────────────────────────────────┐   │
│  │ Escribe notas internas sobre este contacto...│   │  ← min-h-[80px]
│  │                                              │   │
│  └──────────────────────────────────────────────┘   │
│                                         Guardando... │  ← estado a la derecha
│                                                      │
└──────────────────────────────────────────────────────┘
```

**Wrapper de la sección:**
```jsx
className="px-4 py-3 space-y-2"
```

**Textarea:**
```jsx
<textarea
  value={notes}
  onChange={(e) => { setNotes(e.target.value); triggerNoteSave(e.target.value); }}
  disabled={!contactId}
  placeholder={contactId
    ? "Escribe notas internas sobre este contacto..."
    : "Vincula un contacto para agregar notas"}
  className="w-full bg-slate-900/60 border border-slate-600 rounded-lg
             px-3 py-2 text-sm text-slate-200 placeholder-slate-600
             focus:outline-none focus:ring-1 focus:ring-indigo-500
             focus:border-indigo-500 resize-none min-h-[80px] max-h-[160px]
             disabled:opacity-40 disabled:cursor-not-allowed"
/>
```

**Indicador de estado (debajo del textarea, alineado a la derecha):**
```jsx
<div className="text-right h-4">
  {noteSaveStatus === 'saving' && (
    <span className="text-xs text-slate-500">Guardando...</span>
  )}
  {noteSaveStatus === 'saved' && (
    <span className="text-xs text-emerald-500">Guardado</span>
  )}
  {noteSaveStatus === 'error' && (
    <span className="text-xs text-red-400">Error al guardar</span>
  )}
  {/* 'idle' → div vacío — el h-4 evita layout shift */}
</div>
```

**Lógica de debounce (dentro del componente):**
```js
// Call this on every keystroke — no explicit "Guardar" button
const triggerNoteSave = useCallback(
  debounce(async (value) => {
    if (!contactId) return;
    setNoteSaveStatus('saving');
    try {
      await contactsService.updateContact(contactId, { notes: value });
      setNoteSaveStatus('saved');
      setTimeout(() => setNoteSaveStatus('idle'), 2000);
    } catch {
      setNoteSaveStatus('error');
    }
  }, 1000),
  [contactId]
);
```

---

### Sección F — Métricas rápidas

**Endpoint:** `GET /api/contacts/:id/stats`

**Layout:**
```
┌──────────────────────────────────────────────────────┐
│ [BarChart2] MÉTRICAS                                  │
├──────────────────────────────────────────────────────┤
│                                                      │
│  ┌─────────────────┐  ┌─────────────────┐           │
│  │ [MessageSquare] │  │ [CheckCircle2]  │           │
│  │ 24              │  │ 18              │           │
│  │ Conversaciones  │  │ Resueltas       │           │
│  └─────────────────┘  └─────────────────┘           │
│  ┌─────────────────┐  ┌─────────────────┐           │
│  │ [Clock]         │  │ [Activity]      │           │
│  │ 12 min          │  │ hace 2h         │           │
│  │ Tiempo promedio │  │ Última actividad│           │
│  └─────────────────┘  └─────────────────┘           │
│                                                      │
└──────────────────────────────────────────────────────┘
```

**Grid contenedor:**
```jsx
className="grid grid-cols-2 gap-2 px-4 py-3"
```

**Celda de métrica:**
```jsx
className="bg-slate-900/50 rounded-lg p-2.5 flex flex-col gap-0.5"
// Icono: size={12} className="text-slate-500 mb-0.5"
// Valor: className="text-lg font-bold text-slate-100 leading-none"
// Label: className="text-xs text-slate-500 leading-tight"
```

**Campos y fuente de datos:**

| Celda | Valor | Icono lucide | Fallback |
|---|---|---|---|
| Conversaciones totales | `stats.totalConversations` | `MessageSquare` | `—` |
| Resueltas | `stats.resolvedConversations` | `CheckCircle2` | `—` |
| Tiempo prom. respuesta | `stats.avgResponseTimeMinutes + " min"` | `Clock` | `—` |
| Última actividad | `formatRelative(stats.lastActivityAt)` | `Activity` | `"Sin actividad"` |

**Estado cargando (4 celdas skeleton):**
```jsx
// Repetir x4 en el grid
<div className="bg-slate-900/50 rounded-lg p-2.5">
  <div className="h-6 w-8 rounded bg-slate-700 animate-pulse" />
  <div className="h-2 w-16 rounded bg-slate-700 animate-pulse mt-1.5" />
</div>
```

**Si `contactStats` es null y no está cargando:** ocultar la sección F completa — no mostrar celdas vacías ni el header de sección.
```jsx
{contactStats && (
  <SectionMetrics stats={contactStats} loading={loadingStats} />
)}
```

---

## 3. Estados del panel — árbol de decisión

```
ContactContextPanel recibe props
       │
       ├─ isVisible === false
       │      └─ return null  (en tablet cuando está colapsado)
       │
       ├─ conversationId === null
       │      └─ Estado vacío A: "Selecciona una conversación"
       │           Icono: User size={32} className="text-slate-600"
       │           Texto: text-sm text-slate-500 text-center
       │
       ├─ contactId === null (conversación sin contacto en CRM)
       │      └─ Estado vacío B: "Sin contacto vinculado"
       │           Icono: UserX size={32} className="text-slate-600"
       │           Texto: text-sm text-slate-500 text-center leading-relaxed
       │           CTA: botón "Vincular contacto"
       │                bg-indigo-600 hover:bg-indigo-500 — pendiente de implementar
       │
       └─ contactId existe
              ├─ loadingContact === true → skeletons en Sección A
              ├─ errorContact !== null  → mensaje de error en lugar de Sección A
              └─ datos cargados         → render normal de las 6 secciones
```

**Mensaje de error en Sección A:**
```jsx
<div className="flex items-center gap-2 px-4 py-3">
  <AlertCircle size={14} className="text-red-400 shrink-0" />
  <p className="text-xs text-red-400">No se pudo cargar el contacto</p>
</div>
```

**Estado vacío A (sin conversación seleccionada):**
```jsx
<div className="flex flex-col items-center justify-center h-full gap-3 px-6">
  <User size={32} className="text-slate-600" />
  <p className="text-sm text-slate-500 text-center leading-relaxed">
    Selecciona una conversación para ver el contexto del contacto
  </p>
</div>
```

**Estado vacío B (sin contacto vinculado):**
```jsx
<div className="flex flex-col items-center justify-center h-full gap-4 px-6">
  <UserX size={32} className="text-slate-600" />
  <p className="text-sm text-slate-500 text-center leading-relaxed">
    Esta conversación no tiene un contacto vinculado en el CRM
  </p>
  <button
    className="bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-2
               rounded-lg font-medium text-sm transition-colors duration-150"
    disabled  // pendiente: abre modal de búsqueda (fuera de scope ARQU-03)
  >
    Vincular contacto
  </button>
</div>
```

---

## 4. Comportamiento responsive — 3 breakpoints

### >= 1280px (desktop amplio) — los 3 paneles coexisten

```
ConversationList (280px) | ChatPanel (flex-1) | ContactContextPanel (320px)
```

- `ContactContextPanel` se renderiza con `className="... hidden xl:flex"`.
- Siempre visible aunque no haya conversación seleccionada (muestra estado vacío A).
- No hay botón de toggle — el panel no se puede cerrar en este breakpoint.
- El botón `X` del PanelHeader lleva `className="... lg:hidden"` — no aparece en xl.

### 1024px - 1279px (tablet landscape) — panel colapsado por defecto

```
ConversationList (280px) | ChatPanel (flex-1) | [toggle en borde del chat]
```

El panel derecho NO hace shrink del ChatPanel cuando se abre. Se superpone con z-index.

**Estado colapsado (por defecto):**
```jsx
// Toggle button — posición absoluta en el borde derecho del ChatPanel
// ChatPanel necesita position: relative
<button
  onClick={() => setContextPanelOpen(true)}
  aria-label="Abrir panel de contacto"
  className="absolute right-0 top-1/2 -translate-y-1/2 z-10
             flex items-center justify-center
             w-6 h-12 bg-slate-700 hover:bg-slate-600
             border border-slate-600 border-r-0
             rounded-l-lg cursor-pointer transition-colors duration-150
             hidden lg:flex xl:hidden"
>
  <ChevronLeft size={14} className="text-slate-400" />
</button>
```

**Estado expandido (panel sobre el chat):**
```jsx
// ContactContextPanel con posición absoluta
<div className={`fixed right-0 top-[64px] bottom-0 w-[320px] bg-slate-800
                border-l border-slate-700 z-20 flex flex-col shadow-xl
                hidden lg:flex xl:hidden
                ${contextPanelOpen ? 'translate-x-0' : 'translate-x-full'}`}
     style={{ transition: 'transform 200ms ease-out' }}
>
  <ContactContextPanel
    isVisible={contextPanelOpen}
    onClose={() => setContextPanelOpen(false)}
    ...
  />
</div>

// Toggle button cambia icono cuando está abierto
<ChevronRight size={14} className="text-slate-400" />
aria-label="Cerrar panel de contacto"
```

**top-[64px]:** altura del header global (h-16 = 64px). El panel no cubre el header.

### < 1024px (móvil y tablet portrait) — drawer desde la derecha

```
[ConversationList ← no visible si hay selección] | [ChatPanel full-width]
                                                           ↑ botón Info en header del chat
```

**Botón Info en la toolbar del ConversationHeader (solo < 1024px):**
```jsx
<button
  onClick={() => setDrawerOpen(true)}
  aria-label="Ver contexto del contacto"
  className="p-1.5 rounded-lg hover:bg-slate-700 text-slate-400 hover:text-slate-200
             transition-colors duration-150 lg:hidden"
>
  <Info size={18} />
</button>
```

**Drawer:**
```jsx
{/* Overlay — toca para cerrar */}
{drawerOpen && (
  <div
    className="fixed inset-0 bg-black/60 z-40 lg:hidden"
    onClick={() => setDrawerOpen(false)}
  />
)}

{/* Drawer panel */}
<div
  className={`fixed right-0 top-0 bottom-0 w-[320px] bg-slate-800
              border-l border-slate-700 z-50 flex flex-col
              shadow-2xl lg:hidden`}
  style={{
    transform: drawerOpen ? 'translateX(0)' : 'translateX(100%)',
    transition: 'transform 200ms ease-out',
  }}
>
  <ContactContextPanel
    isVisible={drawerOpen}
    onClose={() => setDrawerOpen(false)}
    conversationId={selectedConversation?.id}
    contactId={selectedConversation?.contactId}
    ...
  />
</div>
```

**El botón X del PanelHeader cierra el drawer.** En este breakpoint sí es visible (no lleva `lg:hidden` porque `ContactContextPanel` ya está dentro del drawer que es `lg:hidden`).

**El drawer cubre el header global** (top-0) a diferencia del panel de tablet (top-[64px]) — en móvil el espacio es más limitado y el overlay negro cubre todo.

---

## 5. Paleta de colores aplicada

```
Fondo del panel:        bg-slate-800
Borde del panel:        border-slate-700
Header de sección:      border-slate-700/50  (más suave — no dominante)
Hover de items:         hover:bg-slate-700/50
Texto principal:        text-slate-100
Texto secundario:       text-slate-300
Texto muted:            text-slate-400 / text-slate-500
Iconos de sección:      text-slate-500
Acción activa:          indigo-600 / indigo-500 (hover)
Item historial activo:  bg-indigo-600/10 + border-l-2 border-indigo-500
Input textarea:         bg-slate-900/60 + border-slate-600
Focus input:            ring-indigo-500 + border-indigo-500
Skeleton:               bg-slate-700 animate-pulse
Métricas fondo:         bg-slate-900/50
```

**Mapa de colores semánticos:**

| Concepto | Clase Tailwind |
|---|---|
| Estado abierto/open | `text-blue-400` / `bg-blue-400` |
| Estado cerrado/resolved | `text-emerald-400` / `bg-emerald-400` |
| Estado pendiente | `text-amber-400` / `bg-amber-400` |
| Error / escalado | `text-red-400` / `bg-red-400` |
| Guardado con éxito | `text-emerald-500` |
| Error de guardado | `text-red-400` |
| Guardando | `text-slate-500` |

**Nota de migración:** El Inbox.jsx actual usa algunas clases `gray-*` y `green-*` en `STATUS_META` y `CHANNEL_META`. Al tocar esas secciones en el mismo PR, migrar a `slate-*` e `indigo-*` según la paleta oficial (FRONT-08 ya definido). El `ContactContextPanel` nuevo NUNCA debe usar `gray-*` ni `blue-*` legacy.

---

## 6. Flujo de carga de datos

```
1. Usuario hace click en una conversación de la lista
   → Inbox.jsx: setSelectedConversation(conv)
   → ContactContextPanel recibe el nuevo conversationId + contactId via props

2. ContactContextPanel detecta cambio en contactId (useEffect)
   → Si contactId es null: mostrar estado vacío B, detener
   → Si contactId existe:
       a. setLoadingContact(true)
       b. Promise.all([
            contactsService.getContact(contactId),           → sección A
            contactsService.getContactChannels(contactId),   → sección B
            contactsService.getContactConversations(contactId, { limit: 3, exclude: conversationId }),  → sección C
          ])
       c. setLoadingContact(false)
       d. Render de secciones A, B, C con datos

3. En paralelo (fetch independiente — no bloquea el render de A, B, C):
   → setLoadingStats(true)
   → contactsService.getContactStats(contactId)             → sección F
   → setLoadingStats(false)

4. Notas (contactData.notes): ya llegan en el fetch del paso 2a — no fetch extra

5. Etiquetas (sección D): ya están en el estado de Inbox.jsx (conversationTags) — no fetch extra

6. Si el usuario cambia de conversación mientras carga:
   → La variable cancelled = true (cleanup del useEffect) previene setState tardío
```

---

## 7. Interacciones — comportamiento exacto

### Click en conversación del historial

```
1. Usuario hace click en item de sección C
2. onNavigateToConversation(conv.id) llama al callback en Inbox.jsx
3. Inbox.jsx busca la conversación en el array local:
     const target = conversations.find(c => c.id === conv.id)
4a. Si existe: setSelectedConversation(target)  → sin fetch
4b. Si no existe en el array:
     const result = await chatService.getConversation(conv.id)
     setSelectedConversation(result)
5. El ContactContextPanel detecta el nuevo conversationId → recarga datos
6. Sin navegación React Router — solo estado local
```

### Click en tag (filtro de lista)

```
1. Usuario hace click en chip de tag en sección D
2. Si activeTagFilter !== tag.id:
     onFilterByTag(tag.id) → Inbox.jsx activa el filtro
     El chip queda visualmente resaltado (más opacidad, borde sólido)
3. Si activeTagFilter === tag.id (click en el mismo tag):
     onFilterByTag(null) → Inbox.jsx desactiva el filtro
     El chip vuelve al estilo normal
4. El filtro por tag se aplica como condición AND sobre los FilterTabs existentes
   (no los reemplaza — son dimensiones ortogonales)
```

### Guardado de notas (flujo completo)

```
1. Usuario escribe en textarea → onChange dispara triggerNoteSave(value)
2. Estado visual: 'idle' (sin cambios visibles)
3. Debounce 1000ms sin más keystrokes
4. setNoteSaveStatus('saving') → "Guardando..." aparece debajo del textarea
5. PATCH /api/contacts/:id { notes: value }
6a. Éxito → setNoteSaveStatus('saved') → "Guardado" en emerald-500
           → setTimeout 2000ms → setNoteSaveStatus('idle') → texto desaparece
6b. Error  → setNoteSaveStatus('error') → "Error al guardar" en red-400
           → permanece hasta el próximo keystroke
7. Limpieza al desmontar: clearTimeout del debounce — no enviar si el componente ya cerró
```

---

## 8. Lo que el frontend-dev NO debe decidir

1. **Orden de secciones:** A → B → C → D → E → F — no reordenar. El orden responde a frecuencia de consulta del agente.
2. **Las notas NO tienen botón "Guardar"** — el guardado es 100% automático con debounce de 1000ms. No agregar botón.
3. **En desktop (>= 1280px) el panel siempre es visible** — muestra estado vacío A cuando no hay conversación seleccionada, pero no desaparece.
4. **En tablet (1024-1279px) el panel se superpone** — no hace shrink del ChatPanel. Z-index: panel = 20, overlay = ninguno (no hay overlay en tablet).
5. **Los colores de canal** (chips en sección B) deben venir del mismo objeto `CHANNEL_META` ya definido en `Inbox.jsx`. No redefinir los colores.
6. **La navegación desde el historial** NO usa `useNavigate()` de React Router — solo `setSelectedConversation` en Inbox.jsx via callback.
7. **El loading de stats (sección F) es independiente** del loading del contacto — se puede mostrar primero A, B, C, D mientras F aún carga.
8. **Si `contactStats` es null**, suprimir la sección F completa (incluyendo el header de sección). No mostrar celdas vacías.
9. **El textarea de notas** nunca tiene modo "ver / editar" — siempre es editable. El `disabled` solo aplica cuando `contactId` es null.
10. **La sección D (etiquetas)** no hace fetch propio — consume el estado `conversationTags` ya disponible en Inbox.jsx. Si Inbox.jsx no lo pasa, la sección muestra estado vacío.

---

## 9. Accesibilidad

- **Contraste:** todos los textos en `text-slate-300` sobre `bg-slate-800` cumplen 4.5:1. Los textos `text-slate-500` sobre `bg-slate-900/50` están al límite — usarlos solo para información secundaria (labels de métricas, timestamps), nunca para información primaria.
- **Tab order:** PanelHeader → Sección A (no interactiva) → Sección B (chips de canal, no clickeables actualmente) → Sección C (items de historial, `tabIndex={0}` + `onKeyDown` para Enter) → Sección D (chips de tag, botones nativos) → Sección E (textarea) → Sección F (no interactiva).
- **Aria labels:**
  - Botón cerrar: `aria-label="Cerrar panel de contacto"`
  - Toggle de tablet: `aria-label="Abrir panel de contacto"` / `"Cerrar panel de contacto"`
  - Botón Info en móvil: `aria-label="Ver contexto del contacto"`
  - Items del historial: `aria-label={`Ver conversación del ${formatDate(conv.createdAt)}`}`
  - Chips de tag: `title="Filtrar por esta etiqueta"` (ya especificado en el chip)
- **Drawer en móvil:** cuando el drawer se abre, el foco debe moverse al botón X del PanelHeader. Usar `useEffect` con `ref` al botón X para `focus()` al abrir.
- **Textarea:** la etiqueta es implícita via el `placeholder`. Agregar `aria-label="Notas internas del agente"` para lectores de pantalla.
- **Skeleton:** los contenedores skeleton deben tener `aria-busy="true"` en el wrapper de cada sección mientras carga.

---

## 10. Criterio de "done" — checklist sin ambigüedad

El componente `ContactContextPanel` está listo para marcar como completo cuando pase todos los items siguientes:

- [ ] **D-01** — El panel derecho es visible en viewports >= 1280px sin ninguna acción del usuario. Al recargar la página sin conversación seleccionada, muestra el estado vacío A (icono `User` + texto "Selecciona una conversación...").
- [ ] **D-02** — Al seleccionar una conversación con `contactId` válido, las secciones A, B y C cargan sus datos en < 800ms en red local y muestran skeletons durante la carga. La sección F carga de forma independiente y puede aparecer después.
- [ ] **D-03** — Al seleccionar una conversación sin `contactId` (null), el panel muestra el estado vacío B (icono `UserX` + texto + botón "Vincular contacto" deshabilitado).
- [ ] **D-04** — Los chips de canal en la sección B usan exactamente el mismo objeto `CHANNEL_META` de `Inbox.jsx`. El canal activo tiene el indicador visual (ring + dot). Verificar con una conversación de WhatsApp y una de Telegram.
- [ ] **D-05** — Al escribir en el textarea de notas y dejar de escribir por 1 segundo, el texto "Guardando..." aparece. Tras la respuesta exitosa, aparece "Guardado" en verde y desaparece a los 2 segundos. Verificar con DevTools → Network → throttle a "Slow 4G".
- [ ] **D-06** — Al hacer click en un item del historial (sección C), la conversación activa en el ChatPanel cambia sin recargar la página. El item clickeado recibe el estilo de "conversación activa" (borde izquierdo indigo) si es la que está abierta.
- [ ] **D-07** — Al hacer click en un tag (sección D), la lista izquierda de conversaciones se filtra mostrando solo las que tienen ese tag. Un segundo click en el mismo tag desactiva el filtro. El chip del tag activo tiene mayor opacidad/borde más sólido.
- [ ] **D-08** — En viewport 1024-1279px (tableta): el panel está colapsado por defecto. El toggle `ChevronLeft` en el borde del ChatPanel lo expande. El panel se superpone sobre el ChatPanel sin cambiar su ancho. El botón X del panel lo cierra.
- [ ] **D-09** — En viewport < 1024px (móvil): el panel no está en el DOM hasta que el usuario presiona el botón `Info` en el header del chat. El drawer aparece desde la derecha con transición de 200ms. El overlay negro cierra el drawer al hacer click.
- [ ] **D-10** — Si la API `GET /api/contacts/:id` devuelve error (simular con DevTools → Network → Block), la sección A muestra el icono `AlertCircle` y el texto "No se pudo cargar el contacto" en `text-red-400`. El resto del panel (B, C, D, E, F) no se renderiza. No hay pantalla en blanco.

---

## Referencias de implementación

- `frontend/src/components/Inbox.jsx` — estado base, `CHANNEL_META`, `FilterTabs`, lógica de conversaciones
- `frontend/src/components/ContactContextPanel.jsx` — archivo nuevo a crear
- `docs/guides/FRONTEND_GUIDE.md` línea 821 — spec técnico complementario a este documento
- `GET /api/contacts/:id` — datos del contacto incluyendo `notes`
- `GET /api/contacts/:id/channels` — canales vinculados
- `GET /api/contacts/:id/conversations` — historial (pasar `?limit=3&exclude=conversationId`)
- `GET /api/contacts/:id/stats` — métricas (fetch separado, no bloquea el render)
- `PATCH /api/contacts/:id` — actualizar notas `{ notes: string }`
