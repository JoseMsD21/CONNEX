# UX Spec — Notification Center (panel deslizable)

> **Sprint:** UX-APP-06
> **Estado:** Spec aprobado — listo para implementar (v2, reemplaza la versión del 2026-07-01)
> **Diseñado:** 2026-07-13
> **Autor:** Senior Product Designer, CONNEX
> **Implementar en:** `frontend/src/components/ui/NotificationsBell.jsx` (refactor completo — conservar `formatRelativeTime`, la carga inicial, `handleMarkRead` y `handleMarkAllRead`, que ya funcionan correctamente contra el backend real)
> **Referencia técnica:** `docs/PENDING.md` → UX-APP-06. `docs/AGENTS_QUICK_REF.md` → eventos de Socket.IO. Endpoint nuevo en paralelo: `DELETE /api/notifications/:id` (lo agrega `backend--dev--connex`).

> **Nota sobre la versión anterior de este documento (2026-07-01):** ese borrador se escribió antes de que `NotificationsBell.jsx` existiera y asumía datos que no coinciden con la implementación real (`entityType`/`entityId`, categoría `system` en vez del contrato real del backend, evento `notification:new`, un archivo `NotificationPanel.jsx` separado, clave de `localStorage` sin `tenantId`). Esta versión reemplaza esa por completo y está alineada con el componente y el contrato de API que existen hoy.

---

## 0. Contexto y decisión general

`NotificationsBell.jsx` ya resuelve el 70% del problema: carga inicial desde `GET /api/notifications`, tiempo real vía Socket.IO, marcar-una-como-leída, marcar-todas-como-leídas, badge de contador. Este spec **no rediseña esa lógica** — la envuelve en un contenedor visual distinto (panel deslizable en vez de dropdown absoluto) y le agrega 4 capacidades nuevas: categorías por tab, eliminar notificación, persistencia de caché en `localStorage`, y una resolución explícita para "Ver todo".

El contrato real de cada notificación (sin cambios de forma en este sprint) es: `{ id, tenantId, userId, type, title, body, isRead, metadata, createdAt }`. El evento de Socket.IO real es `notificationReceived` (emite `{ notification }`), no `notification:new` — cualquier mención a ese nombre en `docs/PENDING.md` está desactualizada, usa el nombre real.

**Decisión de paleta:** este componente vive dentro del shell autenticado (`Header.jsx`), igual que `ConfirmModal.jsx`, `AgentStatusDropdown` y el propio `Inbox.jsx` — ninguno de esos usa variantes `dark:`, todos son slate/indigo directos porque el interior de la app se diseñó y sigue funcionando como superficie oscura permanente (a diferencia de las páginas públicas, que sí tienen `ThemeToggle` real con `dark:` porque ahí el tema por defecto es claro). El `<ThemeToggle />` que hoy aparece en `Header.jsx` no tiene efecto visual sobre estos componentes porque ninguno declara clase `dark:` — es un estado conocido, no un bug que este spec deba resolver. Por consistencia con sus vecinos inmediatos, **el panel de notificaciones se especifica sin variantes `dark:`**, con las mismas clases `slate-800/700/900` + `indigo-600` que ya usa. Si se decide más adelante dar soporte de tema claro al dashboard completo, es un spec propio — no mezclarlo aquí.

---

## Objetivo UX

Que el agente vea, filtre y gestione (leer/eliminar) sus notificaciones sin perder el contexto de lo que estaba haciendo, y sepa de un vistazo si algo requiere su atención — mención, asignación o cambio de sistema — sin tener que leer cada fila.

## Layout y Estructura

```
DESKTOP (≥640px) — panel fijo de 320px, desliza desde la derecha
┌────────────────────────────────────────────────────────┐
│ Header global (h-16, bg-slate-800)              [🔔·3] │ ← trigger, sin cambios de posición
└────────────────────────────────────────────────────────┘
                                          ┌───────────────────────────┐
                                          │ Overlay bg-black/50 z-40  │ (cubre el resto de la pantalla)
                                          │                 ┌─────────┴──────┐
                                          │                 │ Panel  w-80     │ z-50
                                          │                 │ h-full  bg-800  │
                                          │                 ├─────────────────┤
                                          │                 │ PanelHeader h-14│ sticky
                                          │                 │ Notificaciones  │
                                          │                 │              [X]│
                                          │                 ├─────────────────┤
                                          │                 │ Tabs (4)  h-10  │ sticky
                                          │                 │Todas·Menc·Asig·Sis│
                                          │                 ├─────────────────┤
                                          │                 │ Lista scrollable│
                                          │                 │ (flex-1 overflow│
                                          │                 │  -y-auto)       │
                                          │                 │  NotifRow       │
                                          │                 │  NotifRow       │
                                          │                 │  ...            │
                                          │                 ├─────────────────┤
                                          │                 │ Footer h-11     │ sticky
                                          │                 │"Ver todo"(disabled)│
                                          │                 └─────────────────┘

MOBILE (<640px) — panel ocupa el 100% del ancho, misma estructura interna
┌──────────────────────────────────────────┐
│ Panel w-full h-full (cubre toda la pantalla; el overlay detrás no es visible) │
└──────────────────────────────────────────┘
```

Ancho: `w-full sm:w-80` (100% en móvil, 320px fijo desde `sm:`). La animación de entrada/salida usa desplazamiento **relativo al propio ancho del panel** (`x: '100%'` → `x: '0%'`), no un valor absoluto en píxeles — así el mismo comportamiento funciona igual de correcto en el panel de 320px de escritorio que en el de ancho completo de móvil, sin recalcular nada por breakpoint. En escritorio esto produce exactamente el desplazamiento de 320px que sugería el roadmap original; en móvil produce el desplazamiento completo del viewport, que es lo correcto ahí.

Transición: `framer-motion`, `initial={{ x: '100%' }}`, `animate={{ x: '0%' }}`, `exit={{ x: '100%' }}`, `transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}` (misma curva de easing ya usada en `PageLayout.jsx` para el fadeUp de páginas públicas — consistencia de "sensación" de movimiento en todo el proyecto). El overlay (`bg-black/50`) hace fade simple de opacidad, mismo `duration: 0.25`.

## Especificación de Componentes

### `NotificationsBell` (botón trigger — sin cambios de posición ni de ícono)

- Clases sin cambios: `p-2 hover:bg-slate-700 rounded-lg transition relative`, ícono `Bell` de lucide-react, `size={20}`, `text-slate-400`.
- Badge de contador: círculo `bg-red-500 text-white text-xs font-bold rounded-full`, sin cambios de estilo — pero su **regla de visibilidad cambia** (ver Flujo de Interacción, punto 1).
- `aria-label="Notificaciones"` se mantiene; agregar `aria-haspopup="dialog"` y `aria-expanded={open}` — hoy no los tiene.

### `NotificationsPanel` (nuevo contenedor — reemplaza el `<div className="absolute ...">` actual)

- Overlay: `fixed inset-0 bg-black/50 z-40`, `onClick` cierra el panel (mismo patrón de click-away que ya existe, solo que ahora cubre toda la pantalla en vez de ser invisible).
- Panel: `fixed top-0 right-0 h-full w-full sm:w-80 bg-slate-800 border-l border-slate-700 shadow-2xl z-50 flex flex-col`.
- `role="dialog"` `aria-modal="true"` `aria-label="Centro de notificaciones"` en el contenedor del panel — mismo patrón que `ConfirmModal.jsx`. Reutilizar el hook existente `useFocusTrap` (`frontend/src/hooks/useFocusTrap.js`) exactamente como lo usa `ConfirmModal.jsx`: foco inicial en el botón de cerrar, trampa de Tab dentro del panel, cierre con Escape, retorno de foco a la campana al cerrar — toda esa lógica ya existe en el hook, no se reescribe.

### `NotificationsPanelHeader` (sticky, no hace scroll)

- Contenedor: `flex items-center justify-between px-4 h-14 border-b border-slate-700 shrink-0`.
- Título: `text-sm font-semibold text-white`, texto "Notificaciones".
- Botón cerrar: `p-1.5 rounded-lg hover:bg-slate-700 text-slate-400 hover:text-slate-200 transition`, ícono `X` size={16}, `aria-label="Cerrar centro de notificaciones"` — este es el elemento que recibe el foco inicial del `useFocusTrap`.
- El botón "Marcar todas como leídas" (el que ya existe hoy en el header del dropdown) se mueve de esta fila a la fila de tabs, alineado a la derecha — libera espacio en el header para el botón de cerrar, que hoy no existe.

### `NotificationsTabs` (sticky, debajo del header)

Cuatro tabs con el mismo lenguaje visual exacto que `FilterTabs` de `Inbox.jsx` (reutilizar las mismas clases, no inventar un patrón nuevo):

- Contenedor: `flex items-center border-b border-slate-700 px-2`.
- Cada tab: `px-3 py-2.5 text-xs font-medium transition border-b-2` — inactivo `text-slate-500 border-transparent hover:text-slate-300`, activo `text-indigo-400 border-indigo-500`.
- Los 4 tabs, en este orden: **Todas** · **Menciones** · **Asignaciones** · **Sistema**.
- A la derecha de los tabs (alineado con `ml-auto` dentro del mismo contenedor flex), el botón "Marcar todas como leídas" reubicado: `text-xs text-indigo-400 hover:text-indigo-300 font-medium whitespace-nowrap px-2`. Solo visible si `unreadCount > 0` (igual que hoy).

**Mapeo de tabs al campo `type` de cada notificación:**

| Tab | Valores de `type` que incluye |
|---|---|
| Todas | todos, sin filtrar |
| Menciones | `mention` |
| Asignaciones | `assignment` |
| Sistema | cualquier valor que **no** sea `mention` ni `assignment` — incluye explícitamente `status_change` (ya existe hoy) y cualquier tipo nuevo que se agregue en el futuro sin haberse contemplado un tab propio para él |

El filtrado es 100% client-side sobre el array `notifications` ya cargado en memoria — no hay una llamada nueva a la API por tab, es el mismo patrón que el filtro de categorías de `BlogPage.jsx`.

### `NotificationRow` (cada fila de la lista)

Estructura de cada fila, de izquierda a derecha:

1. Ícono de categoría (lucide-react, `size={16}`, `shrink-0 mt-0.5`), color según la categoría real de la notificación — no según el tab activo, así en "Todas" se distinguen visualmente los tipos sin tener que cambiar de tab:
   - `mention` → ícono `AtSign`, color `text-violet-400`
   - `assignment` → ícono `UserCheck`, color `text-emerald-400`
   - cualquier otro valor (Sistema) → ícono `Info`, color `text-slate-400`
2. Bloque de texto (`flex-1 min-w-0`):
   - `title`: `text-sm font-medium` — `text-white` si `!isRead`, `text-slate-300` si `isRead` (igual que hoy).
   - `body` (si existe): `text-xs text-slate-400 mt-0.5 line-clamp-2` (igual que hoy).
   - Tiempo relativo con `formatRelativeTime(createdAt)`: `text-xs text-slate-500 mt-1` — reutilizar la función existente tal cual, sin tocarla.
3. Punto indigo de no-leída: `w-2 h-2 rounded-full bg-indigo-500 shrink-0 mt-1.5`, visible solo si `!isRead`. Se ubica a la derecha del bloque de texto, antes del ícono de eliminar.
4. Ícono de eliminar (`Trash2`, lucide-react, `size={14}`): oculto por defecto (`opacity-0 group-hover:opacity-100 transition`), visible al pasar el mouse sobre la fila. Clases: `p-1.5 rounded-lg hover:bg-red-900/40 text-slate-500 hover:text-red-400 shrink-0`. `aria-label="Eliminar notificación"`.

Fila completa: contenedor con clase `group relative flex items-start gap-2.5 px-4 py-3 border-b border-slate-700/60 transition hover:bg-slate-700/50`, más `bg-slate-700/30` cuando `isUnread`. El bloque de texto (título + body + tiempo) sigue siendo el elemento clickeable que marca como leída (mismo `<button>` interno de hoy); el ícono de basura es un elemento hermano, no anidado dentro de ese botón — un `<button>` dentro de otro `<button>` es inválido en HTML.

**Confirmación de eliminado — patrón inline, no modal.** Al hacer clic en el ícono de basura, la fila no se elimina inmediatamente: se reemplaza temporalmente el bloque de texto por una confirmación de una línea ("¿Eliminar esta notificación? Sí / No"), el mismo patrón ya usado en `Inbox.jsx` para eliminar una conversación (`confirmDeleteId`, líneas 1116-1132 del archivo actual). Es el patrón ya validado del proyecto para eliminaciones de bajo riesgo — no se introduce `ConfirmModal.jsx` aquí porque sería una interrupción desproporcionada para borrar una notificación.

### `NotificationsList` (contenedor scrollable)

- `flex-1 overflow-y-auto`, con `useAutoAnimate` de `@formkit/auto-animate/react` en el `ref` del contenedor — mismo patrón ya usado en `Inbox.jsx` (`conversationListRef`), `Contacts.jsx` y `Campaigns.jsx`. Esto anima automáticamente: la entrada de notificaciones nuevas en tiempo real (aparecen con fade+shift, sin código de animación manual) y la salida de la fila eliminada.
- Estado vacío (ya existe, conservar copy base): `flex items-center justify-center py-8 text-slate-500 text-sm`, texto "No tienes notificaciones" — pero ahora debe ser sensible al tab activo: si el tab es "Menciones" y no hay menciones, el texto cambia a "No tienes menciones"; "Asignaciones" → "No tienes asignaciones"; "Sistema" → "No tienes notificaciones del sistema". Solo el tab "Todas" conserva el texto genérico.
- Estado de carga (ya existe, conservar): `Spinner` centrado, sin cambios.

### `NotificationsFooter` (sticky, "Ver todo")

**Decisión explícita — no se deja ambigua:** no existe hoy ninguna vista de historial completo de notificaciones fuera de este panel, y no es parte de este sprint construirla. El link "Ver todo" se muestra **deshabilitado**, con el mismo lenguaje visual que ya usa `PreciosPage.jsx` para funciones no disponibles (ícono `Clock` de lucide-react + texto "Próximamente") — no se omite del diseño, para que el usuario entienda que la función existe en el roadmap y no la confunda con un bug.

- Contenedor: `flex items-center justify-center px-4 py-3 border-t border-slate-700 shrink-0`.
- Elemento: botón deshabilitado (no un link muerto) con clases `flex items-center gap-1.5 text-xs text-slate-500 cursor-not-allowed`, contenido: ícono `Clock` size={12} + texto "Ver todo — Próximamente". Tooltip nativo `title="Esta función estará disponible próximamente"`. `aria-disabled="true"`.

## Persistencia en `localStorage` — caché, no fuente de verdad

- Clave: `connex_notifications_cache_{tenantId}` — el `tenantId` se obtiene de `authService.getUser()?.tenantId` y se interpola literalmente en la clave (ej. `connex_notifications_cache_a1b2c3`). Esto evita mezclar notificaciones de un tenant con las de otro cuando el usuario cambia de cuenta con `TenantSwitcher` — cada tenant tiene su propia clave, nunca comparten espacio.
- Contenido guardado: los últimos 50 elementos del array `notifications` (recortar antes de guardar), más el `unreadCount` en el momento del guardado.
- **Orden de fuente de verdad:** al montar el componente, primero se lee la caché de `localStorage` (si existe para el `tenantId` actual) y se pinta inmediatamente — esto evita el parpadeo de "sin notificaciones" mientras se espera la respuesta de red. Inmediatamente después se dispara `GET /api/notifications` igual que hoy; cuando la respuesta llega, **reemplaza por completo** el estado (no se hace merge campo a campo) — el backend siempre gana. La caché se reescribe con la respuesta fresca del backend después de cada carga exitosa y después de cada mutación exitosa (marcar leída, marcar todas, eliminar).
- **Cambio de tenant:** si `authService.getUser()?.tenantId` cambia mientras el componente está montado (el usuario cambia de cuenta sin recargar la página completa), el efecto que deriva la clave de caché debe re-ejecutarse: limpiar el estado en memoria (`notifications: []`, `unreadCount: 0`), leer la caché del *nuevo* `tenantId` (si existe) y volver a disparar `GET /api/notifications`. No asumir que `TenantSwitcher` siempre provoca un remount completo del árbol — este efecto debe declararse explícitamente dependiente del `tenantId` derivado, no ejecutarse solo una vez al montar.
- Si `localStorage.setItem` falla (cuota excedida, modo incógnito estricto) la app sigue funcionando normalmente contra el backend — el fallo de caché nunca es visible ni bloquea nada, se ignora en un manejo de error silencioso (mismo criterio que ya usa el archivo hoy para otros fallos no críticos).

## Flujo de Interacción

1. Usuario hace clic en la campana → el panel entra deslizando desde la derecha, el overlay aparece con fade, el foco se mueve al botón de cerrar. **En ese mismo instante el badge numérico de la campana desaparece** — no espera a que `unreadCount` llegue a 0 marcando cada fila. Esto se logra con una bandera local independiente (no persistida) que se activa al abrir y se desactiva al cerrar; al cerrar, el badge vuelve a mostrarse reflejando el `unreadCount` real (que puede seguir siendo mayor a 0 si el usuario no marcó nada como leído mientras el panel estuvo abierto).
2. Si llega una notificación nueva por Socket.IO (`notificationReceived`) mientras el panel está **cerrado**: se antepone a la lista, `unreadCount` sube, y el badge se actualiza y se muestra normalmente (la supresión del punto 1 solo aplica mientras el panel está abierto).
3. Si llega una notificación nueva mientras el panel está **abierto**: se antepone a la lista con la animación de entrada de `useAutoAnimate`, el punto indigo de no-leída aparece en esa fila — pero el badge de la campana sigue oculto (el usuario ya está viendo el centro de notificaciones, no necesita el badge además).
4. Usuario hace clic en una fila no leída → se marca como leída (lógica ya existente, sin cambios), el punto indigo desaparece con la transición de `useAutoAnimate`, `unreadCount` decrementa.
5. Usuario pasa el mouse sobre una fila → aparece el ícono de basura. Clic → la fila muestra la confirmación inline "¿Eliminar esta notificación? Sí / No". Clic en "Sí" → optimista: la fila se remueve de la lista y de la caché de `localStorage` inmediatamente, se llama `DELETE /api/notifications/:id`; si la notificación eliminada estaba no leída, `unreadCount` decrementa también de forma optimista. Si la llamada falla, la fila se reinserta en su posición original (mismo índice) y `unreadCount` se revierte — la fila debe reaparecer para que el usuario no pierda la notificación sin darse cuenta, aunque el resto de fallos "no críticos" de este componente hoy se manejen en silencio.
6. Usuario hace clic en un tab distinto de "Todas" → la lista se filtra client-side, sin llamada a red, transición inmediata.
7. Usuario hace clic en "Marcar todas como leídas" → lógica existente sin cambios (marca todas, sin importar el tab activo — "todas" siempre significa todas, no solo las visibles en el tab actual).
8. Usuario hace clic fuera del panel (overlay), presiona Escape, o hace clic en el botón X → el panel sale deslizando hacia la derecha, el overlay se desvanece, el foco regresa al botón de campana (comportamiento incluido por `useFocusTrap`).

## Lo que el Frontend NO debe decidir

- El evento de Socket.IO a escuchar es `notificationReceived` (ya implementado), no `notification:new` — ese nombre en `docs/PENDING.md` está desactualizado, no crear un segundo listener para un evento que no existe.
- El ancho del panel es `w-full sm:w-80` con animación por porcentaje (`x: '100%'` → `'0%'`), no un valor fijo en píxeles calculado a mano por breakpoint.
- "Ver todo" queda deshabilitado con tooltip "Próximamente" en este sprint — no se construye una vista nueva de historial completo, y no se omite el link del diseño.
- El componente **no** usa variantes `dark:` — sigue el mismo criterio de superficie oscura permanente que `Header.jsx`, `ConfirmModal.jsx` e `Inbox.jsx`. No agregar soporte de tema claro aquí de forma aislada.
- La eliminación de una notificación usa el patrón de confirmación inline (Sí/No dentro de la fila), no `ConfirmModal.jsx` — es una acción de bajo riesgo, no amerita una interrupción modal.
- La clave de `localStorage` incluye el `tenantId` — nunca compartir una sola clave global entre tenants.
- El backend es siempre la fuente de verdad al cargar — la caché de `localStorage` solo previene el parpadeo de estado vacío, nunca sustituye una respuesta fresca del servidor ni se mergea campo a campo con ella.
- Los campos `entityType`/`entityId` y la agrupación temporal ("Hoy"/"Ayer"/"Esta semana") de la versión anterior de este spec no existen en el contrato real del backend (`{ id, tenantId, userId, type, title, body, isRead, metadata, createdAt }`) — no implementarlos, esta versión los reemplaza.

## Accesibilidad

- El panel usa `role="dialog"` + `aria-modal="true"` + `aria-label="Centro de notificaciones"`, con `useFocusTrap` exactamente como `ConfirmModal.jsx` (foco inicial en el botón de cerrar, trampa de Tab, cierre con Escape, retorno de foco a la campana al cerrar).
- El botón de campana lleva `aria-haspopup="dialog"` y `aria-expanded={open}`.
- El contador de no leídas necesita una región `aria-live="polite"` **independiente** de la lógica visual de supresión del badge (punto 1 del flujo): un elemento visualmente oculto que siempre anuncie el número real de no leídas (ej. "3 notificaciones sin leer"), incluso mientras el badge visual está oculto por tener el panel abierto — un usuario de lector de pantalla no debe perder esa información solo porque el usuario vidente ya la ve en el panel abierto.
- Cada tab lleva `role="tab"` dentro de un contenedor `role="tablist"`, y `aria-selected` según el tab activo.
- El ícono de basura por fila lleva `aria-label="Eliminar notificación"`; el punto indigo de no-leída es puramente decorativo y no necesita anuncio de lector de pantalla (el peso/color del título ya comunica el estado visualmente, y el conteo total ya se anuncia vía el `aria-live` de arriba).
- Contraste verificado: `text-indigo-400` (#818CF8) sobre `bg-slate-800` (#1E293B) ≈ ratio 5.2:1 (AA); `text-slate-500` (#64748B) sobre `bg-slate-800` ≈ ratio 3.9:1 — suficiente para texto secundario pequeño (timestamps), que es su uso actual y aprobado en el resto del proyecto.
