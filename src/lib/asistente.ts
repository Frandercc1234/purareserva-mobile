// Asistente de IA (paso 13). Lógica pura del chat: transporte hacia /api/asistente, lectura de
// los errores del servidor y de las partes de cada mensaje. Los tipos de las herramientas
// copian lo que devuelve purareserva/src/lib/asistente/herramientas.ts (buscar_tours y
// preparar_reserva); las partes se validan con zod porque llegan de la red.
import { DefaultChatTransport, type UIMessage } from 'ai';
import { fetch as expoFetch } from 'expo/fetch';
import { z } from 'zod';
import { rutaDesdeEnlaceWeb } from '@/lib/enlaces';
import { idiomaActual } from '@/lib/i18n';

/** Largo máximo de un mensaje del usuario (el servidor rechaza más de 500). */
export const MAX_CARACTERES = 500;

export type ErrorChat =
  { tipo: 'limite'; whatsapp: string | null } | { tipo: 'no-disponible' };

/**
 * Transporte hacia `POST {sitio}/api/asistente` con `{ locale, contexto }`. El idioma se lee
 * en cada pedido. La pestaña no está ligada a un negocio ni a un tour: `contexto` va vacío.
 * `fetch` se puede cambiar solo en las pruebas.
 */
export function crearTransporte(
  sitio: string = process.env.EXPO_PUBLIC_SITIO_URL ?? '',
  fetchImpl: typeof globalThis.fetch = expoFetch as unknown as typeof globalThis.fetch,
) {
  return new DefaultChatTransport<UIMessage>({
    api: `${sitio.replace(/\/+$/, '')}/api/asistente`,
    fetch: fetchImpl,
    body: () => ({ locale: idiomaActual(), contexto: {} }),
  });
}

/**
 * Interpreta el error del chat. Ante una respuesta que no es 2xx, el transporte lanza un
 * `Error` con el cuerpo como mensaje: `{"error":"LIMITE","whatsapp":…}` (429). Todo lo demás
 * (503 NO_DISPONIBLE, 500, red caída) se avisa como "no disponible", igual que la web.
 */
export function interpretarError(
  error: Error | null | undefined,
): ErrorChat | null {
  if (!error) return null;
  try {
    const cuerpo = JSON.parse(error.message) as {
      error?: unknown;
      whatsapp?: unknown;
    };
    if (cuerpo.error === 'LIMITE') {
      const w = cuerpo.whatsapp;
      return {
        tipo: 'limite',
        whatsapp: typeof w === 'string' && /\d/.test(w) ? w : null,
      };
    }
  } catch {
    // No era JSON: error de red o del servidor.
  }
  return { tipo: 'no-disponible' };
}

// Salida de buscar_tours (TourParaChat de la web).
const tourSchema = z.object({
  tour: z.string(),
  negocio: z.string(),
  precio_texto: z.string(),
  duracion_texto: z.string(),
  url: z.string(),
  imagen_url: z.string(),
  salidas: z.array(
    z.object({
      id: z.string(),
      fecha_hora_texto: z.string(),
      cupos: z.number(),
    }),
  ),
});
export type TourParaChat = z.infer<typeof tourSchema>;

// Salida de preparar_reserva (ResultadoReserva de la web); solo importa el caso ok.
const reservaListaSchema = z.object({
  ok: z.literal(true),
  url: z.string(),
  resumen: z.string(),
});

export type BloqueMensaje =
  | { tipo: 'texto'; texto: string }
  | { tipo: 'tour'; clave: string; tour: TourParaChat }
  | { tipo: 'reserva'; clave: string; url: string; resumen: string };

type Parte = { type: string; state?: string; output?: unknown; text?: string };

/**
 * Partes de un mensaje del asistente, en orden: texto, tarjetas de `buscar_tours` y el botón
 * de `preparar_reserva`. Un tour sale una sola vez por mensaje aunque se haya buscado dos
 * veces. Las partes sin resultado todavía, o con un resultado raro, se ignoran.
 */
export function bloquesDelMensaje(mensaje: UIMessage): BloqueMensaje[] {
  const bloques: BloqueMensaje[] = [];
  const yaMostrados = new Set<string>();
  mensaje.parts.forEach((p, i) => {
    const parte = p as Parte;
    if (parte.type === 'text') {
      const texto = limpiarTextoAsistente(parte.text ?? '');
      if (texto) bloques.push({ tipo: 'texto', texto });
      return;
    }
    if (parte.state !== 'output-available') return;
    if (parte.type === 'tool-buscar_tours') {
      const salida = z
        .object({ tours: z.array(tourSchema) })
        .safeParse(parte.output);
      if (!salida.success) return;
      for (const tour of salida.data.tours) {
        if (yaMostrados.has(tour.url)) continue;
        yaMostrados.add(tour.url);
        bloques.push({ tipo: 'tour', clave: `tour-${i}-${tour.url}`, tour });
      }
    } else if (parte.type === 'tool-preparar_reserva') {
      const salida = reservaListaSchema.safeParse(parte.output);
      // Un enlace que no encaja en la app (ruta `/`) no ofrece botón: no cuenta como visible.
      if (salida.success && rutaDesdeEnlaceWeb(salida.data.url) !== '/')
        bloques.push({
          tipo: 'reserva',
          clave: `reserva-${i}`,
          url: salida.data.url,
          resumen: salida.data.resumen,
        });
    }
  });
  return bloques;
}

/** El mensaje trae un `preparar_reserva` que salió bien y con enlace válido (hay botón). */
export function tieneReservaLista(mensaje: UIMessage | undefined): boolean {
  return (
    mensaje?.role === 'assistant' &&
    bloquesDelMensaje(mensaje).some((b) => b.tipo === 'reserva')
  );
}

/** Texto de todas las partes de texto de un mensaje, sin limpiar. */
export function textoDelMensaje(mensaje: UIMessage): string {
  return mensaje.parts.map((p) => (p.type === 'text' ? p.text : '')).join('');
}

/** Texto de las partes de texto sin limpiar, una por línea (para buscar la reserva escrita). */
export function textoCrudoDelMensaje(mensaje: UIMessage): string {
  return mensaje.parts.map((p) => (p.type === 'text' ? p.text : '')).join('\n');
}

/** Quita los bloques de código y los objetos JSON con `salida_id` (copiado de la web). */
export function quitarCodigoYJson(texto: string): string {
  return (
    texto
      // Bloques ``` completos y, mientras se escribe, el que todavía no cerró.
      .replace(/```[\s\S]*?(?:```|$)/g, '')
      // Objetos JSON planos con salida_id (y el que está a medio escribir).
      .replace(/\{[^{}]*salida_id[^{}]*\}/gi, '')
      .replace(/\{[^{}]*$/, (resto) =>
        /salida|personas/i.test(resto) ? '' : resto,
      )
      .replace(/[ \t]+$/gm, '')
      .replace(/\n{3,}/g, '\n\n')
  );
}

/**
 * El asistente no debe escribir enlaces externos (el modelo puede inventarlos): se quita
 * toda URL http, https o www. De los enlaces Markdown queda solo el texto (copiado de la web).
 */
export function quitarUrls(texto: string): string {
  return texto
    .replace(/\[([^\]]*)\]\((?:https?:\/\/|www\.)[^)\s]*\)/gi, '$1')
    .replace(/(?:https?:\/\/|www\.)[^\s)]+/gi, '')
    .replace(/[ \t]+([.,;:!?])/g, '$1')
    .replace(/[ \t]{2,}/g, ' ');
}

/**
 * Texto del asistente listo para mostrar. En la app no hay enlaces dentro del texto: los
 * enlaces Markdown a rutas de la web quedan como su texto y las rutas sueltas se quitan
 * (el camino a un tour son las tarjetas y el botón Reservar).
 */
export function limpiarTextoAsistente(texto: string): string {
  return quitarUrls(quitarCodigoYJson(texto))
    .replace(/\[([^\]]+)\]\(\/[^)\s]*\)/g, '$1')
    .replace(/\/(?:es|en)\/[\w\-/?=&%.]+/g, '')
    .replace(/[ \t]+([.,;:!?])/g, '$1')
    .trim();
}
