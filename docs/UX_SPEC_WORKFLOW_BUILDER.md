# UX Spec — Workflow Builder Visual

> **Versión:** 1.0  
> **Fecha:** 2026-06-24  
> **Diseñador:** Senior Product Designer CONNEX  
> **Componente que reemplaza:** `WorkflowModal` en `frontend/src/components/Workflows.jsx`  
> **Consumidor de este spec:** agente `frontend--dev--connex`

---

## Objetivo UX

Permitir al agente crear y editar automatizaciones "si X entonces Y" en menos de 30 segundos, con claridad visual sobre qué dispara el workflow y qué acción ejecuta — sin ambigüedad sobre si está configurado correctamente antes de guardar.

---

## Decisión de implementación: layout vertical con cards conectadas

### Por qué NO canvas SVG libre

Sin librería de drag-and-drop (react-flow, @xyflow/react, etc.) instalada, implementar un canvas libre requeriría:
- Gestión manual de posicionamiento con `transform: translate()`
- Detección de hits para selección de nodos
- Renderizado SVG manual de conexiones con cálculo de puntos Bezier
- Scroll y zoom propios

Eso es 400+ líneas de infraestructura que no resuelven ningún problema de negocio. El backend soporta exactamente 1 trigger + 1 acción por workflow. Un canvas libre resolvería N nodos encadenados, que no existe en el contrato actual.

### La alternativa correcta: layout vertical lineal

```
[ TRIGGER NODE ]
       │
  conector visual (línea + ícono)
       │
[ ACTION NODE ]
```

Dos cards en columna con una línea vertical de conexión entre ellas. Cada card es clickeable para configurar su contenido en un panel lateral (right panel). Este patrón es idéntico al que usa Intercom, HubSpot y Zapier para flujos de 2 pasos.

**Ventajas:**
- Zero dependencias nuevas
- Completamente implementable con Tailwind + React state
- Consistente con el design system existente (cards bg-slate-800)
- El conector visual entre nodos se hace con un div de borde izquierdo y pseudoelemento

**Cuándo migrar a canvas libre:** cuando el backend soporte N acciones encadenadas (Fase 4+). En ese momento evaluar `@xyflow/react`.

---

## Layout del builder completo

El builder reemplaza el `WorkflowModal` actual. Se abre como una **vista de pantalla completa superpuesta** (overlay fullscreen), no como modal centrado pequeño. Esto da espacio al canvas y al panel lateral.

```
┌─────────────────────────────────────────────────────────────────────────┐
│ BUILDER HEADER (h-14, bg-slate-900, border-b border-slate-700)          │
│  [← Volver]  [Input: nombre del workflow............]  [Guardar] [X]    │
├──────────────────────────────┬──────────────────────────────────────────┤
│  CANVAS (flex-1, center)     │  PROPERTIES PANEL (w-80, bg-slate-800)  │
│  bg-slate-900                │  border-l border-slate-700              │
│                              │                                          │
│   ┌──────────────────────┐   │  [Aparece cuando hay nodo seleccionado]  │
│   │  TRIGGER NODE        │   │                                          │
│   │  (w-72, bg-slate-800)│   │  Título del panel:                       │
│   └──────────┬───────────┘   │  "Configurar Trigger" o                  │
│              │               │  "Configurar Acción"                     │
│           [─●─]              │                                          │
│              │               │  Campos dinámicos según tipo             │
│   ┌──────────▼───────────┐   │  seleccionado                            │
│   │  ACTION NODE         │   │                                          │
│   │  (w-72, bg-slate-800)│   │  [Botón: Aplicar cambios]                │
│   └──────────────────────┘   │                                          │
│                              │  [Estado vacío del panel]:               │
│   [estado: sin nodo sel.]    │  "Selecciona un nodo para configurarlo"  │
│                              │                                          │
├──────────────────────────────┴──────────────────────────────────────────┤
│ BUILDER FOOTER (h-10, bg-slate-900, border-t border-slate-700)          │
│  Toggle: [●] Activo desde el inicio                  [Cancelar]        │
└─────────────────────────────────────────────────────────────────────────┘
```

**Dimensiones:**
- Overlay: `fixed inset-0 z-50 bg-slate-900 flex flex-col`
- Header: `h-14 flex items-center px-6 gap-4 border-b border-slate-700 shrink-0`
- Body: `flex-1 flex overflow-hidden`
- Canvas: `flex-1 flex items-center justify-center p-8 overflow-auto`
- Properties panel: `w-80 bg-slate-800 border-l border-slate-700 flex flex-col overflow-y-auto shrink-0`
- Footer: `h-10 flex items-center px-6 gap-4 border-t border-slate-700 shrink-0`

---

## Especificación del Builder Header

### WorkflowBuilderHeader

**Clases del contenedor:**
```
h-14 flex items-center gap-4 px-6 bg-slate-900 border-b border-slate-700 shrink-0
```

**Elementos (izquierda a derecha):**

1. **Botón volver:** `flex items-center gap-1.5 text-slate-400 hover:text-slate-100 text-sm transition-colors duration-150`
   - Ícono: `ChevronLeft` size 16
   - Texto: "Volver"
   - Acción: Si hay cambios sin guardar, muestra `ConfirmModal` preguntando si descarta. Si no hay cambios, cierra directo.

2. **Divisor vertical:** `h-5 w-px bg-slate-700`

3. **Input nombre del workflow (flex-1):**
   ```
   flex-1 bg-transparent border-none outline-none text-slate-100 font-medium text-base
   placeholder-slate-500 focus:ring-0
   ```
   - Placeholder: "Nombre del workflow"
   - Sin borde visible en reposo — se comporta como texto editable inline
   - Al hacer focus: aparece `ring-1 ring-indigo-500 rounded px-2 -mx-2` para indicar que está editable
   - Maxlength: 80 caracteres

4. **Badge de estado del workflow** (solo en modo edición de workflow existente):
   - Activo: `inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-400`
   - Inactivo: `inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-slate-500/10 text-slate-400`

5. **Botón Guardar:**
   ```
   bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-2 rounded-lg font-medium text-sm
   transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed
   flex items-center gap-2
   ```
   - Estado normal: "Guardar"
   - Estado guardando: ícono `Loader` size 14 `animate-spin` + "Guardando..."
   - Deshabilitado cuando: nombre vacío, o trigger no configurado, o acción no configurada

6. **Botón cerrar (X):**
   ```
   p-1.5 rounded hover:bg-slate-700 text-slate-400 hover:text-slate-100 transition-colors duration-150
   ```
   - Ícono: `X` size 18
   - Mismo comportamiento que "Volver": confirmar si hay cambios sin guardar

---

## Especificación de Nodos

### Estructura base de nodo

```
┌──────────────────────────────────────────┐
│  [ícono tipo]  ETIQUETA TIPO    [status] │  ← header del nodo (h-10)
├──────────────────────────────────────────┤
│                                          │
│  Contenido configurado / vacío           │  ← body del nodo
│                                          │
└──────────────────────────────────────────┘
```

**Clases del nodo (contenedor):**
```
w-72 bg-slate-800 rounded-xl border-2 cursor-pointer
transition-all duration-150 select-none
```

**Estados del nodo:**

| Estado | Clases del borde | Descripción |
|---|---|---|
| Normal vacío | `border-slate-700` | Nodo sin configurar |
| Normal configurado | `border-slate-600` | Nodo con datos completos |
| Seleccionado | `border-indigo-500 shadow-lg shadow-indigo-500/10` | Panel lateral abierto para este nodo |
| Error | `border-red-500/60` | Campo requerido faltante (al intentar guardar) |
| Hover | `hover:border-slate-500` | Solo en estado no-seleccionado |

**Header del nodo:**
```
flex items-center gap-2.5 px-4 py-3 rounded-t-xl
```

**Body del nodo:**
```
px-4 py-3 border-t border-slate-700
```

---

### TriggerNode — Nodo de Disparador

**Header:**
- Fondo header: `bg-slate-700/40`
- Ícono: `Zap` size 14, `text-amber-400`
- Etiqueta fija: `text-xs font-semibold text-slate-400 uppercase tracking-wide` → "TRIGGER"
- Badge tipo (aparece cuando está configurado): badge `bg-amber-500/10 text-amber-400 text-xs px-2 py-0.5 rounded-full`

**Íconos por tipo de trigger:**

| triggerType | Ícono lucide-react | Color |
|---|---|---|
| keyword | `MessageSquare` | `text-amber-400` |
| channel | `Wifi` | `text-blue-400` |
| all | `Globe` | `text-violet-400` |

**Estado vacío (sin configurar):**
```jsx
<div className="text-slate-500 text-sm flex items-center gap-2 py-1">
  <Plus size={14} />
  <span>Selecciona qué dispara este workflow</span>
</div>
```

**Estado configurado — keyword:**
```jsx
<div className="space-y-1">
  <p className="text-xs text-slate-400 uppercase tracking-wide">Palabra clave</p>
  <p className="text-sm text-slate-100 font-medium">"{triggerValue}"</p>
</div>
```

**Estado configurado — channel:**
```jsx
<div className="space-y-1">
  <p className="text-xs text-slate-400 uppercase tracking-wide">Canal</p>
  <p className="text-sm text-slate-100 font-medium capitalize">{triggerValue}</p>
</div>
```

**Estado configurado — all:**
```jsx
<div>
  <p className="text-sm text-slate-300">Todos los mensajes entrantes</p>
</div>
```

**Estado error** (al intentar guardar con trigger vacío):
- Borde del nodo: `border-red-500/60`
- Texto de error debajo del body del nodo:
  ```
  text-xs text-red-400 mt-1.5 flex items-center gap-1
  ```
  Texto: "Configura el trigger antes de guardar"

---

### ConnectorLine — Línea de conexión entre nodos

```jsx
<div className="flex flex-col items-center py-1">
  {/* vertical line */}
  <div className="w-px h-6 bg-slate-600" />
  {/* connector dot with arrow */}
  <div className="w-6 h-6 rounded-full bg-slate-700 border border-slate-600 flex items-center justify-center">
    <ArrowDown size={12} className="text-slate-400" />
  </div>
  {/* vertical line */}
  <div className="w-px h-6 bg-slate-600" />
</div>
```

No es interactivo. Es puramente decorativo/estructural.

---

### ActionNode — Nodo de Acción

**Header:**
- Fondo header: `bg-slate-700/40`
- Ícono: `PlayCircle` size 14, `text-indigo-400`
- Etiqueta fija: `text-xs font-semibold text-slate-400 uppercase tracking-wide` → "ACCIÓN"
- Badge tipo (cuando está configurado): badge `bg-indigo-500/10 text-indigo-400 text-xs px-2 py-0.5 rounded-full`

**Íconos por tipo de acción:**

| actionType | Ícono lucide-react | Color |
|---|---|---|
| auto_reply | `MessageCircle` | `text-indigo-400` |
| assign | `UserCheck` | `text-emerald-400` |
| tag | `Tag` | `text-violet-400` |

**Estado vacío:**
```jsx
<div className="text-slate-500 text-sm flex items-center gap-2 py-1">
  <Plus size={14} />
  <span>Selecciona qué debe hacer el workflow</span>
</div>
```

**Estado configurado — auto_reply:**
```jsx
<div className="space-y-1">
  <p className="text-xs text-slate-400 uppercase tracking-wide">Mensaje automático</p>
  <p className="text-sm text-slate-100 line-clamp-2">{actionValue}</p>
</div>
```

**Estado configurado — assign:**
```jsx
<div className="space-y-1">
  <p className="text-xs text-slate-400 uppercase tracking-wide">Asignar a</p>
  <p className="text-sm text-slate-100">{actionValue}</p>
</div>
```

**Estado configurado — tag:**
```jsx
<div className="space-y-1">
  <p className="text-xs text-slate-400 uppercase tracking-wide">Etiqueta</p>
  <span className="inline-flex items-center gap-1 text-sm text-violet-300">
    <Tag size={12} />
    {actionValue}
  </span>
</div>
```

**Estado error:** idéntico al TriggerNode pero con texto "Configura la acción antes de guardar"

---

## Especificación del Properties Panel (panel lateral)

El panel tiene `w-80` fijo y siempre está montado. Su contenido cambia según el nodo seleccionado.

### Estado: ningún nodo seleccionado

```
┌──────────────────────────────────────────┐
│  Panel de propiedades                    │  ← título
│                                          │
│  [ícono MousePointer, text-slate-600]    │
│  Selecciona un nodo para configurarlo    │  text-slate-500 text-sm
│                                          │
└──────────────────────────────────────────┘
```

Clases del empty state del panel:
```
flex-1 flex flex-col items-center justify-center gap-3 text-center p-6
```

### Estado: TriggerNode seleccionado

**Header del panel:**
```
flex items-center gap-2.5 px-4 py-4 border-b border-slate-700
```
- Ícono: `Zap` size 16 `text-amber-400`
- Título: `text-sm font-semibold text-slate-100` → "Configurar Trigger"

**Campo 1: Tipo de trigger**

Label: `block text-xs font-medium text-slate-400 uppercase tracking-wide mb-1.5` → "CUANDO..."

Selector visual (NO dropdown nativo — 3 botones tipo tab):

```
┌──────────────┬─────────────┬───────────────┐
│  💬 Palabra  │  📶 Canal   │  🌐 Todos     │
│  clave       │             │  los mens.    │
└──────────────┴─────────────┴───────────────┘
```

Implementación con botones:
```jsx
// Tab no seleccionado
className="flex-1 flex flex-col items-center gap-1.5 px-2 py-2.5 rounded-lg
           bg-slate-700 text-slate-400 text-xs font-medium border border-slate-600
           hover:border-slate-500 hover:text-slate-200 transition-all duration-150 cursor-pointer"

// Tab seleccionado (amber para trigger)
className="flex-1 flex flex-col items-center gap-1.5 px-2 py-2.5 rounded-lg
           bg-amber-500/10 text-amber-400 text-xs font-medium border border-amber-500/40
           transition-all duration-150 cursor-pointer"
```

Los 3 tabs están en `flex gap-2` dentro del panel.

**Campo 2: Valor del trigger** (condicional, oculto si triggerType === 'all')

- Tipo keyword:
  - Label: "Palabra clave"
  - Input text: clases estándar del design system
  - Placeholder: `Ej: precio, horario, soporte`
  - Helper text bajo el input: `text-xs text-slate-500` → "El workflow se activa cuando el mensaje contiene esta palabra"

- Tipo channel:
  - Label: "Canal"
  - Selector visual con 2 opciones (botón tipo chip):
    ```
    // Chip no seleccionado
    "px-3 py-1.5 rounded-lg bg-slate-700 border border-slate-600
     text-sm text-slate-300 hover:border-slate-500 transition-all"
    
    // Chip seleccionado
    "px-3 py-1.5 rounded-lg bg-blue-500/10 border border-blue-500/40
     text-sm text-blue-300 transition-all"
    ```
    Opciones: `[ WhatsApp ]  [ Telegram ]`
    El valor guardado en `triggerValue` es el string "whatsapp" o "telegram".

**Botón "Aplicar"** (fijo en el footer del panel):
```
w-full bg-indigo-600 hover:bg-indigo-500 text-white py-2 rounded-lg
font-medium text-sm transition-colors duration-150 mt-auto
```
Al hacer clic: actualiza el estado local del nodo + deselecciona el nodo (cierra el panel de edición y vuelve al empty state del panel).

### Estado: ActionNode seleccionado

**Header del panel:**
```
flex items-center gap-2.5 px-4 py-4 border-b border-slate-700
```
- Ícono: `PlayCircle` size 16 `text-indigo-400`
- Título: `text-sm font-semibold text-slate-100` → "Configurar Acción"

**Campo 1: Tipo de acción**

Label: `text-xs font-medium text-slate-400 uppercase tracking-wide mb-1.5` → "ENTONCES..."

Selector visual — 3 opciones en columna (no tabs horizontales — el texto de cada opción es más largo):

```
┌──────────────────────────────────────────┐
│  [MessageCircle]  Respuesta automática   │  ← opción 1
├──────────────────────────────────────────┤
│  [UserCheck]      Asignar agente         │  ← opción 2
├──────────────────────────────────────────┤
│  [Tag]            Etiquetar              │  ← opción 3
└──────────────────────────────────────────┘
```

Implementación:
```jsx
// Opción no seleccionada
className="flex items-center gap-3 px-3 py-2.5 rounded-lg
           bg-slate-700/50 text-slate-300 text-sm border border-slate-600
           hover:border-slate-500 hover:text-slate-100 transition-all duration-150 cursor-pointer w-full"

// Opción seleccionada
className="flex items-center gap-3 px-3 py-2.5 rounded-lg
           bg-indigo-500/10 text-indigo-300 text-sm border border-indigo-500/40
           transition-all duration-150 cursor-pointer w-full"
```

Las 3 opciones están en `flex flex-col gap-2`.

**Campo 2: Valor de la acción** (condicional según tipo):

- `auto_reply`:
  - Label: "Mensaje a enviar"
  - Textarea (rows=4): clases estándar del design system con `resize-none`
  - Placeholder: `Hola, gracias por contactarnos. En breve te atendemos...`
  - Counter de caracteres abajo a la derecha: `text-xs text-slate-500` → "{n}/500"
  - Maxlength: 500

- `assign`:
  - Label: "ID del agente"
  - Input text
  - Placeholder: `UUID del agente`
  - Helper: `text-xs text-slate-500` → "Puedes encontrar los IDs en Ajustes → Equipo"
  - Nota de diseño: en Fase 4 este campo se reemplaza por un selector de agentes con nombre. Por ahora el input de texto es correcto dado lo que el backend espera.

- `tag`:
  - Label: "Nombre de la etiqueta"
  - Input text
  - Placeholder: `Ej: urgente, venta, soporte`

**Botón "Aplicar":** idéntico al del trigger node.

---

## Flujo de interacción completo

### Crear workflow nuevo

```
1. Usuario hace clic en "Nuevo workflow"
   → Se monta WorkflowBuilder como overlay fullscreen
   → El canvas muestra TriggerNode (vacío) + ConnectorLine + ActionNode (vacío)
   → El header muestra el input de nombre vacío con placeholder
   → Botón "Guardar" está disabled (nombre vacío + nodos sin configurar)
   → Panel lateral muestra empty state: "Selecciona un nodo para configurarlo"

2. Usuario hace clic en TriggerNode
   → TriggerNode cambia a estado "seleccionado" (borde indigo)
   → Panel lateral muestra "Configurar Trigger" con los 3 tabs de tipo
   → Por defecto el tab "Palabra clave" está activo

3. Usuario selecciona tipo "Palabra clave" y escribe "precio"
   → El tab keyword se resalta
   → Aparece el input de valor
   → Usuario escribe "precio"

4. Usuario hace clic en "Aplicar"
   → TriggerNode se actualiza: muestra badge "Palabra clave" + texto '"precio"'
   → TriggerNode pierde selección (vuelve a estado normal-configurado)
   → Panel lateral vuelve a empty state

5. Usuario hace clic en ActionNode
   → ActionNode cambia a estado "seleccionado"
   → Panel lateral muestra "Configurar Acción" con las 3 opciones en columna

6. Usuario selecciona "Respuesta automática" y escribe el mensaje
   → La opción auto_reply se resalta
   → Aparece el textarea
   → Usuario escribe el mensaje

7. Usuario hace clic en "Aplicar"
   → ActionNode se actualiza con preview del mensaje (line-clamp-2)
   → Panel lateral vuelve a empty state

8. Usuario hace clic en el input del nombre y escribe "Responder preguntas de precio"
   → Botón "Guardar" se habilita (nombre + ambos nodos configurados)

9. Usuario hace clic en "Guardar"
   → Botón entra en estado "Guardando..." con spinner
   → Se llama createWorkflow(form) — no hay optimistic update aquí porque
     el backend asigna el ID
   → Si éxito: el overlay se cierra + la lista de Workflows recarga
   → Si error: el botón vuelve a "Guardar" + aparece banner de error en el
     header con texto del error
```

### Editar workflow existente

```
1. Usuario hace clic en ícono Edit2 en WorkflowCard
   → Se monta WorkflowBuilder con los datos del workflow cargados
   → TriggerNode muestra el trigger configurado (no vacío)
   → ActionNode muestra la acción configurada
   → El input del nombre muestra el nombre existente
   → Badge de estado (activo/inactivo) visible en el header

2. El flujo de edición de nodos es idéntico al de creación
   (pasos 2-8 de arriba)

3. Usuario hace clic en "Guardar"
   → Se llama updateWorkflow(workflow.id, form)
   → Si éxito: overlay cierra + lista recarga
   → Si error: banner de error en header
```

### Descartar cambios

```
1. Usuario hace clic en "X" o "Volver" con cambios pendientes
   → Se muestra ConfirmModal del sistema existente:
     Título: "Descartar cambios"
     Mensaje: "Tienes cambios sin guardar. ¿Quieres salir y perderlos?"
     [Cancelar] [Descartar]
   → Si confirma: overlay cierra sin guardar
   → Si cancela: sigue en el builder

2. Sin cambios pendientes: cierra directo, sin modal
```

---

## Estado del builder: nuevo vs editar vs guardando

### Nuevo workflow

- Header: input vacío con placeholder, sin badge de estado
- Canvas: ambos nodos vacíos
- Footer toggle: activado por defecto (`isActive: true`)
- Botón guardar: disabled hasta que nombre + trigger + acción estén configurados

### Editar workflow existente

- Header: nombre precargado, badge de estado visible (activo o inactivo)
- Canvas: nodos con los valores actuales ya en estado "configurado"
- Footer toggle: refleja `workflow.isActive` actual
- Botón guardar: enabled desde el inicio (el workflow ya es válido)

### Estado guardando

- Botón: `disabled` + spinner `Loader animate-spin` + texto "Guardando..."
- Nodos y panel lateral: no interactivos (pointer-events-none en el canvas mientras guarda)
- Si el error llega: banner en el header del builder:
  ```
  text-red-400 text-sm bg-red-900/30 border border-red-700 rounded-lg px-3 py-2
  flex items-center gap-2
  ```
  Ícono: `AlertCircle` size 14

---

## Footer del builder

```
h-10 flex items-center px-6 gap-6 bg-slate-900 border-t border-slate-700 shrink-0
```

Elemento izquierda: toggle "Activo desde el inicio":
```jsx
// Toggle igual al de WorkflowCard existente — reutilizar exactamente
<button
  onClick={() => setForm(prev => ({ ...prev, isActive: !prev.isActive }))}
  className={`relative w-9 h-5 rounded-full transition-colors ${
    form.isActive ? 'bg-indigo-600' : 'bg-slate-600'
  }`}
  aria-label={form.isActive ? 'Desactivar' : 'Activar'}
>
  <span className={`absolute top-0.5 w-4 h-4 bg-white rounded-full shadow
    transition-transform ${form.isActive ? 'translate-x-4' : 'translate-x-0.5'}`}
  />
</button>
<span className="text-sm text-slate-300">
  {form.isActive ? 'Activo desde el inicio' : 'Inactivo hasta activar manualmente'}
</span>
```

Elemento derecha: `<button>Cancelar</button>` — mismo comportamiento que el X del header.

---

## Validación antes de guardar

El frontend valida los 3 campos obligatorios ANTES de llamar a la API:

| Campo | Condición de error | Mensaje |
|---|---|---|
| `name` | vacío o solo espacios | Banner en header: "El nombre del workflow es obligatorio" |
| `triggerType` + `triggerValue` | triggerType = keyword/channel pero triggerValue vacío | Borde rojo en TriggerNode + texto de error bajo el nodo |
| `actionType` + `actionValue` | actionValue vacío | Borde rojo en ActionNode + texto de error bajo el nodo |

Cuando hay errores de validación:
- El botón NO llama a la API
- Los nodos con error muestran borde `border-red-500/60`
- El primer nodo con error se auto-selecciona (panel lateral se abre para ese nodo)

---

## Estructura de estado React del builder

```js
// Estado mínimo suficiente para el builder
const EMPTY_WORKFLOW_FORM = {
  name:         '',
  triggerType:  'keyword',    // 'keyword' | 'channel' | 'all'
  triggerValue: '',
  actionType:   'auto_reply', // 'auto_reply' | 'assign' | 'tag'
  actionValue:  '',
  isActive:     true,
};

// Nodo seleccionado actualmente en el panel
// null = ninguno, 'trigger' = TriggerNode, 'action' = ActionNode
const [selectedNode, setSelectedNode] = useState(null);

// Valores del formulario global
const [form, setForm] = useState(existingWorkflow ?? EMPTY_WORKFLOW_FORM);

// Errores de validación por campo
const [fieldErrors, setFieldErrors] = useState({
  name: false,
  trigger: false,
  action: false,
});

// Estado de la operación de guardado
const [saving, setSaving] = useState(false);
const [saveError, setSaveError] = useState(null);

// Detectar si hay cambios pendientes (para el confirm modal)
const hasUnsavedChanges = useMemo(() => {
  if (!existingWorkflow) return formHasAnyData(form);
  return JSON.stringify(form) !== JSON.stringify(originalForm);
}, [form, existingWorkflow]);
```

---

## Integración con el componente Workflows.jsx existente

### Qué se conserva sin cambios

- `WorkflowCard` — no se toca. Sigue siendo la representación en la lista.
- `workflowsService.js` — no se toca. El builder llama a `createWorkflow` y `updateWorkflow` con el mismo shape de datos.
- `ConfirmModal` — se reutiliza para el modal de descarte de cambios y para eliminar.
- `EmptyStateWithCTA` — se mantiene para el estado vacío de la lista de workflows.
- La lógica de `handleToggle` con optimistic update — no se toca.
- `loadWorkflows` con cancellation guard — no se toca.

### Qué se reemplaza

- `WorkflowModal` (líneas 128–303 de `Workflows.jsx`) → nuevo componente `WorkflowBuilder`.

### Punto de integración

```jsx
// En Workflows.jsx, donde actualmente está:
{modalWorkflow !== undefined && (
  <WorkflowModal
    workflow={modalWorkflow}
    onClose={() => setModalWorkflow(undefined)}
    onSaved={handleModalSaved}
  />
)}

// Se reemplaza por:
{modalWorkflow !== undefined && (
  <WorkflowBuilder
    workflow={modalWorkflow}            // null = nuevo, objeto = editar
    onClose={() => setModalWorkflow(undefined)}
    onSaved={handleModalSaved}
  />
)}
```

El componente `WorkflowBuilder` se coloca en un archivo separado:
`frontend/src/components/WorkflowBuilder.jsx`

---

## Estructura de archivos resultante

```
frontend/src/components/
├── Workflows.jsx          — MODIFICADO: reemplaza WorkflowModal por WorkflowBuilder
└── WorkflowBuilder.jsx    — NUEVO: el builder completo (canvas + panel)
```

No se necesitan nuevos servicios ni hooks. El builder usa `workflowsService.js` directamente a través de las funciones ya exportadas.

---

## Accessibility

- `WorkflowBuilder` usa `role="dialog"` y `aria-label="Editor de workflow"`
- El overlay tiene `aria-modal="true"`
- El input del nombre tiene `aria-label="Nombre del workflow"`
- Los nodos tienen `role="button"` y `aria-pressed={isSelected}` para indicar selección
- Los tabs de tipo en el panel tienen `role="group"` con `aria-label="Tipo de trigger"` o "Tipo de acción"
- Cada tab/opción tiene `aria-pressed={isSelected}`
- El toggle del footer tiene `aria-label` dinámico: "Activar workflow desde el inicio" o "El workflow comienza inactivo"
- Tab order: Header nombre → Guardar → Canvas TriggerNode → Canvas ActionNode → Footer toggle → Footer cancelar → Header cerrar
- El panel lateral no recibe Tab hasta que haya un nodo seleccionado (los inputs del panel se vuelven focusables con `tabIndex={selectedNode ? 0 : -1}`)
- Contraste verificado: `text-slate-100` sobre `bg-slate-800` = 12.6:1 (AAA). `text-amber-400` sobre `bg-slate-800` = 4.8:1 (AA).

---

## Criterios de "done" para frontend-dev (10 ítems verificables)

1. **El builder abre como fullscreen overlay** (no modal centrado pequeño) y cubre toda la ventana con `fixed inset-0 z-50`.

2. **Los dos nodos se muestran conectados visualmente** en el canvas con la `ConnectorLine` (línea + dot + flecha) entre TriggerNode y ActionNode.

3. **Al hacer clic en TriggerNode**, el panel lateral muestra "Configurar Trigger" con los 3 tabs (Palabra clave, Canal, Todos). Al hacer clic en ActionNode, muestra "Configurar Acción" con las 3 opciones en columna.

4. **El campo de valor del trigger es condicional**: aparece cuando `triggerType` es `keyword` o `channel`, desaparece cuando es `all`. El selector de canal muestra chips "WhatsApp" y "Telegram", no un input de texto libre.

5. **El botón Guardar está disabled** cuando cualquiera de estas condiciones aplica: nombre vacío, trigger tipo keyword/channel sin valor, acción sin valor. Se habilita solo cuando los 3 están completos.

6. **En modo edición**, los nodos se pre-populan con los valores del workflow existente en estado "configurado" (no vacío). El badge de estado activo/inactivo es visible en el header.

7. **Al intentar guardar con campos incompletos**, los nodos con error muestran `border-red-500/60` y texto de error debajo, y el primer nodo con error se auto-selecciona abriendo su panel.

8. **El builder llama a `createWorkflow`** para workflows nuevos y a `updateWorkflow(id, form)`** para ediciones. El shape del payload es idéntico al que enviaba `WorkflowModal` — el backend no recibe ningún campo nuevo.

9. **Al cerrar con cambios no guardados**, aparece el `ConfirmModal` existente preguntando si descartar. Al cerrar sin cambios, cierra directo sin modal.

10. **`WorkflowModal` está eliminado** de `Workflows.jsx` y reemplazado por `WorkflowBuilder` importado desde `./WorkflowBuilder`. La lista de workflows (`WorkflowCard`, `EmptyStateWithCTA`, `ConfirmModal` de eliminación) no se modifica en ningún aspecto.

---

## Lo que el frontend-dev NO debe decidir

- Los colores del borde de nodo en cada estado están especificados arriba. No improvisar con ring o shadow distintos.
- Los íconos de cada tipo de trigger/acción están definidos en las tablas. No sustituir por otros.
- El layout del canvas es centrado vertical y horizontal dentro del área disponible. No alinear a la izquierda.
- El panel lateral tiene ancho fijo `w-80`. No hacerlo responsive ni colapsable en esta versión.
- El textarea de auto_reply tiene `resize-none`. El counter de 500 caracteres es obligatorio.
- El valor de `triggerValue` para canal es el string en minúsculas ("whatsapp", "telegram"), no el label visual.
- La validación ocurre en el frontend antes de llamar a la API. No depender del error 400 del backend para mostrar mensajes al usuario.
- El builder no implementa drag-and-drop. Si el PO pide reordenar nodos, es una feature nueva que requiere dependencias nuevas.
- El `ConfirmModal` que se usa para "descartar cambios" es el mismo `ConfirmModal` ya existente en el proyecto — no crear uno nuevo.
