# Blueprint: PuraReserva Mobile

App móvil de PuraReserva hecha con Expo y React Native. Usa el backend de Supabase que ya está en producción y la web `Frandercc1234/purareserva` (demo: https://purareserva.vercel.app). No es un producto nuevo: lleva PuraReserva a otra plataforma.

Todo lo que este documento dice del backend sale del repo web: `README.md`, `DESIGN.md`, `PRODUCT.md`, `supabase/migrations/0001` a `0006`, `src/app/api/asistente/route.ts` y las Server Actions de reserva. Si algo no está ahí, no se inventa: se pregunta a Frander.

## 1. Resumen

**Qué es.** Una app para iPhone y Android donde un turista busca tours de operadores de Guanacaste, ve las salidas con cupo, reserva y paga el depósito. Después ve sus reservas aunque no tenga conexión y recibe un recordatorio el día antes. También consulta al asistente de IA. Además, el dueño de una operadora entra con su cuenta y ve su agenda y sus reservas en solo lectura.

**Para quién.**
- Turistas que ya están en Costa Rica con el teléfono en la mano. Reservan sin cuenta, en español o en inglés.
- Dueños de operadoras que quieren revisar el día desde el teléfono.
- Reclutadores de puestos front-end, móvil, UX/UI y QA: es un proyecto de portafolio.

**Qué lo diferencia.**
- Pruebas E2E móviles con Maestro, más Jest y React Native Testing Library.
- Accesibilidad móvil: texto dinámico, lector de pantalla y objetivos táctiles de 44 px.
- Políticas RLS de Supabase verificadas desde el cliente de la app.
- Diseño pensado para móvil, no la web achicada.
- CI en GitHub Actions.

**Reglas fijas.**
- Costo $0. Nada que pida tarjeta.
- Stripe funciona **solo en modo de prueba**. No se cobra dinero real.
- Se distribuye como APK de Android y por Expo Go. No se publica en Google Play ni en el App Store.
- No se cambia el esquema de Supabase de producción. Este plano no necesita ninguna migración.

## 2. Alcance

### MVP

1. **Explorar:** lista de tours de todos los negocios activos, con búsqueda por nombre y filtros por negocio, fecha con cupo, precio y duración.
2. **Negocio y tour:** detalle con salidas, cupos libres, precio, depósito y punto de encuentro.
3. **Reservar:** formulario nativo. El pago abre Stripe Checkout en un navegador dentro de la app, con un aviso de tarjeta de prueba.
4. **Mis reservas:** lista guardada en el teléfono por token, con detalle y cancelación. Funciona sin conexión en modo lectura.
5. **Notificaciones locales:** aviso de reserva confirmada y recordatorio el día antes.
6. **Deep links:** a un tour, con salida y personas opcionales.
7. **Asistente de IA:** el mismo endpoint `/api/asistente` de la web.
8. **Modo operador:** login del dueño con Supabase Auth y agenda de los próximos 7 días con ocupación y reservas. Todo en solo lectura.
9. **Versión web** de la app en Vercel, con aviso de funciones que faltan.
10. **APK de Android** publicado en GitHub Releases.

### Cambios al repo web (un PR aparte, primero en el orden)

- La lógica de crear, consultar y cancelar reservas pasa de las Server Actions a `src/lib/reservas.ts`, sin cambiar su comportamiento.
- Tres rutas nuevas en `/api/movil/reservas`.
- CORS solo para el dominio de la versión web de la app, en esas rutas y en `/api/asistente`.

### Fuera de alcance

- Cuentas de turista. El turista sigue reservando sin cuenta.
- Push remoto, tablas nuevas y crons.
- Escritura desde el modo operador: crear tours, salidas o cancelar como dueño. Eso se sigue haciendo en el panel web.
- Registro de negocios desde la app.
- Publicación en Google Play o en el App Store.
- Universal Links de iOS y App Links verificados de Android.
- Pagos con Stripe en modo real.

## 3. Usuarios y roles

| Rol | Cómo entra | Qué puede hacer en la app | Qué hace cumplir el permiso |
|---|---|---|---|
| Turista | Sin cuenta | Ver negocios y tours activos y salidas futuras programadas. Reservar. Ver y cancelar solo las reservas cuyo token tiene guardado. | RLS `negocios_publico`, `tours_publico` y `salidas_publico`. Las rutas `/api/movil` buscan por `hash(token)`. |
| Dueño | Email y contraseña de Supabase Auth (los mismos usuarios de la web) | Ver su negocio, sus salidas con ocupación y sus reservas. Solo lectura. | RLS `negocios_dueno_select` y `reservas_dueno_select`. La app no tiene botones de escritura y la prueba de RLS verifica que no puede leer lo de otro negocio. |

Usuarios de prueba (del seed y del README de la web): `dueno1@test.com` (Aventuras Rincón) y `dueno2@test.com` (Mar y Sol Tamarindo), ambos con contraseña `Prueba123!`.

## 4. Stack

| Pieza | Versión | Por qué |
|---|---|---|
| Expo | SDK 58 (confirmado en el iPhone en el paso 0) | Frander prueba en un iPhone con Expo Go. Si el SDK del proyecto no coincide con el de Expo Go, la app no abre. |
| Expo Router | El que trae ese SDK | Rutas por archivo y deep links sin configuración extra. |
| TypeScript | 6.x, `strict` | Igual que la web. |
| NativeWind | 4.2.x con `tailwindcss` 3.4.17 o superior | Clases de Tailwind en React Native. La v4 es la estable. La v5, con Tailwind 4, sigue en RC. |
| @supabase/supabase-js | 2.x | Lecturas públicas con la anon key y la sesión del dueño. |
| @tanstack/react-query | 5.x, con `@tanstack/react-query-persist-client` y `@tanstack/query-async-storage-persister` | Caché de lecturas guardada en el teléfono para el modo sin conexión. |
| @react-native-async-storage/async-storage | La de `npx expo install` | Donde se guardan la caché y la sesión del dueño. En la web usa localStorage. |
| expo-secure-store | La de `npx expo install` | Tokens de reserva en iOS y Android. En la web no existe y se usa localStorage (ver Límites). |
| expo-notifications | La de `npx expo install` | Solo notificaciones locales, que funcionan en Expo Go. El push remoto no funciona en Expo Go desde el SDK 53. |
| expo-web-browser | La de `npx expo install` | Abre Stripe Checkout dentro de la app. |
| expo-linking | La de `npx expo install` | Deep links. |
| expo-localization | La de `npx expo install` | Idioma inicial del teléfono (es o en). |
| expo-font y `@expo-google-fonts` | La de `npx expo install` | Big Shoulders y Hanken Grotesk, como en DESIGN.md. |
| @react-native-community/netinfo | La de `npx expo install` | Detecta si no hay conexión. |
| zod | 4.x | Mismas reglas de validación que `src/lib/validaciones.ts` de la web. |
| ai y @ai-sdk/react | `ai` 5.x y `@ai-sdk/react` 2.x, igual que la web | `useChat` con `expo/fetch` para leer el stream del asistente. |
| jest-expo y @testing-library/react-native | Los de ese SDK | Pruebas unitarias, de componentes y de integración. |
| Maestro CLI | Última estable | Pruebas E2E en el emulador de Android. |
| Playwright | 1.x, solo como dependencia de desarrollo | Capturas de la maqueta HTML. |
| Node.js | 22 | Igual que la web. |

No se usa EAS Build ni una cuenta paga de Expo. El APK se compila en GitHub Actions con `expo prebuild` y Gradle.

## 5. Estructura de carpetas

```
purareserva-mobile/
├── app/                          rutas de Expo Router
│   ├── _layout.tsx               proveedores: fuentes, query persistida, idioma, aviso web, banner sin conexión
│   ├── (tabs)/
│   │   ├── _layout.tsx           4 pestañas: Explorar, Mis reservas, Asistente, Operador
│   │   ├── index.tsx             Explorar
│   │   ├── reservas.tsx          Mis reservas
│   │   ├── asistente.tsx         Asistente
│   │   └── operador.tsx          Login o agenda del dueño
│   ├── negocio/[negocio].tsx     Detalle del negocio
│   ├── tour/[negocio]/[tour].tsx Detalle del tour (acepta ?salida y ?personas)
│   ├── reservar/[salida].tsx     Formulario y pago
│   ├── reserva/[token].tsx       Detalle de una reserva guardada
│   ├── operador/reservas.tsx     Reservas del dueño con filtro por estado
│   ├── ajustes.tsx               Idioma y aviso de modo de prueba
│   └── +not-found.tsx            Ruta inexistente
├── src/
│   ├── components/
│   │   ├── ui/                   Boton, Campo, Tarjeta, Badge, Aviso, Vacio, Cargando, ErrorCarga
│   │   ├── tour/                 TourCard, SalidaPicker, Filtros, BarraReserva
│   │   ├── reserva/              ReservaForm, AvisoPrueba, ResumenReserva, CancelarReserva
│   │   ├── asistente/            Mensaje, TarjetaTourChat, BotonReservaChat
│   │   └── operador/             LoginForm, AgendaDia, OcupacionBar, ReservaFila
│   ├── lib/
│   │   ├── supabase.ts           cliente con anon key y sesión en AsyncStorage
│   │   ├── api.ts                llamadas a /api/movil y a /api/asistente
│   │   ├── almacen.ts            tokens de reserva (SecureStore o localStorage en web)
│   │   ├── notificaciones.ts     permiso, programar y cancelar locales
│   │   ├── recordatorio.ts       cálculo de la hora del recordatorio (función pura)
│   │   ├── filtros.ts            búsqueda y filtros (funciones puras)
│   │   ├── enlaces.ts            rutas web del asistente a rutas de la app
│   │   ├── imagenes.ts           URL absoluta de imagen_url y respaldo
│   │   ├── dinero.ts             copiado de la web
│   │   ├── fechas.ts             copiado de la web
│   │   ├── validaciones.ts       reservaSchema y loginSchema copiados de la web
│   │   └── i18n.ts               t(), idioma actual y cambio de idioma
│   ├── hooks/                    useTours, useTour, useMisReservas, useSesionDueno, useConexion
│   ├── i18n/                     es.json y en.json
│   └── types/database.ts         copiado de la web, sin cambios
├── assets/                       ícono, splash e imagen de respaldo
├── .claude/skills/               skills instaladas en el paso 0 (no se versionan: ver skills-lock.json)
├── design/
│   ├── skills.md                 skills por paso y resultado de find-skills
│   ├── tokens.md                 tokens de DESIGN.md traducidos a móvil
│   ├── maqueta/                  6 pantallas HTML a 375 px y README con la aprobación
│   └── capturas/                 PNG de la maqueta y de la app
├── tests/
│   ├── unit/                     funciones puras de src/lib
│   ├── componentes/              RNTL
│   └── integracion/              RLS contra Supabase local
├── .maestro/                     flujos E2E
├── scripts/capturas-maqueta.ts   capturas de la maqueta con Playwright
├── .github/workflows/            ci.yml, e2e-android.yml, release.yml
├── app.config.ts                 variantes produccion y e2e
├── tailwind.config.js            tokens de DESIGN.md
├── vercel.json                   reescrituras de la versión web
├── .env.example
└── README.md
```

En el repo web solo se agregan estos archivos:

```
src/lib/reservas.ts                         lógica compartida de reservas
src/lib/cors.ts                             orígenes permitidos y cabeceras
src/app/api/movil/reservas/route.ts         POST crear
src/app/api/movil/reservas/consultar/route.ts  POST consultar por tokens
src/app/api/movil/reservas/cancelar/route.ts   POST cancelar por token
tests/e2e/api-movil.spec.ts                 pruebas de las 3 rutas
tests/e2e/cors.spec.ts                      pruebas de CORS
```

Y se modifican: `src/app/[locale]/[negocio]/[tour]/actions.ts` y `src/app/[locale]/reserva/[token]/actions.ts` (llaman a `src/lib/reservas.ts`), `tests/e2e/reserva.spec.ts` (prueba de 4242 adaptada al Checkout nuevo de Stripe), `tests/e2e/helpers.ts` (clave de relleno si falta `STRIPE_SECRET_KEY`), `src/app/api/asistente/route.ts` (CORS), `.env.example` y `README.md` (`MOVIL_ORIGENES`) y `playwright.config.ts` (`MOVIL_ORIGENES` en el servidor de pruebas). También se agrega `tests/unit/cors.test.ts` (normalización de `MOVIL_ORIGENES` y comparación exacta).

## 6. Modelo de datos

**No hay cambios de esquema. No hay migraciones.** La app usa las tablas, vistas y funciones de `supabase/migrations/0001` a `0006` del repo web.

| Objeto | Qué lee la app | Con qué cliente |
|---|---|---|
| `negocios` | `id, slug, nombre, descripcion_es, descripcion_en, whatsapp, deposito_pct, horas_cancelacion, portada_url` | anon (activos) y dueño (el suyo) |
| `tours` | `id, negocio_id, slug, nombre_es, nombre_en, descripcion_es, descripcion_en, precio_cents, duracion_min, punto_encuentro, punto_encuentro_en, imagen_url` | anon (activos de negocios activos) |
| `salidas_ocupacion` (vista `security_invoker`) | `id, tour_id, negocio_id, inicia_en, cupo, ocupados, estado, tour_nombre` | anon (programadas futuras) y dueño (las suyas) |
| `reservas` | `id, salida_id, nombre, personas, estado, deposito_cents, total_cents, creado_en, salidas(inicia_en, tours(nombre_es))` | solo el dueño, solo las suyas |
| `crear_reserva`, `confirmar_reserva_pago` | Nunca. Están revocadas para anon y authenticated. | Solo la web con service role |
| `guia`, `uso_asistente` | Nunca. | Solo el servidor del asistente |

Datos guardados en el teléfono:

| Clave | Dónde | Contenido |
|---|---|---|
| `pr.tokens` | SecureStore (iOS, Android) o localStorage (web) | JSON `string[]`, máximo 20 tokens. Al pasar de 20 se borra el más viejo con estado final (`cancelada`, `reembolsada`, `expirada` o con salida pasada). |
| `pr.notificaciones` | AsyncStorage | JSON `{ [huella]: { confirmacionAvisada, recordatorioId?, recordatorioEn?, final? } }`. La clave es la huella corta del token (`huellaToken` en `almacen.ts`), nunca el token: AsyncStorage no está cifrado (decidido por Frander el 21-dic; el plano original usaba el token). El valor dejó de ser solo el id del recordatorio porque Frander decidió avisar la confirmación una sola vez: `confirmacionAvisada` lo recuerda, `recordatorioId` y `recordatorioEn` son el recordatorio programado y su hora, y `final` marca una reserva cancelada por el usuario o devuelta cancelada o reembolsada por el servidor (`expirada` no es final: el webhook puede confirmarla tarde). Se sigue leyendo el formato viejo `{ [huella]: idNotificacion }`. |
| `pr.idioma` | AsyncStorage | `es` o `en`. |
| `pr.query` | AsyncStorage | Caché persistida de TanStack Query (tours, negocios, salidas y mis reservas). Sin tokens: las claves de query de reservas usan el hash corto del token, no el token. |
| Sesión del dueño | AsyncStorage (opción `storage` de supabase-js) | Sesión de Supabase Auth. SecureStore tiene un límite de tamaño por valor que la sesión puede pasar. |

## 7. Seguridad

**Claves.**
- La app solo lleva la anon key de Supabase, que es pública por diseño.
- La service role, Stripe y Groq siguen solo en el servidor web.

**RLS que la app depende de (sin cambios).**
- `negocios_publico`: anon ve negocios con `activo`.
- `tours_publico`: anon ve tours activos de negocios activos.
- `salidas_publico`: anon ve salidas `programada` con `inicia_en > now()`.
- `reservas`: sin política para anon. Solo `reservas_dueno_select` para el dueño de ese negocio. No hay políticas de update ni delete para authenticated.
- `crear_reserva` y `confirmar_reserva_pago` están revocadas para anon y authenticated.

**Pruebas de RLS desde la app (sección 13).** Corren con el mismo `src/lib/supabase.ts` de la app contra un Supabase local con las migraciones del repo web.

**Tokens de reserva.**
- Se generan en el servidor con `generarToken()` (32 bytes en base64url, 43 caracteres). La base solo guarda su hash SHA-256.
- La app los guarda en SecureStore y nunca los manda en una URL al servidor: `consultar` y `cancelar` reciben el token en el cuerpo de un POST.
- El token sí aparece en la ruta local `reserva/[token]` de la app, igual que en el enlace del correo de la web.

**Rutas `/api/movil`.**
- Validan la entrada con zod antes de tocar la base.
- Buscan siempre por `token_hash = hashToken(token)`. Un token solo da acceso a su propia reserva.
- Nunca devuelven `token_hash`, `email`, `telefono`, `stripe_session_id` ni `stripe_payment_intent`.

**CORS.**
- Solo se responde con `Access-Control-Allow-Origin` si el `Origin` está en `MOVIL_ORIGENES` (el dominio de la versión web de la app y, en local, `http://localhost:8081`).
- Las apps nativas no mandan `Origin` y no dependen de CORS. CORS no es control de acceso: solo deja que el navegador de la versión web lea las respuestas.

**Límite de uso del asistente (verificado en el repo web al escribir este plano).**
- `src/app/api/asistente/route.ts` llama a `registrarMensaje(claveVisitante(ipDe(request)))`.
- La clave es `sha256(ip + ASISTENTE_SALT)`. La función `registrar_mensaje_asistente` (migración `0006`) corta en 20 mensajes por visitante por día y 50 en total.
- El paso 3 lo vuelve a confirmar antes de habilitar CORS. Si faltara, se agrega en el mismo PR.

**Validación en la app.**
- El formulario de reserva usa el mismo `reservaSchema` de la web para mostrar errores antes de enviar.
- El servidor vuelve a validar siempre.

**Modo de prueba de Stripe.**
- La web usa claves `sk_test_`. La app no maneja datos de tarjeta: Checkout es la página de Stripe.
- La pantalla de pago avisa que es una tarjeta de prueba.

## 8. API y lógica

### 8.1 Rutas nuevas en el repo web

Todas son `runtime = 'nodejs'`, aceptan `OPTIONS` para CORS y responden JSON. Los códigos de error son los de `CodigoError` en `src/lib/validaciones.ts`.

**`POST /api/movil/reservas`: crear reserva y sesión de pago**

- Entrada: `{ salida_id, nombre, email, telefono, personas, idioma }`, validada con `reservaSchema`.
- Hace lo mismo que la Server Action `crearReserva` actual: `crear_reserva` con service role, `crearCheckoutDeposito` y guarda `stripe_session_id`. Si Stripe falla, marca la reserva `expirada` para liberar el cupo.
- `200`: `{ token: string, url_pago: string, expira_en: string }`
- `400`: `{ error: 'VALIDACION', campos: Record<string, string> }`
- `404`: `{ error: 'SALIDA_NO_EXISTE' }`
- `409`: `{ error: 'SIN_CUPO' }` o `{ error: 'SALIDA_NO_DISPONIBLE' }`
- `429`: `{ error: 'LIMITE' }`. Se superó el límite diario de intentos (por IP o total). No se creó ninguna reserva ni sesión de pago.
- `502`: `{ error: 'STRIPE_ERROR' }`
- `500`: `{ error: 'DESCONOCIDO' }`

**`POST /api/movil/reservas/consultar`: estado de las reservas guardadas**

- Entrada: `{ tokens: string[] }`, de 1 a 20 tokens, cada uno con `^[A-Za-z0-9_-]{43}$`.
- `200`: `{ reservas: ReservaMovil[] }`. Los tokens que no existen se omiten sin error. La respuesta no dice cuáles fallaron.
- `400`: `{ error: 'VALIDACION' }`
- `ReservaMovil`:
  ```ts
  {
    token: string;
    estado: 'pendiente_pago' | 'confirmada' | 'cancelada' | 'reembolsada' | 'expirada';
    nombre: string;
    personas: number;
    idioma: 'es' | 'en';
    total_cents: number;
    deposito_cents: number;
    expira_en: string;
    inicia_en: string;
    tour: { slug: string; nombre_es: string; nombre_en: string; punto_encuentro: string; punto_encuentro_en: string; imagen_url: string | null };
    negocio: { slug: string; nombre: string; whatsapp: string | null; email_contacto: string; horas_cancelacion: number };
    puede_cancelar: boolean;       // confirmada y la salida no empezó
    reembolso_si_cancela: boolean; // evaluarCancelacion(inicia_en, horas_cancelacion, ahora)
  }
  ```

**`POST /api/movil/reservas/cancelar`: cancelar por token**

- Entrada: `{ token: string }` con el mismo formato.
- Hace lo mismo que la Server Action `cancelarReserva`: reclama la reserva con un update condicional, reembolsa con clave de idempotencia `reembolso-<id>`, avisa por correo y devuelve la reserva a `confirmada` si Stripe falla.
- `200`: `{ estado: 'cancelada' | 'reembolsada', reembolso: boolean }`
- `400`: `{ error: 'VALIDACION' }`
- `404`: `{ error: 'RESERVA_NO_EXISTE' }`
- `409`: `{ error: 'NO_CANCELABLE' }`
- `502`: `{ error: 'STRIPE_ERROR' }`

### 8.2 `src/lib/reservas.ts` (repo web)

Tiene `import 'server-only'` y estas funciones:

```ts
crearReservaConPago(datos: unknown): Promise<
  | { ok: true; token: string; urlPago: string; expiraEn: string }
  | { ok: false; error: CodigoError; campos?: Record<string, string> }>
consultarReservas(tokens: string[]): Promise<ReservaMovil[]>
cancelarReservaPorToken(token: string): Promise<
  | { ok: true; estado: 'cancelada' | 'reembolsada'; reembolso: boolean }
  | { ok: false; error: CodigoError }>
```

- `crearReservaConPago` recibe la entrada sin validar (`unknown`), la valida adentro con `reservaSchema` y, si no pasa, devuelve `{ ok: false, error: 'VALIDACION', campos }`. `ReservaInput` se exporta como `z.infer<typeof reservaSchema>`.
- Por qué: un solo lugar de validación para el formulario web (`FormData`) y la ruta JSON de `/api/movil/reservas`.
- La Server Action `crearReserva` llama a `crearReservaConPago` y hace `redirect(urlPago)` como hoy.
- La Server Action `cancelarReserva` llama a `cancelarReservaPorToken` y hace `revalidatePath` como hoy.
- Ningún texto, código de error ni estado cambia para la web.

### 8.3 `src/lib/cors.ts` (repo web)

```ts
origenPermitido(origin: string | null): string | null  // lee MOVIL_ORIGENES, separado por comas
conCors(res: Response, request: Request): Response     // agrega Allow-Origin, Vary: Origin
respuestaPreflight(request: Request): Response          // 204 con Allow-Methods: POST, OPTIONS y Allow-Headers: content-type
```

- Se usa en las 3 rutas de `/api/movil` y en `/api/asistente`.
- En `/api/asistente` las cabeceras se pasan en `createUIMessageStreamResponse({ stream, headers })` y en cada `NextResponse.json` de error.
- Si `Origin` no está en la lista, no se agrega ninguna cabecera CORS y el preflight responde `403`.

### 8.4 Llamadas desde la app (`src/lib/api.ts`)

| Función | Llamada | Uso |
|---|---|---|
| `crearReserva(datos)` | `POST {SITIO}/api/movil/reservas` | Reservar |
| `consultarReservas(tokens)` | `POST {SITIO}/api/movil/reservas/consultar` | Mis reservas, detalle y espera de confirmación |
| `cancelarReserva(token)` | `POST {SITIO}/api/movil/reservas/cancelar` | Detalle de la reserva |
| Transporte del asistente | `POST {SITIO}/api/asistente` con `DefaultChatTransport({ api, fetch: expoFetch, body: { locale, contexto } })` | Asistente |

`SITIO` es `EXPO_PUBLIC_SITIO_URL`. Cada función convierte el `error` del servidor en un texto de `src/i18n` y `fetch` fallido en `SIN_CONEXION`.

### 8.5 Lecturas directas con supabase-js (`src/hooks`)

| Hook | Consulta | `queryKey` | `staleTime` |
|---|---|---|---|
| `useTours()` | `tours` activos con `negocios(slug, nombre)` | `['tours']` | 5 min |
| `useNegocio(slug)` | `negocios` por slug y sus `tours` | `['negocio', slug]` | 5 min |
| `useTour(negocio, tour)` | igual que `src/app/[locale]/[negocio]/[tour]/page.tsx`: negocio, tour y `salidas_ocupacion` programadas con `inicia_en > now() + 1h`, límite 200 | `['tour', negocio, tour]` | 1 min |
| `useSalidasProximas()` | `salidas_ocupacion` de los próximos 14 días (para el filtro por fecha) | `['salidas-14d']` | 1 min |
| `useMisReservas()` | `consultarReservas(tokens)` | `['mis-reservas', huellaTokens]` | 0 (refresca al enfocar) |
| `useAgenda()` | negocio propio, `salidas_ocupacion` del negocio en 7 días y `reservas` del negocio | `['agenda', userId]` | 1 min |

La caché se persiste con `maxAge` de 7 días. Sin conexión se muestra lo guardado con el banner "Sin conexión. Mostrando datos guardados el <fecha>".

### 8.6 Flujo de pago

1. La app llama a `crearReserva`. Si responde bien, guarda el token en `almacen.ts` **antes** de abrir el pago.
2. Abre `WebBrowser.openBrowserAsync(url_pago)`. En la web usa `window.open(url_pago, '_blank')`.
3. Al cerrar el navegador (o al volver a enfocar la pestaña en la web), consulta el estado cada 3 s durante 60 s mientras siga en `pendiente_pago`. El webhook de Stripe es el que confirma.
4. Si pasa a `confirmada`: muestra la confirmación, dispara la notificación local de confirmación y programa el recordatorio.
5. Si sigue pendiente a los 60 s, muestra: "Todavía no recibimos la confirmación del pago. Si pagaste, se actualiza sola en unos minutos." El cupo se retiene 30 minutos, como en la web.

### 8.7 Notificaciones locales (`src/lib/notificaciones.ts` y `recordatorio.ts`)

- **Permiso:** se pide la primera vez que una reserva queda confirmada, no al abrir la app. Si se niega, la reserva funciona igual y el detalle dice que no habrá recordatorio.
- **Confirmación:** `scheduleNotificationAsync` con `trigger: null` (inmediata). Texto: "Reserva confirmada: <tour>, <fecha y hora>".
- **Recordatorio:** el día anterior a la salida a las 18:00, hora de Costa Rica. La función pura `horaRecordatorio(iniciaEn: string, ahora?: Date): Date | null` devuelve `null` si esa hora ya pasó.
- Se guarda el id en `pr.notificaciones`, con la huella del token como clave (no el token). Si la reserva se cancela, se reembolsa o se borra, se cancela el recordatorio. El id solo se olvida si el sistema confirmó la cancelación; si falla, se reintenta en la próxima reconciliación.
- El permiso solo se pide cuando hay una confirmación real que avisar y no hay un pago con el navegador abierto. Los recordatorios de reservas viejas no lo piden: si ya está concedido se programan; si nunca se respondió, se programan en la reconciliación siguiente a la próxima confirmación. Si no se puede saber el estado del permiso, no se cancela ni se programa nada.
- Al abrir la app, `useMisReservas` reconcilia: programa los recordatorios que faltan de reservas confirmadas y borra los de reservas que ya no están confirmadas.
- En la web no se programan notificaciones.

### 8.8 Deep links (`src/lib/enlaces.ts`)

- Esquema `purareserva` en `app.config.ts`.
  - APK: `purareserva://tour/aventuras-rincon/canopy-rincon?salida=<uuid>&personas=2`
  - Expo Go: `exp://<ip>:8081/--/tour/...`
  - Web: `https://<dominio>/tour/...`
- `rutaDesdeEnlaceWeb(url)` convierte los enlaces que devuelve el asistente: `/{locale}/{negocio}/{tour}?salida&personas` pasa a `/tour/{negocio}/{tour}?salida&personas`. Un enlace que no encaja va a `/`.
- La pantalla del tour preselecciona la salida y las personas si siguen disponibles, igual que la web.

## 9. Pantallas

Todas tienen estado de carga (esqueleto), vacío y error con botón "Reintentar", más el banner sin conexión cuando aplica. Textos en `es.json` y `en.json`.

| Ruta | Muestra | Componentes | Vacío | Error |
|---|---|---|---|---|
| `(tabs)/index` Explorar | Buscador, filtros (negocio, fecha, precio máximo, duración hasta 2 h, 2 a 4 h o más) y lista de `TourCard` con foto 4:3, nombre en Big Shoulders, negocio, precio y duración. Un texto dice "Pagás un depósito en línea y el resto en el lugar". | `Filtros`, `TourCard` | "No hay tours con esos filtros" y botón "Quitar filtros" | `ErrorCarga` |
| `negocio/[negocio]` | Portada (o la imagen del primer tour), nombre, descripción en el idioma actual, WhatsApp y sus tours | `TourCard`, `Boton` | "Este negocio todavía no tiene tours" | `+not-found` si no existe o no está activo |
| `tour/[negocio]/[tour]` | Foto arriba a sangre y bloque carbón debajo (regla de 375 de DESIGN.md). Precio, duración, punto de encuentro, depósito y política de cancelación. `SalidaPicker` agrupado por día con cupos libres. Selector de personas. `BarraReserva` fija abajo con el total y el depósito. | `SalidaPicker`, `BarraReserva` | "No hay salidas con cupo en los próximos días" y botón de WhatsApp | `+not-found` |
| `reservar/[salida]` | Resumen, formulario (nombre, email, teléfono, personas, idioma), `AvisoPrueba` y botón "Pagar depósito" | `ReservaForm`, `AvisoPrueba` | No aplica | Errores por campo. `SIN_CUPO` y `SALIDA_NO_DISPONIBLE` llevan al tour con el mensaje. `STRIPE_ERROR` permite reintentar. Sin conexión el botón queda deshabilitado con el motivo. |
| `(tabs)/reservas` Mis reservas | Reservas guardadas, próximas primero, con `Badge` de estado | `ResumenReserva` | "Todavía no tenés reservas. Las que hagas en este teléfono aparecen acá." | Muestra la caché y "No se pudo actualizar" |
| `reserva/[token]` | Detalle, nota por estado (texto de `ReservaPagina` de la web), punto de encuentro, WhatsApp, estado del recordatorio y `CancelarReserva` con diálogo que dice si habrá reembolso | `ResumenReserva`, `CancelarReserva` | Si el token no está guardado ni existe: "No encontramos esa reserva" | `NO_CANCELABLE` y `STRIPE_ERROR` con su texto |
| `(tabs)/asistente` | Chat con sugerencias iniciales, burbujas, tarjetas de tour y botón "Reservar" que abre la ruta del tour con salida y personas | `Mensaje`, `TarjetaTourChat`, `BotonReservaChat` | Sugerencias: "¿Qué tours hay mañana?", "¿Cómo llego a Tamarindo?" | `LIMITE`: "Llegaste al límite de hoy" y botones "Ver tours" y WhatsApp si viene en la respuesta. `NO_DISPONIBLE`: "El asistente no está disponible ahora". Sin conexión: deshabilitado. |
| `(tabs)/operador` | Sin sesión: `LoginForm` y un texto que explica que es para dueños, con los usuarios de prueba. Con sesión: nombre del negocio, agenda de 7 días por día (`AgendaDia` con `OcupacionBar`), botón "Ver reservas" y "Cerrar sesión". | `LoginForm`, `AgendaDia`, `OcupacionBar` | "No tenés salidas en los próximos 7 días" | Credenciales inválidas: "Email o contraseña incorrectos" |
| `operador/reservas` | Reservas del negocio con filtro por estado, más recientes primero, límite 100 | `ReservaFila` | "No hay reservas con ese estado" | `ErrorCarga` |
| `ajustes` | Idioma (es o en), aviso de modo de prueba y versión de la app | `Boton` | No aplica | No aplica |
| `+not-found` | "No encontramos esa página" y botón a Explorar | `Vacio` | No aplica | No aplica |

**Acceso a Ajustes.** Se abre con un texto "Ajustes" arriba a la derecha en Explorar, con zona táctil de 44 px. No es una quinta pestaña.

En la versión web, `_layout.tsx` muestra una franja fija arriba, de una o dos líneas a 375 px: "Demo web: sin notificaciones. Las reservas se guardan en este navegador." (en inglés: "Web demo: no notifications. Bookings are saved in this browser."), con un enlace "Más información" / "Learn more" al README, que tiene una zona táctil de 44 px. La explicación larga (para la experiencia completa, el APK o Expo Go) va en el README.

## 10. UI

**Base.** `DESIGN.md` de la web ("Hierro") es la fuente. `design/tokens.md` lo traduce a móvil sin cambiar valores.

**Tailwind (`tailwind.config.js`).**
- **Colores:** carbon `#1B1410`, lena `#2A2019`, hueso `#F2EADB`, superficie `#FBF8F1`, brasa `#E8622A`, brasa-hover `#EA723F`, cuero `#C98E52`, texto-suave `#564A3F`, borde-control `#8C7F6B`, borde `#D8CBB4`, hueso-suave `#B6AC9C`, exito `#426D48`, aviso `#8A5822` y error `#B43629`.
- **Radio:** 4 px (`rounded-control` y `rounded-tarjeta`).
- **Espacios:** 8, 16, 24 y 48.

**Tipografía.**
- **Display móvil:** Big Shoulders 800, 52 px, interlineado 56 px (excepción aprobada por Frander el 21-dic: con 0.92 se cortaban las tildes; ver `design/tokens.md`).
- **Título:** Big Shoulders 800, 40 px, interlineado 44 px. **Subtítulo:** 28/32.
- **Cuerpo:** Hanken Grotesk 400, 16 px con interlineado de 24.
- **Etiqueta:** Hanken Grotesk 600, 14 px.
- **Chat:** 15 px con interlineado de 22.
- Big Shoulders en mayúsculas solo en títulos.

**Reglas que se respetan.**
- **La regla de la brasa:** brasa solo en el botón de acción principal (Reservar, Pagar depósito, Enviar), con texto carbón.
- **La regla de lo oscuro:** carbón solo en la parte alta del tour y del negocio. Lo que se opera va sobre hueso.
- Sin sombras difusas, degradados ni vidrio. Bordes de 1 px.
- Sin texto sobre fotos.
- Sin reseñas, cifras de clientes ni testimonios.

**Móvil, no la web achicada.**
- Pestañas abajo, con la zona segura respetada.
- Barra de reserva fija arriba del área de gestos.
- Teclado que no tapa el campo activo (`KeyboardAvoidingView`).
- Teclado de email y de teléfono.
- Pull-to-refresh en las listas.
- Diálogo nativo para confirmar la cancelación.

**Tamaños.** Se diseña a 375 px de ancho. Debe verse bien de 320 a 430 px. En la web, el contenido se centra con un máximo de 480 px.

**Accesibilidad.**
- **Texto dinámico:** `allowFontScaling` activo en todo. Los títulos display tienen `maxFontSizeMultiplier={1.5}` y las etiquetas de las pestañas 1.2; el resto sin límite. Con el tamaño de texto más grande, nada se corta: los textos pasan a varias líneas y las filas crecen.
- **Objetivos táctiles:** mínimo 44 x 44 (`hitSlop` donde el elemento visible es menor).
- **Lector de pantalla:** cada elemento con `accessibilityRole` y `accessibilityLabel` en el idioma actual. `TourCard` se lee como una sola unidad: "<tour>, <negocio>, <precio>, <duración>". Los estados (`Badge`) se leen con texto, no solo con color. Los errores de formulario se anuncian con `anunciar` (`src/lib/anuncios.ts`) y llevan el foco al primer campo con error. En iOS y Android `anunciar` llama a `AccessibilityInfo.announceForAccessibility`; en la web esa función no hace nada (react-native-web la deja vacía), así que `anunciar` escribe en una región `aria-live` (`RegionAnuncios`, montada una vez en `app/_layout.tsx`). Los textos que ya se anuncian no llevan además `accessibilityRole="alert"` en la web (`rolAlertaSiNoSeAnuncia`), o el lector los diría dos veces.
- **Contraste:** los pares de DESIGN.md ya calculados. No se agrega ningún color nuevo.
- **Movimiento:** solo opacidad y transformaciones, 150 a 320 ms. Con "Reducir movimiento" activo no hay animaciones de entrada (`AccessibilityInfo.isReduceMotionEnabled`).

## 11. Variables de entorno

### App (`.env` local, Vercel y GitHub Actions)

| Variable | Ejemplo | De dónde sale |
|---|---|---|
| `EXPO_PUBLIC_SUPABASE_URL` | `https://<ref>.supabase.co` | Supabase, Project Settings, API. En e2e: `http://10.0.2.2:54321`. |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | `eyJ...` | Supabase, Project Settings, API (anon key pública). En e2e: `supabase status -o env` (`ANON_KEY`). |
| `EXPO_PUBLIC_SITIO_URL` | `https://purareserva.vercel.app` | URL de la web. En e2e: `http://10.0.2.2:3000`. |
| `APP_VARIANT` | `produccion` | `produccion` o `e2e`. Con `e2e`, `app.config.ts` permite tráfico HTTP sin cifrar (con `expo-build-properties`), porque el emulador llega a la base y a la web locales por `http://10.0.2.2`. |

### Solo en pruebas de integración (`.env.test`, nunca en la app)

| Variable | Ejemplo | De dónde sale |
|---|---|---|
| `SUPABASE_TEST_URL` | `http://127.0.0.1:54321` | `supabase status -o env` (`API_URL`) |
| `SUPABASE_TEST_ANON_KEY` | `eyJ...` | `supabase status -o env` (`ANON_KEY`) |
| `SUPABASE_TEST_SERVICE_ROLE_KEY` | `eyJ...` | `supabase status -o env` (`SERVICE_ROLE_KEY`). Solo para preparar datos de prueba en la base local. |

### Secretos del repo `purareserva-mobile` en GitHub

| Secreto | De dónde sale |
|---|---|
| `STRIPE_SECRET_KEY` | La misma clave `sk_test_` de Stripe en modo prueba que usa el CI de la web. La web local la necesita para crear la sesión de Checkout en el flujo de reserva de Maestro. |
| `RESEND_API_KEY` | No es un secreto: el CI usa un valor de relleno (`re_ci_relleno_no_es_una_clave`), porque ningún flujo de Maestro confirma un pago y nunca se envía un correo. Si algún día un flujo confirmara un pago, el envío fallaría, se registraría y la reserva seguiría. |
| `ANDROID_KEYSTORE_BASE64` | Keystore creado una vez con `keytool -genkeypair -v -keystore purareserva.jks -alias purareserva -keyalg RSA -keysize 2048 -validity 10000` y pasado a base64. Es gratis. |
| `ANDROID_KEYSTORE_PASSWORD` | La que se eligió al crearlo. El keystore es PKCS12 (el formato por defecto de `keytool` actual): la contraseña del keystore y la de la clave son la misma. |
| `ANDROID_KEY_ALIAS` | `purareserva` |
| `ANDROID_KEY_PASSWORD` | La misma que `ANDROID_KEYSTORE_PASSWORD` (PKCS12 no admite una distinta para la clave). Se carga igual porque el workflow exige los cuatro. |

### Variable nueva en la web (Vercel y `.env.example`)

| Variable | Ejemplo | De dónde sale |
|---|---|---|
| `MOVIL_ORIGENES` | `https://purareserva-movil.vercel.app` | El dominio del proyecto `purareserva-movil` en Vercel (paso 17, ya cargado en producción). Solo ese dominio, sin localhost: para probar Expo web contra la web local se agrega `http://localhost:8081` en el `.env` local de la web, nunca en producción. |

## 12. Orden de construcción

Después de cada paso, corré su verificación. No avances si falla. Los pasos 1 a 3 son en el repo web, en una rama `movil-api`, y se fusionan solo con la aprobación de Frander. **No se construye ninguna pantalla de la app antes del paso 7 aprobado.**

### Paso 0. Entorno y versión de Expo

- En el iPhone de Frander, abrir Expo Go y anotar qué SDK soporta (aparece en la pantalla de inicio o en Ajustes). Ese es el SDK del proyecto. Si no se puede ver, pedirle a Frander que lo diga.
- Clonar `Frandercc1234/purareserva` en una carpeta hermana para los pasos 1 a 3.

**Skills.** Primero se instala find-skills y después las skills ya elegidas. Las instalaciones de la app van en `purareserva-mobile`; las de los pasos 1 a 3, también en el clon del repo web.

```
npx -y skills add vercel-labs/skills --skill find-skills --agent claude-code
npx -y skills add expo/skills --skill expo-native-ui --agent claude-code
npx -y skills add expo/skills --skill expo-data-fetching --agent claude-code
npx -y skills add expo/skills --skill expo-router --agent claude-code
npx -y skills add expo/skills --skill expo-examples --agent claude-code
npx -y skills add vercel-labs/agent-skills --skill vercel-react-native-skills --agent claude-code
npx -y skills add supabase/agent-skills --skill supabase --agent claude-code
npx -y skills add supabase/agent-skills --skill supabase-postgres-best-practices --agent claude-code
```

Los nombres se revisaron en skills.sh y en la documentación de Expo y Supabase el 1 de diciembre de 2026. Si alguno cambió de nombre, buscarlo con `npx skills find <nombre>` y usar el actual.

| Skill | Origen | Para qué | Pasos |
|---|---|---|---|
| `find-skills` | vercel-labs/skills | Buscar skills con `npx skills find` antes de cada paso que no tenga una asignada | 0 y cualquiera sin skill |
| `expo-native-ui` | expo/skills | Pantallas, listas, modales y pestañas con Expo Router | 5, 8, 9, 10, 13, 14 |
| `expo-data-fetching` | expo/skills | Caché sin conexión y recarga de datos | 6, 10 |
| `expo-router` | expo/skills | Rutas, pestañas y deep links | 4, 8, 12 |
| `expo-examples` | expo/skills | Consultar los ejemplos `with-supabase`, `with-stripe` y `with-nativewind` del repo expo/examples | 5, 6, 9 |
| `vercel-react-native-skills` | vercel-labs/agent-skills | Buenas prácticas de React Native: rendimiento, navegación y APIs de plataforma | 8 a 15 |
| `supabase` | supabase/agent-skills | Cliente, Auth y RLS de Supabase | 1, 2, 3, 6, 14 |
| `supabase-postgres-best-practices` | supabase/agent-skills | Reglas de RLS y consultas de Postgres | 2, 14 |

- **No se instala `expo-tailwind-setup`.** Configura Tailwind 4 con NativeWind v5, que está en RC. Este plano usa NativeWind v4 con Tailwind 3 (sección 4).
- **Las skills `supabase` cubren migraciones y cambios de esquema.** Acá solo se usan para leer y probar. La regla de no tocar el esquema (sección 16) manda sobre lo que diga cualquier skill.

**Búsqueda con find-skills.** Correr estas búsquedas y quedarse con lo que cubra huecos de la tabla anterior:

```
npx skills find maestro
npx skills find react native testing library
npx skills find react native accessibility
npx skills find nativewind
npx skills find github actions android emulator
npx skills find stripe checkout
```

- Criterios: preferir fuentes oficiales (Expo, Supabase, Vercel, Maestro, Stripe), más instalaciones y actualización reciente.
- Descartar las que dependan de EAS Build, EAS Workflows o Maestro Cloud: este proyecto no los usa. Por ejemplo, `e2e-testing-mobile` de mthines/agent-skills asume un perfil `e2e` en `eas.json`.
- Proponerle a Frander como máximo 3 skills, cada una con nombre, origen, instalaciones, enlace de skills.sh, para qué sirve y en qué paso se usa. **Instalar solo las que apruebe.**

**Uso.** Al empezar cada paso, cargar las skills de la tabla para ese paso, más las aprobadas que le correspondan. Si una skill contradice este plano, gana el plano: anotar la diferencia en el PR.

- **Verificación:**
  - `ls .claude/skills` muestra las skills de la tabla (con sus nombres actuales) y las que Frander apruebe.
  - `design/skills.md` existe. Tiene la tabla de skills con la columna de pasos, las búsquedas de find-skills con lo que se propuso y lo que se aprobó, y la línea "SDK de Expo Go en el iPhone: <número>, confirmado el <fecha>".

### Paso 1. Web: mover la lógica de reservas a `src/lib/reservas.ts`

- Crear `src/lib/reservas.ts` con `crearReservaConPago`, `consultarReservas` y `cancelarReservaPorToken` (8.2), con la misma lógica de hoy.
- Las Server Actions de `src/app/[locale]/[negocio]/[tour]/actions.ts` y `src/app/[locale]/reserva/[token]/actions.ts` pasan a llamarlas. La página `reserva/[token]/page.tsx` no cambia.
- No cambia ningún texto, código ni estado.
- Archivos del repo web en este paso: `src/lib/reservas.ts` (nuevo), las dos `actions.ts` de arriba y `tests/e2e/reserva.spec.ts` (la prueba de 4242 se adaptó al Checkout nuevo de Stripe, en un commit aparte).
- **Verificación:**
  - `npm run lint`, `npm run typecheck`, `npm run test` y `npm run build` pasan.
  - `npm run test:e2e` pasa completo. Incluye `reserva.spec.ts` (reserva hasta Checkout y confirmación por webhook) y `cancelacion.spec.ts`.
  - Con `stripe listen` activo, `E2E_STRIPE_REAL=1 npx playwright test reserva.spec.ts -g "4242"` pasa: el flujo de reserva web de punta a punta con la tarjeta de prueba.
  - Prueba manual en `localhost:3000`: reservar, pagar con 4242, ver la reserva confirmada y cancelarla.

### Paso 2. Web: rutas `/api/movil/reservas`

- Crear las 3 rutas de 8.1 con sus esquemas zod.
- Agregar `tests/e2e/api-movil.spec.ts` con `request` de Playwright y los helpers existentes (`crearSalida`, `crearReserva`, `estadoDeReserva`, `cobroDePrueba`, `limpiar`). Casos:
  1. Crear con datos válidos devuelve `token` de 43 caracteres y `url_pago` que empieza con `https://checkout.stripe.com/`. La reserva queda `pendiente_pago`.
  2. Crear con datos inválidos devuelve `400` con `campos`.
  3. Crear pidiendo más personas que el cupo devuelve `409 SIN_CUPO`.
  4. Consultar con un token válido devuelve solo esa reserva, sin `email`, `telefono`, `token_hash` ni datos de Stripe.
  5. Consultar con un token inválido (formato correcto, inexistente) devuelve `{ reservas: [] }`.
  6. Consultar con un token mal formado devuelve `400`.
  7. Con dos reservas A y B, consultar con el token de A no devuelve B.
  8. Cancelar con un token inexistente devuelve `404` y no cambia ninguna reserva.
  9. Con dos reservas confirmadas A y B, cancelar con el token de A deja B en `confirmada` (`estadoDeReserva`).
  10. Cancelar antes del límite reembolsa (`reembolsada`, con reembolso en Stripe). Cancelar después del límite queda `cancelada` sin reembolso.
  11. Cancelar dos veces la misma reserva: la segunda devuelve `409 NO_CANCELABLE`.
- **Verificación:** `npm run test:e2e` pasa completo, con las pruebas existentes y las nuevas.

### Paso 3. Web: límite del asistente y CORS

- Confirmar el límite de uso de `/api/asistente`: `grep -n "registrarMensaje\|claveVisitante" src/app/api/asistente/route.ts` debe mostrar la llamada antes de `streamText`. Si no está, agregarlo en este PR con la misma lógica de `src/lib/asistente/limites.ts`.
- Crear `src/lib/cors.ts` (8.3), aplicarlo en las 3 rutas y en `/api/asistente`, y agregar `MOVIL_ORIGENES` a `.env.example` y al README de la web.
- Agregar `tests/e2e/cors.spec.ts`:
  1. Un preflight `OPTIONS` con un `Origin` permitido devuelve `204` con `Access-Control-Allow-Origin` igual a ese origen.
  2. Con un `Origin` no permitido devuelve `403` sin cabeceras CORS.
  3. Un `POST` sin `Origin` (como una app nativa) funciona y no trae cabeceras CORS.
  4. Lo mismo para `/api/asistente` con `ASISTENTE_MOCK=1`.
- Abrir el PR `movil-api` con los pasos 1 a 3. Frander lo revisa y lo fusiona. Vercel despliega a producción.
- **Verificación:**
  - El CI de la web pasa en el PR.
  - Después del despliegue, `curl -s -X POST https://purareserva.vercel.app/api/movil/reservas/consultar -H "content-type: application/json" -d '{"tokens":["aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"]}'` devuelve `{"reservas":[]}`.
  - La reserva desde la web en producción sigue funcionando con la tarjeta 4242.

### Paso 4. App: proyecto base

- `npx create-expo-app@latest purareserva-mobile --template default@sdk-<SDK del paso 0>`.
- TypeScript `strict`, ESLint de Expo, Prettier igual que la web, Jest con `jest-expo` y RNTL.
- Estructura de la sección 5 con archivos vacíos donde corresponda. `app.config.ts` con `scheme: 'purareserva'`, nombre "PuraReserva", `ios.bundleIdentifier` y `android.package` `com.frandercc.purareserva`, y las variantes `produccion` y `e2e`. `.env.example` con la sección 11.
- Scripts: `lint`, `typecheck`, `test`, `test:integracion`, `web` y `capturas:maqueta`.
- Repo público `Frandercc1234/purareserva-mobile`.
- **Verificación:** `npm run lint`, `npm run typecheck` y `npm test` pasan. `npx expo start` muestra el QR y la plantilla abre en Expo Go en el iPhone.

### Paso 5. Tokens, fuentes y componentes base

- `tailwind.config.js` y NativeWind según la sección 10. Fuentes Big Shoulders y Hanken Grotesk con `@expo-google-fonts` (buscar los nombres exactos en npm: `npm search @expo-google-fonts big shoulders`).
- `design/tokens.md`.
- Componentes de `src/components/ui` con sus estados: normal, presionado, deshabilitado, error y foco de lector.
- **Verificación:**
  - Pruebas RNTL de `Boton` (rol, etiqueta, deshabilitado no llama a `onPress`) y `Campo` (error visible y anunciado). `npm test` pasa.
  - Una pantalla temporal `app/dev-ui.tsx` muestra todos los componentes en el iPhone. Se borra en el paso 8.

### Paso 6. Datos, idioma y modo sin conexión

- `src/types/database.ts` copiado de la web. `src/lib/supabase.ts` con la sesión en AsyncStorage.
- `dinero.ts`, `fechas.ts` y `validaciones.ts` copiados de la web, con un comentario de origen en la primera línea: `// Copiado de purareserva/src/lib/<archivo> (commit <sha>)`.
- Sus pruebas copiadas de `tests/unit/dinero.test.ts` y `fechas.test.ts`.
- `i18n.ts` con `es.json` y `en.json` (los textos que ya existen en `messages/` de la web se copian iguales). `almacen.ts`. Query persistida. `useConexion` y banner sin conexión. `api.ts`.
- **Verificación:**
  - Pruebas unitarias de `almacen.ts`: límite de 20 y borra primero los finales.
  - Pruebas de `api.ts` con `fetch` simulado: cada código de error a su texto y `fetch` fallido a `SIN_CONEXION`.
  - Las de `dinero.ts` y `fechas.ts` pasan.
  - `npm test` pasa.

### Paso 7. Maqueta HTML y aprobación

- Crear `design/maqueta/` con 6 archivos HTML a 375 px que usan los tokens de `design/tokens.md` (CSS con variables, fuentes de Google Fonts) y datos reales del seed:
  1. `explorar.html`
  2. `tour.html` (Canopy en el Rincón, con selector de salida y barra de reserva)
  3. `reservar.html` (con `AvisoPrueba`)
  4. `mis-reservas.html` (una confirmada, una pendiente y el banner sin conexión)
  5. `asistente.html` (con una tarjeta de tour)
  6. `operador.html` (agenda de Aventuras Rincón)
- `scripts/capturas-maqueta.ts` con Playwright saca PNG de cada una a 375 x 812 en `design/capturas/maqueta/`. Cada página se revisa también al 200 % de zoom de texto para simular el texto dinámico.
- Mandarle a Frander las 6 capturas. **No seguir al paso 8 sin su aprobación escrita en el chat.** Los cambios que pida se hacen en la maqueta y, si tocan tokens, en `design/tokens.md`.
- **Verificación:** `npm run capturas:maqueta` genera 6 PNG. `design/maqueta/README.md` termina con la línea "Aprobado por Frander: <fecha>".

### Paso 8. Explorar, negocio y tour

- `(tabs)/_layout.tsx`, Explorar, `negocio/[negocio]` y `tour/[negocio]/[tour]` según la sección 9 y la maqueta aprobada.
- `filtros.ts` con funciones puras.
- `imagenes.ts`: si `imagen_url` empieza con `/`, se antepone `EXPO_PUBLIC_SITIO_URL`. Si es `null`, se usa `/placeholder-tour.jpg` del sitio.
- Borrar `app/dev-ui.tsx`.
- **Verificación:**
  - Pruebas unitarias de `filtros.ts`: búsqueda sin tildes ni mayúsculas, cada filtro y combinados.
  - RNTL de `TourCard` (etiqueta accesible completa) y de `SalidaPicker` (salida sin cupo deshabilitada).
  - En el iPhone: buscar "canopy", filtrar por mañana, entrar al tour y ver salidas con cupos.
  - Capturas de las 3 pantallas en `design/capturas/app/`, comparadas con la maqueta. Las diferencias se anotan en el PR.

### Paso 9. Reservar y pagar

- `reservar/[salida]` con `ReservaForm`, `AvisoPrueba` y el flujo de 8.6.
- Texto de `AvisoPrueba`: "Modo de prueba: no se cobra dinero real. En la página de pago usá la tarjeta 4242 4242 4242 4242, cualquier fecha futura y cualquier CVC."
- **Límite de 20 tokens (decidido por Frander el 21-dic; lo construye tareas-dificiles en este paso, no antes):**
  - Nunca se borra un token cuya reserva no sea final (`cancelada`, `reembolsada`, `expirada` o con la salida ya pasada). `esFinal` pasa a ser obligatorio en `agregarToken`.
  - Antes de llamar a `crearReserva`, si ya hay 20 tokens, se consulta su estado. Si alguno es final, se libera ese lugar. Si ninguno lo es, no se crea la reserva y se muestra un aviso.
  - Si esa consulta falla, tampoco se crea la reserva.
- **Verificación:**
  - RNTL de `ReservaForm`: vacío muestra los errores y no llama a la API; email inválido; personas mayor que los cupos.
  - En el iPhone contra producción: reservar Canopy para mañana, pagar con 4242, volver y ver "Confirmada" en menos de 60 s.

### Paso 10. Mis reservas, detalle y cancelación

- `(tabs)/reservas` y `reserva/[token]` con `CancelarReserva`.
- **Verificación:**
  - RNTL de `CancelarReserva`: el diálogo dice si habrá reembolso según `reembolso_si_cancela`.
  - En el iPhone: cancelar la reserva del paso 9 y ver "Reembolsada".
  - Con modo avión: cerrar y abrir la app, Mis reservas muestra las reservas guardadas con el banner, y el botón de cancelar queda deshabilitado.

### Paso 11. Notificaciones locales

- `notificaciones.ts`, `recordatorio.ts` y la reconciliación de 8.7.
- **Verificación:**
  - Pruebas unitarias de `horaRecordatorio`: salida en 3 días da el día anterior a las 18:00 de Costa Rica; salida mañana a las 08:00 consultada hoy a las 19:00 da `null`; cambio de mes y de año.
  - RNTL de la reconciliación con `expo-notifications` simulado.
  - En el iPhone con Expo Go: reservar una salida de pasado mañana, recibir la notificación de confirmación y ver el recordatorio programado en el detalle. Para probar la entrega, una opción de depuración en `ajustes` (solo con `__DEV__`) programa un recordatorio a 1 minuto.

### Paso 12. Deep links

- `enlaces.ts` y el manejo de `?salida` y `?personas` en la pantalla del tour.
- **Verificación:**
  - Pruebas unitarias de `rutaDesdeEnlaceWeb` con enlaces del asistente en es y en, con y sin parámetros, y con un enlace inválido.
  - En el iPhone: abrir `exp://<ip>:8081/--/tour/aventuras-rincon/canopy-rincon?personas=2` desde Notas abre el tour con 2 personas.

### Paso 13. Asistente

- `(tabs)/asistente` con `useChat`, `DefaultChatTransport` y `expo/fetch`. Renderiza las partes de herramientas igual que `src/components/asistente` de la web: tarjetas de `buscar_tours` y botón de `preparar_reserva` con `rutaDesdeEnlaceWeb`.
- **Verificación:**
  - RNTL con un transporte simulado: un mensaje con tarjeta de tour la muestra y el botón navega a la ruta correcta. Una respuesta `429 LIMITE` muestra el texto de límite.
  - En el iPhone contra producción: preguntar "¿Qué tours hay mañana?" y recibir tours reales.

### Paso 14. Modo operador y pruebas de RLS

- `(tabs)/operador`, `operador/reservas` y `useSesionDueno`, solo lectura.
- `tests/integracion/rls.test.ts`, con `src/lib/supabase.ts` apuntando a `SUPABASE_TEST_URL`. Los datos se preparan con el service role solo dentro de la prueba. Casos:
  1. anon no lee ninguna fila de `reservas`.
  2. anon no puede ejecutar `crear_reserva` (error de permisos).
  3. anon no ve un tour inactivo ni una salida pasada o cancelada.
  4. dueño1 ve sus reservas y todas tienen `negocio_id` del negocio 1.
  5. dueño1 pidiendo `reservas` con `negocio_id` del negocio 2 recibe `[]`.
  6. dueño1 intentando `update` de una reserva propia no cambia nada (no hay política de update).
  7. dueño1 no puede leer el negocio 2 si está inactivo, y sí su propio negocio aunque esté inactivo.
- **Verificación:**
  - Con el repo web clonado y `supabase start` y `supabase db reset` corridos en él, `npm run test:integracion` pasa los 7 casos.
  - En el iPhone: entrar como `dueno1@test.com` y ver solo Aventuras Rincón. Entrar como `dueno2@test.com` y ver solo Mar y Sol Tamarindo.

### Paso 15. Repaso de accesibilidad

- Revisar todas las pantallas con la sección 10.
- **Verificación:**
  - En el iPhone con VoiceOver: recorrer Explorar, tour, reservar y Mis reservas. Todo se anuncia con nombre y rol, y el orden de lectura sigue el visual.
  - Con el tamaño de texto más grande de iOS (con "Tamaños más grandes" activo): nada se corta en esas pantallas. Capturas en `design/capturas/accesibilidad/`.
  - Un test RNTL por pantalla principal comprueba que los botones e imágenes tienen `accessibilityLabel`.
  - Hallazgos y arreglos anotados en `design/accesibilidad.md`.

### Paso 16. Maestro y CI

- **No usar el ejemplo de GitHub Actions de `maestro-mobile-testing`:** usa Maestro Cloud, que este proyecto no usa. Va el emulador en el runner (`reactivecircus/android-emulator-runner`) y `maestro test .maestro/`.
- Flujos en `.maestro/`, que usan `testID` y textos visibles:
  1. `explorar.yaml`: buscar, filtrar y abrir un tour.
  2. `validacion.yaml`: enviar el formulario vacío y ver los errores.
  3. `reservar.yaml`: reservar hasta que se abre Checkout, volver y ver la reserva "Pendiente de pago" en Mis reservas.
  4. `sin-conexion.yaml`: cargar Explorar, `setAirplaneMode: enabled`, reiniciar la app y ver la lista y el banner. Después, `setAirplaneMode: disabled`.
  5. `deeplink.yaml`: `openLink` a `purareserva://tour/aventuras-rincon/canopy-rincon?personas=2`.
  6. `asistente.yaml`: con `ASISTENTE_MOCK=1` en la web local, mandar un mensaje y ver una tarjeta de tour.
  7. `operador.yaml`: entrar como `dueno1@test.com`, ver "Aventuras Rincón" y no ver "Mar y Sol Tamarindo".
- `.github/workflows/ci.yml` en cada push y PR:
  - Job `calidad`: `npm ci`, `lint`, `typecheck`, `npm test` y `npx expo export -p android` (Jest no usa Metro y no detectaría un paquete que no se empaqueta).
  - Job `rls`: checkout de `Frandercc1234/purareserva`, `supabase/setup-cli` con la versión de la CLI **fijada** (no `latest`), `supabase start -x studio,imgproxy,vector,logflare,edge-runtime,mailpit` y `supabase db reset` dentro de ese repo, después `npm run test:integracion`.
- `.github/workflows/e2e-android.yml` en cada PR y push a `main`, en `ubuntu-latest`:
  - Job `apk`: el APK de release lleva el JS adentro, así que la caché **no puede depender solo de la huella nativa** (`@expo/fingerprint`): se probaría código viejo. La clave de la caché del APK combina la huella nativa con un hash de `app/`, `src/`, `assets/`, `package-lock.json`, `app.config.ts`, los archivos de configuración (`metro.config.js`, `metro.babel-transformer.js`, `babel.config.js`, `tailwind.config.js`, `global.css`) y las `EXPO_PUBLIC_*` del build. Sin `restore-keys` para el APK: o coincide todo o se compila. Si hay caché con esa clave, se usa el APK guardado. Si no, `APP_VARIANT=e2e npx expo prebuild -p android --no-install` y `./gradlew :app:assembleRelease` con el keystore de depuración, con la caché de Gradle aparte (esa sí puede tener `restore-keys`). Se sube el APK como artefacto. Los secretos no entran en el APK: solo lleva las `EXPO_PUBLIC_*`, que son públicas.
  - Job `e2e` (necesita `apk`): levantar Supabase local desde el repo web como en `rls`. Compilar y arrancar la web en el puerto 3000 con las mismas variables del job `e2e` del CI web: `ASISTENTE_MOCK=1`, `ASISTENTE_SALT` con un valor fijo de CI (sin ella no se crean reservas: el límite de reservas usa `sha256(ip + salt)`), `STRIPE_WEBHOOK_SECRET=whsec_ci_secreto_solo_para_pruebas`, `EMAIL_FROM=PuraReserva <onboarding@resend.dev>`, `RESEND_API_KEY` de relleno, `STRIPE_SECRET_KEY` del secreto (el único secreto del job: si falta o no empieza con `sk_test_`, el job falla con un mensaje claro antes de hacer nada) y las claves de `supabase status -o env`. El repo web se descarga en una versión fija (commit), no en `main`. Habilitar KVM. Iniciar el emulador con `reactivecircus/android-emulator-runner@v2` (API 34, x86_64). Instalar el APK con `adb install`, instalar Maestro **en una versión fija** y correr `maestro test .maestro/`. Los workflows llevan `permissions: contents: read`, no imprimen secretos y solo usan Supabase y web locales del runner: nunca producción ni Maestro Cloud.
  - Si falla, sube la salida de Maestro. `timeout-minutes: 45`.
- Tiempos esperados según proyectos parecidos: 25 a 30 min sin caché del APK y unos 10 min con caché (el arranque del Supabase local y la web suma tiempo). Se anotan los tiempos reales en el README.
- **Verificación:** en un PR de prueba pasan los 3 workflows. Se anotan en el README los tiempos medidos de la primera corrida y de una con caché.

### Paso 17. Versión web en Vercel

- `app.config.ts` con `web.output: 'single'`. `vercel.json` con build `npx expo export -p web`, salida `dist` y reescritura de todo a `/index.html`.
- `Platform.OS === 'web'`: sin notificaciones, `almacen.ts` en localStorage, Checkout en pestaña nueva y aviso fijo (sección 9).
- Accesibilidad en la web (estado al 28-dic):
  - `findNodeHandle` ya no está pendiente: `ReservaForm` no lo llama ni mueve el foco del lector cuando `Platform.OS === 'web'` (en react-native-web `findNodeHandle` lanza un error). Tiene prueba en `tests/componentes/ReservaForm.test.tsx`. En iOS y Android queda igual.
  - `aria-hidden` ya no está pendiente: react-native-web no entiende `accessibilityElementsHidden` ni `importantForAccessibility`, así que lo que se oculta al lector lleva las tres propiedades a la vez, con `{...OCULTO_AL_LECTOR}` (`src/lib/ocultarAlLector.ts`) o `ocultoAlLectorSi(condicion)`. Se aplica en `TourCard`, `Campo`, `Boton`, `Filtros`, `Escribiendo`, `TarjetaTourChat`, `OcupacionBar` y las pantallas de negocio y de tour.
  - `announceForAccessibility` no hace nada en react-native-web: se resuelve con la región `aria-live` de `RegionAnuncios` y el módulo `anunciar`. Cubre los errores del formulario, los avisos de pago y "Reserva confirmada".
  - La franja fija de versión web (`AvisoWeb`, con enlace al README) y la columna centrada de 480 px máximo están en `app/_layout.tsx`. `vercel.json` reescribe las rutas de la app a `/index.html`, deja pasar `/_expo/` y `/assets/` y manda las cabeceras `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin` y `Content-Security-Policy: frame-ancestors 'none'`.
  - Los enlaces de navegación dentro de la app (rol `link`) pasan por `Enlace` (`src/components/ui/Enlace.tsx`; el enlace externo al README de `AvisoWeb` es un `<a>` propio): en la web es un `<a>` real (Enter lo activa y Ctrl o Cmd abren otra pestaña); en iOS y Android es el `Pressable` de siempre. El foco visible con el teclado está en `global.css`.
- Nuevo proyecto en Vercel (plan Hobby gratis), `purareserva-movil`, conectado al repo, con las variables `EXPO_PUBLIC_*` de producción.
- Agregar el dominio asignado a `MOVIL_ORIGENES` en el proyecto web de Vercel y redesplegar la web.
- **Verificación:**
  - Abrir el dominio en el navegador del iPhone y en escritorio. Se ven el aviso, Explorar, el tour y el asistente.
  - Una reserva con 4242 queda confirmada en Mis reservas.
  - En la consola del navegador no hay errores de CORS.

### Paso 18. APK de release (hecho el 29-dic-2026)

- `.github/workflows/release.yml`, con cinco jobs encadenados: `comprobar-keystore` → `compilar` → `firmar` → `probar` → `publicar`. Se dispara con una etiqueta `v*` y también a mano (`workflow_dispatch`): a mano hace todo menos publicar, para ensayar antes de crear la etiqueta. Un PR que toca esos archivos pasa por el mismo camino pero sin secretos: `compilar` y `firmar` corren, y `firmar` ensaya los scripts con un keystore descartable creado en el momento (ese APK no se sube ni se prueba en el emulador).
  1. **`comprobar-keystore`:** job corto y propio, con los secretos y sin `npm ci` ni acciones de terceros. Falla en segundos, con un mensaje claro y sin mostrar valores, si falta un secreto, la contraseña no abre el keystore, no es PKCS12 o no tiene el alias.
  2. **`compilar`:** **sin ningún secreto.** `expo prebuild` con `APP_VARIANT=produccion` y las `EXPO_PUBLIC_*` de producción de `.github/scripts/app-release.env` (públicas, como `app-e2e.env`), `assembleRelease` para `arm64-v8a`, `armeabi-v7a` y `x86_64` (un solo APK que instala en teléfonos reales y en el emulador). Sin ninguna caché (ni la de npm ni la de Gradle, ni las de otros workflows). Comprueba que el APK trae los tres ABI, que el manifiesto no permite HTTP sin cifrar (`usesCleartextTraffic`, `networkSecurityConfig`) y que el código no menciona las direcciones locales del proyecto (`10.0.2.2`, `localhost:54321`, `localhost:3000`) y sí las de producción. Entrega el APK sin firma de release (la plantilla de Expo lo firma con la clave de depuración) como artefacto `apk-SIN-FIRMAR-no-publicar` (un día de vida) y su SHA-256 como output del job.
  3. **`firmar`:** máquina nueva. Checkout, comprueba el SHA-256 del artefacto contra el output de `compilar`, firma y verifica. Sin `npm ci`, sin Gradle y sin ejecutar nada del artefacto (`apksigner`, `zipalign` y `keytool` lo leen como datos). Deja el APK firmado (`purareserva-vX.Y.Z.apk`) y su `.sha256` como artefacto `apk-release`.
  4. **`probar`:** instala el APK firmado en un emulador (API 34, x86_64) y corre `.maestro-release/explorar-produccion.yaml`: abre Explorar con datos de producción y entra al detalle de un tour. Es de solo lectura: no reserva, no inicia sesión y no usa el asistente (que comparte la cuota diaria de Groq).
  5. **`publicar`:** solo con una etiqueta y solo si `compilar`, `firmar` y `probar` pasaron. Sube al Release `purareserva-vX.Y.Z.apk` y su `.sha256`, y pone el SHA-256 en las notas. Es el único job con `contents: write`.
- **Firma y secretos.** Los cuatro secretos `ANDROID_*` existen solo en dos lugares: el job `comprobar-keystore` y el paso "Firmar el APK" del job `firmar`. Se pasan por variables de entorno de ese paso, nunca por argumentos. Quien instala dependencias y compila (`npm ci`, Expo, Gradle: código de terceros) corre en otro job y otra máquina, sin secretos: una dependencia comprometida no puede leer el keystore ni cambiar `apksigner`. El keystore se escribe en `RUNNER_TEMP` con permisos 600 y se borra siempre (al salir del script y en un paso final con `if: always()`). No pasa por logs, artefactos ni cachés. La firma se hace con `apksigner` sobre el APK que dejó Gradle; después `verificar-firma.sh` exige esquema v2, un solo certificado y que no sea el de depuración, y `firmar-apk.sh` compara el certificado del APK con el del keystore. `tests/unit/release-config.test.ts` falla si un secreto `ANDROID_*` aparece en `compilar` o en cualquier job que no sea esos dos. `probar` y `publicar` comparan el APK con el SHA-256 que dio `firmar` como output (no con el `.sha256` que viaja en el mismo artefacto). **Riesgo que queda:** el SHA-256 garantiza que se firma lo que salió de `compilar`, no que eso esté limpio: una dependencia comprometida ya no puede leer el keystore, pero sí alterar el APK antes de que se firme. El APK sin firmar dura un día: reintentar solo `firmar` después de ese plazo obliga a correr todo de nuevo.
- **Versiones del APK.** La etiqueta tiene que ser `v` + `version` de `app.config.ts`: si no coinciden, el workflow falla antes de compilar. La etiqueta también tiene que apuntar a un commit de `main`. `version` (X.Y.Z) es lo que ve la gente. `android.versionCode` es un entero que Android usa para decidir si un APK es más nuevo que el instalado: **hay que subirlo en 1 en cada APK que se publique** (cada etiqueta nueva), aunque `version` no cambie, porque Android no instala encima un APK con un `versionCode` menor, y con el mismo número no puede saber cuál es más nuevo. El workflow no detecta si se olvidó subirlo. No se baja nunca y no se reutiliza. Un ensayo a mano no consume `versionCode`. Se cambia en el mismo commit que `version`.
- **Verificación:** la etiqueta `v1.0.0` crea un Release con `purareserva-v1.0.0.apk` y su SHA-256. Antes, un ensayo a mano (`workflow_dispatch`) pasa los jobs `comprobar-keystore`, `compilar`, `firmar` y `probar`. El emulador del CI abre Explorar con datos de producción.

### Paso 19. README y video (hecho el 29-dic-2026)

- README en español:
  - Qué es, capturas y enlaces: web de la app, APK y cómo abrirla en Expo Go.
  - Video, stack y decisiones (sección 15).
  - Pruebas y tiempos de CI.
  - Cambios al backend: el PR del paso 3.
  - "Límites", con el texto de la sección 17.
- Frander graba en su iPhone un video de 60 a 90 s: buscar, reservar con 4242, confirmación, Mis reservas sin conexión y el asistente. Se sube a GitHub o YouTube sin listar, según elija.
- **Verificación:** el README tiene todos los enlaces funcionando (revisados uno por uno) y la sección "Límites" completa.

## 13. Pruebas

| Tipo | Herramienta | Qué cubre | Dónde corre |
|---|---|---|---|
| Unitarias | Jest (`jest-expo`) | `dinero`, `fechas`, `filtros`, `recordatorio`, `enlaces`, `almacen` y `api` | `ci.yml`, job `calidad` |
| Componentes | RNTL | `Boton`, `Campo`, `TourCard`, `SalidaPicker`, `ReservaForm`, `CancelarReserva`, asistente con transporte simulado, reconciliación de notificaciones y etiquetas accesibles por pantalla | `ci.yml`, job `calidad` |
| Integración RLS | Jest contra Supabase local con las migraciones de la web | Los 7 casos del paso 14 | `ci.yml`, job `rls` |
| API web | Playwright `request` en el repo web | Las 11 pruebas del paso 2 y las 4 de CORS del paso 3 | CI de la web |
| E2E móvil | Maestro sobre el emulador de Android | Los 7 flujos del paso 16 | `e2e-android.yml` |
| Manual iOS | Expo Go en el iPhone | Reserva con 4242, notificaciones, deep link, VoiceOver y texto grande | Checklist en `design/accesibilidad.md` y en la descripción de cada PR |

Las pruebas nunca escriben en la base de producción. Las de pago usan Stripe en modo prueba.

## 14. Despliegue

1. **Web (repo `purareserva`):** fusionar el PR `movil-api`. Vercel despliega solo. Agregar `MOVIL_ORIGENES` en Vercel (Production) y redesplegar.
2. **Versión web de la app:** en Vercel, "Add New Project", importar `purareserva-mobile`, sin framework, con build `npx expo export -p web` y salida `dist`. Variables `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY` y `EXPO_PUBLIC_SITIO_URL`. Copiar el dominio a `MOVIL_ORIGENES` de la web.
3. **APK:** cargar los 4 secretos `ANDROID_*`, correr `release.yml` a mano para ensayar, subir `version` y `versionCode` si hace falta, crear la etiqueta `git tag v1.0.0 && git push origin v1.0.0` y esperar el Release.
4. **Expo Go:** con `npx expo start --tunnel` cualquiera con Expo Go del mismo SDK abre la app escaneando el QR. Se explica en el README, aclarando que la computadora de desarrollo tiene que estar encendida.
5. **Supabase:** sin cambios. El ping `keepalive.yml` de la web sigue evitando la pausa del plan gratis.

## 15. Supuestos, decisiones y riesgos

**Decisiones**
- **Repo aparte y no monorepo:** la web está en producción y no hay código compartido que justifique moverla. Lo reutilizado se copia con su origen.
- **Login solo para dueños:** el backend no tiene cuentas de turista y agregarlas exigía migrar producción.
- **Rutas `/api/movil` en la web y no un backend nuevo:** reutilizan la lógica probada de reservas y Stripe, sin tocar el esquema.
- **Notificaciones locales y no push remoto:** gratis y funcionan en Expo Go.
- **Pago en un navegador dentro de la app y consulta al volver:** no hace falta redirigir a la app desde Stripe ni tocar las páginas de "gracias" de la web.
- **Maestro solo en Android:** más rápido y simple en `ubuntu-latest`.
- **Maqueta en HTML y no en Figma:** el plan Starter de Figma limita las llamadas al MCP.

**Qué se reutiliza de la web y qué se rehace**

| Se reutiliza (copiado con origen) | Se rehace para móvil |
|---|---|
| `src/types/database.ts` | Todas las pantallas y componentes (no hay DOM ni `next/*`) |
| `dinero.ts`, `fechas.ts` y sus pruebas | Navegación con Expo Router y pestañas |
| `reservaSchema` y `loginSchema` de `validaciones.ts` | Formularios con teclado nativo y anuncios de accesibilidad |
| Tokens, tipografía y reglas de DESIGN.md | Estilos con NativeWind (mismos valores) |
| Textos de `messages/es.json` y `en.json` que ya existen | i18n propio con `expo-localization` en vez de next-intl |
| Lógica de render de las herramientas del asistente | Componentes del chat |
| Lógica de reservas en el servidor (vía `/api/movil`) | Flujo de pago y espera de confirmación |

**Supuestos**
- El SDK de Expo Go del App Store se lee el día del paso 0. Si en medio del proyecto Expo Go sube de versión, se actualiza el proyecto con `npx expo install --fix` antes de seguir.
- El dominio de Vercel `purareserva-movil.vercel.app` puede no estar libre. Se usa el que asigne Vercel.
- Los usuarios de prueba de la demo siguen existiendo en producción.

**Riesgos**
- `POST /api/movil/reservas` y la Server Action de reservas tienen un límite diario de intentos por IP y otro total (`429 LIMITE`). Lo da el PR `demo-limites` del repo web (fusionado, a094ea3, con las migraciones 0007 y 0008 aplicadas en producción). Una reserva pendiente retiene cupo 30 minutos. `consultar` y `cancelar` no tienen límite propio.
- El asistente comparte la cuota diaria de Groq con la web: 50 mensajes en total por día.
- Los emuladores en GitHub Actions a veces fallan sin motivo. Si el paso de Maestro falla, el workflow lo corre una segunda vez antes de marcar el job como fallido.
- Las salidas de la demo las mantiene la tarea diaria del repo web (14 días a futuro). Si esa tarea falla o se desactiva, Explorar queda sin salidas hasta que se programen nuevas desde el panel web.

## 16. Reglas para el constructor

- Seguí el orden de la sección 12. No empieces un paso sin que el anterior pase su verificación.
- Al empezar cada paso, cargá las skills que le asigna `design/skills.md`. Si un paso no tiene skill, usá find-skills antes de escribir código y proponé lo que encuentres. No instales nada sin la aprobación de Frander.
- No construyas ninguna pantalla antes de la aprobación escrita de la maqueta (paso 7).
- No cambies el esquema de Supabase ni corras migraciones. Si algo parece necesitarlo, pará y preguntale a Frander.
- En el repo web, no cambies ningún comportamiento existente: textos, códigos, estados ni rutas.
- Stripe solo en modo de prueba. Nunca uses una clave `sk_live_`.
- No agregues funciones fuera de la sección 2. Código simple y organizado, sin abstracciones que no se usen dos veces.
- No inventes datos del backend. Si algo no está en el repo web o en este plano, preguntá.
- Probá cada paso en el iPhone cuando la verificación lo pide. No digas que algo funciona sin haberlo corrido.
- Respondé y escribí los commits en español.

## 17. Límites

Esta sección va también, tal cual, en el README.

- **Sin publicación en tiendas.** Publicar en Google Play y en el App Store cuesta dinero. La app se distribuye como APK en GitHub Releases, por Expo Go y como versión web.
- **Notificaciones solo locales.** No hay push remoto: Expo Go no lo soporta desde el SDK 53 y en iPhone requiere la membresía paga de Apple. El recordatorio lo programa el teléfono. Si el operador cancela una salida, la app se entera al abrirse, no con un aviso.
- **TalkBack sin probar.** No hay un teléfono Android para la prueba manual. Se probó VoiceOver en iPhone, y las etiquetas de accesibilidad se verifican con RNTL y Maestro.
- **Maestro no cubre iOS.** Los flujos E2E corren solo en el emulador de Android. iOS se prueba a mano en un iPhone con Expo Go.
- **En la versión web, los tokens de reserva quedan en localStorage.** El navegador no tiene un almacenamiento seguro como SecureStore. Quien tenga acceso a ese navegador puede ver y cancelar esas reservas. La versión web tampoco tiene notificaciones.
- **En la versión web, el token también queda en la URL y en el historial.** La pantalla de detalle es `/reserva/<token>`, igual que el enlace del correo de la web, así que el token aparece en la barra de direcciones y en el historial del navegador. Quien tenga acceso a ese historial puede abrir y cancelar esa reserva. En iOS y Android el token solo aparece en la ruta interna de la app.
- **En la versión web, el token de `/reserva/<token>` también queda en los registros del servidor de Vercel.** Al recargar o abrir esa ruta, el navegador manda el token en la dirección al servidor que sirve la página, y Vercel lo puede registrar. Es el mismo riesgo del enlace del correo de la web. Las cabeceras de `vercel.json` (`Referrer-Policy: strict-origin-when-cross-origin`) evitan que viaje a terceros como Stripe.
- **Stripe en modo de prueba.** No se cobra dinero real. Se paga con la tarjeta 4242 4242 4242 4242.
- **Cerrar sesión sin conexión.** Borra la sesión del teléfono, pero el servidor la mantiene válida hasta que venza: el refresh token no se revoca si no hay red.
- **Sin Universal Links ni App Links verificados.** Los deep links usan el esquema `purareserva://` en el APK y `exp://` en Expo Go.
- **El modo operador es de solo lectura.** Crear tours, programar salidas o cancelar como dueño se hace en el panel web.
- **Expo Go depende de la versión de la tienda.** Si Expo Go se actualiza a un SDK nuevo, hay que actualizar el proyecto para que siga abriendo.

## Subagentes

- tareas-rapidas (Haiku): búsquedas, lectura, correr verificaciones, cambios mínimos.
- tareas-normales (Sonnet): implementar pasos y pruebas con criterios claros.
- tareas-dificiles (Opus): arquitectura, seguridad, Stripe, depuración difícil y revisión del diff antes de cada commit.
- Solo la sesión principal hace commits, después de correr la verificación completa.
- Cualquier tarea que toque RLS, tokens de reserva, CORS, límites de uso, Stripe o webhooks la hace tareas-dificiles. No la hace la sesión principal, ni siquiera si parece pequeña.
- Antes de cada commit, tareas-dificiles revisa el diff y reporta problemas reales.
