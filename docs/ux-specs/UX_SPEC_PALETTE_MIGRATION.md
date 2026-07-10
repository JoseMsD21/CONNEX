# UX Spec — Migración de Paleta: gray-* → slate-* / blue-* → indigo-*

> ✅ **Implementado** — ver `docs/COMPLETED.md`.

**Versión:** 1.0  
**Fecha:** 2026-06-24  
**Autor:** Senior Product Designer, CONNEX  
**Destino:** Agente `frontend--dev--connex`  
**Contexto:** FRONT-08 (cerrado 2026-06-24) migró 8 archivos del dashboard autenticado. Este spec cubre los 25 archivos restantes.

---

## 1. Mapa de tokens — regla mecánica

La migración es una sustitución 1-a-1 del prefijo de color. El número de escala (50, 100, 200 … 900) se conserva sin cambios.

### 1.1 gray → slate

| Token origen | Token destino |
|---|---|
| `gray-50` | `slate-50` |
| `gray-100` | `slate-100` |
| `gray-200` | `slate-200` |
| `gray-300` | `slate-300` |
| `gray-400` | `slate-400` |
| `gray-500` | `slate-500` |
| `gray-600` | `slate-600` |
| `gray-700` | `slate-700` |
| `gray-800` | `slate-800` |
| `gray-900` | `slate-900` |

Esta regla aplica con cualquier prefijo de utilidad Tailwind: `bg-`, `text-`, `border-`, `ring-`, `from-`, `to-`, `via-`, `hover:bg-`, `hover:text-`, `hover:border-`, `focus:border-`, `focus:ring-`, `divide-`, `placeholder-`, `shadow-`, `stroke-`, `fill-`, `outline-`.

### 1.2 blue → indigo

| Token origen | Token destino |
|---|---|
| `blue-400` | `indigo-400` |
| `blue-500` | `indigo-500` |
| `blue-600` | `indigo-600` |
| `blue-700` | `indigo-700` |

Esta regla aplica con los mismos prefijos listados en 1.1.

---

## 2. Excepciones — lo que NO se migra

Estas clases deben quedar exactamente como están. Si el agente encuentra alguna de ellas, la omite.

### 2.1 Colores semánticos de marca de canal

Son tokens que comunican la identidad visual de un canal de mensajería externo. Cambiarlos rompería la asociación mental del agente entre el color y el canal.

| Color | Contexto | Ejemplo de clase | Acción |
|---|---|---|---|
| `green-*` | WhatsApp — estado conectado, mensajes enviados, éxito general | `bg-green-500`, `text-green-400`, `bg-green-900` | **No migrar** |
| `pink-*` | Instagram — identidad del canal, badges, estado conectado | `bg-pink-500`, `text-pink-400`, `bg-pink-900` | **No migrar** |

### 2.2 Colores semánticos de estado de aplicación

Son tokens que comunican un estado funcional universal. Están definidos en el sistema de diseño CONNEX como inamovibles.

| Color | Semántica | Ejemplo | Acción |
|---|---|---|---|
| `emerald-*` | Éxito / disponible (sistema de diseño) | `text-emerald-500`, `bg-emerald-400` | **No migrar** |
| `red-*` | Error / peligro / desconectado | `text-red-500`, `bg-red-900` | **No migrar** |
| `amber-*` | Warning / ocupado | `text-amber-500` | **No migrar** |
| `yellow-*` | Advertencia / estado intermedio | `text-yellow-400`, `bg-yellow-900` | **No migrar** |
| `orange-*` | Urgencia / prioridad alta | `text-orange-400`, `bg-orange-900` | **No migrar** |
| `purple-*` | Rol de administrador, segmentos especiales | `text-purple-400`, `bg-purple-900` | **No migrar** |

### 2.3 Tokens blue con opacidad — contexto de instrucciones de integración

Los siguientes tokens usan sintaxis de opacidad (`/20`, `/40`, `/30`) y aparecen en bloques de instrucciones de configuración de canales (TelegramPanel, WhatsAppSetup, PreciosPage). Representan fondos informativos específicos de cada canal, no el color de acción primaria de la app. Se migran normalmente al equivalente `indigo-` con la misma opacidad.

```
bg-blue-900/20  → bg-indigo-900/20
bg-blue-900/40  → bg-indigo-900/40
bg-blue-900/30  → bg-indigo-900/30
border-blue-700/40 → border-indigo-700/40
```

> Nota: `bg-blue-900/20` en TelegramPanel y WhatsAppSetup son fondos de "caja de instrucciones", no color de marca del canal. Se migran a `indigo-900/20` porque son UI de la aplicación, no identidad del canal externo.

### 2.4 Clases blue que ya son indigo en el sistema de diseño

Estas clases `blue-` son botones de acción primaria y deben migrarse a `indigo-`. No son excepciones — están incluidas en la regla 1.2. Se listan aquí para evitar dudas:

```
bg-blue-600 hover:bg-blue-500   → bg-indigo-600 hover:bg-indigo-500
bg-blue-600 hover:bg-blue-700   → bg-indigo-600 hover:bg-indigo-700
disabled:bg-blue-800            → disabled:bg-indigo-800
```

### 2.5 Gradientes de la Landing que usan blue como color de marca del producto

En `Landing.jsx` y `PageLayout.jsx` los gradientes `from-blue-500 to-blue-600`, `from-blue-400 to-blue-600` son el color de marca del logo y hero section. Se migran a `indigo-` igualmente, porque `indigo-600` es el acento primario del sistema de diseño.

---

## 3. Archivos pendientes — agrupados por prioridad

### Prioridad ALTA — Dashboard autenticado

Son los componentes que el agente de soporte usa 40 veces al día. Inconsistencia aquí es confusión visual inmediata.

| Archivo | Clases gray-* encontradas | Clases blue-* encontradas |
|---|---|---|
| `frontend/src/components/Settings.jsx` | `gray-300/400/500/600/700/800/900` | `blue-300/400/500/600/700/800` |
| `frontend/src/components/Analytics.jsx` | `gray-300/400/500/700/800` | `blue-400/500` |
| `frontend/src/components/Pipeline.jsx` | `gray-300/400/500/600/700/800/900` | `blue-400/500/600` |
| `frontend/src/components/OnboardingWizard.jsx` | `gray-200/300/400/500/700/800/900` | `blue-500/600/900` |
| `frontend/src/components/ChannelStatusPanel.jsx` | `gray-300/400/500/700/800` | ninguna |
| `frontend/src/components/TenantSwitcher.jsx` | `gray-200/300/400/500/600/700/800` | `blue-600/300` |

### Prioridad MEDIA — Componentes de canales y UI compartida

Son componentes que se usan en la vista de configuración y en componentes reutilizables del header.

| Archivo | Clases gray-* encontradas | Clases blue-* encontradas |
|---|---|---|
| `frontend/src/components/channels/WhatsAppPanel.jsx` | `gray-300/400/500/600/700` | `blue-500` |
| `frontend/src/components/channels/TelegramPanel.jsx` | `gray-300/400/600/700` | `blue-300/400/500/600/700/800/900` |
| `frontend/src/components/channels/InstagramPanel.jsx` | `gray-300/400/500/600/700` | ninguna |
| `frontend/src/components/channels/panelHelpers.jsx` | `gray-400/500` | ninguna |
| `frontend/src/components/ui/UserMenu.jsx` | `gray-300/400/700/800` | `blue-600` |
| `frontend/src/components/ui/Toast.jsx` | `gray-500/700/800` | `blue-400` |
| `frontend/src/components/ui/NotificationsBell.jsx` | `gray-300/400/500/700/800` | ninguna |
| `frontend/src/components/WhatsAppSetup.jsx` | `gray-400/500/600/700/800/900` | `blue-300/400/700/900` |
| `frontend/src/components/AcceptInvitation.jsx` | `gray-400/600/700/800/900` | `blue-500/600/700` |
| `frontend/src/components/EmptyStateWithCTA.jsx` | `gray-300/400/600/700` | `blue-500/600` |

### Prioridad BAJA — Páginas públicas (Landing y legales)

Son páginas que los usuarios autenticados raramente visitan. La inconsistencia aquí no afecta el flujo de trabajo del agente.

| Archivo | Clases gray-* encontradas | Clases blue-* encontradas |
|---|---|---|
| `frontend/src/components/Landing.jsx` | `gray-300/400/500/600/700/800/900` | `blue-300/400/500/600/700` |
| `frontend/src/components/pages/PageLayout.jsx` | `gray-400/600/700/800/900` | `blue-400/500/600` |
| `frontend/src/components/pages/AcercaDePage.jsx` | `gray-300/400/500/800` | `blue-400/500/600` |
| `frontend/src/components/pages/BlogPage.jsx` | `gray-300/400/500/600/700/800` | `blue-300/400/500/600/700/900` |
| `frontend/src/components/pages/CaracteristicasPage.jsx` | `gray-400/700/800` | `blue-400` |
| `frontend/src/components/pages/ContactoPage.jsx` | `gray-400/500/600/700/800` | `blue-400/500/600` |
| `frontend/src/components/pages/PreciosPage.jsx` | `gray-200/300/400/500/600/700/800` | `blue-200/300/400/500/600/700/800/900` |
| `frontend/src/components/pages/PrivacidadPage.jsx` | `gray-400/500/800` | `blue-400/500` |
| `frontend/src/components/pages/SeguridadPage.jsx` | `gray-400/500/700/800` | `blue-400/500` |
| `frontend/src/components/pages/TerminosPage.jsx` | `gray-400/500/600/700/800` | `blue-400` |

---

## 4. Criterio de verificación — cómo saber que la migración está completa

### 4.1 Comando de verificación — ejecutar al terminar cada archivo

```bash
# Verificar que no queden clases gray-* ni blue-* en los archivos migrados
# Ejecutar desde la raíz del proyecto:
grep -rn "(?:bg|text|border|ring|from|to|via|hover:bg|hover:text|hover:border|focus:ring|focus:border|divide|placeholder|shadow)-(?:gray|blue)-[0-9]+" \
  frontend/src/components/Settings.jsx \
  frontend/src/components/Analytics.jsx \
  # (agregar el archivo que se acaba de migrar)
```

En PowerShell (entorno de este proyecto):

```powershell
# Verificar un archivo específico:
Select-String -Path "frontend\src\components\Settings.jsx" `
  -Pattern "(bg|text|border|ring|from|to|via|hover:bg|hover:text|hover:border|focus:ring|focus:border|divide|placeholder|shadow)-(gray|blue)-\d+"
```

**Resultado esperado:** cero coincidencias. Cualquier resultado es un token no migrado.

### 4.2 Verificación de excepciones preservadas

Después de migrar cada archivo, confirmar que los colores semánticos siguen presentes donde corresponde:

```powershell
# Estos deben seguir existiendo — no deben haber desaparecido:
Select-String -Path "frontend\src\components\channels\WhatsAppPanel.jsx" `
  -Pattern "(green)-\d+"
# Debe devolver resultados (green-* de WhatsApp)

Select-String -Path "frontend\src\components\channels\InstagramPanel.jsx" `
  -Pattern "(pink)-\d+"
# Debe devolver resultados (pink-* de Instagram)
```

### 4.3 Verificación visual obligatoria (después de migrar todos los archivos)

1. Levantar el frontend en modo desarrollo.
2. Navegar por cada sección del dashboard autenticado: Inbox, Contacts, Reports, Settings, Pipeline, Analytics.
3. Verificar que ninguna sección muestre fondos blancos inesperados, texto ilegible o bordes invisibles.
4. Abrir Settings → pestaña de Canales → verificar que WhatsApp aparece con verde y Telegram con el fondo de instrucciones (ahora `indigo-900/20`).
5. Abrir el OnboardingWizard y completar los 4 pasos. No debe haber ningún elemento con fondo claro.

### 4.4 Verificación post-migración total — comando de auditoría global

```powershell
# Ejecutar al terminar los 25 archivos para confirmar cero residuos:
Get-ChildItem -Recurse -Path "frontend\src\components" -Include "*.jsx" |
  Select-String -Pattern "(bg|text|border|ring|from|to|via|hover:bg|hover:text|hover:border|focus:ring|focus:border|divide|placeholder|shadow)-(gray|blue)-\d+" |
  Where-Object { $_.Filename -notmatch "(Header|Sidebar|Inbox|App|Reports|Contacts|KnowledgeBase|Workflows)\.jsx" }
```

Los 8 archivos excluidos en el `Where-Object` ya fueron migrados en FRONT-08 y no deben producir coincidencias si la migración de FRONT-08 fue correcta.

**Resultado esperado:** cero líneas de output. Si aparece alguna, es un archivo pendiente o una regresión.

---

## 5. Orden de ejecución recomendado

El agente `frontend--dev--connex` debe procesar los archivos en este orden, de mayor a menor impacto visual:

```
1. Settings.jsx              (el más extenso: ~1.700 líneas, mayor densidad de clases)
2. OnboardingWizard.jsx      (primer contacto del usuario con la app)
3. Analytics.jsx
4. Pipeline.jsx
5. TenantSwitcher.jsx
6. ChannelStatusPanel.jsx
7. ui/UserMenu.jsx
8. ui/Toast.jsx
9. ui/NotificationsBell.jsx
10. channels/TelegramPanel.jsx
11. channels/WhatsAppPanel.jsx
12. channels/InstagramPanel.jsx
13. channels/panelHelpers.jsx
14. WhatsAppSetup.jsx
15. AcceptInvitation.jsx
16. EmptyStateWithCTA.jsx
--- pausa de verificación visual aquí ---
17. Landing.jsx
18. pages/PageLayout.jsx
19. pages/AcercaDePage.jsx
20. pages/BlogPage.jsx
21. pages/CaracteristicasPage.jsx
22. pages/ContactoPage.jsx
23. pages/PreciosPage.jsx
24. pages/PrivacidadPage.jsx
25. pages/SeguridadPage.jsx
26. pages/TerminosPage.jsx
```

---

## 6. Decisiones tomadas — el agente NO debe reabrir estas

1. **El número de escala nunca cambia.** `gray-700` es siempre `slate-700`, nunca `slate-600` ni `slate-800`. La escala de luminosidad de slate y gray son visualmente equivalentes en dark mode.

2. **`blue-400` como color de información no se convierte en `blue-400` del sistema de diseño.** Todas las instancias de `text-blue-400` en el dashboard son `text-indigo-400` en el sistema de diseño de CONNEX. No existe un caso de uso legítimo de `blue-400` en el dashboard autenticado que no deba ser `indigo-400`.

3. **Los gradientes de Landing se migran.** Los gradientes `from-blue-500 to-blue-600` de la landing page representan el color de marca del producto, que en el sistema de diseño de CONNEX es `indigo-`. Migrar.

4. **`bg-blue-900/20` en bloques de instrucciones de canales se migra a `indigo-900/20`.** Estos fondos son UI de la aplicación (cajas de texto informativo), no identidad visual del canal externo. El canal externo se identifica por su propio color (green para WhatsApp, pink para Instagram). El fondo informativo debe seguir la paleta de la app.

5. **`hover:bg-blue-700` en botones de AcceptInvitation se migra a `hover:bg-indigo-700`.** Aunque el sistema de diseño usa `hover:indigo-500` como hover del primario, `indigo-700` es un hover válido para variantes más oscuras. No normalizar a `indigo-500` si el contexto original usa `700`; la consistencia exacta la verifica el diseñador en la revisión visual.

6. **Settings.jsx línea 635: `bg-blue-900/40 text-blue-300 border border-blue-700`** es el badge del rol `admin`. Se migra a `bg-indigo-900/40 text-indigo-300 border border-indigo-700`. Los roles `purple` (owner) y `green` (agent) no se tocan.

---

## 7. Compromisos de consistencia con FRONT-08

Los 8 archivos migrados en FRONT-08 usaron exactamente este mismo criterio (N conservado, gray→slate, blue→indigo). Este spec es la formalización retroactiva de esa decisión. Si durante la migración de cualquier archivo de este spec se detecta una discrepancia con lo implementado en FRONT-08, reportar al diseñador antes de proceder — no resolver de forma autónoma.
