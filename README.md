# PuraReserva Mobile

[![CI](https://github.com/Frandercc1234/purareserva-mobile/actions/workflows/ci.yml/badge.svg)](https://github.com/Frandercc1234/purareserva-mobile/actions/workflows/ci.yml)
[![E2E Android](https://github.com/Frandercc1234/purareserva-mobile/actions/workflows/e2e-android.yml/badge.svg)](https://github.com/Frandercc1234/purareserva-mobile/actions/workflows/e2e-android.yml)

🇬🇧 [English summary](README.en.md)

App móvil (Expo y React Native, iPhone y Android) para buscar tours en Guanacaste, ver las salidas con cupo, reservar y pagar el depósito. Es el segundo cliente de [PuraReserva](https://github.com/Frandercc1234/purareserva), una web que ya está en producción: usa el mismo backend de Supabase y las mismas reglas de negocio. El dueño de una operadora también entra con su cuenta y ve su agenda en solo lectura.

**Es un proyecto personal de portafolio.** Los pagos funcionan solo en modo de prueba de Stripe: no se cobra dinero real. Los tours y las operadoras de la demo son de ejemplo.

|                      |                                                                                                                            |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| 🌐 Demo web          | https://purareserva-movil.vercel.app                                                                                       |
| 📱 APK de Android    | [Última versión en GitHub Releases](https://github.com/Frandercc1234/purareserva-mobile/releases/latest) (69 MiB, Android) |
| 🎬 Video (60 a 90 s) | _Pendiente._                                                                                                               |
| 🧩 Backend y web     | https://github.com/Frandercc1234/purareserva                                                                               |

<p>
  <img src="design/capturas/app/01-explorar.png" alt="Explorar: lista de tours con buscador y filtros" width="220">
  <img src="design/capturas/app/03-tour.png" alt="Detalle de un tour con precio, depósito y botón Reservar" width="220">
  <img src="design/capturas/app/operador/03-agenda.png" alt="Agenda del operador con la ocupación de cada salida" width="220">
</p>

_Capturas de la app (versión web de Expo a 375 px, con datos de la demo). Hay más en [`design/capturas/`](design/capturas/)._

## Qué muestra el proyecto

- **App nativa sobre un backend real.** Lee Supabase con la clave pública y las políticas RLS de producción, y reserva por tres rutas `/api/movil` que se agregaron a la web sin cambiar su comportamiento. El pago abre Stripe Checkout (modo de prueba).
- **Pruebas E2E con Maestro** en un emulador de Android dentro de GitHub Actions: 7 flujos (explorar, validación, reserva hasta Checkout, sin conexión, deep link, asistente y operador).
- **Accesibilidad móvil.** Roles y etiquetas en cada elemento, objetivos táctiles de 44 px, texto dinámico sin cortes, `aria-live` en la web y respeto de "Reducir movimiento". Revisión pantalla por pantalla en [`design/accesibilidad.md`](design/accesibilidad.md); VoiceOver se probó a mano en un iPhone.
- **RLS probada desde la app.** Pruebas de integración con el mismo cliente de Supabase de la app, contra una base local con las migraciones de la web: anon no lee reservas, un dueño no lee las de otro negocio y no puede modificarlas.
- **Modo sin conexión.** Tours y reservas guardadas se muestran sin red, con un banner; cancelar queda deshabilitado.
- **Release firmado en CI.** Un workflow compila el APK de Android, lo firma en un job aparte (sin que el código de terceros vea el keystore), lo prueba en un emulador contra producción y lo publica con su SHA-256.
- **Notificaciones locales, deep links y un asistente de IA** que comparte el endpoint de la web.

## Stack y decisiones

- **Expo SDK 58, Expo Router, TypeScript estricto y NativeWind 4.** Es lo que abre en Expo Go sin cuenta paga, y NativeWind permite usar los tokens de diseño de la web ("Hierro") en móvil.
- **Supabase directo para leer, `/api/movil` para escribir.** Las lecturas públicas las cubre RLS; crear y cancelar reservas necesita la service role y Stripe, que solo viven en el servidor. La app no pidió cambios de esquema (PR #10). El límite de reservas que vino después (PR #11) sí agregó dos migraciones, la 0007 y la 0008.
- **TanStack Query persistida en AsyncStorage.** Da el modo sin conexión con una sola caché.
- **Repo aparte, no monorepo.** La web está en producción y casi no hay código compartido; lo que se reutiliza se copia con su origen.
- **Sin cuentas de turista.** El backend no las tiene y agregarlas obligaba a migrar producción. El turista guarda sus reservas por token en el teléfono; el login es solo para dueños.
- **Notificaciones locales y no push remoto.** Es gratis y funciona en Expo Go.
- **Maestro solo en Android.** Es más rápido y simple en `ubuntu-latest`; iOS se prueba a mano.
- **Maqueta en HTML, aprobada antes de construir las pantallas** ([`design/maqueta/`](design/maqueta/)).
- **Costo cero.** Sin tiendas de aplicaciones, sin EAS Build y sin cuentas pagas: el APK se compila en GitHub Actions.

## Cómo se hizo

Lo construí con Claude Code. Definí el alcance y las reglas, aprobé el diseño y los textos, revisé cada PR y probé la app en mi iPhone. El plano completo está en [`CLAUDE.md`](CLAUDE.md).

## Cambios que pidió el backend

Se hicieron en [purareserva](https://github.com/Frandercc1234/purareserva), en dos momentos:

- [PR #10](https://github.com/Frandercc1234/purareserva/pull/10), **antes de construir la app**: sin cambios de esquema. La lógica de reservas pasa a `src/lib/reservas.ts`, tres rutas nuevas `/api/movil/reservas` (crear, consultar y cancelar) y CORS solo para los orígenes de `MOVIL_ORIGENES`.
- [PR #11](https://github.com/Frandercc1234/purareserva/pull/11), **después, cuando la app ya reservaba**: límite diario de reservas y credenciales demo protegidas (dos migraciones, la 0007 y la 0008) y una tarea diaria de restauración.

## Versión web

La versión web es una demostración: no tiene notificaciones y las reservas se guardan en el navegador en el que se hicieron. Para la experiencia completa (recordatorios de la salida, reservas guardadas en el teléfono con almacenamiento seguro) abrí la app con Expo Go en tu teléfono (SDK 58) o instalá el APK de Android.

### Instalar el APK

1. Descargá el archivo `.apk` del [último Release](https://github.com/Frandercc1234/purareserva-mobile/releases/latest) desde el navegador del teléfono.
2. Cuando Android lo pida, permití la instalación desde ese navegador y abrí el archivo.

El APK está firmado y su SHA-256 está en las notas del Release, para comprobar que el archivo descargado es el publicado.

## Cómo correrlo

```
npm install
cp .env.example .env   # y completar las variables EXPO_PUBLIC_*
npx expo start
```

Escaneá el QR con Expo Go (SDK 58) o usá `npm run web`. Con `npx expo start --tunnel` puede abrirla alguien que no esté en tu red, mientras tu computadora siga encendida. Scripts: `lint`, `typecheck`, `test`, `test:integracion`, `web`, `capturas:maqueta`.

## Cómo correr las pruebas

| Qué                                      | Comando                              | Necesita                                                                                                                                                                |
| ---------------------------------------- | ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Calidad                                  | `npm run lint` y `npm run typecheck` | Nada más                                                                                                                                                                |
| Unitarias y de componentes (Jest y RNTL) | `npm test`                           | Nada más                                                                                                                                                                |
| RLS contra Supabase local                | `npm run test:integracion`           | El repo web clonado al lado, con `supabase start` y `supabase db reset`, y las variables `SUPABASE_TEST_*` de `.env.example` con las claves de `supabase status -o env` |
| E2E con Maestro                          | `maestro test .maestro/`             | Emulador de Android con el APK e2e, Supabase local y la web local. Ver [`.maestro/README.md`](.maestro/README.md)                                                       |

## CI

Tres workflows: **CI** corre en cada push y pull request; **E2E Android** corre en cada pull request y en los push a `main`; **Release Android** corre con una etiqueta `v*` y a mano.

- **CI** (`ci.yml`): `calidad` (lint, tipos, pruebas y `expo export -p android`) y `rls` (pruebas de RLS contra un Supabase local con las migraciones del repo web).
- **E2E Android** (`e2e-android.yml`): `secretos` (comprueba `STRIPE_SECRET_KEY` en segundos), `apk` (compila el APK o lo saca de la caché) y `e2e` (Supabase local, la web, un emulador de Android 14 y los 7 flujos de Maestro).
- **Release Android** (`release.yml`): cinco jobs encadenados. `comprobar-keystore` (falla en segundos si el keystore o sus datos están mal), `compilar` (sin ningún secreto; entrega el APK sin firmar y su SHA-256), `firmar` (job aparte, sin `npm ci` ni Gradle; comprueba el SHA-256, firma y verifica), `probar` (emulador, solo lectura contra producción) y `publicar` (solo con etiqueta y si todo pasó; es el único con permiso de escritura). A mano hace todo menos publicar, para ensayar antes de la etiqueta.

La caché del APK combina la huella nativa con un hash del código (`app/`, `src/`, `assets/`, `package-lock.json` y la configuración). Un cambio en `src/` genera un APK nuevo; si no cambia nada, el APK sale de la caché.

<details>
<summary><b>Tiempos medidos</b></summary>

Corridas en `ubuntu-latest`, en GitHub Actions, el 28-dic-2026 (hora de Costa Rica). Los flujos de Maestro (7 de 7) pasaron en las tres corridas, sin reintentos.

| Corrida                                                               | `apk`       | `e2e`      | Workflow completo |
| --------------------------------------------------------------------- | ----------- | ---------- | ----------------- |
| Código cambiado en `src/` (el APK se compila, con la caché de Gradle) | 10 min 51 s | 8 min 28 s | 19 min 35 s       |
| Sin cambios (el APK sale de la caché)                                 | 45 s        | 8 min 48 s | 9 min 50 s        |
| Primera corrida sin caché de APK (con la caché de Gradle ya guardada) | 7 min 31 s  | 9 min 36 s | 17 min 23 s       |

La compilación en frío, sin ninguna caché (ni de APK ni de Gradle), tardó 11 min 18 s: es solo el job `apk`.

Los siete flujos de Maestro tardan entre 3 min 53 s y 4 min 21 s en total. El resto del job `e2e` es instalar dependencias, arrancar Supabase, compilar y arrancar la web, iniciar el emulador e instalar Maestro.

Medido en el PR del paso 18 (corrida del 29-dic-2026, sin caché): el job `compilar` del release, con los tres ABI, tardó 20 min 56 s; `firmar`, 17 s. El APK pesa 69 MiB (73.047.545 bytes). `npm test` corre 640 pruebas en 53 suites.

Ensayo de Release Android que pasó (corrida #8, a mano, del 29-dic-2026, sin caché): `compilar` 15 min 34 s, `firmar` 13 s y `probar` 2 min 20 s. En total, 19 min 7 s.

</details>

## Límites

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
