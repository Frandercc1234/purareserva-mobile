# Tokens de diseño (móvil)

Traducción de `DESIGN.md` ("Hierro") a NativeWind v4. Los valores son los mismos que en la web; solo cambia cómo se expresan. La fuente de verdad es `tailwind.config.js`. Si DESIGN.md y este archivo difieren, gana DESIGN.md.

## Colores

| Clase                   | Valor                 | Uso                                                 |
| ----------------------- | --------------------- | --------------------------------------------------- |
| `carbon`                | `#1B1410`             | Tinta, texto, foco y fondos oscuros                 |
| `lena`                  | `#2A2019`             | Segundo nivel oscuro                                |
| `hueso`                 | `#F2EADB`             | Fondo de pantalla                                   |
| `superficie`            | `#FBF8F1`             | Tarjetas, controles, diálogos                       |
| `brasa` / `brasa-hover` | `#E8622A` / `#EA723F` | Solo el botón de acción principal, con texto carbón |
| `cuero`                 | `#C98E52`             | Badges destacados, texto carbón                     |
| `texto-suave`           | `#564A3F`             | Texto secundario sobre hueso o superficie           |
| `hueso-suave`           | `#B6AC9C`             | Texto secundario sobre carbón o leña                |
| `borde`                 | `#D8CBB4`             | Divisores y borde de tarjetas                       |
| `borde-control`         | `#8C7F6B`             | Borde de campos (3:1)                               |
| `exito`                 | `#426D48`             | Estado, con texto blanco                            |
| `aviso`                 | `#8A5822`             | Estado, con texto blanco                            |
| `error`                 | `#B43629`             | Estado y errores, con texto blanco                  |

Los pares de contraste ya están calculados en DESIGN.md (sección Colors). No se agrega ningún color nuevo.

## Tipografía

| Clase                             | Fuente             | Tamaño / interlineado | Nota                                                                       |
| --------------------------------- | ------------------ | --------------------- | -------------------------------------------------------------------------- |
| `font-display text-display-movil` | Big Shoulders 800  | 52 / 56, 0,005 em     | Mayúsculas. `maxFontSizeMultiplier={1.5}`                                  |
| `font-display text-titulo`        | Big Shoulders 800  | 40 / 44, 0,01 em      | Mayúsculas. `maxFontSizeMultiplier={1.5}`                                  |
| `font-display text-subtitulo`     | Big Shoulders 800  | 28 / 32, 0,01 em      | Mayúsculas. h2 y nombre de tour en tarjetas. `maxFontSizeMultiplier={1.5}` |
| `font-body text-cuerpo`           | Hanken Grotesk 400 | 16 / 24               | Texto corrido                                                              |
| `font-body text-chat`             | Hanken Grotesk 400 | 15 / 22               | Asistente                                                                  |
| `font-label text-etiqueta`        | Hanken Grotesk 600 | 14 / 20               | Etiquetas, datos, botones, tabs                                            |

- Big Shoulders en mayúsculas solo en títulos (`uppercase`). Botones, etiquetas y datos van sin mayúsculas forzadas.
- Las fuentes se cargan en `app/_layout.tsx` con `@expo-google-fonts` (`BigShoulders_800ExtraBold`, `HankenGrotesk_400Regular`, `HankenGrotesk_600SemiBold`). Si fallan, la app abre con las del sistema.
- Todo con `allowFontScaling` activo (valor por defecto). Los títulos display (`display-movil`, `titulo` y `subtitulo`) tienen tope de 1,5 y las etiquetas de las pestañas inferiores llevan `maxFontSizeMultiplier={1.2}`: con más no entran en el ancho de cada pestaña.

## Forma y espacio

- Radio: `rounded-control` y `rounded-tarjeta`, 4 px. Excepción: el badge usa `rounded-[14px]` (en una línea se ve igual que una píldora y en dos no queda pesado; el texto no tiene tope de tamaño).
- Espacios: `sm` 8, `md` 16, `lg` 24, `xl` 48 (`p-md`, `gap-sm`, ...).
- Bordes de 1 px. Única sombra: `0 1px 0 rgba(27, 20, 16, 0.08)` en tarjetas. Sin degradados, vidrio ni sombras difusas.
- Objetivo táctil mínimo de 44 px (`min-h-[44px]`) con `hitSlop` en los botones.

## Movimiento

- Solo opacidad y transformaciones, 150 a 320 ms. El botón se achica a 0,97 al presionar.
- Sin animaciones de entrada. El esqueleto de carga es estático, así que respeta "Reducir movimiento".

## Componentes base (`src/components/ui`)

`Boton` (primario, secundario, sobre-oscuro), `Campo`, `Tarjeta`, `Badge`, `Aviso`, `Vacio`, `Cargando`, `ErrorCarga`. Estados: normal, presionado, deshabilitado, error y foco de lector (todos con `accessibilityRole` y etiqueta).

## Diferencias con DESIGN.md y con el plano

- **Interlineado de los títulos (excepción aprobada por Frander).** DESIGN.md usa interlineado 0,92 en display; acá 52/56 y 40/44 porque las tildes de las mayúsculas Big Shoulders se cortaban. El tamaño nuevo `subtitulo` (28/32) no existe en DESIGN.md: es el intermedio que usan los h2 y los nombres de tour en tarjetas. Cuando DESIGN.md y este archivo difieren manda DESIGN.md salvo estas excepciones aprobadas por Frander.
- La skill `expo-native-ui` recomienda estilos en línea y dice que Tailwind no se usa. Aquí manda el plano (sección 4: NativeWind v4), así que los estilos van con clases. La excepción es la sombra de la tarjeta, que usa `boxShadow` en línea.
- DESIGN.md pide voseo ("Pagás"). Los textos reales llegan con i18n en el paso 6; los componentes solo tienen textos por defecto neutros ("Reintentar", "Cargando").

## Banner sin conexión y zona segura (paso 8)

- `BannerSinConexion` va arriba de todo (`app/_layout.tsx`) con 16 px de margen a los lados y 8 px abajo (`px-md pb-sm`). El banner suma él solo la zona segura superior (`paddingTop = top`).
- Las pantallas no repiten esa zona segura cuando el banner está visible: usan `useInsetSuperior()` (`src/hooks/useZonaSegura.ts`), que devuelve 0 sin conexión y `top` con conexión.
- `useTextoGrande()` (misma ruta) detecta `fontScale >= 1,5`: ahí el precio y la duración de `TourCard` van en líneas separadas y el botón Reservar de `BarraReserva` ocupa todo el ancho.
