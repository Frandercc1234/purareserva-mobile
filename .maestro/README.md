# Flujos E2E de Maestro

Siete flujos que corren en un emulador de Android (API 34) con el APK de release de la
variante `e2e` (`APP_VARIANT=e2e`, `appId` `com.frandercc.purareserva`, esquema
`purareserva`). Nunca apuntan a producción: usan solo el Supabase local y la web local del
equipo o del runner.

| Flujo | Qué comprueba |
|---|---|
| `explorar.yaml` | Filtro por negocio, quitar filtros, búsqueda y abrir un tour |
| `validacion.yaml` | Formulario de reserva vacío: errores por campo, sin reserva |
| `reservar.yaml` | Reserva hasta que se abre Stripe Checkout; vuelve y queda "Pendiente de pago" en Mis reservas |
| `sin-conexion.yaml` | Modo avión y reinicio: lista guardada y banner "Sin conexión" |
| `deeplink.yaml` | `purareserva://tour/aventuras-rincon/canopy-rincon?personas=2` |
| `asistente.yaml` | Pregunta al asistente simulado y aparece una tarjeta de tour |
| `operador.yaml` | `dueno1@test.com` ve solo Aventuras Rincón y cierra sesión |

## Cómo correrlos

Requisitos: emulador con el APK e2e instalado (`adb install`), Supabase local con el seed
del repo web (`supabase db reset`), la web local en el puerto 3000 con `ASISTENTE_MOCK=1`,
`ASISTENTE_SALT` y una `STRIPE_SECRET_KEY` de prueba (`sk_test_`), y el emulador con
internet (Checkout es la página de Stripe). El APK debe haberse compilado con
`EXPO_PUBLIC_SUPABASE_URL=http://10.0.2.2:54321` y `EXPO_PUBLIC_SITIO_URL=http://10.0.2.2:3000`.

```
maestro test .maestro/
```

`.maestro/subflows/` no se corre solo: lo usan los flujos.

## Estado inicial e idioma

- Cada flujo empieza con `launchApp` con `clearState: true`: sin reservas guardadas, sin
  sesión de operador y sin idioma guardado.
- La app toma el idioma del teléfono y el emulador suele estar en inglés. Para que los
  textos y los flujos sean los mismos siempre, todos llaman a `subflows/idioma-es.yaml`, que
  abre Ajustes con `testID` y elige Español (`idioma-es`). Los flujos prefieren `testID` y
  usan texto visible en español solo donde es parte de lo que se comprueba.
- `sin-conexion.yaml` apaga el modo avión al empezar y al terminar, aunque falle.

## Datos de prueba

Los del seed de la web: tours como `canopy-rincon`, 8 salidas por día durante los 14 días
siguientes y los usuarios `dueno1@test.com` y `dueno2@test.com` (contraseña `Prueba123!`).
La reserva de `reservar.yaml` usa datos inventados (`Maestro CI`, `ci@example.com`,
`88888888`) y nunca se paga.
