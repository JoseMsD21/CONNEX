---
description: Reglas específicas para todo el código frontend de CONNEX
paths:
  - "frontend/**"
---

Los componentes nunca llaman directamente a apiClient. Siempre usan los servicios de frontend/src/services/.

El flujo de autenticación es: Landing → Login → Dashboard. Login llama POST /api/auth/login. El backend emite cookies HttpOnly connex_access (15 min) y connex_refresh (7 días). El frontend llama setIsAuthenticated(true) tras login exitoso. NO guardes el JWT en localStorage — usa withCredentials: true en axios para que el navegador gestione las cookies automáticamente. El interceptor de api.js llama POST /api/auth/refresh silenciosamente cuando recibe TOKEN_EXPIRED.

Todos los componentes son functional components con hooks. Nunca uses class components.

Los useEffect que hacen llamadas async siempre incluyen una variable cancelled para evitar setState en componentes desmontados:
let cancelled = false;
const load = async () => { const data = await service.get(); if (!cancelled) setState(data); };
load();
return () => { cancelled = true; };

Los errores de API siempre se muestran al usuario en pantalla. Nunca solo en console.error().

El diseño usa dark theme con estas clases base: bg-slate-900 (fondo), bg-slate-800 (superficies), border-slate-700 (bordes), text-white (texto principal), text-slate-400 (texto secundario), bg-indigo-600 (acción primaria). La paleta usa slate (nunca gray) e indigo (nunca blue para primario) — ver `docs/ux-specs/UX_SPEC_PALETTE_MIGRATION.md` para el detalle de la migración.

Los iconos siempre son de lucide-react. Nunca uses emojis como iconos en la interfaz.

Los formularios validan los inputs antes de hacer cualquier llamada a la API. Muestra mensajes de error claros al usuario, no solo alerts del navegador.

Los estados de carga siempre muestran un indicador visual. Nunca dejes la pantalla en blanco mientras carga.

Cuando agregues un servicio nuevo en services/, también crea o actualiza el hook correspondiente en hooks/ si el servicio tiene estado complejo.

Nunca uses localStorage para guardar el JWT ni datos sensibles. Solo guarda `connex_user` (objeto user no sensible) para persistir la sesión en recarga. No guardes contraseñas, tokens de acceso, datos de tarjetas ni información personal.