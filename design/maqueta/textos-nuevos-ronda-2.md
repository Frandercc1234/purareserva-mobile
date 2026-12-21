# Textos nuevos de la ronda 2 (propuestos en voseo)

Se suman a los 37 de `textos-nuevos.md`. No existen todavía en `src/i18n/es.json` ni `en.json`. En los HTML están marcados con `data-nuevo="<clave>"`. `npm run capturas:maqueta` lee los dos archivos y falla si las tablas y los HTML no coinciden.

Son 8 claves. Se agregan a `es.json` y `en.json` cuando se construya la pantalla que las usa (paso 8 y pantalla de ajustes), solo si Frander aprueba el texto.

| Clave propuesta          | Español (voseo)  | Inglés          | Pantalla                    |
| ------------------------ | ---------------- | --------------- | --------------------------- |
| `Ajustes.acceso`         | Ajustes          | Settings        | Explorar (arriba a la derecha) |
| `Filtros.cerrar`         | Cerrar           | Close           | Hoja de filtros             |
| `Filtros.aplicar`        | Aplicar filtros  | Apply filters   | Hoja de filtros             |
| `Filtros.quitar`         | Quitar filtros   | Clear filters   | Hoja de filtros             |
| `Filtros.precioHasta`    | Hasta {monto}    | Up to {monto}   | Hoja de filtros (opciones de precio) |
| `Filtros.duracionCorta`  | Hasta 2 h        | Up to 2 h       | Hoja de filtros (opciones de duración) |
| `Filtros.duracionMedia`  | De 2 a 4 h       | 2 to 4 h        | Hoja de filtros (opciones de duración) |
| `Filtros.duracionLarga`  | Más de 4 h       | More than 4 h   | Hoja de filtros (opciones de duración) |

## Notas

- El botón "Filtros" de Explorar y el título de la hoja reutilizan `Explorar.filtros` (ya está en `textos-nuevos.md`).
- `Filtros.negocio`, `Filtros.fecha`, `Filtros.precio`, `Filtros.duracion`, `Filtros.todos` y `Filtros.cualquiera` también vienen de la ronda 1 y se reutilizan en la hoja.
- Las opciones de fecha ("martes, 22 de diciembre", ...) salen de `formatearFechaHora` y las de negocio son los nombres de `negocios.nombre`: no son claves nuevas.
- Los montos de las opciones de precio (US$50, US$75 y US$100) son ilustrativos. Se generan con `formatearUSD`.
- La clave `Tour.cancelacion` cambió en esta ronda (plural y caso 0). Ver `textos-nuevos.md`.
