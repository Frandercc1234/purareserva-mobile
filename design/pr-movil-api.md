## Qué cambia

Prepara la web para una app móvil (Expo y React Native) que usa este mismo backend. No cambia ningún texto, código de error, estado ni ruta de la web, y no hay cambios de esquema ni migraciones.

1. La lógica de crear, consultar y cancelar reservas pasa de las Server Actions a `src/lib/reservas.ts`.
2. Tres rutas nuevas: `POST /api/movil/reservas`, `/consultar` y `/cancelar`.
3. CORS solo para los orígenes de `MOVIL_ORIGENES`, en esas rutas y en `/api/asistente`.

Son 5 commits; cada uno se puede revisar por separado.

## Paso 1: la lógica de reservas pasa a `src/lib/reservas.ts`

- Nuevo `src/lib/reservas.ts` (`import 'server-only'`) con `crearReservaConPago`, `consultarReservas`, `cancelarReservaPorToken` y el tipo `ReservaMovil`.
- Las Server Actions `crearReserva` (`[tour]/actions.ts`) y `cancelarReserva` (`reserva/[token]/actions.ts`) ahora llaman a esas funciones. Mantienen sus tipos exportados, el `redirect(urlPago)` y el `revalidatePath`. `reserva/[token]/page.tsx` no cambia.
- `crearReservaConPago` recibe la entrada sin validar (`unknown`) y la valida adentro con `reservaSchema`. Así hay un solo lugar de validación para el formulario web (`FormData`) y la ruta JSON, y la Server Action sigue devolviendo `VALIDACION` con `campos` igual que antes. `ReservaInput` se exporta como `z.infer<typeof reservaSchema>`.

## Paso 2: rutas `/api/movil/reservas`

- `POST /api/movil/reservas` → `crearReservaConPago`. `200 { token, url_pago, expira_en }`; `400 { error: 'VALIDACION', campos }`; `404 SALIDA_NO_EXISTE`; `409 SIN_CUPO | SALIDA_NO_DISPONIBLE`; `502 STRIPE_ERROR`; `500 DESCONOCIDO`.
- `POST /api/movil/reservas/consultar` → `consultarReservas`. Entrada `{ tokens }` de 1 a 20 tokens con `^[A-Za-z0-9_-]{43}$`. `200 { reservas }`, sin `email`, `telefono`, `token_hash` ni datos de Stripe; los tokens inexistentes se omiten. `400 VALIDACION`.
- `POST /api/movil/reservas/cancelar` → `cancelarReservaPorToken`. `200 { estado, reembolso }`; `400 VALIDACION`; `404 RESERVA_NO_EXISTE`; `409 NO_CANCELABLE`; `502 STRIPE_ERROR`.
- Un cuerpo que no es JSON válido devuelve `400 VALIDACION`, no `500`, en las tres rutas.
- Las rutas no repiten lógica: leen el cuerpo, validan los tokens con `tokenSchema` (exportado desde `src/lib/reservas.ts`) y traducen el resultado a HTTP. El token va siempre en el cuerpo, nunca en la URL.
- `tests/e2e/api-movil.spec.ts` (16 pruebas, solo en el proyecto `desktop`): crear, consultar y cancelar, token inexistente, token casi igual al de una reserva real, una reserva no ve a otra, entrada inválida sin tocar la base, cuerpo que no es JSON, cancelar con y sin reembolso, y doble cancelación.

## Paso 3: límite del asistente y CORS

- **Límite del asistente:** ya estaba. `src/app/api/asistente/route.ts` llama a `registrarMensaje(claveVisitante(ipDe(request)))` antes de `streamText`. No se agregó nada.
- **`src/lib/cors.ts`** con `origenPermitido`, `conCors` y `respuestaPreflight`. Lee `MOVIL_ORIGENES` (separada por comas).
  - Origen permitido: el preflight `OPTIONS` responde `204` con `Access-Control-Allow-Origin`, `Allow-Methods: POST, OPTIONS`, `Allow-Headers: content-type` y `Max-Age: 600`, y el `POST` trae `Access-Control-Allow-Origin`.
  - Origen no permitido: el preflight responde `403`, y ni el preflight ni el `POST` traen cabeceras `Access-Control-*`.
  - Sin `Origin` (app nativa): el `POST` funciona igual, sin cabeceras CORS.
  - Todas las respuestas llevan `Vary: Origin`.
  - La comparación es exacta: el `Origin` que llega se compara tal cual, sin prefijos ni comodines. Solo la lista de `MOVIL_ORIGENES` se normaliza (espacios, minúsculas, barra final). El origen `null` nunca se permite.
- **Se aplica en las 3 rutas de `/api/movil` y en `/api/asistente`:** el `POST` existente pasa a llamarse `responder`, y el `POST` exportado lo envuelve con `conCors`, más `OPTIONS = respuestaPreflight`. En `/api/asistente` no se tocó la lógica de la ruta. La web no cambia: sus pedidos son del mismo origen y su `Origin` no está en la lista.
- **`MOVIL_ORIGENES`** en `.env.example` y en la tabla de variables del README. **Antes de que la versión web de la app funcione hay que definirla en Vercel (Production)**; hasta entonces no se permite ningún origen. Esto se comprobó: sin la variable (o vacía), la lista de orígenes queda vacía y el preflight responde `403` y el `POST` no trae cabeceras `Access-Control-*`, tanto para `http://localhost:8081` como para un dominio de Vercel. Lo cubren `tests/unit/cors.test.ts` y una comprobación por HTTP con el servidor arrancado sin la variable.
- **`playwright.config.ts`:** el servidor de pruebas arranca con `MOVIL_ORIGENES=http://localhost:8081`, junto a `ASISTENTE_MOCK=1`. El CI no necesita cambios, porque levanta ese mismo servidor.
- **Pruebas:** `tests/unit/cors.test.ts` (4) y `tests/e2e/cors.spec.ts` (18, solo `desktop`, sin Stripe): orígenes parecidos al permitido (`.evil.com`, `:80810`, barra final, mayúsculas, `https`, `null`) rechazados, preflight sin `Origin` que da `403`, y los 4 casos básicos para cada una de las 4 rutas.

## Preguntas de revisión

**¿Qué pruebas de `api-movil.spec.ts` corren sin clave de Stripe y cuáles se saltan?**
En el CI de esta web el secreto `STRIPE_SECRET_KEY` es obligatorio (el job falla antes si falta), así que ahí corren las 16. Sin clave (solo en local), 14 corren y 2 se saltan:

| Corren siempre (14) | Se saltan sin clave `sk_test_` (2) |
|---|---|
| crear: datos inválidos, cuerpo que no es JSON, sin cupo, salida inexistente | crear con datos válidos (necesita la sesión de Checkout) |
| consultar: token válido, inexistente, mal formado o no JSON, el token de A no ve B | cancelar antes del límite (necesita el cobro y el reembolso de prueba) |
| cancelar: inexistente, entrada inválida o no JSON, A no toca B, token casi igual = inexistente, después del límite (sin reembolso), doble cancelación | |

Para que eso sea posible, `tests/e2e/helpers.ts` usa una clave de relleno si falta `STRIPE_SECRET_KEY`: antes el constructor de Stripe lanzaba al importarse y no corría ninguna prueba. Se comprobó corriendo sin `.env.local` y sin la clave: 14 pasan y 2 se saltan.

**¿Qué devuelven `consultar` y `cancelar` con un token casi igual al de una reserva real, comparado con una reserva que no existe?**
Lo mismo, porque las dos rutas buscan solo por `token_hash = hash(token)` y un token que no es exactamente el de una reserva no encuentra nada:

| Ruta | Token casi igual (un carácter distinto) | Token inexistente |
|---|---|---|
| `consultar` | `200 {"reservas":[]}` | `200 {"reservas":[]}` |
| `cancelar` | `404 {"error":"RESERVA_NO_EXISTE"}`, sin cambios en la base | `404 {"error":"RESERVA_NO_EXISTE"}` |

Una prueba lo comprueba: toma un token que difiere en un carácter del real y compara código y cuerpo, byte a byte, contra los de un token inexistente, en las dos rutas, y verifica que la reserva real siga igual. Con el token válido de otra reserva, `consultar` devuelve solo esa reserva y `cancelar` solo la cancela a ella; lo cubren `con el token de A no se ve la reserva B` y `con dos reservas confirmadas, cancelar con el token de A deja B confirmada`. `409 NO_CANCELABLE` solo lo recibe quien tiene el token correcto de una reserva que ya no se puede cancelar.

**¿La web limita la creación de reservas? ¿Una reserva pendiente ocupa cupo, y por cuánto?**
- **No hay límite de uso para crear reservas**, ni en la Server Action ni en `/api/movil/reservas`. El único límite de la web es el del asistente. Este PR no lo cambia; si hace falta, sería un PR aparte (por ejemplo, un límite por IP como el del asistente).
- **Una reserva pendiente sí ocupa cupo, durante 30 minutos:** `crear_reserva` la guarda con `expira_en = now() + 30 minutes`, y `cupos_disponibles` cuenta las `confirmada` más las `pendiente_pago` con `expira_en > now()`. Pasados los 30 minutos el cupo se libera solo.
- La sesión de Stripe vence a los 31 minutos y el webhook `checkout.session.expired` pasa la reserva a `expirada`. Si alguien paga después de vencida la retención: se confirma si todavía hay cupo, y si no, se reembolsa. Si Stripe falla al crear la sesión, la reserva pasa a `expirada` en el momento.
- Consecuencia conocida: sin límite de uso, alguien podría retener el cupo de una salida 30 minutos repitiendo reservas sin pagar.

## Cambio en la prueba de 4242 (`tests/e2e/reserva.spec.ts`)

Va en un commit aparte: `test: adapta la prueba de 4242 al Checkout nuevo de Stripe`.

**Por qué.** En diciembre de 2026 Stripe cambió la página de Checkout y la prueba `pago real con la tarjeta de prueba 4242` (la que corre con `E2E_STRIPE_REAL=1`) dejó de pasar también en `main`, sin ningún cambio de este PR:

- Los campos de tarjeta pasaron a un iframe (`Marco de formulario integrado seguro`), así que `page.locator('#cardNumber')` ya no los encuentra. Ahora tienen ids nuevos (`#payment-numberInput`, `#payment-expiryInput`, `#payment-cvcInput`, `#payment-nameInput`) y el botón es `payment-form-submit-button`.
- Apareció un selector de moneda (CRC o USD) en otro iframe. Cambiar de moneda recarga los métodos de pago y puede borrar lo ya escrito.
- En el viewport móvil, Playwright no logra desplazar hasta el botón Pagar dentro del iframe.

**Qué hace ahora.** Llena la tarjeta con `frameLocator`. Si aparece el selector de moneda, elige USD y vuelve a elegir "Tarjeta". Llena el código postal solo si Stripe lo pide. Paga con `press('Enter')` sobre el botón. Llenar, verificar y pagar van en un mismo `toPass`, porque Stripe puede volver a montar el formulario. El timeout de esa prueba sube de 180 a 240 s. Se corrigió primero sin el refactor (2 de 2, dos corridas) y después con el refactor (2 de 2). En ese commit no se tocó nada de `src/`.

**Límites de esta prueba.**
- Usa reintentos (`toPass`), que absorben recargas pero no cambios de estructura: si Stripe vuelve a cambiar el Checkout (títulos de los iframes, ids de los campos o el flujo de moneda), puede fallar otra vez sin que cambie nuestro código.
- **En CI se salta:** ningún workflow define `E2E_STRIPE_REAL`. Solo corre a mano, con `stripe listen` activo. El flujo de pago en CI lo cubre `el turista reserva, llega a Stripe Checkout y el pago confirma la reserva`, que confirma con un webhook firmado (`simularPagoCompletado`) sin pasar por la página de Stripe.

## Verificación

- `npm run lint`, `npm run typecheck`, `npm run build` y `npm run test`: pasan (105 pruebas unitarias; 8 se saltan por necesitar la base).
- `npm run test:e2e` completo contra Supabase local: **119 pasan, 0 fallan y 43 se saltan** (las saltadas son pruebas de otro proyecto de pantalla, la de 4242 sin `E2E_STRIPE_REAL` y las de API que corren solo en `desktop`).
- `E2E_STRIPE_REAL=1 npx playwright test reserva.spec.ts -g "4242"` con `stripe listen`: 2 de 2.
- Prueba manual en `localhost:3000` (Stripe en modo prueba): reserva de Canopy, pago con 4242, confirmada por el webhook y cancelada con reembolso; en Stripe el reembolso figura `succeeded`.
- Stripe solo en modo prueba; ninguna clave en el diff.

**Nota de entorno.** Los timeouts de `asistente-sql` y `buscar_guia` en `npm run test` aparecen solo en local con Supabase y la edge function `embed` recién arrancados. En el CI se saltan.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
