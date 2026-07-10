# UX Spec — Notification Center

> **Sprint:** UX-APP-06  
> **Estado:** Spec aprobado — listo para implementar  
> **Diseñado:** 2026-07-01  
> **Implementar en:** `frontend/src/components/NotificationsBell.jsx` (refactorizar) + `frontend/src/components/ui/NotificationPanel.jsx` (nuevo)  
> **Dependencias:** VISUAL-04 (Framer Motion), Socket.IO ya activo  
> **Referencia técnica:** `docs/AGENTS_QUICK_REF.md` → Socket.IO events

---

## Objetivo UX

Dar al agente visibilidad en tiempo real de todo lo que requiere su atención sin obligarle a revisar múltiples vistas. Un agente debe poder responder la pregunta "¿Qué necesito atender ahora?" en menos de 3 segundos desde cualquier vista del dashboard.

---

## 1. Mockup ASCII — Panel abierto

```
Header global: ─────────────────────────────────────────────────────────────────────────
               [← Dashboard]   Logo   [Buscar...]   🔔 3   [avatar]
               ────────────────────────────────────────────────────────────
                                                       ↓ al hacer clic en 🔔 3

                                          ┌────────────────────────────────────────┐
                                          │ NotificationPanel                      │
                                          │ w-[380px]  bg-slate-900                │
                                          │ border border-slate-700  rounded-xl    │
                                          │ shadow-2xl  overflow-hidden            │
                                          │                                        │
                                          │ ┌────────────────────────────────────┐ │
                                          │ │ Header del panel  h-[52px]         │ │
                                          │ │ "Notificaciones"  +  [✓ Todas]     │ │
                                          │ │ text-sm font-semibold text-white   │ │
                                          │ └────────────────────────────────────┘ │
                                          │                                        │
                                          │ ┌────────────────────────────────────┐ │
                                          │ │ Tabs de filtro                     │ │
                                          │ │ [Todas 8] [Menciones 2] [Asign. 3] │ │
                                          │ │ [Sistema 1]                        │ │
                                          │ └────────────────────────────────────┘ │
                                          │                                        │
                                          │ ── Hoy ────────────────────────────── │
                                          │                                        │
                                          │ ● [M] Juan te mencionó en conv. #4521 │
                                          │       "...@Ana necesito ayuda..."      │
                                          │       hace 3 min                       │
                                          │                                        │
                                          │ ● [A] Conv. #4520 asignada a ti       │
                                          │       por Carlos — María López         │
                                          │       hace 12 min                      │
                                          │                                        │
                                          │ ── Ayer ───────────────────────────── │
                                          │                                        │
                                          │ ○ [S] Canal WhatsApp reconectado       │
                                          │       hace 1d                          │
                                          │                                        │
                                          │ ── ─────────────────────────────────  │
                                          │  [Ver historial completo →]            │
                                          └────────────────────────────────────────┘
```

**Posición absoluta:** `top-[64px] right-4` — justo debajo del header.

---

## 2. Campana en el Header

### Estado sin notificaciones no leídas

```
🔔  (sin badge)
text-slate-400  hover:text-white
```

### Estado con notificaciones no leídas

```
🔔  [3]
     ↑
     badge: w-5 h-5  bg-red-500  text-white text-xs  rounded-full
     posición: absolute -top-1 -right-1
```

Badge desaparece (con `AnimatePresence`) cuando `unreadCount === 0`.

### Animación al llegar nueva notificación

La campana hace "ring": `animate-bounce` una vez + Framer Motion `rotate: [0, -15, 15, -10, 10, 0]` en 400ms.

---

## 3. Apertura y cierre del panel

### Apertura

Clic en la campana → panel entra desde arriba con:
```js
initial: { opacity: 0, y: -8, scale: 0.97 }
animate: { opacity: 1, y: 0, scale: 1 }
transition: { duration: 0.15, ease: 'easeOut' }
```

### Cierre

- Clic fuera del panel (overlay `fixed inset-0 z-40` transparente, debajo del panel)
- Tecla `Escape`
- Clic en la campana de nuevo (toggle)

Salida:
```js
exit: { opacity: 0, y: -8, scale: 0.97 }
```

---

## 4. Tabs de filtro

```
[Todas 8]  [Menciones 2]  [Asignaciones 3]  [Sistema 1]
```

- Tab activo: `border-b-2 border-indigo-500 text-white`
- Tab inactivo: `text-slate-400 hover:text-slate-200`
- El número es el count de notificaciones no leídas en esa categoría; si es 0, no se muestra el número

### Categorías

| Tab | Categoría | Eventos incluidos |
|---|---|---|
| Todas | todas | todo |
| Menciones | `mention` | Cuando alguien escribe `@tuNombre` en nota interna |
| Asignaciones | `assignment` | Conversación asignada al agente |
| Sistema | `system` | Canal reconectado/desconectado, error de webhook, nuevo agente en el equipo |

---

## 5. Ítem de notificación

```
┌────────────────────────────────────────────────────────┐
│ ● avatar/ícono  [Título de la notificación]   hace Xm  │
│                 [snippet de texto si aplica]            │
│                 [botón de acción → "Abrir conv."]       │
└────────────────────────────────────────────────────────┘
```

### Visual según estado de lectura

- No leída: `bg-indigo-600/10 border-l-2 border-indigo-500` — punto `●` en `bg-indigo-500`
- Leída: `bg-transparent` — punto `○` en `bg-slate-600`

### Interacciones por ítem

- **Clic en el ítem completo:** navegar a la entidad relacionada (conversación, canal, equipo) + marcar como leída
- **Hover:** muestra botón `×` en la esquina superior derecha para eliminar la notificación
- **El punto ● (no leída):** clic solo en él marca como leída sin navegar

---

## 6. Tipos de notificación — contenido exacto

### Mención

```
Ícono: avatar del agente que mencionó (inicial en circle)
Título: "[Agente] te mencionó en una conversación"
Snippet: primeros 60 chars del mensaje donde aparece la mención
Acción: [Abrir conversación →]
```

### Asignación

```
Ícono: MessageSquare de lucide, text-indigo-400
Título: "Conv. con [Contacto] fue asignada a ti"
Snippet: "Por [Agente asignador]"
Acción: [Ver conversación →]
```

### Canal desconectado

```
Ícono: AlertTriangle, text-amber-400
Título: "Canal [WhatsApp/Telegram/...] desconectado"
Snippet: "Revisa la configuración del canal"
Acción: [Ir a Configuración →]
```

### Canal reconectado

```
Ícono: CheckCircle, text-emerald-400
Título: "Canal [WhatsApp] reconectado"
Snippet: vacío
Acción: ninguna
```

### Nuevo agente

```
Ícono: UserPlus, text-indigo-400
Título: "[Nombre] se unió al equipo"
Snippet: "Rol: [Agente/Admin]"
Acción: [Ver equipo →]
```

---

## 7. Agrupación temporal

Las notificaciones se agrupan bajo dividers:

```
── Hoy ────────────────
[notificaciones de hoy]

── Ayer ────────────────
[notificaciones de ayer]

── Esta semana ──────────
[notificaciones de esta semana]
```

Divider: `text-xs text-slate-500 uppercase tracking-wider px-4 py-1 bg-slate-800/50`

---

## 8. Acción "Marcar todas como leídas"

Botón en el header del panel, solo visible cuando `unreadCount > 0`:

```
[✓ Marcar todas como leídas]
text-indigo-400 text-xs hover:underline
```

Al hacer clic: actualizar `read: true` en todas las notificaciones en `localStorage` + hacer `PATCH /api/notifications/read-all` si el endpoint existe.

---

## 9. Estado vacío

Cuando no hay notificaciones (o el tab activo no tiene ninguna):

```
🔔

No tienes notificaciones pendientes.
text-slate-400 text-sm text-center py-8
```

---

## 10. Persistencia en localStorage

```js
const STORAGE_KEY = 'connex_notifications';
const MAX_NOTIFICATIONS = 50;

// Estructura de cada notificación
{
  id: uuid(),
  type: 'mention' | 'assignment' | 'system',
  title: string,
  snippet: string,
  entityType: 'conversation' | 'channel' | 'team',
  entityId: string,
  read: boolean,
  createdAt: ISO8601,
}
```

Al agregar una nueva notificación, si el array supera 50 ítems, eliminar el más antiguo.

---

## 11. Integración con Socket.IO

Escuchar estos eventos en `Dashboard.jsx` o en un hook `useNotifications`:

```js
socket.on('notification:new', (notification) => {
  addNotification(notification); // agrega al estado + localStorage
  // Si el panel está cerrado: incrementar unreadCount
  // Si el panel está abierto y en el tab correcto: agregar con AutoAnimate
});

socket.on('conversation.assigned', ({ conversationId, contactName, assignedBy }) => {
  addNotification({
    type: 'assignment',
    title: `Conv. con ${contactName} fue asignada a ti`,
    snippet: `Por ${assignedBy}`,
    entityType: 'conversation',
    entityId: conversationId,
  });
});
```

---

## 12. Responsive

En móvil (`sm`):
- El panel ocupa el 100% del ancho de la pantalla (`w-full`) en lugar de `w-[380px]`
- Aparece desde la parte inferior (`bottom-0`) como un sheet, no desde el header
