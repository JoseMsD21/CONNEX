# UX Spec — Onboarding Rediseñado

> **Sprint:** UX-APP-15  
> **Estado:** Spec aprobado — listo para implementar  
> **Diseñado:** 2026-07-01  
> **Implementar en:** `frontend/src/components/OnboardingWizard.jsx` (refactorizar completo)  
> **Dependencias:** VISUAL-01 (ConnexLogo nuevo), Framer Motion  
> **Referencia técnica:** `docs/guides/FRONTEND_GUIDE.md`

---

## Objetivo UX

El onboarding es la primera experiencia de un nuevo cliente con el producto. Debe ser tan simple y gratificante que el usuario conecte su primer canal, invite a un agente y configure una respuesta rápida en menos de 5 minutos, sintiendo que ya "tiene algo funcionando" antes de cerrar el wizard.

---

## 1. Layout general del Wizard

```
VIEWPORT ≥ 768px
┌──────────────────────────────────────────────────────────────────────────────────────┐
│ bg-slate-900  min-h-screen  flex  items-center  justify-center  p-6                  │
│                                                                                       │
│                    ┌─────────────────────────────────────────────┐                   │
│                    │ Wizard Card                                  │                   │
│                    │ bg-slate-800  rounded-2xl  shadow-2xl       │                   │
│                    │ w-full  max-w-[640px]  overflow-hidden      │                   │
│                    │                                             │                   │
│                    │ ┌─────────────────────────────────────────┐ │                   │
│                    │ │ WizardHeader  bg-slate-900  px-8 py-5   │ │                   │
│                    │ │                                         │ │                   │
│                    │ │  [ConnexLogo variant="full" size=32]    │ │                   │
│                    │ │                                         │ │                   │
│                    │ │  ● ─── ○ ─── ○ ─── ○ ─── ○            │ │                   │
│                    │ │  paso 1 de 5                            │ │                   │
│                    │ │  ████████░░░░░░░░░░░░  20%             │ │                   │
│                    │ └─────────────────────────────────────────┘ │                   │
│                    │                                             │                   │
│                    │ ┌─────────────────────────────────────────┐ │                   │
│                    │ │ StepContent  px-8 py-8                  │ │                   │
│                    │ │ (cada paso anima con slide)             │ │                   │
│                    │ │                                         │ │                   │
│                    │ │  [contenido del paso actual]            │ │                   │
│                    │ │                                         │ │                   │
│                    │ └─────────────────────────────────────────┘ │                   │
│                    │                                             │                   │
│                    │ ┌─────────────────────────────────────────┐ │                   │
│                    │ │ WizardFooter  border-t border-slate-700 │ │                   │
│                    │ │ px-8 py-4  flex justify-between         │ │                   │
│                    │ │                                         │ │                   │
│                    │ │  [Hacer después ↓]    [Continuar →]     │ │                   │
│                    │ └─────────────────────────────────────────┘ │                   │
│                    └─────────────────────────────────────────────┘                   │
└──────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Progress bar y steps indicator

### Steps dots

```
●  ─────  ○  ─────  ○  ─────  ○  ─────  ○
0          1          2          3          4
```

- Paso completado: `●` `bg-indigo-600 w-8 h-8 rounded-full flex items-center justify-center` — ícono `Check` de lucide en blanco
- Paso actual: `●` `bg-indigo-600 ring-4 ring-indigo-600/30` con número del paso en blanco
- Paso futuro: `○` `bg-slate-700 w-8 h-8 rounded-full` con número en `text-slate-500`
- Línea entre pasos: `h-0.5 flex-1 bg-slate-700` — la línea se llena con `bg-indigo-600` conforme avanza

### Barra de progreso

```
bg-slate-700  rounded-full  h-1.5  w-full  mt-3
  → bg-indigo-600  rounded-full  h-full  transition-all duration-500
  → width = (currentStep / totalSteps) * 100 + '%'
```

Texto debajo a la derecha: `text-xs text-slate-500` — "Paso 2 de 5"

---

## 3. Animación entre pasos

```jsx
<AnimatePresence mode="wait">
  <motion.div
    key={currentStep}
    initial={{ opacity: 0, x: direction === 'forward' ? 32 : -32 }}
    animate={{ opacity: 1, x: 0 }}
    exit={{ opacity: 0, x: direction === 'forward' ? -32 : 32 }}
    transition={{ duration: 0.22, ease: 'easeInOut' }}
  >
    {renderStep(currentStep)}
  </motion.div>
</AnimatePresence>
```

`direction`: `'forward'` al avanzar, `'backward'` al retroceder (si se permite).

---

## 4. Paso 0 — Bienvenida

```
┌────────────────────────────────────────────────────────┐
│                                                        │
│    [ConnexLogo animated variant="symbol" size=64]      │
│                                                        │
│    Bienvenido a CONNEX, [firstName] 🎉                 │
│    text-2xl font-bold text-white text-center           │
│                                                        │
│    Vamos a configurar tu workspace en 5 pasos.         │
│    Te tomará aproximadamente 5 minutos.                │
│    text-slate-400 text-center text-sm                  │
│                                                        │
│    ┌──────────────────────────────────────────────┐    │
│    │ ✓  Conectar tu primer canal (WhatsApp, etc.) │    │
│    │ ✓  Invitar a tu equipo                       │    │
│    │ ✓  Configurar respuestas rápidas             │    │
│    │ ✓  Personalizar tu asistente IA              │    │
│    └──────────────────────────────────────────────┘    │
│                                                        │
│    [Empezar →]  →  bg-indigo-600  text-white           │
│                                                        │
└────────────────────────────────────────────────────────┘
```

### Logo animado en el paso 0

```jsx
<motion.div
  animate={{ rotate: [0, 5, -5, 3, 0], scale: [1, 1.05, 1] }}
  transition={{ duration: 1.2, delay: 0.3, ease: 'easeInOut' }}
>
  <ConnexLogo variant="symbol" size={64} animated={false} />
</motion.div>
```

### Checklist de pasos

Cada ítem aparece con stagger: `delay: index * 0.08s`. Ícono `CheckCircle size=16 text-indigo-400` + texto `text-sm text-slate-300`.

---

## 5. Paso 1 — Conecta tu primer canal

```
┌────────────────────────────────────────────────────────┐
│  Conecta tu primer canal                               │
│  text-xl font-bold text-white mb-1                     │
│                                                        │
│  Elige el canal por donde tus clientes te contactan.   │
│  text-slate-400 text-sm mb-6                           │
│                                                        │
│  ┌───────────────────────────────────────────────┐     │
│  │ grid grid-cols-2 gap-3                        │     │
│  │                                               │     │
│  │  ┌─────────────────┐  ┌────────────────────┐  │     │
│  │  │ WhatsApp        │  │ Telegram           │  │     │
│  │  │ [logo verde]    │  │ [logo azul]        │  │     │
│  │  │ El más popular  │  │ Mensajería segura  │  │     │
│  │  │ [Conectar →]    │  │ [Conectar →]       │  │     │
│  │  └─────────────────┘  └────────────────────┘  │     │
│  │  ┌─────────────────┐  ┌────────────────────┐  │     │
│  │  │ Instagram       │  │ Facebook            │  │     │
│  │  │ [logo grad.]    │  │ [logo azul]        │  │     │
│  │  │ DMs directos    │  │ Messenger + página │  │     │
│  │  │ [Conectar →]    │  │ [Conectar →]       │  │     │
│  │  └─────────────────┘  └────────────────────┘  │     │
│  └───────────────────────────────────────────────┘     │
│                                                        │
│  Canal conectado: ✓ WhatsApp (aparece cuando completo) │
│                                                        │
└────────────────────────────────────────────────────────┘
```

### Canal card

```
bg-slate-700/50  border border-slate-600  rounded-xl  p-4
hover:border-indigo-500  hover:bg-slate-700  cursor-pointer  transition-colors

Estado conectado:
bg-emerald-900/20  border-emerald-600  
→ badge "✓ Conectado" text-emerald-400 text-xs
```

### Acción al hacer clic en una card

Abrir el modal existente de configuración del canal (los modales de `WhatsAppSetupModal.jsx`, `TelegramSetupModal.jsx` etc. que ya existen). El onboarding permanece en el fondo.

Al cerrar el modal, si el canal quedó configurado, la card muestra el badge "✓ Conectado".

### ¿Puede avanzar sin conectar?

Sí. El footer muestra "Conectar después" que avanza al siguiente paso. La card de canal muestra un estado visual de "pendiente" en el sidebar del Dashboard.

---

## 6. Paso 2 — Invita a tu equipo

```
┌────────────────────────────────────────────────────────┐
│  Invita a tu equipo                                    │
│  text-xl font-bold text-white mb-1                     │
│                                                        │
│  Agrega los agentes que atenderán las conversaciones.  │
│  text-slate-400 text-sm mb-6                           │
│                                                        │
│  ┌──────────────────────────────────────────────┐     │
│  │ email del agente            [Rol ▼] [Invitar] │     │
│  │ input text-sm px-3 py-2 bg-slate-700         │     │
│  └──────────────────────────────────────────────┘     │
│                                                        │
│  ┌──────────────────────────────────────────────┐     │
│  │ Invitaciones enviadas (AutoAnimate)          │     │
│  │  ✉ ana@empresa.com  —  Agente  [× cancelar] │     │
│  │  ✉ pedro@empresa.com — Admin  [× cancelar]  │     │
│  └──────────────────────────────────────────────┘     │
│                                                        │
│  O comparte el link de invitación:                     │
│  [https://app.connex.io/join/xxxx]  [📋 Copiar]       │
│                                                        │
└────────────────────────────────────────────────────────┘
```

### Validación del email

Al perder el foco del input: validar formato de email. Si inválido: `border-red-500` + "Email inválido" en `text-red-400 text-xs`.

### Endpoint de invitación

```js
POST /api/tenant/invite
body: { email, role: 'agent' | 'admin' }
```

### Rol selector

Dropdown simple: **Agente** (por defecto) | **Admin**. `<select className="bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-sm text-white" />`

---

## 7. Paso 3 — Configura respuestas rápidas

```
┌────────────────────────────────────────────────────────┐
│  Respuestas rápidas                                    │
│  text-xl font-bold text-white mb-1                     │
│                                                        │
│  Estos mensajes ahorran tiempo a tus agentes.          │
│  Puedes editarlos cuando quieras desde Configuración.  │
│  text-slate-400 text-sm mb-6                           │
│                                                        │
│  Ejemplos que hemos preparado para ti:                 │
│                                                        │
│  ┌──────────────────────────────────────────────────┐  │
│  │  ✓ [checkbox]                                    │  │
│  │  Atajo: /saludo                                  │  │
│  │  Mensaje: "Hola {{nombre}}, gracias por         │  │
│  │  contactarnos. ¿En qué te puedo ayudar hoy?"    │  │
│  │  [Editar texto ✏]                               │  │
│  ├──────────────────────────────────────────────────┤  │
│  │  ✓ [checkbox]                                    │  │
│  │  Atajo: /espera                                  │  │
│  │  Mensaje: "Gracias por tu paciencia, estamos    │  │
│  │  revisando tu caso y te respondemos pronto."    │  │
│  │  [Editar texto ✏]                               │  │
│  ├──────────────────────────────────────────────────┤  │
│  │  ✓ [checkbox]                                    │  │
│  │  Atajo: /cierre                                  │  │
│  │  Mensaje: "¡Fue un placer ayudarte! Si necesitas│  │
│  │  algo más, no dudes en escribirnos. 😊"         │  │
│  │  [Editar texto ✏]                               │  │
│  └──────────────────────────────────────────────────┘  │
│                                                        │
│  [+ Agregar otra]  text-indigo-400 text-sm             │
│                                                        │
└────────────────────────────────────────────────────────┘
```

### Comportamiento

- Los 3 ejemplos vienen pre-marcados con `checked: true`
- Al hacer clic en "Editar texto ✏": el mensaje se vuelve un `<textarea>` editable inline
- Al avanzar: guardar las respuestas seleccionadas con `POST /api/quick-replies` para cada una marcada

---

## 8. Paso 4 — Personaliza tu asistente IA

```
┌────────────────────────────────────────────────────────┐
│  Asistente de IA                                       │
│  text-xl font-bold text-white mb-1                     │
│                                                        │
│  El asistente sugiere respuestas a tus agentes.        │
│  Cuéntale sobre tu negocio para respuestas mejores.    │
│  text-slate-400 text-sm mb-6                           │
│                                                        │
│  ¿Cómo se llama tu empresa?                            │
│  [input] placeholder: "Ej: Tienda de Ropa Ana"        │
│                                                        │
│  ¿A qué se dedica tu empresa?  (1-2 oraciones)         │
│  [textarea rows=3]                                     │
│  placeholder: "Vendemos ropa para mujer..."            │
│                                                        │
│  Tono de comunicación:                                 │
│  ○ Formal y profesional                                │
│  ● Amigable y cercano  ← seleccionado por defecto     │
│  ○ Casual y desenfadado                               │
│                                                        │
│  ┌────────────────────────────────────────────────┐    │
│  │ 💡 Con esta información, el asistente IA       │    │
│  │    generará sugerencias más relevantes para    │    │
│  │    el tipo de negocio y tono de tu empresa.    │    │
│  │    bg-indigo-900/30 border border-indigo-700   │    │
│  └────────────────────────────────────────────────┘    │
│                                                        │
└────────────────────────────────────────────────────────┘
```

### Endpoint para guardar

```js
PATCH /api/tenant/ai-config
body: { companyName, description, communicationTone: 'formal'|'friendly'|'casual' }
```

---

## 9. Paso 5 — Todo listo

```
┌────────────────────────────────────────────────────────┐
│                                                        │
│    [Confetti animation — canvas, sin librería]         │
│                                                        │
│    🎉  ¡Todo listo!                                    │
│    text-2xl font-bold text-white text-center mb-2      │
│                                                        │
│    Tu workspace está configurado.                      │
│    text-slate-400 text-center text-sm mb-6             │
│                                                        │
│    ┌──────────────────────────────────────────────┐    │
│    │ Checklist de lo completado                   │    │
│    │                                              │    │
│    │  ✓ Canal WhatsApp conectado                  │    │
│    │  ✓ 2 agentes invitados                       │    │
│    │  ✓ 3 respuestas rápidas configuradas         │    │
│    │  ✓ Asistente IA personalizado                │    │
│    │                                              │    │
│    │  (los ítems que se saltaron aparecen en      │    │
│    │   gris con "○ Pendiente" en lugar de "✓")   │    │
│    └──────────────────────────────────────────────┘    │
│                                                        │
│    [Ir al Inbox →]                                     │
│    bg-indigo-600 text-white rounded-xl px-6 py-2.5     │
│                                                        │
│    ¿Necesitas ayuda? [Ver documentación]               │
│    text-slate-500 text-xs text-center                  │
│                                                        │
└────────────────────────────────────────────────────────┘
```

### Efecto confetti

Canvas 2D dibujado con `requestAnimationFrame`. No requiere librería.

```js
const launchConfetti = (canvas) => {
  const ctx = canvas.getContext('2d');
  const COLORS = ['#6366f1', '#818cf8', '#a5b4fc', '#4f46e5', '#ffffff'];
  const particles = Array.from({ length: 80 }, () => ({
    x: Math.random() * canvas.width,
    y: -10,
    vx: (Math.random() - 0.5) * 3,
    vy: Math.random() * 3 + 2,
    color: COLORS[Math.floor(Math.random() * COLORS.length)],
    size: Math.random() * 6 + 4,
    rotation: Math.random() * Math.PI * 2,
  }));

  const animate = () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    particles.forEach(p => {
      p.x += p.vx; p.y += p.vy; p.rotation += 0.05;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
      ctx.restore();
    });
    if (particles.some(p => p.y < canvas.height)) requestAnimationFrame(animate);
  };
  animate();
};
```

### Check animado al aparecer el checklist

Cada ítem del checklist aparece con stagger `delay: index * 0.12s`:
```jsx
<motion.div
  initial={{ opacity: 0, x: -16 }}
  animate={{ opacity: 1, x: 0 }}
  transition={{ delay: index * 0.12 }}
>
  <CheckCircle size={16} className="text-indigo-400" />
  {label}
</motion.div>
```

---

## 10. Botón "Hacer después"

### Comportamiento

Hace skip del paso actual y avanza al siguiente. No cierra el wizard.

### Texto

`text-slate-500 hover:text-slate-300 text-sm underline-offset-2 hover:underline`

En el paso 0: no existe (no se puede skipear la bienvenida).

En el paso 5: no existe ("ya está listo").

---

## 11. Persistencia del progreso

```js
// Guardar el progreso en backend al completar cada paso
PATCH /api/onboarding/progress
body: { step: 1, completed: true, skipped: false }
```

Si el usuario recarga la página, retomar desde el paso donde lo dejó.

Si el usuario ya completó el onboarding, no mostrar el wizard — ir directo al `currentView: 'home'`.

### Hook para detectar si el onboarding está pendiente

```js
// En Dashboard.jsx — al montar
const { user } = useAuth();
const [showOnboarding, setShowOnboarding] = useState(false);

useEffect(() => {
  if (user && !user.onboardingCompleted) {
    setShowOnboarding(true);
  }
}, [user]);
```

---

## 12. Responsive

En móvil (`sm`):
- El wizard card ocupa `w-full h-full rounded-none` (pantalla completa)
- Los grids de canales pasan a `grid-cols-1`
- El logo en el header se reduce a `variant="symbol" size=24`
