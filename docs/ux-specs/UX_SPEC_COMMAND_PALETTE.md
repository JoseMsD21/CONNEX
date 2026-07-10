# UX Spec — Command Palette ⌘K

> **Sprint:** UX-APP-02  
> **Estado:** Spec aprobado — listo para implementar  
> **Diseñado:** 2026-07-01  
> **Implementar en:** `frontend/src/components/ui/CommandPalette.jsx` (nuevo) + `frontend/src/components/Dashboard.jsx` (listener global) + `frontend/src/components/Header.jsx` (botón de búsqueda)  
> **Dependencias:** VISUAL-01 (ThemeContext), cmdk package  
> **Referencia técnica:** `docs/guides/FRONTEND_GUIDE.md`

---

## Objetivo UX

Permitir que el agente navegue a cualquier vista, ejecute acciones frecuentes y busque entidades en menos de 2 segundos sin levantar las manos del teclado. Es la interfaz power-user número uno del producto.

---

## 1. Mockup ASCII — Estado abierto

```
                     ┌──────────────────────────────────────────────────────┐
                     │  CommandPalette overlay                               │
                     │  bg-black/60  backdrop-blur-sm  fixed inset-0 z-50   │
                     │                                                       │
                     │         ┌──────────────────────────────────────┐      │
                     │         │ CommandDialog                        │      │
                     │         │ bg-slate-900  border border-slate-700│      │
                     │         │ rounded-2xl  shadow-2xl  w-[640px]  │      │
                     │         │ max-h-[480px]  overflow-hidden       │      │
                     │         │                                      │      │
                     │         │ ┌────────────────────────────────┐   │      │
                     │         │ │ 🔍  Buscar o escribir un      │   │      │
                     │         │ │     comando...                 │   │      │
                     │         │ │ border-b border-slate-700      │   │      │
                     │         │ └────────────────────────────────┘   │      │
                     │         │                                      │      │
                     │         │  Recientes                           │      │
                     │         │  ├─ 🕐  Inbox                        │      │
                     │         │  ├─ 🕐  Contactos                    │      │
                     │         │  └─ 🕐  Reporte semanal             │      │
                     │         │                                      │      │
                     │         │  Navegar                             │      │
                     │         │  ├─ 🏠  Inicio                       │      │
                     │         │  ├─ 📥  Inbox                        │      │
                     │         │  ├─ 👥  Contactos                    │      │
                     │         │  ├─ 📊  Reportes                     │      │
                     │         │  ├─ ⚙️  Configuración                │      │
                     │         │  └─ 📣  Campañas                     │      │
                     │         │                                      │      │
                     │         │  Acciones                            │      │
                     │         │  ├─ ✉️  Nueva conversación           │      │
                     │         │  ├─ 👤  Buscar contacto              │      │
                     │         │  └─ 📋  Crear campaña                │      │
                     │         │                                      │      │
                     │         │ ─────────────────────────────────── │      │
                     │         │ ↑↓ navegar  ↵ ejecutar  esc cerrar  │      │
                     │         └──────────────────────────────────────┘      │
                     └──────────────────────────────────────────────────────┘
```

---

## 2. Estado con búsqueda activa (texto escrito)

```
                     │         ┌──────────────────────────────────────┐      │
                     │         │ 🔍  whatsapp              [×]       │      │
                     │         │ border-b border-slate-700            │      │
                     │         │                                      │      │
                     │         │  Conversaciones    2 resultados      │      │
                     │         │  ├─ 💬  María López — WhatsApp      │      │
                     │         │  │       "Hola, necesito ayuda..."   │      │
                     │         │  └─ 💬  Juan Ríos — WhatsApp        │      │
                     │         │          "Mi pedido #..."            │      │
                     │         │                                      │      │
                     │         │  Contactos         1 resultado       │      │
                     │         │  └─ 👤  Carlos Ruiz (WhatsApp)      │      │
                     │         │                                      │      │
                     │         │  Navegar           1 resultado       │      │
                     │         │  └─ ⚙️  Config → Canales → WhatsApp  │      │
                     │         │                                      │      │
                     │         │ ─────────────────────────────────── │      │
                     │         │ ↑↓ navegar  ↵ ir a resultado  esc   │      │
                     │         └──────────────────────────────────────┘      │
```

---

## 3. Implementación técnica

### Instalación

```bash
npm install cmdk
```

### Estructura del componente

```jsx
// frontend/src/components/ui/CommandPalette.jsx
import { Command } from 'cmdk';

export function CommandPalette({ isOpen, onClose }) {
  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-start justify-center pt-[20vh]"
          onClick={onClose}
        >
          <motion.div
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.95, opacity: 0 }}
            transition={{ duration: 0.15 }}
            onClick={e => e.stopPropagation()}
          >
            <Command
              className="w-[640px] max-h-[480px] rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl overflow-hidden"
            >
              <Command.Input placeholder="Buscar o escribir un comando..." />
              <Command.List>
                <Command.Empty>Sin resultados para esta búsqueda.</Command.Empty>

                {/* Grupo: Recientes */}
                <Command.Group heading="Recientes">
                  {/* Mapear historial de localStorage */}
                </Command.Group>

                {/* Grupo: Navegar */}
                <Command.Group heading="Navegar">
                  {NAV_COMMANDS.map(cmd => (
                    <Command.Item key={cmd.id} onSelect={() => { cmd.action(); onClose(); }}>
                      <cmd.Icon size={16} />
                      {cmd.label}
                    </Command.Item>
                  ))}
                </Command.Group>

                {/* Grupo: Acciones */}
                <Command.Group heading="Acciones">
                  {ACTION_COMMANDS.map(cmd => (
                    <Command.Item key={cmd.id} onSelect={() => { cmd.action(); onClose(); }}>
                      <cmd.Icon size={16} />
                      {cmd.label}
                    </Command.Item>
                  ))}
                </Command.Group>

                {/* Grupo: Resultados de búsqueda — solo cuando query.length >= 2 */}
              </Command.List>
            </Command>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
```

### Listener global en Dashboard.jsx

```jsx
useEffect(() => {
  const handleKeyDown = (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
      e.preventDefault();
      setCommandPaletteOpen(prev => !prev);
    }
    if (e.key === 'Escape') setCommandPaletteOpen(false);
  };
  document.addEventListener('keydown', handleKeyDown);
  return () => document.removeEventListener('keydown', handleKeyDown);
}, []);
```

---

## 4. Comandos de Navegación

| ID | Ícono | Label | Acción |
|---|---|---|---|
| `nav-home` | `Home` | Inicio | `setCurrentView('home')` |
| `nav-inbox` | `Inbox` | Inbox | `setCurrentView('inbox')` |
| `nav-contacts` | `Users` | Contactos | `setCurrentView('contacts')` |
| `nav-pipeline` | `Kanban` | Pipeline | `setCurrentView('pipeline')` |
| `nav-campaigns` | `Megaphone` | Campañas | `setCurrentView('campaigns')` |
| `nav-reports` | `BarChart2` | Reportes | `setCurrentView('reports')` |
| `nav-settings` | `Settings` | Configuración | `setCurrentView('settings')` |
| `nav-knowledge` | `BookOpen` | Base de conocimiento | `setCurrentView('knowledge')` |
| `nav-workflows` | `Workflow` | Automatizaciones | `setCurrentView('workflows')` |

### Atajos de teclado contextuales en el palette

Al final de cada ítem de navegación, mostrar el shortcut equivalente `G I`, `G C`, etc. en `text-xs text-slate-500`.

---

## 5. Comandos de Acción

| ID | Ícono | Label | Acción |
|---|---|---|---|
| `action-new-conv` | `MessageSquarePlus` | Nueva conversación | `setShowNewConvModal(true)` |
| `action-search-contact` | `UserSearch` | Buscar contacto | `setCurrentView('contacts'); focusSearch()` |
| `action-new-campaign` | `Send` | Crear campaña | `setCurrentView('campaigns'); openNewForm()` |
| `action-invite-agent` | `UserPlus` | Invitar agente | `setCurrentView('settings'); openTeamTab()` |
| `action-toggle-theme` | `Moon` | Cambiar tema | `toggleTheme()` |
| `action-shortcuts` | `Keyboard` | Ver atajos de teclado | `setShowShortcutsModal(true)` |

---

## 6. Búsqueda de entidades

### Trigger

Cuando `query.length >= 2` y ningún comando de nav/acción matchea exacto, disparar:

```js
// Debounce 300ms
GET /api/search?q=${query}&index=all&limit=5
```

Si `MEILISEARCH_URL` no está configurado, hacer fetch a:
- `GET /api/chat/conversations?search=${query}&limit=3`
- `GET /api/contacts?search=${query}&limit=3`

### Render de resultados de búsqueda

Grupo "Conversaciones": cada ítem muestra avatar del canal + nombre del contacto + snippet del último mensaje (80 chars). Clic navega a la conversación.

Grupo "Contactos": avatar inicial + nombre + canal. Clic navega a `contacts` y selecciona el contacto.

Grupo "Campañas": ícono de campaña + nombre + estado. Clic navega a `campaigns` y selecciona la campaña.

### Término resaltado

Envolver el texto coincidente con `<mark className="bg-indigo-500/30 text-indigo-300 rounded px-0.5">{match}</mark>`.

---

## 7. Recientes — Historial local

### Persistencia

`localStorage.setItem('connex_palette_history', JSON.stringify(lastItems))` — máximo 5 ítems.

Guardar un ítem al seleccionarlo: `{ id, label, type: 'nav'|'action'|'search', timestamp }`.

### Render

El grupo "Recientes" solo aparece cuando `query === ''` (palette recién abierto).

---

## 8. Estilos CSS del componente cmdk

```css
/* En index.css o en un módulo — sobrescribir los defaults de cmdk */
[cmdk-input] {
  @apply w-full bg-transparent px-4 py-3.5 text-sm text-slate-200 placeholder-slate-500 outline-none;
}

[cmdk-group-heading] {
  @apply px-4 py-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500;
}

[cmdk-item] {
  @apply flex items-center gap-3 px-4 py-2.5 text-sm text-slate-300 cursor-pointer rounded-lg mx-1;
  @apply aria-selected:bg-indigo-600/40 aria-selected:text-white;
}

[cmdk-separator] {
  @apply border-t border-slate-700 my-1;
}

[cmdk-list] {
  @apply max-h-[360px] overflow-y-auto py-2;
}
```

---

## 9. Footer del palette

Siempre visible, `sticky bottom-0 bg-slate-900 border-t border-slate-700`:

```
↑ ↓  navegar    ↵  ejecutar    Esc  cerrar
```

`text-xs text-slate-500 px-4 py-2 flex gap-4`

---

## 10. Botón de búsqueda en Header

En `Header.jsx`, agregar a la derecha (antes de las notificaciones):

```jsx
<button
  onClick={() => setCommandPaletteOpen(true)}
  className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-slate-400 text-sm hover:border-slate-600 transition-colors"
>
  <Search size={14} />
  <span className="hidden md:inline">Buscar...</span>
  <kbd className="hidden lg:inline text-xs bg-slate-700 px-1.5 py-0.5 rounded text-slate-400">⌘K</kbd>
</button>
```

---

## 11. Accesibilidad

- El `Command.Dialog` (o el overlay) recibe `aria-label="Paleta de comandos"`
- El input tiene `aria-label="Buscar comandos"`
- Al abrir el palette, el foco va automáticamente al input (cmdk lo hace por defecto)
- Al cerrar, el foco vuelve al elemento que lo tenía antes (`document.activeElement` antes de abrir)
- `role="dialog"` + `aria-modal="true"` en el contenedor
