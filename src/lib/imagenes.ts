/** Imagen de respaldo del sitio web, para tours sin foto. */
export const IMAGEN_RESPALDO = '/placeholder-tour.jpg';

/**
 * URL absoluta de `imagen_url`. Si empieza con "/" es una ruta del sitio web y se le antepone
 * `EXPO_PUBLIC_SITIO_URL`; si es `null` se usa la imagen de respaldo del sitio.
 */
export function urlImagen(
  imagenUrl: string | null | undefined,
  sitio: string = process.env.EXPO_PUBLIC_SITIO_URL ?? '',
): string {
  const base = sitio.replace(/\/+$/, '');
  const ruta = imagenUrl || IMAGEN_RESPALDO;
  return ruta.startsWith('/') ? `${base}${ruta}` : ruta;
}
