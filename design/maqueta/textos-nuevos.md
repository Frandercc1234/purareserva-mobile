# Textos que faltan en `src/i18n/es.json` (propuestos en voseo)

Los usa la maqueta del paso 7 y no existen todavía en `es.json` ni `en.json`. En los HTML están marcados con `data-nuevo="<clave>"`. `npm run capturas:maqueta` falla si esta tabla y los HTML no coinciden.

Son 37 claves (los textos de la ronda 2 están aparte, en `textos-nuevos-ronda-2.md`). Se agregan a `src/i18n/es.json` y `en.json` cuando se construya la pantalla que las usa (pasos 8 a 14), solo si Frander aprueba el texto.

| Clave propuesta           | Español (voseo)                                                           | Inglés                                                                                       | Pantalla         |
| ------------------------- | ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ---------------- |
| `Tabs.explorar`           | Explorar                                                                  | Explore                                                                                      | Pestañas         |
| `Tabs.reservas`           | Mis reservas                                                              | My bookings                                                                                  | Pestañas y título |
| `Tabs.asistente`          | Asistente                                                                 | Assistant                                                                                    | Pestañas y título |
| `Tabs.operador`           | Operador                                                                  | Operator                                                                                     | Pestañas         |
| `Explorar.titulo`         | Tours en Guanacaste                                                       | Tours in Guanacaste                                                                          | Explorar         |
| `Explorar.deposito`       | Pagás un depósito en línea y el resto en el lugar                         | You pay a deposit online and the rest on site                                                | Explorar         |
| `Explorar.buscar`         | Buscar tour                                                               | Search tours                                                                                 | Explorar         |
| `Explorar.buscarEjemplo`  | Canopy, termales…                                                         | Canopy, hot springs…                                                                         | Explorar         |
| `Explorar.filtros`        | Filtros                                                                   | Filters                                                                                      | Explorar         |
| `Explorar.cantidad`       | {n, plural, one {# tour} other {# tours}}                                 | {n, plural, one {# tour} other {# tours}}                                                    | Explorar         |
| `Filtros.negocio`         | Negocio                                                                   | Business                                                                                     | Explorar         |
| `Filtros.todos`           | Todos                                                                     | All                                                                                          | Explorar         |
| `Filtros.fecha`           | Fecha con cupo                                                            | Date with availability                                                                       | Explorar         |
| `Filtros.cualquiera`      | Cualquiera                                                                | Any                                                                                          | Explorar         |
| `Filtros.precio`          | Precio máximo                                                             | Maximum price                                                                                | Explorar         |
| `Filtros.duracion`        | Duración                                                                  | Duration                                                                                     | Explorar         |
| `Tour.precio`             | Precio                                                                    | Price                                                                                        | Tour             |
| `Tour.duracion`           | Duración                                                                  | Duration                                                                                     | Tour             |
| `Tour.deposito`           | Depósito del {pct} % ahora; el resto, en el lugar.                        | {pct}% deposit now; the rest on site.                                                        | Tour             |
| `Tour.cancelacion`        | Cancelación con reembolso hasta {horas, plural, =0 {el momento de la salida} one {# hora antes de la salida} other {# horas antes de la salida}}. | Refundable cancellation up to {horas, plural, =0 {the time of departure} one {# hour before departure} other {# hours before departure}}. | Tour             |
| `Tour.salidas`            | Elegí una salida                                                          | Choose a departure                                                                           | Tour             |
| `Tour.cupos`              | {n, plural, one {# cupo libre} other {# cupos libres}}                    | {n, plural, one {# spot left} other {# spots left}}                                          | Tour             |
| `Tour.elegida`            | Elegida                                                                   | Selected                                                                                     | Tour             |
| `Tour.agotada`            | Agotada                                                                   | Sold out                                                                                     | Tour             |
| `Reserva.cantPersonas`    | {n, plural, one {# persona} other {# personas}}                           | {n, plural, one {# person} other {# people}}                                                 | Reservar y Mis reservas |
| `Reserva.avisoPrueba`     | Modo de prueba: no se cobra dinero real. En la página de pago usá la tarjeta 4242 4242 4242 4242, cualquier fecha futura y cualquier CVC. | Test mode: no real money is charged. On the payment page use card 4242 4242 4242 4242, any future date and any CVC. | Reservar         |
| `Asistente.saludo`        | Hola, soy el asistente de PuraReserva. Preguntame por tours, horarios y cómo llegar. | Hi, I'm the PuraReserva assistant. Ask me about tours, schedules and how to get there. | Asistente        |
| `Asistente.sugerencias`   | Sugerencias                                                               | Suggestions                                                                                  | Asistente        |
| `Asistente.sugerencia1`   | ¿Qué tours hay mañana?                                                    | What tours are there tomorrow?                                                               | Asistente        |
| `Asistente.sugerencia2`   | ¿Cómo llego a Tamarindo?                                                  | How do I get to Tamarindo?                                                                   | Asistente        |
| `Asistente.mensaje`       | Mensaje                                                                   | Message                                                                                      | Asistente        |
| `Asistente.placeholder`   | Escribí tu pregunta                                                       | Type your question                                                                           | Asistente        |
| `Asistente.enviar`        | Enviar                                                                    | Send                                                                                         | Asistente        |
| `Operador.proximos`       | Próximos 7 días                                                           | Next 7 days                                                                                  | Operador         |
| `Operador.verReservas`    | Ver reservas                                                              | View bookings                                                                                | Operador         |
| `Operador.cerrarSesion`   | Cerrar sesión                                                             | Sign out                                                                                     | Operador         |
| `Operador.ocupados`       | {ocupados} de {cupo} ocupados                                             | {ocupados} of {cupo} booked                                                                  | Operador         |

## Notas

- `Tabs.reservas` y `Tabs.asistente` también son el título de su pantalla.
- Hay textos de la maqueta que no son claves nuevas: la respuesta de ejemplo del asistente ("Mañana hay salidas con cupo en este tour:") la genera el modelo, y los nombres de clientes y los cupos ocupados son ilustrativos.
- `Tour.salidas` repite el texto de `Reserva.errores.salida_id`. Se propone clave aparte para no usar un mensaje de error como título.
- `Tour.deposito` y `Tour.cancelacion` salen de `negocios.deposito_pct` y `negocios.horas_cancelacion`.
- `Tour.cancelacion` usa plural con caso 0, igual que `ReservaPagina.sinReembolso` de `es.json` (cambio pedido por Frander en la ronda 2). El HTML muestra el caso concreto de 24 horas: "Cancelación con reembolso hasta 24 horas antes de la salida."
