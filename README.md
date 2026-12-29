# PuraReserva Mobile

[![CI](https://github.com/Frandercc1234/purareserva-mobile/actions/workflows/ci.yml/badge.svg)](https://github.com/Frandercc1234/purareserva-mobile/actions/workflows/ci.yml)
[![E2E Android](https://github.com/Frandercc1234/purareserva-mobile/actions/workflows/e2e-android.yml/badge.svg)](https://github.com/Frandercc1234/purareserva-mobile/actions/workflows/e2e-android.yml)

App móvil de PuraReserva (Expo y React Native) sobre el backend de Supabase y la web [purareserva](https://github.com/Frandercc1234/purareserva). En construcción: el README completo se escribe en el paso 19 del plano (`CLAUDE.md`).

## Versión web

Demo en línea: https://purareserva-movil.vercel.app

La versión web es una demostración: no tiene notificaciones y las reservas se guardan en el navegador en el que se hicieron. Para la experiencia completa (recordatorios de la salida, reservas guardadas en el teléfono con almacenamiento seguro) abrí la app con Expo Go en tu teléfono, o instalá el APK de Android cuando esté publicado en GitHub Releases (paso 18 del plano).

## Desarrollo

```
npm install
cp .env.example .env   # y completar las variables EXPO_PUBLIC_*
npx expo start
```

Scripts: `lint`, `typecheck`, `test`, `test:integracion`, `web`, `capturas:maqueta`.

## Cómo correr las pruebas

| Qué | Comando | Necesita |
|---|---|---|
| Calidad | `npm run lint` y `npm run typecheck` | Nada más |
| Unitarias y de componentes (Jest y RNTL) | `npm test` | Nada más |
| RLS contra Supabase local | `npm run test:integracion` | El repo web clonado al lado, con `supabase start` y `supabase db reset`, y las variables `SUPABASE_TEST_*` de `.env.example` con las claves de `supabase status -o env` |
| E2E con Maestro | `maestro test .maestro/` | Emulador de Android con el APK e2e, Supabase local y la web local. Ver [`.maestro/README.md`](.maestro/README.md) |

## CI

Dos workflows: **CI** corre en cada push y pull request; **E2E Android** corre en cada pull request y en los push a `main`.

- **CI** (`ci.yml`): `calidad` (lint, tipos, pruebas y `expo export -p android`) y `rls` (pruebas de RLS contra un Supabase local con las migraciones del repo web).
- **E2E Android** (`e2e-android.yml`): `secretos` (comprueba `STRIPE_SECRET_KEY` en segundos), `apk` (compila el APK o lo saca de la caché) y `e2e` (Supabase local, la web, un emulador de Android 14 y los 7 flujos de Maestro).

La caché del APK combina la huella nativa con un hash del código (`app/`, `src/`, `assets/`, `package-lock.json` y la configuración). Un cambio en `src/` genera un APK nuevo; si no cambia nada, el APK sale de la caché.

### Tiempos medidos

Corridas en `ubuntu-latest`, en GitHub Actions, el 28-dic-2026 (hora de Costa Rica). Los flujos de Maestro (7 de 7) pasaron en las tres corridas, sin reintentos.

| Corrida | `apk` | `e2e` | Workflow completo |
|---|---|---|---|
| Código cambiado en `src/` (el APK se compila, con la caché de Gradle) | 10 min 51 s | 8 min 28 s | 19 min 35 s |
| Sin cambios (el APK sale de la caché) | 45 s | 8 min 48 s | 9 min 50 s |
| Primera corrida sin caché de APK (con la caché de Gradle ya guardada) | 7 min 31 s | 9 min 36 s | 17 min 23 s |

La compilación en frío, sin ninguna caché (ni de APK ni de Gradle), tardó 11 min 18 s: es solo el job `apk`.

Los siete flujos de Maestro tardan entre 3 min 53 s y 4 min 21 s en total. El resto del job `e2e` es instalar dependencias, arrancar Supabase, compilar y arrancar la web, iniciar el emulador e instalar Maestro.
