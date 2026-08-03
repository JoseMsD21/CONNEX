# Accesibilidad (a11y) — CONNEX

Referencia única de las decisiones de accesibilidad tomadas en el proyecto. Consolida el cierre de `AUDIT-ALTO-08` (2026-07-04) y `UX-APP-10` (2026-07-13). Ver `docs/PENDING.md` y `docs/COMPLETED.md` para el historial de tickets.

## 1. Modales — `role="dialog"` + focus trap

### Patrón obligatorio para todo modal nuevo

Todo componente que renderiza un overlay `fixed inset-0` a pantalla completa con un panel centrado (no un drawer de navegación, no un dropdown) debe llevar en el contenedor del panel:

```jsx
<div
  role="dialog"
  aria-modal="true"
  aria-labelledby="mi-modal-title"   {/* o aria-label="..." si el título es dinámico/no existe un <h*> fijo */}
>
  <h2 id="mi-modal-title">Título del modal</h2>
  ...
</div>
```

- Usa `aria-labelledby` apuntando al `id` del `<h2>`/`<h3>` visible cuando el modal tiene un título fijo en el DOM.
- Usa `aria-label` estático cuando el título cambia según el paso (wizards) o no hay un heading dedicado.
- El botón de cerrar siempre lleva `aria-label="Cerrar"` (o más específico, ej. `"Cerrar editor"`) — nunca depende solo del ícono `X` de `lucide-react` para transmitir su función.

### Focus trap (`useFocusTrap`)

Hook en `frontend/src/hooks/useFocusTrap.js`. Atrapa el foco dentro del modal (Tab/Shift+Tab no se escapan al resto de la página) y cierra con `Escape`. Aísla diálogos anidados vía `closest('[role="dialog"]')`, así que un modal de confirmación abierto sobre otro modal no le roba el foco al padre.

**Aplicado a (AUDIT-ALTO-08, 2026-07-04):**
- `frontend/src/components/views/ConfirmModal.jsx`
- `frontend/src/components/campaigns/CampaignForm.jsx`
- `frontend/src/components/views/WorkflowBuilder.jsx`

**Deuda pendiente:** los modales agregados/verificados en `UX-APP-10` (lista completa abajo) recibieron `role="dialog"` + `aria-modal` + `aria-labelledby`/`aria-label`, pero **no** `useFocusTrap` — quedó fuera de alcance de ese ticket (ver sección "Pendiente" al final). El foco funciona vía tabbing normal del navegador; Escape no cierra estos modales todavía.

### Inventario completo de modales reales (`role="dialog"` verificado)

| Componente | `aria-modal` | Título | Focus trap |
|---|---|---|---|
| `views/ConfirmModal.jsx` | Sí | `aria-labelledby` | Sí |
| `campaigns/CampaignForm.jsx` | Sí | `aria-label` | Sí |
| `views/WorkflowBuilder.jsx` | Sí | `aria-label` | Sí |
| `ui/CommandPalette.jsx` | Sí | `aria-label` | No |
| `ui/NotificationsBell.jsx` | Sí | — | No |
| `settings/AddDocumentModal.jsx` | Sí | `aria-labelledby` | No |
| `settings/AgentFormModal.jsx` | Sí | `aria-labelledby` | No |
| `campaigns/CampaignRecipientsModal.jsx` | Sí | `aria-label` | No |
| `landing/DemoVideoModal.jsx` | Sí | `aria-label` | No |
| `views/OnboardingWizard.jsx` | Sí | `aria-labelledby` (heading `sr-only`) | No |
| `views/KnowledgeBase.jsx` (modal crear/editar artículo) | Sí | `aria-labelledby` | No |
| `channels/ChannelCatalogPage.jsx` (panel de configuración de canal) | Sí | `aria-labelledby` | No |
| `channels/TelegramConnectWizard.jsx` | Sí | `aria-label` | No |
| `views/Settings.jsx` → `InvitationTokenModal` | Sí | `aria-labelledby` | No |
| `views/Settings.jsx` → confirmación "Remover miembro" | Sí | `aria-labelledby` | No |
| `views/Settings.jsx` → `RawTokenModal` | Sí | `aria-labelledby` | No |
| `views/Settings.jsx` → confirmación "Revocar token" | Sí | `aria-labelledby` | No |

### Descartados explícitamente (NO son diálogos modales)

Estos componentes usan `fixed inset-0` pero son drawers de navegación u overlays de click-away de un dropdown, no diálogos — forzarles `role="dialog"` sería semánticamente incorrecto (un dialog interrumpe el flujo y espera ser cerrado explícitamente; un drawer de navegación o un menú desplegable no):

- `views/Sidebar.jsx` — el `fixed inset-0` es el backdrop del drawer de navegación móvil (`aria-hidden="true"`, sin `role`). Es navegación, no un diálogo.
- `views/Header.jsx` (`AgentStatusDropdown`) — el `fixed inset-0` es el overlay de click-away de un menú desplegable. El menú en sí recibió `role="menu"` + `aria-label` con `role="menuitem"` en cada opción (ver sección 4).

## 2. Toasts — `role="alert"` vs `role="status"`

`frontend/src/components/ui/Toast.jsx` asigna el rol ARIA según el tipo:

```jsx
const isError = toast.type === 'error';
const liveRegionProps = isError
  ? { role: 'alert' }                          // assertive implícito — interrumpe al usuario
  : { role: 'status', 'aria-live': 'polite' };  // no interrumpe, se anuncia cuando el AT esté libre
```

- **`error` → `role="alert"`** (equivalente a `aria-live="assertive"` implícito): un fallo necesita atención inmediata del lector de pantalla.
- **`success` / `info` / `warning` → `role="status"` + `aria-live="polite"`**: confirmaciones que no deben cortar lo que el usuario esté haciendo o escuchando.

**Corrección de code review (2026-07-13):** `frontend/src/components/ui/ToastContainer.jsx` tenía además `aria-live="polite"` en el contenedor `role="region"` a nivel de grupo. Anidar un segundo `aria-live="polite"` sobre un `role="status"` (también `aria-live="polite"` implícito) o `role="alert"` (`aria-live="assertive"` implícito) es el antipatrón "nested live regions" — el comportamiento entre lectores de pantalla es inconsistente y en la práctica puede producir doble anuncio en la misma inserción al DOM, no solo en teoría. Se quitó el `aria-live` del contenedor; `role="region"` + `aria-label="Notificaciones"` se mantienen como landmark de agrupación (sin comportamiento de región activa), y cada `Toast` individual sigue siendo la única fuente de la urgencia correcta (`alert` vs `status`+`polite`).

**Patrón para toasts nuevos:** si se agrega un tipo de toast nuevo (distinto de success/error/warning/info), decidir explícitamente su urgencia y asignarlo a uno de los dos patrones — nunca dejarlo sin `role`.

## 3. `SkipToContent`

`frontend/src/components/ui/SkipToContent.jsx` — link "Saltar al contenido principal", oculto con `sr-only` y visible solo al recibir foco por teclado (`focus:not-sr-only`). Apunta a `#main-content`.

Montado en `frontend/src/App.jsx`, dentro de `AuthenticatedLayout` (el layout autenticado — sidebar + dashboard), justo antes del `<div className="flex h-screen ...">`. El `id="main-content"` vive en el `<main>` que envuelve `<Dashboard />`.

```jsx
<main id="main-content" tabIndex={-1} className="flex-1 min-w-0 overflow-hidden outline-none">
  <Dashboard ... />
</main>
```

`tabIndex={-1}` es necesario porque un `<main>` no es focuseable nativamente — sin él, el navegador haría scroll hasta el elemento al activar el link pero el foco de teclado se quedaría atrás en el propio link, y un lector de pantalla no anunciaría el cambio de contexto. `outline-none` quita el anillo de foco por defecto del navegador sobre todo el contenedor (no es un control interactivo real, solo el destino del salto).

**No se agregó en páginas públicas** (`Landing`, `Login`, páginas legales, etc.) — esas rutas tienen navegación mucho más corta (un header, no un sidebar completo de 10+ ítems), por lo que el beneficio de un skip-link es marginal. Si se agrega contenido de navegación extenso a esas páginas en el futuro, replicar el mismo patrón ahí.

## 4. Menús desplegables — `role="menu"`

`AgentStatusDropdown` en `frontend/src/components/views/Header.jsx` (selector de estado del agente: Disponible/Ausente/No disponible) recibió:

```jsx
<div role="menu" aria-label="Cambiar estado del agente">
  <button role="menuitem" onClick={...}>...</button>
  ...
</div>
```

**Alcance deliberadamente limitado:** solo se agregó la semántica de rol (`menu`/`menuitem`). El patrón ARIA APG completo para `menu` también espera navegación con flechas (↑/↓), `Home`/`End` y `Escape` gestionados por el propio componente — eso no se implementó (fuera de alcance de `UX-APP-10`, que es solo atributos, no lógica de interacción). Con solo los roles, un lector de pantalla ya anuncia correctamente "menú, 3 opciones" en vez de una lista genérica de botones; la navegación sigue siendo por Tab secuencial, no por flechas.

`UserMenu.jsx` y `TenantSwitcher.jsx` (otros dropdowns renderizados en `Header.jsx`) no se tocaron — no estaban en el alcance de este ticket. Evaluar en una pasada futura de menús si califican para el mismo tratamiento.

## 5. Contador de conversaciones no leídas — `aria-live` (pendiente, no implementado)

`UX-APP-10` pedía `aria-live="polite"` en el contador de conversaciones no leídas del ítem "Bandeja de Entrada" del sidebar. **Se verificó que ese contador no existe hoy en `frontend/src/components/views/Sidebar.jsx`** — el array `MENU_ITEMS` no renderiza ningún badge numérico junto al ítem `inbox`. Los únicos contadores de "no leído" que existen en el código están en:

- `frontend/src/components/ui/NotificationsBell.jsx` (contador de notificaciones, no de conversaciones)
- `frontend/src/components/views/Inbox.jsx` (estado interno de la bandeja)

Ambos archivos estaban bloqueados durante `UX-APP-10` por una sesión concurrente trabajando en Notification Center e Inbox Bulk Actions, y **no se tocaron** por esa razón — no por decisión de diseño.

**Pendiente real:** cuando se agregue un badge de conteo de conversaciones no leídas al ítem "Bandeja de Entrada" del sidebar (o cuando la sesión concurrente que edita `NotificationsBell.jsx`/`Inbox.jsx` termine), aplicar ahí:

```jsx
<span aria-live="polite" aria-atomic="true">{unreadCount}</span>
```

`aria-atomic="true"` para que el lector de pantalla anuncie el número completo en cada cambio, no solo el dígito que varió.

## 6. Orden de tabulación del sidebar

Se verificó manualmente el DOM de `frontend/src/components/views/Sidebar.jsx`: no hay ningún `tabIndex` positivo ni negativo previo en el archivo, por lo que el orden de tabulación sigue el orden natural del DOM — que coincide con el orden visual (logo/botón cerrar → ítems de navegación → sección de canales → filtros de estado → sección inferior con logout). **No se encontró ningún problema de orden ilógico.**

Sí se encontró y corrigió un problema real relacionado (no de orden, sino de foco fantasma): en mobile, framer-motion mueve el drawer fuera de pantalla con un `transform` cuando está cerrado, pero un `transform` **no** saca los elementos del flujo de tabulación — un usuario de teclado tabulando por la página podía aterrizar en botones de navegación invisibles. Se agregó el atributo nativo `inert` al `<motion.aside>` cuando el drawer está cerrado en mobile:

```jsx
{...(!isDesktopViewport && !isOpen ? { inert: '' } : {})}
```

`inert` saca todo el subárbol tanto del foco de teclado como del árbol de accesibilidad simultáneamente (a diferencia de `aria-hidden` solo, que si se usara solo generaría el antipatrón "aria-hidden con contenido focuseable adentro"). Soportado nativamente en Chrome 102+, Firefox 112+ y Safari 15.5+; en navegadores más antiguos el atributo se ignora silenciosamente y el comportamiento vuelve a ser el previo (drawer fuera de pantalla pero tabulable) — no hay regresión, solo ausencia de la mejora.

Los divs de "Filtros de estado" (Nuevo/En progreso/Resuelto) tienen `cursor-pointer` pero no `onClick` ni `role`/`tabIndex` — correctamente no reciben foco porque no son interactivos. (Nota: son visualmente engañosos por el cursor de puntero sin acción real, pero eso es un bug de UX/lógica funcional fuera del alcance de este ticket de accesibilidad — no se tocó.)

## 7. Contraste WCAG AA

Corregido hasta ahora (`AUDIT-ALTO-08`, 2026-07-04):
- Footer: `text-slate-600` → `text-slate-400`
- Canales deshabilitados del sidebar: `text-slate-600` → `text-slate-400`

**Deuda pendiente:** esa corrección cubrió únicamente los 2 casos reportados en el audit original. **No se ha hecho una pasada de contraste WCAG AA sobre el resto de la interfaz** (formularios, badges de estado, texto secundario en tarjetas, gráficas de Analytics/Reports, etc.). Es un audit completo de superficie considerable — requiere su propio ticket, no se resolvió aquí.

## 8. Lint automatizado — `eslint-plugin-jsx-a11y`

Instalado como devDependency en `frontend/package.json` (`UX-APP-10`, 2026-07-13).

**Estado: instalado, pendiente de wiring a un config de ESLint real.** El proyecto no tiene ningún archivo de configuración de ESLint (`.eslintrc*`, `eslint.config.js`) — el script `"lint"` en `package.json` es un placeholder (`echo 'Add eslint configuration when needed'`). Crear esa configuración completa (flat config de ESLint 9, reglas de `jsx-a11y` a activar, integración con el script `lint` y potencialmente con CI) es un ticket aparte — instalar la dependencia sin más sería prometer una verificación automática que hoy no existe.

## 9. Componentes con `aria-*`/`role=` — progreso

- **2026-07-04 (`AUDIT-ALTO-08`):** 22 de 53 componentes.
- **2026-07-13 (`UX-APP-10`):** +7 componentes con `role="dialog"` nuevo (`OnboardingWizard`, `KnowledgeBase` (modal artículo), `ChannelCatalogPage` (panel de canal), `TelegramConnectWizard`, y 4 modales dentro de `Settings.jsx` contados como parte del mismo archivo) + `Header.jsx` (`role="menu"`) + `Toast.jsx` (`role="alert"`/`role="status"`) + `Sidebar.jsx` (`inert`) + `SkipToContent.jsx` nuevo + `App.jsx` (`id="main-content"`, `tabIndex`).

No se recalculó la fracción exacta "X de 53" en este ticket — el conteo por grep recursivo de `AUDIT-ALTO-08` quedó desactualizado en cuanto se agregaron los componentes nuevos de este ticket; recalcularlo es trivial (`grep -rlE 'aria-|role='` sobre `frontend/src/components`) pero no aporta información nueva más allá de lo ya documentado arriba componente por componente.

## Pendiente (deuda de accesibilidad restante, fuera de alcance de `UX-APP-10`)

- Aplicar `useFocusTrap` + cierre con `Escape` a los modales nuevos listados en la sección 1 (hoy solo `ConfirmModal`, `CampaignForm` y `WorkflowBuilder` lo tienen).
- Navegación con flechas (↑/↓/Home/End/Escape) en `AgentStatusDropdown` para cumplir el patrón ARIA APG `menu` completo, no solo los roles.
- `aria-live="polite"` en el contador de conversaciones no leídas del sidebar — bloqueado porque el badge no existe todavía y los archivos relevantes (`NotificationsBell.jsx`, `Inbox.jsx`) estaban en edición concurrente durante este ticket.
- Auditoría completa de contraste WCAG AA sobre el resto de la UI (solo footer + sidebar deshabilitado están corregidos).
- Config real de ESLint con `eslint-plugin-jsx-a11y` activado (`.eslintrc`/`eslint.config.js` + wiring al script `lint`).
- Revisar `UserMenu.jsx` y `TenantSwitcher.jsx` (dropdowns de `Header.jsx` no evaluados en este ticket) para el mismo tratamiento `role="menu"` que `AgentStatusDropdown`.
