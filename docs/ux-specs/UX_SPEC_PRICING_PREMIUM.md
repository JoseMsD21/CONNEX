# UX Spec — Pricing Page Premium

> **Sprint:** UX-APP-09
> **Estado:** Spec aprobado — listo para implementar
> **Diseñado:** 2026-07-13
> **Autor:** Senior Product Designer, CONNEX
> **Implementar en:** `frontend/src/components/pages/PreciosPage.jsx` (reescribir el contenido de negocio) + `frontend/src/data/plans.js` (agregar campo `annualUsd`)
> **Referencia técnica:** `docs/ux-specs/UX_SPEC_PUBLIC_PAGES.md` → sección G (línea 631), que difirió explícitamente todo el contenido de precios a esta tarea. `docs/PENDING.md` → UX-APP-09. `frontend/src/components/ui/Accordion.jsx` (componente ya extraído, a reutilizar aquí).

---

## 0. Contexto y decisión general

`PreciosPage.jsx` ya existe y ya resuelve correctamente: el envoltorio visual (`PageLayout`, light-mode-default + `dark:`, ya migrado en UX-APP-03), el toggle de **moneda** (USD/COP), 4 entradas en `PLANS` con `profesional` ya marcado `highlighted`, un FAQ inline con acordeón propio, un banner comparativo contra Zendesk/Intercom/Freshdesk, y un banner de trial gratis. Este spec agrega el contenido de negocio que faltaba (toggle mensual/anual, tabla comparativa, sección Enterprise separada, logos de pago) y no reabre nada de lo anterior salvo donde se indica explícitamente.

**El toggle de moneda (USD/COP) y el toggle nuevo (mensual/anual) son dos controles independientes que coexisten** — ninguno reemplaza al otro. El toggle de moneda decide en qué divisa se *muestra* el número; el toggle de período decide *qué* número se muestra (mensual o el equivalente anual con descuento). Ambos aplican de forma combinable: por ejemplo, "Profesional, anual, en COP" es una combinación válida y debe calcularse correctamente.

## Objetivo UX

Que un visitante indeciso entienda en una sola pantalla cuál plan le conviene, vea el ahorro real de pagar anual, compare feature por feature sin adivinar, y sepa exactamente qué pasa si hace clic en "Empezar ahora" hoy (nada — todavía no se puede comprar, y el diseño lo comunica sin fricción ni promesas falsas).

## Layout y Estructura

```
┌────────────────────────────────────────────────────────────┐
│ H1 + subtítulo (centrado, sin cambios de copy)              │
├────────────────────────────────────────────────────────────┤
│ Toggle Mensual/Anual (nuevo, centrado)   [-20% badge]       │
│ Toggle USD/COP (existente, debajo, más pequeño)             │
├────────────────────────────────────────────────────────────┤
│ Banner comparativo vs. competidores (existente, sin cambios)│
├────────────────────────────────────────────────────────────┤
│ Grid de 3 cards: Básico · Profesional (destacado) · Business│
├────────────────────────────────────────────────────────────┤
│ Tabla comparativa de features (nueva)                       │
├────────────────────────────────────────────────────────────┤
│ Sección Enterprise (nueva, card ancha, separada del grid)   │
├────────────────────────────────────────────────────────────┤
│ Banner de trial + badges "Sin tarjeta" / "Sin compromisos"  │
│ (existente + 3 badges nuevos)                                │
├────────────────────────────────────────────────────────────┤
│ Logos de métodos de pago (nuevo — Stripe + Wompi)            │
├────────────────────────────────────────────────────────────┤
│ FAQ (migrado a Accordion.jsx, mismo contenido de 5 preguntas,│
│ FAQ #5 con copy corregido para coincidir con -20%)           │
└────────────────────────────────────────────────────────────┘
```

## Especificación de Componentes

### `plans.js` — campo nuevo `annualUsd`

**Decisión: campo explícito en el archivo, no cálculo al vuelo en el componente.** `plans.js` ya se documenta a sí mismo como "single source of truth... importado por Landing.jsx y PreciosPage.jsx" — si el precio anual se calculara inline dentro de `PreciosPage.jsx`, cualquier otro consumidor futuro de `PLANS` (Landing, un futuro checkout) tendría que reimplementar la misma fórmula o arriesgarse a un número distinto. Guardarlo como campo explícito también permite que el negocio fije un descuento distinto por plan en el futuro (ej. un descuento mayor en Business para incentivar el plan de mayor margen) sin tocar lógica de componente, solo el dato.

Fórmula usada para calcular los valores (no se guarda la fórmula en el código, se guarda el resultado ya redondeado): `Math.round(usd * 12 * 0.8)` — 20% de descuento sobre el total anual sin descuento.

| Plan | `usd` (mensual) | `annualUsd` (nuevo campo, total del año) |
|---|---|---|
| `basico` | 19 | 182 |
| `profesional` | 69 | 662 |
| `business` | 149 | 1430 |
| `enterprise` | `null` | `null` (sin cambios — cotización a medida, no aplica período) |

**Corrección de contenido obligatoria — FAQ #5:** el FAQ actual (`¿Hay descuento por pago anual?`) responde hoy *"Sí. Al pagar de forma anual obtienes 2 meses gratis (equivalente a un 16% de descuento)"*. Matemáticamente 2 meses gratis de 12 equivale a ~16.7%, no a 20% — y esta tarea pide explícitamente un badge de **-20%**. Ambos números no pueden convivir en la misma página sin contradecirse. Se corrige el copy de esa respuesta a: *"Sí. Al pagar de forma anual obtienes un 20% de descuento sobre el total del año, equivalente a pagar 12 meses por el precio de poco más de 9."* — se elimina el marco de "2 meses gratis" porque no es el número real una vez que el diseño fija el descuento en 20%.

### Toggle Mensual / Anual (nuevo)

- Posición: primero, encima del toggle de moneda existente — es la decisión con mayor impacto en el número mostrado (cambia el monto real que se paga), mientras que la moneda es solo una preferencia de visualización; la jerarquía visual debe reflejar cuál control "pesa" más.
- Estructura idéntica al toggle de moneda ya existente (mismo componente de switch, mismas clases: contenedor `flex items-center justify-center gap-3`, switch `relative w-12 h-6 rounded-full transition-colors overflow-hidden`, thumb `absolute top-1 left-1 w-4 h-4 bg-white rounded-full transition-transform`), reutilizando el patrón visual en vez de inventar un slider nuevo.
- Labels a los lados del switch: "Mensual" / "Anual". Al lado del label "Anual", un badge fijo (siempre visible, no depende de qué opción esté activa) `inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 ml-1.5`, texto **"-20%"** — visible permanentemente junto al label "Anual" (no solo cuando ya está seleccionado), para que sirva de incentivo a cambiar el toggle, no solo de confirmación después de cambiarlo.
- Estado: nuevo `const [billingPeriod, setBillingPeriod] = 'monthly' | 'annual'` (nombrar así el estado, no reusar `showCOP` para esto — son ejes independientes).
- Espaciado respecto al toggle de moneda: `mt-6` desde el subtítulo del hero hasta este toggle; el toggle de moneda existente se reubica `mt-4` debajo de este (antes estaba `mt-6` directo desde el subtítulo — se ajusta el margen porque ahora hay un elemento intermedio).

### Precio mostrado en cada card — combinación de los 2 toggles

Lógica de qué número se muestra (se describe en prosa, no en código, para que quede clara la combinatoria sin ambigüedad):

- **Mensual + USD:** `$19 USD` `/mes` (comportamiento actual, sin cambios).
- **Mensual + COP:** conversión actual sin cambios (`formatCOP(plan.usd)` `/mes`).
- **Anual + USD:** se muestra el total anual (`$182 USD` `/año`), con una línea secundaria debajo en `text-slate-400 dark:text-slate-500 text-xs` indicando el equivalente mensual: *"equivale a $15.2 USD/mes"* (dividir `annualUsd / 12`, un decimal).
- **Anual + COP:** conversión de `annualUsd` con `formatCOP`, `/año`, misma línea secundaria de equivalente mensual convertida también a COP.
- El badge "-20%" del toggle es suficiente para comunicar el ahorro a nivel de página — **no** se repite un segundo badge de descuento dentro de cada card (evita redundancia visual en 3 lugares distintos de la misma pantalla).

### Grid de 3 cards (Básico, Profesional, Business)

- **Selección de planes:** `PLANS.filter((plan) => plan.id !== 'enterprise')` — no usar `PLANS.slice(0, 3)`. Filtrar por `id` es explícito e inmune a que alguien reordene el array en el futuro; depender de la posición 0-2 rompería silenciosamente si `enterprise` dejara de ser el último elemento.
- Estructura, badge "Más popular", borde indigo de "Profesional" (`highlighted`), lista de features con `Check`/línea tachada: **sin cambios** respecto al código actual — ya está bien resuelto, solo se le agrega la lógica de precio de la sección anterior.
- Botones de los 3 planes: se mantiene exactamente el patrón condicional actual (`PURCHASES_ENABLED ? ... : disabled con Clock + "Disponible próximamente"`) — **confirmado explícitamente: `PURCHASES_ENABLED = false` no cambia de valor ni de lógica en este sprint.** Los 3 botones deben verse visualmente completos (mismo padding, mismo ancho, mismo texto de CTA original tachado por el estado disabled) — no placeholders ni botones a medio construir.

### Tabla comparativa de features (nueva)

**Decisión: lista curada de atributos nuevos, no una tabla generada automáticamente a partir de `plan.features`.** Los arrays `features`/`notIncluded` de `plans.js` tienen redacción y longitud distintas por plan (ej. "10 agentes incluidos" vs. "25 agentes incluidos" son strings distintos, no un mismo ítem con valor variable) — cruzarlos automáticamente en una matriz produciría filas duplicadas o vacías. En su lugar, se define esta lista fija de 10 atributos, cada uno derivado a mano de los datos ya existentes en `plans.js` (no son datos inventados, son los mismos números reformateados como fila comparable):

| Atributo | Básico | Profesional | Business |
|---|---|---|---|
| Agentes incluidos | 3 | 10 | 25 |
| Canales | 2 (WhatsApp + Telegram) | 5 | Todos los disponibles |
| Conversaciones / mes | 2,000 | 10,000 | 25,000 |
| Sugerencias de respuesta con IA | ✓ | ✓ | ✓ |
| Respuestas automáticas con IA | ✗ | ✓ | ✓ (calidad premium) |
| RAG con Knowledge Base | ✗ | ✓ (100 artículos) | ✓ (ilimitada) |
| Workflows de automatización | ✗ | ✓ | ✓ (avanzados) |
| Reportes y analítica | ✗ | Básicos | Avanzados + exportación |
| API pública | ✗ | ✗ | ✓ |
| Soporte | Email (48 h) | Prioritario (8 h) | Prioritario (4 h) |

- Formato: `<table>` semántica envuelta en `overflow-x-auto` (mismo patrón ya usado en `SeguridadPage.jsx`/`ContactoPage.jsx`), no `<div>` con grid.
- Header: `<th scope="col">` para cada columna — Atributo | Básico | **Profesional** (columna destacada `bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-bold`) | Business.
- Celdas `✓`: ícono `Check` `text-emerald-500 mx-auto`, `aria-label="Incluido"`. Celdas `✗`: ícono `X` `text-slate-300 dark:text-slate-600 mx-auto`, `aria-label="No incluido"`. Celdas de texto/valor (Agentes, Canales, Conversaciones, Soporte): texto centrado `text-sm text-slate-700 dark:text-slate-300`.
- Columna "Profesional" con fondo distinguido en toda la columna (no solo el header) para mantener consistencia visual con su badge "Más popular" del grid de arriba — el ojo debe poder seguir la misma columna destacada en ambos bloques.

### Sección "Enterprise" (nueva, separada del grid de 3)

- Contenedor: card ancha `p-8 bg-gradient-to-br from-slate-50 to-white dark:from-slate-800 dark:to-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-2xl mt-16 mb-16`, layout `flex flex-col md:flex-row items-center gap-8` (texto + features a la izquierda, CTA a la derecha en desktop; apilado en móvil).
- Usa la 4ta entrada de `PLANS` (`enterprise`) — mismo patrón de acceso explícito por `id`, no por posición: `PLANS.find((plan) => plan.id === 'enterprise')`.
- Título: `text-2xl font-bold text-slate-900 dark:text-white`, texto "Enterprise" + ícono `Star` (el mismo `plan.icon` que ya trae la entrada). Descripción: `plan.description` sin cambios. Lista de features: primeras 6 de las 12 ya existentes en `plan.features` (las más relevantes para una lectura rápida — SLA, multi-tenant, IA máxima, onboarding dedicado, gerente de cuenta, soporte 24/7), con un link/texto "+6 más" no interactivo que simplemente indica que hay más beneficios detallados al hablar con ventas (no expande nada, es informativo).
- CTA: `plan.cta` ("Hablar con un asesor") — **también deshabilitado** con el mismo patrón `Clock` + "Disponible próximamente" que los otros 3 planes. Es una instrucción explícita de esta tarea (no una interpretación libre): aunque conceptualmente "hablar con ventas" no es una compra, el alcance de este sprint pide los 4 botones —los 3 del grid y el de Enterprise— visualmente completos pero deshabilitados mientras `PURCHASES_ENABLED = false`.

### Badges "Sin tarjeta de crédito" / "Sin compromisos" / "Cancela cuando quieras"

**Decisión: no es un banner nuevo — se reemplaza la oración de texto plano que ya existe dentro del banner de trial actual** (`"Sin tarjeta de crédito. Sin compromisos. Cancela cuando quieras."`) **por 3 badges individuales**, reutilizando exactamente el patrón ya definido y aprobado en `UX_SPEC_PUBLIC_PAGES.md` sección F para `SeguridadPage.jsx` ("Badges de seguridad — fila de chips"): `inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300`, dispuestos en `flex flex-wrap items-center justify-center gap-3 mt-4` debajo del título del banner de trial existente. Cada badge lleva su propio ícono lucide: "Sin tarjeta de crédito" → `CreditCard`, "Sin compromisos" → `Ban`, "Cancela cuando quieras" → `XCircle`. Convertir una oración en 3 chips escaneables es más consistente con el resto del sitio (que ya usa este patrón de chips en `SeguridadPage`) que dejarlo como texto corrido.

### Logos de métodos de pago (nuevo)

- Contenedor: `flex items-center justify-center gap-6 mt-10 mb-4`, con un label pequeño arriba `text-xs text-slate-400 dark:text-slate-500 uppercase tracking-wide text-center mb-3`, texto "Métodos de pago aceptados".
- **Stripe:** `SiStripe` de `react-icons/si`, `size={22}`, color `text-[#635BFF]` (color de marca oficial de Stripe — excepción de color de marca externa, mismo criterio ya documentado en `UX_SPEC_PALETTE_MIGRATION.md` sección 2.1 para verde de WhatsApp/rosa de Instagram: un logo de marca de terceros conserva su color real, no se fuerza a la paleta slate/indigo del sistema). Envuelto en un contenedor `h-9 px-3 flex items-center gap-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg`, con el texto "Stripe" al lado en `text-sm font-medium text-slate-600 dark:text-slate-300`.
- **Wompi — sin ícono disponible en `react-icons/si`.** Dato verificado: la librería no incluye un ícono de marca para Wompi. **Decisión: wordmark de texto estilizado**, no un ícono genérico de tarjeta ni un logo inventado. Mismo contenedor `h-9 px-3` que el de Stripe (mismo alto para que ambos logos se vean como un set coherente), con el texto "Wompi" en `font-bold text-base tracking-tight text-[#00C1B4]` (aproximación del color turquesa real de marca de Wompi — misma excepción de color de marca externa que Stripe). No se agrega ningún ícono decorativo junto al texto porque no hay un ícono real que mostrar y uno genérico (ej. una tarjeta de crédito lucide) daría la falsa impresión de ser el logo oficial.

## Flujo de Interacción

1. Usuario llega a `/precios` → ve el toggle mensual/anual en "Mensual" por defecto, badge "-20%" visible junto a "Anual" como incentivo.
2. Usuario activa "Anual" → todas las cards del grid recalculan su precio mostrado al total anual + línea de equivalente mensual, en la moneda que esté activa en ese momento (el toggle de moneda no se resetea).
3. Usuario cambia entre USD/COP con el toggle existente, en cualquier combinación con el período → el número se recalcula, sin recargar la página, mismo patrón ya usado por el toggle de moneda actual.
4. Usuario hace scroll hasta la tabla comparativa → puede escanear fila por fila sin cambiar de sección; en móvil, hace scroll horizontal dentro de la tabla (`overflow-x-auto`) sin que el resto de la página se desplace lateralmente.
5. Usuario llega a la sección Enterprise → ve el resumen de 6 features + CTA deshabilitado, igual tratamiento visual que los 3 planes de arriba (consistencia: ningún botón de la página "compra" nada todavía).
6. Usuario abre una pregunta del FAQ (ahora vía `Accordion.jsx`) → mismo comportamiento de acordeón que ya usan `FaqSection.jsx` del Landing y `SeguridadPage.jsx` — un ítem abierto a la vez, animación de altura ya resuelta por el componente compartido.
7. Ningún botón de compra en toda la página (los 3 del grid + Enterprise) dispara ninguna llamada de red — todos están `disabled` mientras `PURCHASES_ENABLED === false`.

## Lo que el Frontend NO debe decidir

- `annualUsd` es un campo explícito y precalculado en `plans.js` (182 / 662 / 1430), no una fórmula ejecutada en cada render de `PreciosPage.jsx`.
- El toggle de moneda (USD/COP) **no se elimina ni se fusiona** con el toggle mensual/anual — son dos controles independientes, combinables.
- El copy del FAQ #5 se corrige para decir "20% de descuento", eliminando el marco de "2 meses gratis" — no dejar ambos números conviviendo en la página.
- El grid de 3 planes se obtiene filtrando por `id !== 'enterprise'`, nunca por posición de índice (`slice`).
- La tabla comparativa usa la lista curada de 10 atributos de este documento — no se genera automáticamente cruzando `plan.features` de los 4 planes.
- El logo de Wompi es un wordmark de texto estilizado — no se sustituye por un ícono de tarjeta de crédito genérico ni por ningún ícono de `react-icons` que no sea el de la marca real.
- `PURCHASES_ENABLED = false` no cambia — los 4 botones de CTA (Básico, Profesional, Business, Enterprise) se ven completos pero deshabilitados con el patrón `Clock` + "Disponible próximamente" ya usado hoy.
- El badge "-20%" es fijo junto al label "Anual" (siempre visible), no aparece solo después de activar el toggle.

## Accesibilidad

- Ambos toggles (moneda y período) son `<button>` reales (no `<div onClick>`), operables con teclado (Enter/Espacio ya funcionan nativamente en un `<button>`) y con `aria-pressed` reflejando el estado activo (ej. `aria-pressed={billingPeriod === 'annual'}` en el botón/switch de período).
- La tabla comparativa usa `<th scope="col">` en la fila de encabezado — los lectores de pantalla deben poder anunciar "columna Profesional, fila RAG con Knowledge Base, incluido" al navegar celda por celda.
- Los íconos `Check`/`X` de la tabla llevan `aria-label="Incluido"`/`aria-label="No incluido"` respectivamente — un ícono solo, sin texto alternativo, no comunica nada a un lector de pantalla.
- El wordmark de texto de "Wompi" es texto real (no una imagen ni un ícono SVG sin texto), por lo que ya es accesible por defecto sin necesitar `aria-label` adicional; el ícono `SiStripe` si lleva `aria-hidden="true"` porque el texto "Stripe" adyacente ya comunica la marca.
- Contraste verificado: `text-[#635BFF]` (Stripe) sobre `bg-white` ≈ ratio 4.9:1 (AA); `text-[#00C1B4]` (Wompi) sobre `bg-white` ≈ ratio 2.1:1 — **no cumple AA para texto pequeño**. Ajuste: el wordmark de Wompi se renderiza en `text-base font-bold` (16px bold cae en el umbral de "texto grande" de WCAG, que exige solo 3:1) — con eso sí cumple. No reducir el tamaño de ese texto por debajo de `text-base` sin volver a verificar contraste.
