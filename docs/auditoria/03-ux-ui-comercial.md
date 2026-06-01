# AUDITORÍA UX/UI Y PROPUESTA COMERCIAL — CONNEX

> Fecha de auditoría: 2026-05-31
> Estado del proyecto: Fase 1 — Estabilización
> Referencia competidora: Zendesk, Intercom, Freshdesk

---

## 1. ESTADO ACTUAL — QUÉ FUNCIONA Y QUÉ FALTA

### Componentes completos o funcionales

| Componente | Estado | Descripción |
|---|---|---|
| `Landing.jsx` | ✅ Completo | Hero section, stats, features, pricing overview, CTA, footer con gradientes |
| `Sidebar.jsx` | ✅ Completo | Navegación principal, secciones por canal, estados |
| `Inbox.jsx` | ✅ Funcional | Chat omnichannel con Socket.IO, diferenciación por canal, envío de mensajes |
| `Settings.jsx` | ✅ UI completa | 4 tabs: General, Seguridad, Notificaciones, Integraciones con guías de WhatsApp/Telegram |
| `Header.jsx` | ⚠️ Parcial | Barra sticky completa pero campana y avatar sin funcionalidad real |
| `Contacts.jsx` | ⚠️ Incompleto | Lista y detalle OK, formulario sin state management ni handler |
| `Reports.jsx` | ⚠️ Fake data | 4 KPIs con números hardcodeados, gráficos con `Math.random()` |
| `Dashboard.jsx` | ❌ Solo router | No tiene contenido propio, solo enruta a otras vistas |

### Páginas públicas (subpages de Landing)

| Página | Estado |
|---|---|
| `CaracteristicasPage.jsx` | ✅ Organizada por categorías temáticas |
| `PreciosPage.jsx` | ⚠️ Toggle USD/COP, comparativa, FAQs — visualmente incompleto |
| `BlogPage.jsx` | ⚠️ Sin contenido real |
| `ContactoPage.jsx` | ❌ Formulario no conectado al backend, datos TEMP |
| `TerminosPage.jsx` | ❌ Información legal incompleta |
| `PrivacidadPage.jsx` | ❌ Datos de empresa placeholder (NIT, email, nombre) |

---

## 2. PROBLEMAS DE UX ACTUALES

### Flujos completamente rotos

1. **`App.jsx:33`** — Login exitoso redirige a `/` que renderiza `<Landing>` porque `showLanding` permanece `true`. El usuario no puede entrar al Dashboard.
2. **`Inbox.jsx:119-125`** — Sin datos mock, el Inbox muestra empty state vacío. El usuario no sabe cómo se vería el producto con conversaciones reales.
3. **`Reports.jsx:123`** — Gráficos con `Math.random()` — cada refresh muestra números distintos. Destruye la credibilidad ante un cliente potencial.
4. **`Contacts.jsx:37`** — Área de detalle muestra "Selecciona un contacto" sin CTA ni orientación.

### Navegación y usabilidad

5. **Sin onboarding/tour** — El usuario entra directo al dashboard sin ninguna orientación.
6. **`Header.jsx:20-22`** — Campana de notificaciones sin handler. El click no hace nada.
7. **`Header.jsx:23-25`** — Ícono de usuario sin menú de perfil. El logout solo existe en Sidebar (no intuitivo).
8. **`Sidebar.jsx:101-104`** — Muestra "Mi Empresa / Plan Profesional" estático, no refleja el usuario real.
9. **`Sidebar.jsx:61-69`** — Canales Facebook y Email aparecen como `disabled` sin explicar cuándo estarán disponibles.

### Diseño y polish

10. **Inconsistencia de spacing** — Mezcla de `p-4`, `p-6`, `p-7` sin sistema definido.
11. **Sin animaciones de transición** — Las vistas cambian abruptamente.
12. **Mobile responsiveness rota** — `Sidebar` con `w-72` fijo y `Inbox list` con `w-96` fijo. Ambos rompen en pantallas pequeñas.
13. **Sin skeleton loaders** — Las listas muestran vacío durante la carga en lugar de placeholders animados.

---

## 3. PROPUESTA COMERCIAL — QUÉ IMPLEMENTAR

### Prioridad 1 — Bloquean la venta inmediata

#### P1.1 — Onboarding Wizard
**Qué es:** Modal de 4 pasos que aparece solo en el primer login:
1. Bienvenida al producto + intro visual
2. Configurar primer canal (WhatsApp o Telegram)
3. Enviar un mensaje de prueba
4. Tour rápido del dashboard

**Por qué importa:** Reduce el churn en la primera sesión. El usuario entiende el valor antes de salir.
**Complejidad:** Media — modal reutilizable, flag "primera vez" en backend, 4 pantallas pequeñas.

#### P1.2 — Mock Data Visual en Dashboard
**Qué es:** Dashboard pre-poblado con 5–8 conversaciones de ejemplo (WhatsApp, Telegram, web), 3 contactos demo, reportes con datos coherentes (no aleatorios).

**Por qué importa:** El usuario ve cómo se vería el producto en uso real. Sin datos, el producto parece vacío e inacabado.
**Complejidad:** Baja — agregar `frontend/src/data/mockConversations.js` y un flag `showMockData` en los componentes.

#### P1.3 — Empty States con CTA orientativo
**Qué es:** Componente `EmptyStateWithCTA` reutilizable con ícono + título + descripción + botón de acción. Se usa en Inbox vacío, Contacts vacío y Reports sin datos.

**Por qué importa:** Reduce el bounce. El usuario sabe qué hacer cuando no hay datos en lugar de ver una pantalla en blanco.
**Complejidad:** Baja — componente reutilizable con props: `icon`, `title`, `subtitle`, `ctaLabel`, `onCTA`.

#### P1.4 — Sistema de Toasts
**Qué es:** Notificaciones emergentes en esquina inferior derecha cuando llega un mensaje nuevo, se asigna una conversación, se guarda una configuración, o ocurre un error. Auto-desaparecen en 4 segundos.

**Por qué importa:** Sin feedback visual, el usuario no sabe si las acciones funcionaron. Los toasts dan confianza de que el sistema está vivo.
**Complejidad:** Media — hook `useToast()` + componente `ToastContainer.jsx` con variantes `.success()`, `.error()`, `.warning()`.

---

### Prioridad 2 — Profesionalismo y conversión

#### P2.1 — Badges de Urgencia en Inbox
**Qué es:** Indicadores visuales en cada conversación:
- "Sin responder 2h" en rojo
- "Esperando respuesta del cliente" en gris
- Contador de mensajes no leídos sobre el avatar

**Por qué importa:** Los equipos de soporte necesitan saber de un vistazo qué requiere atención. Feature que más diferencia a CONNEX de un chat básico.
**Complejidad:** Media — agregar campos `unreadCount`, `lastResponseTime` al modelo de conversation.

#### P2.2 — Reportes conectados al backend real
**Qué es:** Los KPIs y gráficos de `Reports.jsx` se conectan a un endpoint real `/api/reports/stats` que calcula métricas reales de conversaciones y mensajes. Se elimina `Math.random()`.

**Por qué importa:** Los tomadores de decisión (CTO, CEO) revisan reportes primero. Datos aleatorios destruyen la credibilidad en demos.
**Complejidad:** Media — crear endpoint + hook `useReportsStats()`.

#### P2.3 — Avatar + Menú de Usuario en Header
**Qué es:** El ícono de usuario en `Header.jsx` abre un dropdown con nombre del usuario, email, "Mi Perfil", "Cambiar Contraseña" y "Cerrar Sesión".

**Por qué importa:** El usuario necesita saber en todo momento quién está logueado y poder salir fácilmente.
**Complejidad:** Baja — componente `UserMenu.jsx` + integración en Header.

#### P2.4 — Filtros con conteos reales en Inbox
**Qué es:** Los filtros de estado muestran conteos reales: "Sin responder (5)", "Abiertos (12)", "Resueltos (8)". La búsqueda permite filtrar por canal escribiendo "whatsapp".

**Por qué importa:** Con más de 20 conversaciones el sistema actual es inmanejable. Los filtros con conteos dan sensación de control.
**Complejidad:** Media.

---

### Prioridad 3 — Diferenciación

#### P3.1 — Asignación de Conversaciones a Agentes
**Qué es:** Selector visual para asignar conversación a un agente del equipo. Badge en la lista: "Asignado a: Juan". Socket event `conversationAssigned` para notificar en tiempo real.

**Por qué importa:** Feature crítica para equipos. Sin asignación, nadie sabe quién responde qué.
**Complejidad:** Medio-alto.

#### P3.2 — Etiquetas/Tags en Conversaciones
**Qué es:** Sistema de etiquetas de colores para clasificar conversaciones: "Venta", "Soporte", "Bug", "Urgente". Definibles en Settings. Filtro por tag en Inbox.

**Por qué importa:** Organización flexible. Equipos medianos necesitan clasificación sin estructura rígida.
**Complejidad:** Media.

#### P3.3 — Respuestas Rápidas (Quick Replies)
**Qué es:** Botones de plantillas de texto sobre el input del chat. El admin define las plantillas en Settings. El agente selecciona y envía con un click.

**Por qué importa:** Agentes responden 50% más rápido. Feature estándar en todos los competidores.
**Complejidad:** Media.

#### P3.4 — Notas Internas
**Qué es:** Panel para agregar notas privadas a una conversación (fondo amarillo, no visibles al cliente). Da contexto a otros agentes: "Este cliente viene referido por María García".

**Por qué importa:** Contexto entre agentes. Reduce el tiempo de transferencia de conversaciones.
**Complejidad:** Media.

#### P3.5 — Mobile Responsive
**Qué es:** Sidebar colapsa a hamburger en pantallas pequeñas. Inbox list y detalle se apilan. Funciona en tablet y móvil.

**Por qué importa:** Los agentes no siempre están en escritorio. Sin responsive, el producto no se puede usar desde el teléfono.
**Complejidad:** Media — breakpoints Tailwind + componente `MobileNav.jsx`.

---

### Prioridad 4 — Polish y premium feel

- **Animaciones de transición** — fade in al abrir conversación, slide en cambio de vista
- **Tema claro/oscuro** — toggle en Header, guardar preferencia en localStorage
- **Typing indicators** — "Juan está escribiendo..." con puntos animados
- **Skeleton loaders** — durante la carga de listas y reportes

---

## 4. COMPONENTES NUEVOS A CREAR

| # | Componente | Prioridad | Descripción |
|---|---|---|---|
| 1 | `OnboardingWizard.jsx` | P1 | Modal 4 pasos — aparece en el primer login |
| 2 | `EmptyStateWithCTA.jsx` | P1 | Reutilizable para Inbox/Contacts/Reports vacíos |
| 3 | `ToastContainer.jsx` + `Toast.jsx` | P1 | Notificaciones emergentes, hook `useToast()` |
| 4 | `UserMenu.jsx` | P2 | Dropdown de usuario en Header |
| 5 | `ConversationBadges.jsx` | P2 | Badges de urgencia y mensajes no leídos |
| 6 | `AgentSelector.jsx` | P3 | Dropdown para asignar conversación a agente |
| 7 | `TagsInput.jsx` | P3 | Multi-select de etiquetas para conversación |
| 8 | `QuickRepliesBar.jsx` | P3 | Grid de plantillas sobre el input de mensajes |
| 9 | `InternalNotesPanel.jsx` | P3 | Panel de notas privadas en conversación |
| 10 | `MobileNav.jsx` | P3 | Hamburger menu para navegación en móvil |

---

## 5. IDENTIDAD VISUAL ACTUAL

### Paleta de colores definida

| Uso | Clase Tailwind | Hex |
|---|---|---|
| Fondo primario | `bg-gray-900` | #111827 |
| Superficies | `bg-gray-800` | #1f2937 |
| Bordes | `border-gray-700` | #374151 |
| Acento primario | `bg-blue-600` | #2563eb |
| Texto principal | `text-white` | #ffffff |
| Texto secundario | `text-gray-400` | #9ca3af |

### Colores por canal (consistentes en todo el producto)

| Canal | Clase Tailwind |
|---|---|
| WhatsApp | `bg-green-500/20 text-green-300` |
| Telegram | `bg-blue-500/20 text-blue-300` |
| Facebook | `bg-indigo-500/20 text-indigo-300` |
| Email | `bg-yellow-500/20 text-yellow-300` |

### Qué falta para un look profesional

1. **Favicon y variantes del logo** — El logo existe en Landing pero no hay favicon.
2. **Escala tipográfica sin definir** — Se mezclan tamaños de fuente sin jerarquía clara (h1, h2, body).
3. **Espaciado inconsistente** — Propuesta: fijar escala a 4, 8, 12, 16, 24, 32.
4. **Sin sistema de shadows** — Los cards tienen border pero no `shadow-sm` / `shadow-md`.
5. **Sin skeleton loaders** — Las listas vacías durante carga no tienen estado visual intermedio.
6. **Sin focus states accesibles** — Algunos inputs no tienen `aria-label` para lectores de pantalla.

---

## ORDEN DE ATENCIÓN

```
✅ RESUELTOS:
   ✓ Flujo login → Dashboard persistente (commit 3cfabb6 — isAuthenticated lazy init)
   ✓ Botón Cerrar Sesión funcional con confirmación (commit 0c0b217)
   ✓ Formulario de Contacts con state management + handler de creación

🔴 URGENTE AHORA (flujos rotos o producto vacío):
   1. Agregar Empty States con CTA orientativo en Inbox y Contacts
   2. Agregar mock data visual para que el producto no se vea vacío en demos

🟠 ESTA SEMANA (base para ser vendible):
   3. Implementar sistema de Toasts (useToast + ToastContainer)
   4. Agregar menú de usuario en Header (UserMenu.jsx)
   5. Conectar Reports al backend real (eliminar Math.random)
   6. Agregar badges de urgencia y no leídos en Inbox
   7. Conectar botón "Añadir Canal" en Sidebar a Settings → Integraciones

🟡 PRÓXIMAS 2 SEMANAS (diferenciación comercial):
   8. Construir OnboardingWizard de 4 pasos
   9. Implementar asignación de conversaciones a agentes
   10. Agregar etiquetas/tags en conversaciones
   11. Implementar quick replies en el input del chat

🟢 PARA EL LANZAMIENTO PÚBLICO:
   12. Mobile responsive completo (MobileNav + breakpoints Tailwind)
   13. Animaciones de transición entre vistas
   14. Skeleton loaders en listas y reportes
   15. Tema claro/oscuro
   16. Typing indicators en tiempo real
```
