// Deep links: convierte los enlaces que devuelve el asistente de la web a rutas de la app.
// Formato real de la web (purareserva/src/lib/asistente/herramientas.ts):
//   /{locale}/{negocio}/{tour}?salida=<uuid>&personas=<n>   con locale "es" o "en".

const HOST_PRODUCCION = 'purareserva.vercel.app';
const SLUG = /^[a-z0-9-]+$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_PERSONAS = 50; // tope de reservaSchema

/** Host (sin puerto ni ruta) de una URL http(s), en minúsculas, o null si no es una. */
function hostDe(url: string): string | null {
  const m = /^https?:\/\/([^/?#@\\\s]+)(?=[/?#]|$)/i.exec(url.trim());
  return m ? m[1].toLowerCase() : null;
}

function hostsDelSitio(sitio: string): string[] {
  const propio = hostDe(sitio);
  return propio ? [HOST_PRODUCCION, propio] : [HOST_PRODUCCION];
}

/** Solo conserva `salida` (uuid) y `personas` (entero 1..50); lo inválido se descarta. */
function consultaValida(consulta: string): string {
  const salida: string[] = [];
  const personas: string[] = [];
  for (const par of consulta.split('&')) {
    const i = par.indexOf('=');
    if (i < 0) continue;
    const clave = par.slice(0, i);
    const valor = par.slice(i + 1);
    if (clave === 'salida' && UUID.test(valor)) salida.push(valor);
    else if (clave === 'personas' && /^\d{1,3}$/.test(valor)) {
      const n = Number(valor);
      if (n >= 1 && n <= MAX_PERSONAS) personas.push(String(n));
    }
  }
  const partes: string[] = [];
  if (salida.length > 0) partes.push(`salida=${salida[0]}`);
  if (personas.length > 0) partes.push(`personas=${personas[0]}`);
  return partes.length > 0 ? `?${partes.join('&')}` : '';
}

/**
 * Ruta de la app para un enlace del asistente: `/tour/{negocio}/{tour}[?salida&personas]`.
 * Acepta la ruta relativa de la web o la URL absoluta del sitio. Todo lo que no encaje
 * (otro host, otro locale, segmentos de más o de menos, esquemas raros, `..`) devuelve "/".
 * Nunca devuelve una ruta externa.
 */
export function rutaDesdeEnlaceWeb(
  url: string,
  sitio: string = process.env.EXPO_PUBLIC_SITIO_URL ?? '',
): string {
  if (typeof url !== 'string') return '/';
  let resto = url.trim();
  if (resto === '') return '/';

  if (/^https?:\/\//i.test(resto)) {
    const host = hostDe(resto);
    if (!host || !hostsDelSitio(sitio).includes(host)) return '/';
    resto = resto.replace(/^https?:\/\/[^/?#]+/i, '');
  } else if (!resto.startsWith('/') || resto.startsWith('//')) {
    return '/'; // esquemas (javascript:, data:), rutas sin "/" y URLs sin esquema
  }

  resto = resto.split('#')[0];
  const corte = resto.indexOf('?');
  const ruta = corte < 0 ? resto : resto.slice(0, corte);
  const consulta = corte < 0 ? '' : resto.slice(corte + 1);

  // Sin barra final: "/es/a/b/" también vale; "//" o segmentos vacíos no.
  const segmentos = ruta.replace(/\/$/, '').split('/').slice(1);
  if (segmentos.length !== 3) return '/';
  const [locale, negocio, tour] = segmentos;
  if (locale !== 'es' && locale !== 'en') return '/';
  if (!SLUG.test(negocio) || !SLUG.test(tour)) return '/';

  return `/tour/${negocio}/${tour}${consultaValida(consulta)}`;
}
