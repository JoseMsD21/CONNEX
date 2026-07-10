# UX Spec — Chat Input Enriquecido

> **Sprint:** UX-APP-12  
> **Estado:** Spec aprobado — listo para implementar  
> **Diseñado:** 2026-07-01  
> **Implementar en:** `frontend/src/components/MessageInput.jsx` (refactorizar) + `frontend/src/components/ui/EmojiPicker.jsx` (nuevo) + `frontend/src/components/ui/ReplyPreview.jsx` (nuevo)  
> **Dependencias:** emoji-picker-element package  
> **Referencia técnica:** `docs/guides/FRONTEND_GUIDE.md` → Chat section

---

## Objetivo UX

El área de composición es donde el agente pasa el 80% de su tiempo. Cada herramienta que se le dé (emojis, formato, responder a un mensaje específico, adjuntos) reduce el tiempo de respuesta y mejora la calidad del servicio.

---

## 1. Mockup ASCII — Input completo

```
┌──────────────────────────────────────────────────────────────────────────────────────┐
│ ChatPanel — área inferior                                                             │
│ bg-slate-800/50  border-t border-slate-700                                           │
│                                                                                       │
│ ┌───────────────────────────────────────────────────────────────────────────────┐    │
│ │ ReplyPreview (condicional — cuando el agente hace clic en "Responder")        │    │
│ │ bg-slate-700/50  border-l-2 border-indigo-500  rounded  px-3 py-2  mx-4 mt-3 │    │
│ │                                                                               │    │
│ │  ↩ Respondiendo a [Nombre del contacto / agente]                [×]           │    │
│ │  "[Texto del mensaje original, máx 80 chars...]"                              │    │
│ └───────────────────────────────────────────────────────────────────────────────┘    │
│                                                                                       │
│ ┌─── Toolbar de formato ───────────────────────────────────────────────────────┐    │
│ │  [B]  [I]  [~S~]  │  [😊]  │  [📎]  │  [@]               text-slate-400     │    │
│ │  negrita cursiva tachado  emoji  adjunto  mencionar                          │    │
│ └──────────────────────────────────────────────────────────────────────────────┘    │
│                                                                                       │
│ ┌─── Área de texto ────────────────────────────────────────────────────────────┐    │
│ │  Escribe un mensaje... (placeholder)                                          │    │
│ │                                                                               │    │
│ │  (textarea autoexpandible min-rows:1 max-rows:6)                             │    │
│ └──────────────────────────────────────────────────────────────────────────────┘    │
│                                                                                       │
│  [0 / 4096]  ←  contador de caracteres (derecha, visible cuando > 3500)      [→]   │
│   counter text-slate-500 text-xs                                      send button    │
└──────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Toolbar de formato

### Botones

| Botón | Label accesible | Shortcut | Comportamiento |
|---|---|---|---|
| **B** | Negrita | `Ctrl+B` | Envuelve selección en `*...*` (formato WhatsApp) |
| *I* | Cursiva | `Ctrl+I` | Envuelve selección en `_..._` |
| ~~S~~ | Tachado | `Ctrl+Shift+X` | Envuelve selección en `~...~` |
| 😊 | Emojis | ninguno | Abre EmojiPicker debajo del toolbar |
| 📎 | Adjuntar | ninguno | Abre `<input type="file">` oculto |
| @ | Mencionar | `@` en el texto | Abre lista de agentes desplegable |

### Estilos del toolbar

```
bg-slate-800  border-b border-slate-700  px-3 py-1.5  flex items-center gap-1
```

Cada botón: `p-1.5 rounded hover:bg-slate-700 text-slate-400 hover:text-white text-sm font-mono transition-colors`

Separadores `│`: `w-px h-4 bg-slate-600 mx-1`

### Tooltip al hover

Nombre de la acción + shortcut si existe. `title` HTML es suficiente — no requiere componente extra.

---

## 3. Formato de texto (WhatsApp-compatible)

### Lógica de aplicación

```js
const applyFormat = (textarea, wrapper) => {
  const start = textarea.selectionStart;
  const end = textarea.selectionEnd;
  const selected = textarea.value.slice(start, end);

  if (!selected) {
    // Sin selección: insertar los wrappers con cursor en el medio
    const newText = textarea.value.slice(0, start) + wrapper + wrapper + textarea.value.slice(end);
    textarea.value = newText;
    textarea.setSelectionRange(start + wrapper.length, start + wrapper.length);
  } else {
    // Con selección: envolver
    const wrapped = wrapper + selected + wrapper;
    const newText = textarea.value.slice(0, start) + wrapped + textarea.value.slice(end);
    textarea.value = newText;
    textarea.setSelectionRange(start, start + wrapped.length);
  }
};
```

### Vista previa del formato

Debajo del área de texto, cuando el mensaje contiene formato, mostrar un `<p className="text-xs text-slate-500 px-4 pb-2">` con:

```
Vista previa: **Hola** _mundo_ — exactamente como lo verá el cliente
```

El render de la vista previa convierte `*texto*` → `<strong>texto</strong>` etc.

---

## 4. Contador de caracteres

### Visibilidad

Solo visible cuando `charCount > 3500`. En ese punto aparece con `animate-fade-in` (tailwindcss-animate).

### Colores

- `charCount <= 3500`: no se muestra
- `3501–4000`: `text-amber-400` — "3842 / 4096"
- `4001–4096`: `text-red-400` — "4050 / 4096"
- `> 4096`: `text-red-500 font-bold` — "4120 / 4096" — botón de enviar se deshabilita

---

## 5. Emoji Picker

### Implementación

```bash
npm install emoji-picker-element
```

`emoji-picker-element` es un Web Component — funciona sin wrapper de React.

### Componente wrapper

```jsx
// frontend/src/components/ui/EmojiPicker.jsx
import { useEffect, useRef } from 'react';

export function EmojiPicker({ onSelect, onClose }) {
  const ref = useRef(null);

  useEffect(() => {
    import('emoji-picker-element'); // lazy import del Web Component
    const picker = ref.current;
    const handler = (e) => onSelect(e.detail.unicode);
    picker.addEventListener('emoji-click', handler);
    return () => picker.removeEventListener('emoji-click', handler);
  }, [onSelect]);

  return (
    <div className="absolute bottom-full left-0 mb-1 z-20 shadow-xl rounded-xl overflow-hidden border border-slate-700">
      <emoji-picker ref={ref} class="light" />
    </div>
  );
}
```

### Posición

El picker aparece `absolute bottom-full left-0 mb-1` relativo al toolbar — no flota sobre los mensajes sino debajo del toolbar hacia arriba.

### Tema

`class="dark"` cuando `theme === 'dark'`, `class="light"` cuando `theme === 'light'`. El elemento responde al atributo automáticamente.

---

## 6. Adjuntos de imagen

### Flujo

1. Clic en 📎 → `document.getElementById('msg-file-input').click()`
2. Input file oculto: `<input id="msg-file-input" type="file" accept="image/*,video/*,application/pdf" className="hidden" />`
3. Al seleccionar archivo: mostrar `AttachmentPreview` encima del textarea

### AttachmentPreview

```
┌──────────────────────────────────────────────────────────────────┐
│ bg-slate-700  rounded-lg  px-3 py-2  mx-4  flex items-center gap│
│                                                                   │
│  [thumbnail 40×40 object-cover rounded]                          │
│  nombre-del-archivo.jpg (tamaño: 245KB)                          │
│  [×] eliminar                                                     │
└──────────────────────────────────────────────────────────────────┘
```

Archivos > 10MB: mostrar error inline "El archivo supera el límite de 10MB" en `text-red-400 text-xs`.

---

## 7. Responder a un mensaje específico (Reply)

### Trigger

En cada burbuja de mensaje del chat, al hacer hover aparece un toolbar flotante con acciones:

```
[↩ Responder]  [📋 Copiar]  [✨ IA]
bg-slate-800  border border-slate-700  rounded-lg  shadow-lg
text-xs  px-2 py-1  flex gap-1
```

Al hacer clic en "↩ Responder": mostrar el `ReplyPreview` en el input y hacer foco al textarea.

### ReplyPreview component

```jsx
// frontend/src/components/ui/ReplyPreview.jsx
export function ReplyPreview({ message, onCancel }) {
  return (
    <motion.div
      initial={{ height: 0, opacity: 0 }}
      animate={{ height: 'auto', opacity: 1 }}
      exit={{ height: 0, opacity: 0 }}
      className="mx-4 mt-3 flex items-start gap-2 bg-slate-700/50 border-l-2 border-indigo-500 rounded px-3 py-2"
    >
      <div className="flex-1 min-w-0">
        <p className="text-xs font-semibold text-indigo-400 mb-0.5">
          ↩ Respondiendo a {message.senderName}
        </p>
        <p className="text-xs text-slate-400 truncate">{message.content.slice(0, 80)}</p>
      </div>
      <button onClick={onCancel} className="text-slate-500 hover:text-white shrink-0">
        <X size={14} />
      </button>
    </motion.div>
  );
}
```

### Enviar con contexto de reply

Al enviar el mensaje, incluir en el payload:
```js
{
  content: messageText,
  replyTo: { messageId: originalMessage.id, preview: originalMessage.content.slice(0, 80) }
}
```

---

## 8. Menciones de agente (@)

### Trigger

Al escribir `@` en el textarea, mostrar lista desplegable de agentes del equipo.

### Filtrado

A medida que el agente escribe `@Car`, filtrar por nombre que empiece con "Car".

### UI de la lista

```
┌────────────────────────────────────────────┐
│ absolute bottom-full left-0 mb-1           │
│ bg-slate-800  border border-slate-700      │
│ rounded-xl  shadow-lg  overflow-hidden     │
│ w-[240px]  max-h-[180px]  overflow-y-auto  │
│                                            │
│  [avatar]  Carlos Pérez   (Agente)         │
│  [avatar]  Carmen López   (Admin)          │
└────────────────────────────────────────────┘
```

Cada ítem: `flex items-center gap-2 px-3 py-2 hover:bg-slate-700 cursor-pointer text-sm text-slate-200`

Al seleccionar: insertar `@NombreCompleto ` en el textarea con un espacio al final.

### Fuente de datos

```js
GET /api/tenant/members?role=agent,admin&limit=20
```

Cargar una sola vez al montar el componente — no re-fetch en cada `@`.

---

## 9. Draft persistente

```js
// Guardar el borrador mientras el agente escribe (debounce 800ms)
sessionStorage.setItem(`connex_draft_${conversationId}`, inputText);

// Restaurar al cambiar de conversación
const savedDraft = sessionStorage.getItem(`connex_draft_${conversationId}`) ?? '';
setInputText(savedDraft);

// Limpiar al enviar
sessionStorage.removeItem(`connex_draft_${conversationId}`);
```

Si hay un draft guardado, mostrar un badge sutil sobre el textarea:
`💾 Borrador guardado  text-xs text-slate-500`

---

## 10. Envío del mensaje

### Botón de enviar

`bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg p-2`

Deshabilitado cuando: `inputText.trim() === '' && !attachedFile` | `charCount > 4096` | `isSending`

### Shortcut de envío

`Ctrl+Enter` — enviar el mensaje directamente desde el textarea.

`Enter` solo: nueva línea (comportamiento estándar de textarea). Documentar en los shortcuts de UX-APP-07.

### Estado de envío

Mientras `isSending === true`:
- El botón muestra `<Loader2 className="animate-spin" size={16} />`
- El textarea se deshabilita (`disabled`)
- El toolbar se deshabilita

---

## 11. Autoexpansión del textarea

```js
const handleInput = (e) => {
  e.target.style.height = 'auto';
  e.target.style.height = Math.min(e.target.scrollHeight, 144) + 'px'; // max 6 líneas ≈ 144px
  setInputText(e.target.value);
};
```

`min-h-[44px]` (1 línea), `max-h-[144px]` (6 líneas). Cuando supera 6 líneas el textarea hace scroll interno.
