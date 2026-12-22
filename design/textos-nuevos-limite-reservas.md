# Textos del límite de reservas (429 LIMITE)

Clave nueva en `src/i18n/es.json` y `en.json`. **Necesita la aprobación de Frander.** Se muestra cuando `POST /api/movil/reservas` responde `429 { "error": "LIMITE" }`. Depende del PR `demo-limites` del repo web, pendiente de fusionar.

| Clave                    | Español                                                                                             | Inglés                                                                                             | Pantalla                                            |
| ------------------------ | --------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| `Reserva.errores.LIMITE` | Hoy se alcanzó el límite de intentos de reserva. No se creó ninguna reserva. Probá de nuevo mañana. | Today's booking attempt limit has been reached. No booking was created. Please try again tomorrow. | Reservar, aviso de error arriba de "Pagar depósito" |
