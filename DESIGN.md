# DESIGN.md — comprobante-cr

Este archivo manda sobre cualquier valor visual por defecto del blueprint, de una skill o de una plantilla. Si una skill sugiere algo que contradice este documento, gana este documento.

## 1. Objetivo

El sitio no puede parecer hecho por IA ni salido de una plantilla. Es una de las razones principales por las que este proyecto existe: diferenciarse. Un reclutador o un desarrollador que lo abra tiene que sentir que alguien tomó decisiones de diseño a propósito.

La prueba: si una captura de la pantalla principal se puede confundir con la de cualquier SaaS genérico de 2026, el diseño falló.

## 2. Concepto: la hoja de revisión

La pantalla funciona como una hoja revisada por un corrector de pruebas de imprenta.

- El XML es el documento. Ocupa el centro, en tipografía mono, con números de línea, como una hoja impresa.
- Los hallazgos son anotaciones al margen. Cada una se alinea con su línea y se conecta a ella con un trazo fino. Las de error van en rojo corrector; las advertencias, en ámbar.
- El resultado general es un sello discreto en la esquina del documento: "SIN ERRORES", o "3 ERRORES · 1 ADVERTENCIA". Sin rotaciones exageradas ni texturas falsas.
- La página de reglas se lee como un reglamento: numerada, con referencias al Anexo y sin tarjetas decorativas.

Todo el sitio comparte esa lógica: papel, tinta, regla fina y marca de corrección.

## 3. Prohibido (señales de diseño hecho por IA)

Antes de dar por terminada cualquier pantalla, revisar que no tenga ninguna de estas:

1. Gradientes violeta, azul o arcoíris, en fondos, botones o texto.
2. Hero centrado con titular gigante, subtítulo y dos botones ("Empezar" / "Ver demo").
3. Grilla de tres tarjetas con un ícono dentro de un cuadrado redondeado y un texto corto debajo.
4. Glassmorphism, blur de fondo, brillos o resplandores.
5. Emojis en la interfaz o en los textos.
6. Sombras difusas grandes en todo y esquinas `rounded-2xl` o más en cada elemento.
7. Inter, Poppins o Montserrat como tipografía principal.
8. Textos de marketing vacíos: "Potenciá tu facturación", "La solución definitiva", "Simple, rápido y seguro".
9. Ilustraciones 3D genéricas, blobs, fondos con formas abstractas o patrones de puntos.
10. Badges de "Nuevo", "Beta" o "IA" sin necesidad.
11. Contadores animados, testimonios o logos de clientes inventados.
12. Modo oscuro neón o fondos negros con acentos fluorescentes.
13. Íconos decorativos en cada título o cada botón.
14. Animaciones al hacer scroll, parallax o elementos que entran volando.
15. Un landing antes de la herramienta. La herramienta es la página principal.

## 4. Paleta

| Variable | Valor | Uso |
|---|---|---|
| `--color-papel` | `#FAFAF7` | Fondo general |
| `--color-hoja` | `#FFFFFF` | Fondo del documento XML |
| `--color-tinta` | `#1C1B19` | Texto principal |
| `--color-gris` | `#6B6A65` | Texto secundario, números de línea |
| `--color-linea` | `#E4E2DC` | Reglas finas, bordes |
| `--color-acento` | `#1F5F8B` | Enlaces, foco, botón principal |
| `--color-corrector` | `#B42318` | Errores, marcas de corrección |
| `--color-advertencia` | `#B54708` | Advertencias |
| `--color-ok` | `#067647` | Sello sin errores |

- Un solo color de acento. El rojo corrector se usa solo para errores, nunca como decoración.
- Contraste AA mínimo para todo texto. Verificarlo.
- Sin modo oscuro en el MVP. Si se agrega después, es "papel de noche" (fondos cálidos oscuros), no negro con neón.

## 5. Tipografía

- Texto: IBM Plex Sans. Pesos 400, 500 y 600. Nada más grueso.
- Datos, XML, ids de regla, números: IBM Plex Mono, con cifras tabulares.
- Escala corta: 13, 14, 16, 20 y 28 px. El título más grande del sitio no supera 28 px. La jerarquía se logra con peso, espacio y reglas finas, no con tamaño.
- Etiquetas pequeñas en versalitas o mayúsculas con espaciado de 0,04 em, como en un formulario impreso.
- Cargar con `next/font` y `display: swap`.

## 6. Composición

- Página principal = herramienta. Encabezado delgado de una línea: nombre, conjunto de reglas vigente (`4.4-2026-05`) y enlaces a Reglas y Acerca.
- Escritorio (desde 1024 px): documento al centro y margen de anotaciones a la derecha, de unos 360 px. Columna izquierda estrecha con los ejemplos y el botón Validar.
- Móvil (375 px): documento arriba, anotaciones debajo como lista numerada que remite a la línea ("L. 12"). Botón Validar fijo abajo.
- Grilla de 8 px. Bordes de 1 px. Radios de 2 a 4 px como máximo.
- Sin sombras, salvo una sombra muy leve en la hoja del documento para separarla del papel.
- Los números de regla y de línea alinean en columnas, como en un formulario.

## 7. Componentes

- **Documento XML:** CodeMirror con tema propio (sin el tema por defecto). Fondo hoja, números de línea en gris, la línea con error lleva una barra roja de 2 px a la izquierda y un subrayado ondulado en el fragmento, si se puede ubicar.
- **Anotación (hallazgo):** id en mono (`CLAVE-FECHA`), mensaje en una línea, "Cómo corregir" debajo y la referencia al Anexo en gris pequeño. Al pasar el cursor o enfocarla, se resalta su línea y el trazo que las une.
- **Sello de resultado:** rectángulo con borde doble fino, texto en mayúsculas mono, color según el resultado. Aparece una sola vez por validación.
- **Botones:** rectangulares, borde de 1 px, texto en peso 500. El principal va relleno de acento. Sin íconos, salvo que el texto no alcance.
- **Selector de ejemplos:** lista de texto con el tipo de comprobante en mono a la izquierda ("01", "03"), no tarjetas.
- **Estados vacíos:** una frase útil y los ejemplos. Sin ilustración.

## 8. Movimiento

Seguir los principios de la skill de Emil Kowalski: pocas animaciones, cortas y con propósito.

- Duración: entre 120 y 200 ms. Nada más largo.
- Curva: ease-out. Sin rebotes ni resortes visibles.
- Las anotaciones aparecen con un desfase de 30 ms entre una y otra, con opacidad y un desplazamiento de 4 px.
- El resaltado de línea cambia el fondo con una transición de 150 ms.
- El sello aparece con opacidad y una escala de 0,98 a 1.
- Nada se anima al hacer scroll.
- Con `prefers-reduced-motion`, se quitan desplazamientos y escalas y queda solo la opacidad.

## 9. Voz y textos

- Español de Costa Rica, en usted: "Pegue el XML", "Revise la clave".
- Frases cortas y concretas. Cada texto dice qué pasa o qué hacer.
- Prohibido el tono de marketing. El sitio describe, no vende.
- Los mensajes de error dicen el valor encontrado y el esperado.
- Términos de Hacienda tal como aparecen en el Anexo (FechaEmision, NumeroConsecutivo), en mono.

## 10. Cómo se verifica

1. Recorrer la lista de la sección 3 pantalla por pantalla. Cero incumplimientos.
2. Pasar la revisión de las skills de diseño instaladas (dirección de arte, pulido y animación) y aplicar lo que no contradiga este documento.
3. Capturas con Playwright en 375×812 y 1440×900 de las cuatro rutas, guardadas en `web/tests/capturas/`.
4. Prueba de la captura: mostrar la pantalla principal junto a dos SaaS genéricos. Si no se distingue a primera vista, se rediseña.
5. axe sin violaciones serias o críticas.
