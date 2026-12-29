# Maqueta HTML (paso 7)

Seis pantallas HTML a 375 px de ancho que muestran cómo se va a ver la app antes de construirla. Usan los tokens de `design/tokens.md` (variables CSS en `maqueta.css`, mismos valores que `tailwind.config.js`) y datos del seed del repo web. Frander la aprobó por escrito el 2026-12-21 (ver el final de este archivo).

## Pantallas

| Archivo | Pantalla | Notas |
| --- | --- | --- |
| `explorar.html` | Explorar | Acceso "Ajustes", buscador y botón "Filtros" en una fila, 4 `TourCard` con foto 4:3, pestañas. El botón abre la hoja inferior con los 4 filtros (misma página, un clic) |
| `tour.html` | Tour (Canopy en el Rincón) | Pila, sin pestañas. Foto a sangre y bloque carbón debajo, `SalidaPicker` por día, selector de personas y `BarraReserva` fija |
| `reservar.html` | Reservar | Pila, sin pestañas. Resumen, formulario, `AvisoPrueba` y "Pagar depósito" fijo |
| `mis-reservas.html` | Mis reservas | Banner sin conexión arriba de todo, una reserva confirmada y una pendiente de pago |
| `asistente.html` | Asistente | Chat con tarjeta de tour y botón Reservar, sugerencia, campo y Enviar |
| `operador.html` | Operador (con sesión) | Aventuras Rincón, agenda de 7 días con `OcupacionBar` y texto "N de M ocupados" |

## Cómo regenerar las capturas

> Solo se versionan los PNG de 375 x 812 (`NN-nombre.png`). Los de texto al 200 % (`*-200.png`) y de página completa (`*-completa.png`) están en `.gitignore`: `npm run capturas:maqueta` los vuelve a generar en tu carpeta, pero no entran en git.

```
npm run capturas:maqueta
```

Genera 20 PNG en `design/capturas/maqueta/`:

- `NN-nombre.png`: 375 x 812, factor 2, solo el viewport.
- `NN-nombre-completa.png`: texto al 100 %, página completa (no se genera para la hoja de filtros).
- `01b-explorar-filtros.png` y `01b-explorar-filtros-200.png`: Explorar con la hoja de filtros abierta (100 % en viewport y 200 % en página completa).
- `NN-nombre-200.png`: texto al 200 %, página completa (factor 1). En esta captura las barras fijas se muestran al final de la página para que no tapen contenido.

Necesita internet (Google Fonts). Usa el Chromium de Playwright y, si no está descargado, Chrome o Edge instalados. El script espera `document.fonts.ready` y falla si Big Shoulders o Hanken Grotesk no cargaron. Sale con código 1 si falla alguna verificación.

## Texto al 200 %

Las medidas de texto y los espacios verticales están en rem. En el modo 200 % el script agrega `:root { font-size: 200%; --tope-titulo: 0.75; --tope-tab: 0.6 }` y el atributo `data-texto-grande` en `<html>`, que activa las reglas de texto grande (botones a todo el ancho, precio y duración apilados, tarjeta del chat en una columna). Los títulos Big Shoulders llegan a 1,5x (`maxFontSizeMultiplier={1.5}`) y las etiquetas de las pestañas a 1,2x. Los márgenes laterales (16 px), la zona segura y el cromo del teléfono están en px y no escalan, como en el teléfono.

## Zona segura del iPhone

`--safe-top: 47px` (barra de estado con "9:41") y `--safe-bottom: 34px` (indicador de inicio). Las barras fijas (pestañas, `BarraReserva`, botón de pago, campo del chat) llevan un relleno inferior de 34 px: ningún control ni texto queda en esa franja. La barra de estado y el indicador son cromo del teléfono, no parte de la app.

## Verificaciones (resultado de la última corrida: todas pasan, 0 hallazgos, 20 capturas)

El script revisa cada pantalla al 100 % y al 200 %:

1. Sin desplazamiento horizontal (`scrollWidth` menor o igual a 375).
2. Ningún texto cortado: elementos con overflow oculto, texto fuera de su caja o del ancho de la pantalla, y texto de campos (valor y placeholder) que no entra.
3. Todo `a`, `button`, `input`, `select`, `[role=button]` y `[role=tab]` mide al menos 44 x 44 px (al 100 %).
4. Lo fijo no toca la zona segura inferior, no pasa de la mitad de la pantalla y nada queda bajo la barra de estado.
5. Reglas de DESIGN.md: brasa solo en `boton-primario` y un solo botón brasa por pantalla, carbón solo donde corresponde, sin degradados, blur, sombras distintas de la de tarjeta, radio máximo de 4 px (excepto la insignia), sin animaciones ni emojis, imágenes con `alt`, `lang="es"`.
6. Los `data-nuevo` del HTML coinciden con `textos-nuevos.md` y `textos-nuevos-ronda-2.md`.
7. Cupos de Canopy: cada salida de `tour.html` (`data-tour`, `data-fecha`, `data-hora`, `data-libres`) debe tener libres igual a cupo menos ocupados en `operador.html` (`data-ocupados`, `data-cupo`), con el texto "N cupos libres" o "Agotada" y el botón deshabilitado si es 0. Si no coincide, el script falla y lista fecha y hora.

La hoja de filtros está exenta de la regla "lo fijo no pasa de la mitad de la pantalla" (se comprueba que no pase del 75 % al 100 %, que respete la zona segura inferior y que no pase bajo la barra de estado). Con texto grande se desplaza por dentro; en la captura al 200 % se muestra completa al final de la página.

## De dónde salen los textos y datos

- Textos: `src/i18n/es.json` (`Reserva.*`, `ReservaPagina.*`, `Red.sinConexion`, `Comun.*`). Lo que no existe se propuso en voseo y se marcó con `data-nuevo` (37 claves) y en la ronda 2 otras 8: ver la lista abajo, `textos-nuevos.md` y `textos-nuevos-ronda-2.md`.
- Datos: `purareserva/supabase/seed.sql` (negocios, tours, precios, duraciones, puntos de encuentro, cupos y horarios en hora de Costa Rica). Hoy es lunes 21 de diciembre de 2026 y las salidas arrancan mañana.
- Formatos: dinero como `formatearUSD(cents, 'es')`, duración como `formatearDuracion`, fechas como `src/lib/fechas.ts` (se generaron con esas funciones, no a mano).
- Fotos: `public/tours/` del repo web (canopy, termales, catamarán y snorkel; los cuatro archivos existen), copiadas a `img/`.
- **Ilustrativo (no está en el seed):** cupos ocupados, la ocupación de la agenda, las reservas de Mis reservas (confirmada y pendiente), el nombre y los datos del formulario ("Laura Jiménez", `laura@example.com`) y la respuesta del asistente.
- Cuentas de ejemplo: el depósito de Canopy es 30 % (US$39 por 2 personas) y el del catamarán 25 % (US$63,75 por 3).

## Decisiones de diseño (para que Frander opine)

1. **Tamaño `subtitulo` 28/32** (ronda 2: ya está en `tokens.md` y `tailwind.config.js`). Lo usan los h2 y el nombre del tour en tarjetas, con tope 1,5x.
2. **Brasa en el chat.** La acción principal del Asistente es "Enviar" (brasa). El "Reservar" de la tarjeta es secundario (contorno carbón) para no tener dos botones brasa en la misma vista.
3. **Selección con carbón.** La salida elegida y el idioma activo se rellenan de carbón (DESIGN.md lo permite para estados seleccionados) y además dicen "Elegida" o llevan borde de 2 px: no dependen solo del color.
4. **Pestañas con tope 1,2x.** Con texto al 200 % las etiquetas no entran en 93 px por pestaña. En la app hace falta `maxFontSizeMultiplier={1.2}` en esas etiquetas (como hace iOS).
5. **Filtros en una hoja inferior** (ronda 2), con los 4 selectores, "Aplicar filtros" (el único brasa de esa vista) y "Quitar filtros". Fondo atenuado de un color plano, sin blur.
6. **Operador sin tabs de día.** Se listan los 7 días seguidos; es una pantalla larga.
7. **Placeholders cortos.** Los campos de una línea no hacen salto de línea, por eso "Canopy, termales…" y "Escribí tu pregunta". Con texto al 200 % el botón Enviar baja a su propia línea.
8. **Con texto grande la barra del asistente ocupa 40 a 50 % de la pantalla.** Es el costo de tener el campo y las pestañas fijos; si molesta, el campo puede quedar en el flujo.
9. **Fotos:** todas con la imagen real del repo web. El plano dice que `placeholder-tour.jpg` es solo para `imagen_url` nulo (paso 8).

## Textos que faltan en `src/i18n/es.json` (propuestos en voseo)

Tabla completa con inglés en `textos-nuevos.md`. Español:

- `Tabs.explorar`: Explorar
- `Tabs.reservas`: Mis reservas
- `Tabs.asistente`: Asistente
- `Tabs.operador`: Operador
- `Explorar.titulo`: Tours en Guanacaste
- `Explorar.deposito`: Pagás un depósito en línea y el resto en el lugar
- `Explorar.buscar`: Buscar tour
- `Explorar.buscarEjemplo`: Canopy, termales…
- `Explorar.filtros`: Filtros
- `Explorar.cantidad`: {n} tours (con plural)
- `Filtros.negocio`: Negocio
- `Filtros.todos`: Todos
- `Filtros.fecha`: Fecha con cupo
- `Filtros.cualquiera`: Cualquiera
- `Filtros.precio`: Precio máximo
- `Filtros.duracion`: Duración
- `Tour.precio`: Precio
- `Tour.duracion`: Duración
- `Tour.deposito`: Depósito del {pct} % ahora; el resto, en el lugar.
- `Tour.cancelacion`: Cancelación con reembolso hasta {horas} horas antes de la salida.
- `Tour.salidas`: Elegí una salida
- `Tour.cupos`: {n} cupos libres (con plural)
- `Tour.elegida`: Elegida
- `Tour.agotada`: Agotada
- `Reserva.cantPersonas`: {n} personas (con plural)
- `Reserva.avisoPrueba`: Modo de prueba: no se cobra dinero real. En la página de pago usá la tarjeta 4242 4242 4242 4242, cualquier fecha futura y cualquier CVC.
- `Asistente.saludo`: Hola, soy el asistente de PuraReserva. Preguntame por tours, horarios y cómo llegar.
- `Asistente.sugerencias`: Sugerencias
- `Asistente.sugerencia1`: ¿Qué tours hay mañana?
- `Asistente.sugerencia2`: ¿Cómo llego a Tamarindo?
- `Asistente.mensaje`: Mensaje
- `Asistente.placeholder`: Escribí tu pregunta
- `Asistente.enviar`: Enviar
- `Operador.proximos`: Próximos 7 días
- `Operador.verReservas`: Ver reservas
- `Operador.cerrarSesion`: Cerrar sesión
- `Operador.ocupados`: {ocupados} de {cupo} ocupados

## Ronda 2 de cambios

1. **Cupos coherentes.** El 23 dic en Tour ahora muestra 8:00 Agotada, 10:30 con 3 cupos libres y 13:00 con 12. El script compara las 6 salidas de Canopy contra Operador (ver verificación 7).
2. **Interlineado.** `titulo` 40/44, `subtitulo` 28/32 y `display-movil` 52/56 en `tokens.md`, `tailwind.config.js` y `maqueta.css`. 8 px entre "Panel del operador" y el título.
3. **Explorar.** Buscador y botón "Filtros" en la misma fila (el campo de búsqueda tiene su etiqueta solo para lector de pantalla). Los 4 filtros están en una hoja inferior. Al 100 % se ven el nombre y el precio del primer tour sin desplazarse. Capturas `01b-*` con la hoja abierta.
4. **Ajustes.** Enlace "Ajustes" de texto arriba a la derecha de Explorar, 44 x 44 como mínimo. Falta anotarlo en la sección 9 de CLAUDE.md (no se tocó en esta ronda).
5. **Banner sin conexión.** Va arriba de todo: la barra de estado (zona segura) y el aviso forman el banner, como `BannerSinConexion` en `app/_layout.tsx`, y el título de la pantalla empieza debajo sin repetir la zona segura. Igual que en la app, el aviso no tiene margen lateral.
6. **Asistente.** Tarjeta compacta con miniatura 4:3 de 104 px a la izquierda y nombre, negocio, precio y duración (en líneas separadas) a la derecha. "Reservar" sigue secundario y se ve al 100 % sin desplazarse.
7. **Reservar.** Fecha "mar, 22 dic, 10:30" (formato de `formatearCorto`). En todas las filas etiqueta/valor, si el valor baja de línea queda a la izquierda (`justify-content: space-between` con valor solo en su línea); si cabe, va a la derecha.
8. **Operador.** "N de M ocupados" siempre en una segunda línea debajo de "hora · tour", y la barra debajo.
9. **Al 200 %.** Botones − y + cuadrados (ancho y alto de 2,75 rem), "Reservar" y "Enviar" a todo el ancho, y precio y duración en líneas separadas sin el punto.

Decisiones que se mantienen: "Reservar" del asistente secundario, salida elegida en carbón, fotos reales y pestañas con `maxFontSizeMultiplier` 1,2.

### Diferencias con DESIGN.md

DESIGN.md usa interlineado 0,92 en display. Acá es 52/56 (display móvil) y 40/44 (título) porque las tildes de las mayúsculas Big Shoulders se cortaban, y se suma `subtitulo` 28/32. Cuando DESIGN.md y `tokens.md` difieren manda DESIGN.md, salvo estas excepciones aprobadas por Frander.

### Textos de la ronda 2

8 claves nuevas en `textos-nuevos-ronda-2.md`: `Ajustes.acceso`, `Filtros.cerrar`, `Filtros.aplicar`, `Filtros.quitar`, `Filtros.precioHasta`, `Filtros.duracionCorta`, `Filtros.duracionMedia`, `Filtros.duracionLarga`. `Tour.cancelacion` pasó a usar plural con caso 0 (ver `textos-nuevos.md`).

## Aprobación

Aprobado por Frander: 2026-12-21
