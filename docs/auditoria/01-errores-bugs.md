# AUDITORÍA DE ERRORES Y BUGS — CONNEX

> Fecha de auditoría: 2026-05-31
> Estado del proyecto: Fase 1 — Estabilización

---

## RESUMEN GENERAL

Se identificaron **15 bugs** distribuidos en frontend. No se encontraron bugs críticos en el backend en rutas activas, pero sí en flujos de UI que bloquean funcionalidad básica del producto.

---

## CLASIFICACIÓN POR SEVERIDAD

| Severidad | Cantidad |
|-----------|----------|
| CRÍTICO   | 3        |
| ALTO      | 6        |
| MEDIO     | 3        |
| BAJO      | 3        |

---

## BUGS CRÍTICOS — Bloquean funcionalidad principal

### BUG #1 — `frontend/src/components/Contacts.jsx:161`
**Botón "Crear Contacto" sin handler**

El botón de creación de contacto no tiene un manejador `onClick`. El usuario puede ver el formulario pero no puede crear nada. Tampoco hay `value`/`onChange` en los inputs del formulario — los datos del usuario nunca se capturan.

- **Impacto:** El módulo de Contactos es completamente no funcional para creación.
- **Acción:** Agregar estado local para el formulario + handler que llame al endpoint de creación.

---

### BUG #2 — `frontend/src/components/Sidebar.jsx:105`
**Botón "Cerrar Sesión" sin handler**

El botón de logout existe visualmente pero no tiene `onClick`. El usuario no puede cerrar sesión. El token en `localStorage` nunca se limpia y el usuario permanece autenticado indefinidamente.

- **Impacto:** Riesgo de seguridad + UX rota. En un equipo compartido, un usuario no puede salir.
- **Acción:** Agregar handler que llame `localStorage.removeItem('connex_token')` y redirija a Landing.

---

### BUG #3 — `frontend/src/components/Contacts.jsx:153-156`
**Inputs del formulario de contacto sin state management**

Los inputs de nombre, email, teléfono y empresa no tienen `value` ni `onChange`. React no puede capturar lo que el usuario escribe.

- **Impacto:** Incluso si se corrige el BUG #1 agregando el handler, no habría datos que enviar.
- **Acción:** Agregar `useState` para cada campo del formulario antes de conectar al backend.

---

## BUGS ALTOS — Comportamiento inesperado o incorrecto

### BUG #4 — `frontend/src/components/Settings.jsx:473`
**Botón "Guardar Cambios" sin handler en pestaña General**

El usuario puede modificar nombre de empresa, email, zona horaria e idioma, pero los cambios no se guardan ni en `localStorage` ni en la API. No hay feedback de error ni éxito.

- **Acción:** Conectar a un endpoint de configuración del tenant o guardar en `localStorage` como mínimo temporal.

---

### BUG #5 — `frontend/src/components/Reports.jsx:139`
**Botón "Exportar Reporte" sin handler**

El botón de exportación existe pero no tiene `onClick`. No genera ningún archivo ni acción.

- **Acción:** Implementar exportación a CSV/PDF o mostrar un mensaje "Próximamente" hasta que esté listo.

---

### BUG #6 — `frontend/src/App.jsx:72`
**Flujo de login redirige a Landing en lugar de Dashboard**

`handleLoginSuccess` llama `setIsAuthenticated(true)` y luego `navigate('/')`. Como `/` renderiza `<Landing>` cuando `showLanding=true`, el usuario vuelve a ver la landing page en lugar del dashboard.

- **Impacto:** El login "funciona" técnicamente pero el usuario no entra al producto.
- **Acción:** Revisar la lógica de `showLanding` y asegurar que después del login se navega al Dashboard.

---

### BUG #7 — `frontend/src/components/Inbox.jsx:80-83`
**Token expirado no se limpia del localStorage**

Si el token en `localStorage` existe pero está expirado, la API devolverá `401`. Sin embargo, el frontend no maneja este caso: el usuario sigue viendo el Inbox como si estuviera autenticado hasta que algo falla silenciosamente.

- **Acción:** En el interceptor de respuestas de `api.js`, detectar `401` y limpiar el token + redirigir al login.

---

### BUG #8 — `frontend/src/hooks/useConversations.js:35` + `frontend/src/services/api.js:15`
**Parseo incorrecto de respuestas de la API**

El interceptor de `api.js` hace `return response.data`, así que `response` ya es el `data`. Sin embargo, `useConversations` busca `data?.data?.items || data?.items`, esperando un nivel extra de anidación que no existe.

- **Impacto:** El Inbox siempre muestra la lista vacía aunque el backend devuelva conversaciones.
- **Acción:** Cambiar a `data?.items || []` en `useConversations.js`.

---

### BUG #9 — `backend/src/middleware/auth.js:27`
**`catch` sin `return` explícito**

Después de enviar la respuesta `401` por JWT inválido, el código continúa ejecutándose. Aunque Fastify ya envió la respuesta, el flujo puede causar errores secundarios o logs confusos.

- **Acción:** Agregar `return reply.code(401).send(...)` para detener la ejecución explícitamente.

---

## BUGS MEDIOS — Limitan la experiencia sin bloquear

### BUG #10 — `frontend/src/components/Sidebar.jsx:71`
**Botón "Añadir Canal" sin handler**

Existe un botón para agregar canales pero no tiene `onClick`. El usuario no puede iniciar el flujo de configuración desde ahí.

- **Acción:** Navegar a la pestaña de Integraciones en Settings al hacer click.

---

### BUG #11 — `frontend/src/hooks/useConversations.js:9`
**`useEffect` sin dependency array — fetch infinito en desarrollo**

El efecto no tiene array de dependencias `[]`, lo que causa que `fetchConversations()` se ejecute en cada render. En React StrictMode (desarrollo) esto genera llamadas duplicadas a la API.

- **Acción:** Agregar `[]` como segundo argumento al `useEffect`.

---

### BUG #12 — `backend/src/controllers/chatController.js:55`
**Socket.IO puede ser `undefined` sin error visible**

Si `request.server.io` no está disponible (por fallo en la inicialización), el error se registra como `warn` pero el código continúa. En casos extremos `request.server` podría ser `undefined`.

- **Acción:** Agregar verificación `if (request.server?.io)` antes de emitir eventos.

---

## BUGS BAJOS — Ajustes menores o visuales

### BUG #13 — `frontend/src/components/Landing.jsx:42`
**Botón "Ver Demo" sin handler**

El botón Hero "Ver Demo" es un `<button>` sin `onClick`. El usuario hace click y nada sucede, lo que puede dar mala impresión en una demostración comercial.

- **Acción:** Navegar a una sección de la página, abrir un modal de demo, o redirigir al login.

---

### BUG #14 — `frontend/src/components/Landing.jsx:226`
**Links de redes sociales apuntan a `"#"`**

Los íconos de redes sociales en el footer de Landing no tienen URL real. Visualmente existen pero no navegan a ningún lugar.

- **Acción:** Agregar URLs reales o eliminar los links hasta tener presencia en esas redes.

---

### BUG #15 — `ContactoPage.jsx`, `PrivacidadPage.jsx`, `TerminosPage.jsx`
**Datos legales y de empresa con valores placeholder**

- `ContactoPage.jsx:5` — datos TEMP de contacto
- `PrivacidadPage.jsx:6-8` — nombre de empresa, email y NIT placeholder
- `TerminosPage.jsx:6-9` — información legal incompleta

- **Acción:** Completar con datos reales antes de presentar el producto a clientes.

---

## ORDEN DE ATENCIÓN

```
🔴 URGENTE AHORA (bloquean el producto):
   1. BUG #2 — Implementar Cerrar Sesión en Sidebar.jsx
   2. BUG #6 — Corregir flujo login → Dashboard (App.jsx)
   3. BUG #3 + #1 — Agregar state + handler al formulario de Contacts.jsx

🟠 ESTA SEMANA (corrigen comportamiento incorrecto):
   4. BUG #8 — Normalizar parseo de respuestas API en useConversations.js
   5. BUG #7 — Detectar 401 y limpiar token expirado en api.js
   6. BUG #9 — Agregar return explícito en auth.js middleware
   7. BUG #11 — Agregar dependency array [] al useEffect de useConversations

🟡 PRÓXIMAS 2 SEMANAS (mejoran la experiencia):
   8. BUG #4 — Conectar Settings "Guardar Cambios" al backend
   9. BUG #5 — Implementar o marcar como "Próximamente" Exportar Reporte
   10. BUG #10 — Conectar botón "Añadir Canal" a Settings/Integraciones
   11. BUG #12 — Verificar disponibilidad de Socket.IO antes de emitir

🟢 CUANDO SE PREPARE PARA LANZAR:
   12. BUG #13 — Conectar botón "Ver Demo" en Landing
   13. BUG #14 — Agregar URLs reales de redes sociales
   14. BUG #15 — Completar datos legales y de empresa
```
