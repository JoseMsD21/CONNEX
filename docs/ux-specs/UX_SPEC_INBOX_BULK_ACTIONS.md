# UX Spec — Inbox: Acciones en Masa

> **Sprint:** UX-APP-08
> **Estado:** Spec aprobado — listo para implementar
> **Diseñado:** 2026-07-13
> **Autor:** Senior Product Designer, CONNEX
> **Implementar en:** `frontend/src/components/views/Inbox.jsx` (feature 100% nueva — hoy no existe ningún estado de selección en el archivo)
> **Referencia técnica:** `docs/PENDING.md` → UX-APP-08. `frontend/src/components/views/ConfirmModal.jsx` (reutilizar tal cual para "Archivar"). `frontend/src/services/tagsService.js`, `frontend/src/services/agentService.js`, `frontend/src/services/chatService.js` (endpoints existentes de un solo ítem — no se crean endpoints bulk nuevos en este sprint).

---

## 0. Contexto y decisión general

No hay endpoints bulk en el backend para este sprint. Las 3 acciones que mutan datos (Asignar, Cambiar estado, Etiquetar, Archivar) se implementan como **N llamadas paralelas al endpoint de un solo ítem**, usando `Promise.allSettled` — nunca `Promise.all` (que aborta todo el lote ante el primer rechazo). Los endpoints reutilizados, sin cambios:

| Acción | Endpoint existente | Servicio frontend |
|---|---|---|
| Asignar | `PATCH /api/chat/conversations/:id/assign` (body `{ memberId }`) | `agentService.assignConversation(conversationId, memberId)` |
| Cambiar estado | `PUT /api/chat/conversations/:id/status` (body `{ status }`) | `chatService.updateBuiltinStatus(conversationId, status)` |
| Etiquetar | `POST /api/chat/conversations/:id/tags` (body `{ tagId }`) | `tagsService.addTag(conversationId, tagId)` |
| Archivar | mismo endpoint de "Cambiar estado", con `status: 'closed'` | `chatService.updateBuiltinStatus(conversationId, 'closed')` |
| Exportar CSV | ninguno — se genera en el cliente a partir de `filteredConversations`, ya en memoria | — |

**Decisión sobre "Archivar":** no existe un estado `archived` distinto en el sistema — los únicos 3 estados nativos son `open` / `pending` / `closed` (`STATUS_META` en `Inbox.jsx`). "Archivar en masa" se define como **poner `status: 'closed'` a todas las conversaciones seleccionadas**, usando el mismo endpoint que "Cambiar estado". Es la única acción del set que pasa por `ConfirmModal.jsx` porque, a diferencia de elegir un estado puntual desde un dropdown (una elección consciente, item por item conceptualmente), "Archivar" es un atajo de una palabra que puede aplicarse a muchas conversaciones a la vez sin que el agente revise cada una — el paso de confirmación existe para ese caso, no para el cambio de estado en general.

## Objetivo UX

Que un agente con la bandeja llena pueda asignar, cambiar de estado, etiquetar o archivar 20 conversaciones en el tiempo que hoy le toma hacerlo con 2, sin perder de vista cuáles seleccionó ni qué pasó si algo falló a mitad de camino.

## Layout y Estructura

```
Columna de lista de conversaciones (w-full md:w-[280px], sin cambios de ancho)
┌──────────────────────────────────────────┐
│ FilterTabs (h-10, sin cambios)            │  Todas · Mis casos · Sin asignar
├──────────────────────────────────────────┤
│ SelectionHeader (nuevo, h-9, siempre visible) │
│ [☐/☑/–] "24 conversaciones"               │
├──────────────────────────────────────────┤
│ BulkActionBar (nuevo — AnimatePresence,   │  ← solo si selectedIds.size > 0
│ height 0→auto, empuja la lista hacia abajo,│    reemplaza visualmente la fila
│ NO flota sobre las filas)                  │    de "Sin leer" mientras está activa
│ "5 seleccionadas" [Deseleccionar]          │
│ [Asignar▾][Estado▾][Etiquetar▾][Archivar][Exportar]│
├──────────────────────────────────────────┤
│ "Sin leer" counter (existente, condicional)│  ← oculto mientras BulkActionBar está visible
├──────────────────────────────────────────┤
│ Lista de conversaciones (scroll)          │
│ ┌────────────────────────────────────┐   │
│ │ [☐] avatar  nombre        hora     │   │  ← checkbox nuevo, columna fija a la izq.
│ │            mensaje         [badge] │   │
│ │            canal·estado·urgencia   │   │
│ └────────────────────────────────────┘   │
│ ...                                       │
└──────────────────────────────────────────┘
```

**Decisión de posición de la barra:** en flujo normal del documento (no flotante, no `position: absolute`/`fixed`), insertada entre `SelectionHeader` y el contador de "Sin leer". Empuja la lista hacia abajo en vez de superponerse — evita que la barra tape la primera fila visible o interfiera con el scroll, y evita gestionar z-index sobre una lista que ya tiene sus propios elementos con `group-hover`. La transición de aparición/desaparición es de altura (`height: 0 → auto`) con `AnimatePresence`, consistente con el patrón ya usado en `Accordion.jsx` para el contenido de cada pregunta.

**Decisión de posición del checkbox por fila:** columna fija a la izquierda del avatar (no reemplaza el avatar ni se superpone a él), `w-5 shrink-0` como primer hijo del contenedor flex de la fila (antes de `<div className="relative shrink-0">` del avatar). Esto evita el salto de layout que ocurriría si el checkbox reemplazara al avatar en hover (patrón usado por otros productos pero que aquí generaría un desplazamiento horizontal molesto dado que las filas ya tienen contenido denso en 280px de ancho).

## Especificación de Componentes

### Checkbox por fila

- Contenedor: `flex items-center justify-center w-5 shrink-0 self-start mt-1`.
- `<input type="checkbox">` con clases `w-4 h-4 rounded border-slate-600 bg-slate-700 text-indigo-600 focus:ring-2 focus:ring-indigo-500 focus:ring-offset-0 cursor-pointer accent-indigo-600`.
- **Regla de visibilidad:** `opacity-0 group-hover:opacity-100 transition-opacity` — igual que el ícono de basura que ya existe en la fila (mismo mecanismo `group`/`group-hover` que ya está declarado en el contenedor de la fila). **Excepción:** si `selectedIds.size > 0` (hay alguna selección activa en cualquier fila), todos los checkboxes de todas las filas pasan a `opacity-100` permanente — el usuario no debería tener que mantener el mouse sobre cada fila para ver qué puede seleccionar una vez que ya entró en "modo selección".
- El checkbox **detiene la propagación del click** (`e.stopPropagation()`) para no disparar `setSelectedConversation(conv)` (abrir la conversación) al marcar la casilla.
- `aria-label={\`Seleccionar conversación con ${conv.contactName || conv.name || 'Sin nombre'}\`}`.
- Estado marcado: `checked={selectedIds.has(conv.id)}`, `onChange` hace toggle sobre el `Set`.

### `SelectionHeader` (nuevo — siempre visible, no depende de haber seleccionado algo)

- Contenedor: `flex items-center gap-2 px-4 py-2 border-b border-slate-700/50 shrink-0`.
- Checkbox "seleccionar todo": mismas clases que el checkbox de fila, tamaño `w-4 h-4`.
  - Sin selección: `checked={false}`.
  - Selección total (todas las `filteredConversations` visibles están en `selectedIds`): `checked={true}`.
  - Selección parcial: **estado indeterminado**. El atributo `indeterminate` de un `<input type="checkbox">` no existe como prop de React/HTML — se debe fijar imperativamente sobre el nodo DOM vía `ref` (`checkboxRef.current.indeterminate = true`) dentro de un `useEffect` que dependa de la comparación entre `selectedIds.size` y `filteredConversations.length`. No intentar pasar `indeterminate` como prop JSX — no tiene efecto.
  - `onChange`: si no hay selección o es parcial → selecciona todas las `filteredConversations` visibles (no las de otras páginas de paginación ni las de otros filtros/tabs). Si ya están todas seleccionadas → deselecciona todas.
  - `aria-label="Seleccionar todas las conversaciones visibles"`.
- Texto contador: `text-xs text-slate-400`, contenido `"{filteredConversations.length} conversaciones"` (o `"1 conversación"` en singular). Este texto se reemplaza visualmente por el contenido del `BulkActionBar` cuando `selectedIds.size > 0` (ver siguiente sección) — es decir, este `SelectionHeader` y el `BulkActionBar` no coexisten como dos filas separadas al mismo tiempo; cuando hay selección activa, el `BulkActionBar` ocupa el espacio inmediatamente debajo y el checkbox de "seleccionar todo" permanece en su fila normal (el `SelectionHeader` en sí nunca desaparece, solo su texto de conteo cede protagonismo a la barra de abajo).

### `BulkActionBar` (nuevo — `AnimatePresence`, solo cuando `selectedIds.size > 0`)

- Animación: `initial={{ height: 0, opacity: 0 }}`, `animate={{ height: 'auto', opacity: 1 }}`, `exit={{ height: 0, opacity: 0 }}`, `transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}`, envuelto en un contenedor `overflow-hidden`.
- Contenedor visual: `flex flex-col gap-2 px-4 py-2.5 bg-indigo-600/10 border-b border-indigo-500/30`.
- Fila superior: `flex items-center justify-between`.
  - Izquierda: `text-xs font-medium text-indigo-300`, texto `"{selectedIds.size} conversaciones seleccionadas"` (singular si es 1).
  - Derecha: botón `text-xs text-slate-400 hover:text-slate-200 transition`, texto "Deseleccionar todo", `onClick` vacía el `Set` de `selectedIds`.
- Fila inferior: `flex items-center gap-1.5 flex-wrap`, con los 5 botones de acción, cada uno `px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-700 hover:bg-slate-600 text-slate-200 transition flex items-center gap-1.5` (mismo lenguaje visual que los botones secundarios ya usados en el header de conversación de `Inbox.jsx`):
  1. **Asignar** (ícono `UserCheck` size={13}) → abre un popover con la lista de `agents` (ya cargada en el estado existente de `Inbox.jsx`, la misma que alimenta el dropdown de asignación individual) + la opción "Sin asignar" al final.
  2. **Cambiar estado** (ícono `CircleDot` size={13}) → abre un popover con los 3 valores de `STATUS_META` (Abierta / Pendiente / Cerrada), mismos colores que ya usa el badge de estado de cada fila.
  3. **Etiquetar** (ícono `Tag` size={13}) → abre un popover multiselect sobre `availableTags` (ya cargada en el estado existente) — cada tag es un checkbox propio dentro del popover, no un select nativo. Incluye un botón "Aplicar" al final del popover (la acción no se dispara tag por tag al marcar cada checkbox, se dispara una sola vez al confirmar, para no generar N×M llamadas parciales confusas mientras el usuario todavía está decidiendo qué tags marcar).
  4. **Archivar** (ícono `Archive` size={13}) → abre `ConfirmModal.jsx` con `title="Archivar conversaciones"`, `message` = `"Se marcarán como cerradas {selectedIds.size} conversaciones. Podrás volver a abrirlas cambiando su estado manualmente."`, `confirmLabel="Archivar"`.
  5. **Exportar selección** (ícono `Download` size={13}) → sin popover ni confirmación, genera y descarga el CSV inmediatamente al hacer clic (ver sección CSV abajo).
- Todos los popovers de 1-3 comparten el mismo shell visual: `absolute mt-1 bg-slate-800 border border-slate-700 rounded-lg shadow-xl z-20 py-1 min-w-[180px]`, se cierran con click-away (overlay `fixed inset-0 z-10` transparente) y con Escape.
- **Estado de ejecución:** mientras hay una acción en vuelo (`bulkActionInFlight === true`), los 5 botones quedan `disabled:opacity-50 disabled:cursor-not-allowed` y el botón que disparó la acción se reemplaza por un `Spinner` (`size="sm"`) + el mismo texto, para que quede claro cuál de las 5 acciones está corriendo. No se permite iniciar una segunda acción en masa mientras la primera no termine (evita condiciones de carrera sobre el mismo `Set` de conversaciones).

### Exportación CSV — 100% client-side, sin llamada nueva al backend

Se genera a partir de las conversaciones ya presentes en `filteredConversations` que están en `selectedIds` — no se vuelve a pedir nada al servidor. Columnas exactas, en este orden, y su origen en el estado ya cargado del frontend:

| Columna CSV | Campo de origen en el objeto `conv` de `Inbox.jsx` | Si no está disponible |
|---|---|---|
| `id` | `conv.id` | siempre presente |
| `channel` | `conv.channel` | siempre presente |
| `status` | `conv.status` | siempre presente |
| `participantName` | `conv.contactName \|\| conv.name` | `'Sin nombre'` |
| `participantId` | `conv.contactId` | vacío `''` |
| `assignedAgentName` | `conv.agentName` | vacío `''` (sin asignar) |
| `messageCount` | `conv.messages?.length` | vacío `''` — **documentado explícitamente:** la lista de conversaciones no carga el array completo de mensajes de cada ítem (solo la conversación abierta en el panel central lo tiene); para conversaciones nunca abiertas en esta sesión, esta columna queda vacía en el CSV en vez de inventar un `0` que sería incorrecto |
| `createdAt` | `conv.createdAt` | vacío `''` si el campo no viene en la respuesta de listado |
| `updatedAt` | `conv.updatedAt` | vacío `''` si el campo no viene en la respuesta de listado |
| `lastMessage` | `conv.lastMessage` | vacío `''` |

Formato: CSV estándar con separador coma, encabezado en la primera fila con los nombres de columna exactos de la tabla, valores que contengan coma o salto de línea envueltos en comillas dobles. Nombre de archivo de descarga: `conversaciones_seleccionadas_{YYYY-MM-DD}.csv` (fecha del momento de exportar). Descarga vía `Blob` + elemento `<a download>` temporal — no abre pestaña nueva ni depende del backend.

Tras la descarga: `toast.success("CSV exportado — {N} conversaciones")`, no se deselecciona la selección (exportar es una acción de solo lectura, no hay razón para perder la selección activa).

## Flujo de Interacción

1. Usuario pasa el mouse sobre una fila o hace clic en el checkbox del `SelectionHeader` → aparecen los checkboxes de todas las filas (si no estaban ya visibles por haber una selección previa).
2. Usuario marca 1 o más checkboxes → `BulkActionBar` entra con la animación de altura, empujando la lista hacia abajo; el contador de "Sin leer" (si estaba visible) se oculta mientras dura la selección activa.
3. Usuario hace clic en **Asignar** → popover con agentes; selecciona uno → `bulkActionInFlight = true`, se aplica **optimista** el nuevo `agentName`/`assignedToMember` a las conversaciones seleccionadas en el estado local, se disparan en paralelo `agentService.assignConversation(id, memberId)` para cada `id` de `selectedIds` vía `Promise.allSettled`.
4. Al resolver el lote:
   - **Éxito total** (todas cumplidas): `toast.success("{N} conversaciones actualizadas")`. `selectedIds` se vacía por completo (se sale del modo selección).
   - **Éxito parcial** (ej. 8 de 10): las conversaciones cuya promesa fue rechazada **revierten** su valor optimista al que tenían antes de la acción (usando una copia del estado tomada justo antes de disparar el lote); las que sí tuvieron éxito conservan el nuevo valor. `toast.warning("8 de 10 conversaciones actualizadas. 2 no se pudieron actualizar — siguen seleccionadas para reintentar.")`. **`selectedIds` se reduce exactamente al subconjunto de conversaciones que fallaron** — las exitosas se deseleccionan automáticamente. Esto deja al usuario mirando justo las que necesitan un reintento, sin tener que volver a buscarlas.
   - **Fallo total** (0 de N): todas revierten al valor anterior, `toast.error("No se pudo actualizar ninguna conversación. Intenta de nuevo.")`, `selectedIds` no cambia (se mantiene la selección completa para reintentar de una vez).
5. El mismo criterio de éxito total / parcial / fallo total aplica idéntico para **Cambiar estado** y **Etiquetar** (con la salvedad de que "Etiquetar" no tiene un valor previo que revertir por conversación individual más que quitar el tag que se acababa de intentar agregar en las que fallaron).
6. **Archivar**: clic → `ConfirmModal` → al confirmar, se ejecuta el mismo flujo de `Promise.allSettled` que "Cambiar estado" con `status: 'closed'`, mismos criterios de toast y de selección residual en caso de fallo parcial. Al cancelar el modal, no se ejecuta nada y la selección permanece intacta.
7. **Exportar selección**: no pasa por `bulkActionInFlight` (no hay red de por medio) — genera y descarga el archivo de forma síncrona, muestra el toast de éxito, no toca `selectedIds`.
8. Usuario hace clic en "Deseleccionar todo" en cualquier momento sin acción en vuelo → `selectedIds` se vacía, `BulkActionBar` sale con la animación de altura inversa.
9. Si el usuario cambia de tab de filtro (`FilterTabs`) o de página de paginación mientras hay una selección activa: la selección **se conserva** por `id` (un `Set<string>`, no depende del array filtrado) — si una conversación seleccionada deja de estar en `filteredConversations` por el cambio de filtro, simplemente no se cuenta en el contador visible de "seleccionadas" hasta que vuelva a aparecer en la vista filtrada, pero sigue en el `Set` y sigue siendo parte de la próxima acción en masa que se dispare. Esto evita perder selección accidentalmente por un clic de filtro, a costa de que el contador de la barra pueda no coincidir 1:1 con lo visible en pantalla en ese momento — comportamiento aceptado y documentado, no un bug.

## Lo que el Frontend NO debe decidir

- No se crean endpoints bulk nuevos en el backend para este sprint — todas las acciones son N llamadas paralelas a los endpoints de un solo ítem ya existentes, coordinadas con `Promise.allSettled` (nunca `Promise.all`).
- "Archivar" siempre significa `status: 'closed'` vía el mismo endpoint de cambio de estado — no se agrega un estado `archived` nuevo al backend ni a `STATUS_META`.
- Tras una acción con éxito parcial, `selectedIds` queda reducido exactamente a las conversaciones que fallaron (no se vacía por completo, no se mantiene completa) — esto no es una decisión libre del frontend, es el comportamiento especificado.
- El popover de "Etiquetar" aplica los tags marcados solo al confirmar con el botón "Aplicar" dentro del popover, no tag-por-tag al marcar cada checkbox.
- La barra de acciones en masa está en flujo normal del documento (empuja la lista), no es flotante ni con posición fija sobre las filas.
- El checkbox por fila no reemplaza al avatar ni cambia el ancho de la fila — vive en una columna fija propia a la izquierda.
- La exportación CSV es 100% client-side sobre datos ya cargados — no se agrega ninguna llamada nueva al backend para generarla, y la columna `messageCount` queda vacía (no en `0`) cuando el dato no está disponible localmente.
- El estado `indeterminate` del checkbox "seleccionar todo" se fija de forma imperativa sobre el nodo DOM vía `ref`, no como prop JSX (no tiene efecto ahí).

## Accesibilidad

- Todos los checkboxes (fila y "seleccionar todo") son `<input type="checkbox">` nativos — navegables con Tab y activables con la barra espaciadora sin código adicional; no reemplazar por `<div onClick>` estilizado.
- Cada checkbox de fila lleva `aria-label` con el nombre del contacto de esa conversación (ver especificación arriba) — un lector de pantalla no debe anunciar solo "checkbox, no marcado" sin saber a cuál conversación corresponde.
- El checkbox "seleccionar todo" lleva `aria-label="Seleccionar todas las conversaciones visibles"` y su estado indeterminado se refleja también con `aria-checked="mixed"` (además del `indeterminate` visual vía DOM) para lectores de pantalla que no interpretan la propiedad `indeterminate` nativa de forma consistente.
- El contador "{N} conversaciones seleccionadas" del `BulkActionBar` vive dentro de una región `aria-live="polite"` — el cambio de número tras marcar/desmarcar debe anunciarse sin que el usuario tenga que navegar hasta ahí.
- Los 5 botones de acción llevan `aria-label` explícito además del texto visible cuando el texto por sí solo es ambiguo fuera de contexto (ej. el botón "Archivar" → `aria-label="Archivar conversaciones seleccionadas"`).
- Durante `bulkActionInFlight`, los botones deshabilitados llevan `aria-disabled="true"` además de `disabled`, igual que el criterio ya usado en `ContactoPage.jsx` para su formulario.
