# Accesibilidad (paso 15)

Repaso de todas las pantallas contra la sección 10 de `CLAUDE.md`. Lo que se pudo comprobar en Jest está comprobado; lo que necesita un teléfono está en el checklist del final. VoiceOver ya se probó a mano en un iPhone (ver "Prueba manual con VoiceOver"); texto grande real y "Reducir movimiento" real siguen sin comprobarse.

## Qué se revisó

Pantallas: Explorar (con la hoja de filtros), Negocio, Tour, Reservar (`ReservaForm`, `AvisoPrueba`), Mis reservas, Detalle de reserva (`CancelarReserva`), Asistente (`Mensaje`, `TarjetaTourChat`, `BotonReservaChat`, entrada), Operador con y sin sesión (`LoginForm`, `AgendaDia`, `OcupacionBar`), Reservas del operador (`ReservaFila`), Ajustes y `+not-found`. Componentes `ui`: `Boton`, `Campo`, `Tarjeta`, `Badge`, `Aviso`, `Vacio`, `Cargando`, `ErrorCarga`.

Ya estaba bien (no se tocó): `accessibilityRole` y etiqueta en botones, enlaces y radios; `TourCard`, `TarjetaReserva` y `TarjetaTourChat` como una sola unidad; `Badge` con texto; `maxFontSizeMultiplier={1.5}` en los 19 títulos display y `1.2` en las pestañas (ningún `allowFontScaling={false}`); objetivos de 44 px (`min-h-[44px]`, botones de personas de 44 x 44, `hitSlop` en `Boton`); esqueletos de carga estáticos.

## Hallazgos y arreglos

| #   | Qué estaba mal                                                                                                                                               | Dónde                                                                   | Qué se cambió                                                                                                                                                                                                                                                                                                             |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Sin anillo de foco visible de 2 px (pendiente anotado). Había `focus:border-carbon`, que cambia el color pero no el grosor.                                  | `src/components/ui/Campo.tsx`                                           | Estado de foco real (`onFocus`/`onBlur`, que además se siguen pasando al padre). Con foco el borde pasa de 1 a 2 px (carbón; en error sigue rojo) y el relleno baja 1 px, así el texto no se mueve. El ancho va en `style` y no en clases de NativeWind para no cambiar clases con el campo enfocado. Sin colores nuevos. |
| 2   | La etiqueta visible del campo se leía y después el campo decía la misma etiqueta: dos veces.                                                                 | `Campo`, y el texto de cada campo de la hoja de filtros (`Filtros.tsx`) | El texto visible queda fuera del lector (`accessibilityElementsHidden` + `importantForAccessibility="no-hide-descendants"`); el control ya se nombra.                                                                                                                                                                     |
| 3   | El error de un campo estaba en la pista (`accessibilityHint`) y además como texto de alerta: se leía dos veces.                                              | `Campo`                                                                 | La pista ya no lleva el error. El error se lee como texto, justo después del campo, una sola vez. Las pistas se pueden desactivar en VoiceOver; el texto no.                                                                                                                                                              |
| 4   | Al enviar con errores en "Personas" el foco del lector iba a una `View` sin `accessible`, que no hace nada.                                                  | `ReservaForm.tsx`                                                       | El foco va al valor ("2 personas"), que sí es un elemento accesible.                                                                                                                                                                                                                                                      |
| 5   | En iOS el rol `alert` no anuncia nada: el aviso de error definitivo (`STRIPE_ERROR`, `LIMITE`, "no se guardó", etc.) aparecía sin que el lector se enterara. | `ReservaForm.tsx`                                                       | Un `useEffect` anuncia el aviso de la barra de pago una vez cuando aparece (solo `error` y `aviso`; el informativo "pago abierto" no, porque el navegador ya tiene el foco). Misma función `anunciar` (en cola en iOS) que los errores de campo.                                                                          |
| 6   | Las imágenes decorativas solo tenían `accessible={false}`: en Android seguían en el árbol.                                                                   | `TourCard`, `TarjetaTourChat`, Tour, Negocio                            | Se agregó `accessibilityElementsHidden` e `importantForAccessibility="no-hide-descendants"`. Las 4 imágenes de la app son decorativas (el nombre del tour va en el texto), así que ninguna lleva etiqueta.                                                                                                                |
| 7   | "Escribiendo…" se decía dos veces en Android: `announceForAccessibility` desde la pantalla y la región viva del componente.                                  | `Escribiendo.tsx`                                                       | Se quitó `accessibilityLiveRegion`. La pantalla lo anuncia una vez (`submitted`).                                                                                                                                                                                                                                         |
| 8   | En la agenda del operador la ocupación se leía dos veces: el texto "7 de 12 ocupados" y la barra con el mismo texto.                                         | `AgendaDia.tsx`                                                         | Cada salida es una sola unidad: "8:00, Canopy en el Rincón, 7 de 12 ocupados", y la barra queda oculta al lector dentro de la fila (`soloVisual`: `accessibilityElementsHidden`, `importantForAccessibility="no-hide-descendants"` y `aria-hidden`).                                                                      |
| 9   | La hoja de filtros se deslizaba aunque estuviera activo "Reducir movimiento".                                                                                | `Filtros.tsx`                                                           | `animationType` pasa a `none` con "Reducir movimiento".                                                                                                                                                                                                                                                                   |
| 10  | Las pantallas se empujaban con animación aunque estuviera activo "Reducir movimiento".                                                                       | `app/_layout.tsx`                                                       | `Stack` con `animation: 'none'` con "Reducir movimiento".                                                                                                                                                                                                                                                                 |
| 11  | El scroll al primer campo con error era animado con "Reducir movimiento".                                                                                    | `ReservaForm.tsx`                                                       | `scrollTo({ animated: !reducirMovimiento })`.                                                                                                                                                                                                                                                                             |
| 12  | "Mostrar/Ocultar contraseña" tenía 44 px de alto pero ningún ancho mínimo.                                                                                   | `LoginForm.tsx`                                                         | `min-w-[44px]`.                                                                                                                                                                                                                                                                                                           |

Hook nuevo: `src/hooks/useReducirMovimiento.ts` (`AccessibilityInfo.isReduceMotionEnabled` + evento `reduceMotionChanged`).

### Decisión: un solo mecanismo de anuncio en `ReservaForm`

- Los errores de campo se anuncian **juntos, una vez**, con `announceForAccessibility` (`Revisá: nombre, correo`) y el foco va al primer campo con error (`TextInput.focus()`, o el foco del lector en el valor de personas).
- Los `Campo` del formulario van con `anunciarError={false}`: no anuncian por su cuenta.
- El texto de error de cada campo queda como texto normal (sin `accessibilityHint` con el mismo texto), así que el lector lo dice solo si la persona avanza hasta él.
- Los avisos de la barra de pago (errores definitivos) se anuncian **una vez** cuando aparecen con el mismo `anunciar`. El rol `alert` se deja porque en Android y en la web sí cuenta, pero no se confía en él para iOS.
- `LoginForm` ya funcionaba igual (un anuncio, foco al primero).

### Decisiones que no son un arreglo

- La pantalla **Ajustes** se construyó después del paso 15 (sección 9 del plano): idioma es/en como grupo de radios con el estado "seleccionado", aviso de modo de prueba (`AvisoPrueba`), versión de la app y, solo con `__DEV__`, el botón de depuración del recordatorio. Va sin encabezado nativo y con un solo título (fila "Volver" propia, como tour y negocio): ya no se dice dos veces. Tokens del diseño (NativeWind) y objetivos de 44 px.
- El feedback de presión de `Boton` (escala 0,97 en 150 ms) se deja con "Reducir movimiento": es respuesta al toque, no animación de entrada (`design/tokens.md`).
- Los avisos de `tour` ("sin cupo", llegan con la navegación) y de `reservar` ("salida no disponible") siguen sin anuncio propio: aparecen junto con la pantalla nueva y VoiceOver lee primero la pantalla. Si en el iPhone se nota que no se lee, se agrega `anunciar` ahí.
- Transiciones de las pestañas: son instantáneas (sin animación), no hace falta tocarlas.

## Pruebas nuevas

Ayuda compartida: `tests/ayudas/accesibilidad.ts` (`expectAccesible(screen)`). Recorre el árbol y falla si encuentra:

- un botón, enlace, radio u otro control con rol, o un `TextInput`, sin `accessibilityLabel` (o `aria-label`);
- un elemento tocable sin `accessibilityRole`;
- una imagen con etiqueta que no sea accesible, o una imagen sin etiqueta que no esté oculta al lector (`accessible={false}` + `accessibilityElementsHidden` + `importantForAccessibility="no-hide-descendants"`).

También falla si un control con rol interactivo está fuera del lector (`accessible={false}`; los nodos sin rol, como el fondo de la hoja de filtros, no cuentan) y si no encontró ningún control ni imagen que revisar (pantalla vacía o solo esqueleto). No revisa lo que ya está oculto al lector. Sus propias pruebas negativas están en `tests/componentes/AyudaAccesibilidad.test.tsx`. Se verificó con mutaciones (se sacó la etiqueta de `Boton`, de `Campo` y del botón de cada campo de filtros, el rol de `Tarjeta` y los atributos de ocultar de `TourCard`: las pruebas fallaron con el elemento nombrado; se revirtió todo).

Una prueba por pantalla (se agregó un caso en el archivo de cada una): Explorar (también con la hoja de filtros abierta y un campo desplegado), Negocio, Tour, Reservar, Mis reservas, Detalle de reserva, Asistente (vacío y con tarjeta de tour), Operador sin sesión, Operador con sesión, Reservas del operador, Ajustes y no encontrada (`tests/componentes/AjustesYNoEncontrada.test.tsx`).

Además:

- `Campo`: anillo de foco (1 px a 2 px y relleno que compensa, color carbón o error, deshabilitado sin anillo, `onFocus`/`onBlur` del padre) y etiqueta fuera del lector.
- `ReservaForm`: con todo vacío hay un solo anuncio con la lista, foco al primero y ningún `Campo` anuncia por su cuenta; error solo de personas: foco del lector al valor y sin foco de teclado; `STRIPE_ERROR` y `LIMITE` se anuncian una vez y no se repiten al volver a dibujar; al pasar a "confirmada" se anuncia "Reserva confirmada" (`Reserva.confirmadaTitulo`) una sola vez, también sin repetirse al volver a dibujar.
- `Ajustes` (`tests/componentes/AjustesYNoEncontrada.test.tsx`): un solo encabezado, grupo de radios con "seleccionado", el cambio de idioma se ve al instante en Ajustes y en otra pantalla que lee el idioma, se guarda en `pr.idioma` (y si guardar falla igual cambia), versión y `expectAccesible`.
- `tests/componentes/MovimientoYLector.test.tsx`: hook `useReducirMovimiento`, hoja de filtros (`slide` y `none`), texto de campo fuera del lector, `Escribiendo` sin región viva y unidad de salida en la agenda.

## Prueba manual con VoiceOver

Frander hizo la prueba manual con VoiceOver en su iPhone. Este documento no registra el resultado punto por punto: los puntos de VoiceOver del checklist de más abajo no se marcaron uno por uno.

## Lo que NO se pudo verificar sin teléfono

- Que el anillo de 2 px se vea bien en el iPhone y que el campo no tenga un salto visible al enfocar.
- Texto grande real: las pantallas se diseñaron para que los textos pasen a varias líneas, pero el corte real se ve solo con "Tamaños más grandes". Las 4 capturas pedidas en el plano (`design/capturas/accesibilidad/`) no se sacaron.
- "Reducir movimiento" real: que `Stack` y la hoja de filtros cambien sin animación.
- TalkBack (Android): no hay teléfono Android (ver Límites del plano).
- Objetivos de 44 px medidos: Jest no calcula el layout; están garantizados por las clases (`min-h-[44px]`, `h-[44px] w-[44px]`) y `hitSlop`.

## Checklist para el iPhone (unos 15 minutos)

La prueba de VoiceOver ya se hizo (ver arriba); la sección **VoiceOver** queda como guía para repetirla, y el resto (texto grande, "Reducir movimiento", anillo de foco) sigue pendiente.

Antes: Ajustes > Accesibilidad > VoiceOver (o triple clic del botón lateral). Deslizá a la derecha para ir al siguiente elemento, doble toque para activar.

**VoiceOver**

1. Explorar: se lee "Explorar", el texto del depósito, el buscador ("Buscar tour"), "Filtros", el conteo y cada tour como una sola frase ("<tour>, <negocio>, <precio> por persona, <duración>"). La foto no se lee. "Ajustes" arriba a la derecha dice "enlace".
2. Filtros: cada campo se lee una sola vez ("Negocio, Todos, botón"), sin que antes diga "Negocio" suelto. Al abrirlo las opciones dicen "seleccionado" donde corresponde. Con el fondo gris detrás no se puede navegar.
3. Tour: la foto no se lee. Se lee el nombre como encabezado; cada salida como "<hora>, <N cupos libres>" (radio); "Reservar" avisa que falta elegir una salida mientras no haya una.
4. Reservar: enviá el formulario vacío. Tiene que decir una sola vez "Revisá: nombre, correo, teléfono" y el foco queda en Nombre. Después, hacia adelante, el error se lee una vez como texto.
5. Reservar sin conexión (modo avión antes de abrir la pantalla): el botón dice que está deshabilitado y el motivo se lee. Si podés provocar un error de pago, el aviso rojo se anuncia solo, una vez.
6. Mis reservas: cada reserva se lee de corrido, empezando por el estado ("Confirmada. <tour>, <negocio>, <fecha>, N personas"). En el detalle, el estado se lee con palabras, y "Cancelar reserva" abre el diálogo y dice si habrá reembolso.
7. Asistente: enviá "¿Qué tours hay mañana?". Dice "Escribiendo" una sola vez, después la respuesta; las tarjetas se leen enteras y se pueden abrir. Si llega al límite, se anuncia el límite una vez.
8. Operador: entrá con `dueno1@test.com`. Cada salida de la agenda se lee de corrido ("8:00, <tour>, 7 de 12 ocupados"), sin repetir la ocupación. Sin sesión, mandá el login vacío: un solo aviso y el foco en el correo.

9. Ajustes (arriba a la derecha en Explorar): se lee "Ajustes" una sola vez como encabezado. "Idioma" se lee como texto y después "Español" y "English", y el activo dice "seleccionado". Tocá "English": todo pasa a inglés al instante (Ajustes, el aviso de prueba, la versión, y al volver, Explorar y las pestañas de abajo) sin reiniciar. Cerrá la app del todo y abrila: sigue en inglés.
10. Reservar, pago confirmado: pagá con 4242 y volvé a la app. VoiceOver dice "Reserva confirmada" una vez al aparecer la pantalla. En la primera reserva el permiso de notificaciones puede aparecer casi a la vez y tapar el anuncio, y el aviso local ("Reserva confirmada: <tour>…") suena parecido: probá también una segunda reserva, con el permiso ya dado.

**Texto grande**

Ajustes > Accesibilidad > Pantalla y tamaño de texto > Texto más grande > activá "Tamaños de accesibilidad más grandes" y subí el control al máximo. Volvé a abrir la app y mirá que nada se corte en Explorar, Tour, Reservar, Mis reservas y Ajustes:

- Los títulos en mayúsculas se agrandan hasta un tope (1,5 veces) y pasan a varias líneas sin cortarse. Las pestañas de abajo (tope 1,2) siguen entrando.
- En la tarjeta del tour, precio y duración pasan a líneas separadas. La barra de abajo del tour tiene el botón "Reservar" a todo el ancho.
- Los campos del formulario crecen; la barra de pago queda visible. Sacá una captura de cada pantalla para `design/capturas/accesibilidad/`.

**Reducir movimiento**

Ajustes > Accesibilidad > Movimiento > "Reducir movimiento" activado:

- Abrir un tour, la reserva o "Ajustes" cambia de pantalla sin deslizar.
- "Filtros" aparece sin subir desde abajo.
- Al enviar un formulario con errores, la pantalla salta al primer campo sin desplazarse suavemente.

**Anillo de foco (con teclado físico o al tocar un campo)**

Tocá un campo del formulario: el borde se engrosa a 2 px en carbón (rojo si tiene error) y el texto no se mueve. Al salir vuelve a 1 px.
