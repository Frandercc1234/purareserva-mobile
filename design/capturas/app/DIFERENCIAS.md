# Diferencias entre las capturas de la app (paso 8) y la maqueta aprobada

Las capturas salen de la **versión web de Expo** (`npm run capturas:app`) a 375 x 812, factor 2, con los datos reales de producción. Se comparan con `design/capturas/maqueta/`. Lo que la versión web no puede mostrar (zona segura del iPhone, texto grande del sistema, VoiceOver) se prueba en el iPhone con Expo Go.

| Pantalla | Captura | Diferencia con la maqueta |
| --- | --- | --- |
| Todas | todas | La maqueta dibuja la barra de estado ("9:41") y el indicador de inicio del iPhone. La versión web no tiene zona segura, así que arriba el contenido empieza más alto y abajo no hay margen del indicador. En el teléfono la zona segura la pone `useSafeAreaInsets` (arriba, una sola vez; abajo, la barra de pestañas o `BarraReserva`). |
| Explorar | `01-explorar` | Igual a `01-explorar` de la maqueta: Ajustes arriba a la derecha, título, subtítulo, buscador y "Filtros", "4 tours" y la primera tarjeta con nombre y precio visibles sin desplazarse. |
| Hoja de filtros | `02-explorar-filtros` | Los campos son botones que despliegan sus opciones **en la misma hoja** (la maqueta usaba `<select>`). Ver `02b`: el campo abierto muestra "Cualquiera" (elegida, en carbón) y las tres opciones de precio. La hoja es un `Modal` con scroll; el fondo atenuado es de un solo color. Las opciones de negocio y de fecha salen de los datos reales, no de la maqueta. |
| Explorar filtrada | `02c-explorar-filtrado` | Con dos filtros el botón dice "Filtros (2)" (clave nueva `Explorar.filtrosActivos`); la maqueta solo mostraba "Filtros". El botón crece un poco en ancho. |
| Tour | `03-tour`, `03b`, `03c` | Igual: foto a sangre, bloque carbón con datos y barra fija abajo. Diferencias: (1) el nombre del negocio es un enlace subrayado al detalle del negocio (la maqueta lo mostraba como texto plano; sin el enlace, la pantalla de negocio no tendría cómo abrirse); (2) la salida elegida es la primera con cupo (la maqueta usaba 10:30) y las salidas y cupos son los reales (12 cupos libres, sin agotadas hoy); (3) el selector de personas queda al final de la pantalla, como en la maqueta, y se llega a él con scroll (`03c`). |
| Negocio | `04-negocio` | No tiene maqueta propia: reutiliza el patrón del tour (foto a sangre, bloque carbón con nombre, descripción y WhatsApp, y la lista de `TourCard`). Sin portada propia usa la imagen del primer tour. |
| Texto al 200 % | (no hay captura) | La versión web de React Native no escala con el tamaño de texto del sistema, así que no se puede capturar el 200 %. Está cubierto en el código (`allowFontScaling`, topes de 1,5 y 1,2, `useTextoGrande` para apilar precio y duración y poner el botón Reservar a todo ancho) y se prueba en el iPhone con "Tamaños más grandes". |

## Cosas que no se ven en las capturas

- Banner sin conexión con 16 px a los lados y 8 px abajo, y sin sumar dos veces la zona segura: lo verifican `tests/componentes/BannerSinConexion.test.tsx`.
- Badge con `rounded-[14px]`: no aparece en estas pantallas (se usa desde Mis reservas, paso 10).
