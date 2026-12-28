# Textos nuevos de Ajustes

Clave nueva en `src/i18n/es.json` y `en.json`. **Necesita la aprobación de Frander.** Es el único texto visible nuevo de la pantalla Ajustes (sección 9 del plano); el resto reutiliza claves que ya existen.

| Clave             | Español           | Inglés            | Pantalla                                    |
| ----------------- | ----------------- | ----------------- | ------------------------------------------- |
| `Ajustes.version` | Versión {version} | Version {version} | Ajustes, debajo del aviso de modo de prueba |

`{version}` es el número de `app.config.ts` (hoy 1.0.0).

## Claves que se reutilizan (ya aprobadas)

| Clave                  | Uso en Ajustes                                                |
| ---------------------- | ------------------------------------------------------------- |
| `Ajustes.acceso`       | Título de la pantalla ("Ajustes" / "Settings")                |
| `Comun.idioma`         | Etiqueta del selector ("Idioma" / "Language")                 |
| `Comun.es`, `Comun.en` | Opciones del selector ("Español", "English")                  |
| `Comun.volver`         | Fila "‹ Volver" (la de tour y negocio)                        |
| `Reserva.avisoPrueba`  | Aviso de modo de prueba (el mismo de la pantalla de reservar) |

El botón de depuración del recordatorio sigue solo con `__DEV__` y sin traducir (no está en el APK de release ni en la web publicada).
