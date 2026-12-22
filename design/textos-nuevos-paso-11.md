# Textos del paso 11 (notificaciones locales)

Claves en `src/i18n/es.json` y `en.json`. Las marcadas "Plano" usan el texto de la sección 8.7 del plano (CLAUDE.md); el resto son propuestas en voseo y **necesitan la aprobación de Frander**. `{fecha}` es "martes, 29 de diciembre, 18:00" (en inglés "Tuesday, December 29, 6:00 PM"), siempre en hora de Costa Rica.

## Las 2 claves provisorias del paso 10

| Clave                                  | Qué pasó                                                                                                                                                |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `MisReservas.recordatorioSeProgramara` | Se ajusta: ahora dice la fecha y hora real del recordatorio. Se usa cuando la reserva está confirmada pero el recordatorio todavía no quedó programado. |
| `MisReservas.sinRecordatorio`          | Se borra. La reemplazan `recordatorioPaso`, `recordatorioSinPermiso` y `recordatorioWeb`, que dicen el motivo.                                          |

## Claves nuevas o cambiadas

| Clave                                  | Español                                                                                      | Inglés                                                                                        | Pantalla                                                         | Estado                                                              |
| -------------------------------------- | -------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------- |
| `Notificaciones.confirmada`            | Reserva confirmada: {tour}, {fecha}                                                          | Booking confirmed: {tour}, {fecha}                                                            | Notificación inmediata al confirmarse (título)                   | Plano (es). Inglés: necesita aprobación                             |
| `Notificaciones.recordatorioTitulo`    | Mañana: {tour}                                                                               | Tomorrow: {tour}                                                                              | Notificación del recordatorio (título), el día antes a las 18:00 | Necesita aprobación                                                 |
| `Notificaciones.recordatorioCuerpo`    | Salida a las {hora}. Punto de encuentro: {punto}.                                            | Departs at {hora}. Meeting point: {punto}.                                                    | Notificación del recordatorio (cuerpo)                           | Necesita aprobación                                                 |
| `Notificaciones.canal`                 | Reservas                                                                                     | Bookings                                                                                      | Nombre del canal en Ajustes de Android (no se ve en iPhone)      | Necesita aprobación                                                 |
| `MisReservas.recordatorioProgramado`   | Recordatorio programado para el {fecha}.                                                     | Reminder scheduled for {fecha}.                                                               | Detalle (confirmada, recordatorio programado)                    | Necesita aprobación                                                 |
| `MisReservas.recordatorioSeProgramara` | Recordatorio: se programará para el {fecha}.                                                 | Reminder: it will be scheduled for {fecha}.                                                   | Detalle (confirmada, todavía sin programar)                      | Necesita aprobación (cambia el texto provisorio del paso 10)        |
| `MisReservas.recordatorioSinPermiso`   | No vas a recibir recordatorio: las notificaciones de la app están desactivadas.              | You won't get a reminder: notifications are turned off for this app.                          | Detalle (permiso negado)                                         | Necesita aprobación (el plano pide decir que no habrá recordatorio) |
| `MisReservas.recordatorioPaso`         | Esta reserva ya no tiene recordatorio: la hora del aviso (el día antes a las 18:00) ya pasó. | This booking no longer has a reminder: the reminder time (6:00 PM the day before) has passed. | Detalle (la hora del recordatorio ya pasó)                       | Necesita aprobación                                                 |
| `MisReservas.recordatorioWeb`          | La versión web no tiene recordatorios.                                                       | The web version doesn't have reminders.                                                       | Detalle en la versión web                                        | Necesita aprobación                                                 |

## Textos solo de depuración (sin traducir, fuera de es.json y en.json)

Están en `app/ajustes.tsx` y solo se muestran con `__DEV__` en iPhone o Android (nunca en el APK de release ni en la web publicada). No necesitan aprobación.

| Texto                                           | Cuándo             |
| ----------------------------------------------- | ------------------ |
| Depuración: recordatorio en 1 minuto            | Botón              |
| Listo: llega en 1 minuto (podés cerrar la app). | Se programó        |
| Sin permiso de notificaciones.                  | Permiso negado     |
| No se pudo programar.                           | Error al programar |

El recordatorio de prueba usa los textos reales (`recordatorioTitulo` y `recordatorioCuerpo`) con "Canopy en el Rincón", para ver cómo llega.

## Claves que ya existían y se reutilizan

- Formato de fecha y hora: `formatearDia` y `formatearHora` de `src/lib/fechas.ts` (las mismas de la tarjeta de Mis reservas).
- Nombre del tour y punto de encuentro según el idioma: `nombreTour` y `puntoEncuentro` de `src/lib/misReservas.ts`.
