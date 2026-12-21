import { diaCR } from '@/lib/fechas';
import type { Idioma } from '@/lib/i18n';
import type { SalidaProxima } from '@/types/tour';

/** Rangos de duración que no se solapan: <= 120, > 120 y <= 240, > 240 minutos. */
export type RangoDuracion = 'corta' | 'media' | 'larga';

export type FiltrosTour = {
  negocioId: string | null;
  /** Día calendario en Costa Rica ("2026-12-22"). */
  dia: string | null;
  /** Precio máximo por persona, en centavos. */
  precioMaxCents: number | null;
  duracion: RangoDuracion | null;
};

export const FILTROS_VACIOS: FiltrosTour = {
  negocioId: null,
  dia: null,
  precioMaxCents: null,
  duracion: null,
};

/** Opciones de precio máximo: US$50, US$75 y US$100. */
export const PRECIOS_MAXIMOS_CENTS = [5000, 7500, 10000] as const;

export const RANGOS_DURACION: readonly RangoDuracion[] = [
  'corta',
  'media',
  'larga',
];

/** Lo mínimo que se necesita de un tour para filtrarlo. */
type TourFiltrable = {
  id: string;
  negocio_id: string;
  nombre_es: string;
  nombre_en: string;
  precio_cents: number;
  duracion_min: number;
};

/** Minúsculas y sin tildes: "Rincón" -> "rincon". */
export function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

/**
 * Búsqueda por nombre, sin tildes ni mayúsculas. Busca en el nombre del idioma actual y
 * también en el del otro idioma. Un texto vacío no filtra.
 */
export function coincideBusqueda(
  tour: Pick<TourFiltrable, 'nombre_es' | 'nombre_en'>,
  texto: string,
  idioma: Idioma,
): boolean {
  const buscado = normalizar(texto);
  if (!buscado) return true;
  const [propio, otro] =
    idioma === 'en'
      ? [tour.nombre_en, tour.nombre_es]
      : [tour.nombre_es, tour.nombre_en];
  return (
    normalizar(propio).includes(buscado) || normalizar(otro).includes(buscado)
  );
}

export function enRangoDuracion(minutos: number, rango: RangoDuracion) {
  if (rango === 'corta') return minutos <= 120;
  if (rango === 'media') return minutos > 120 && minutos <= 240;
  return minutos > 240;
}

/** Días (en Costa Rica, ordenados) que tienen al menos una salida con cupo libre. */
export function diasConCupo(salidas: readonly SalidaProxima[]): string[] {
  const dias = new Set<string>();
  // Salidas que empiezan en menos de 1 h ya no se reservan (la caché puede traer viejas).
  const desde = Date.now() + 60 * 60 * 1000;
  for (const s of salidas) {
    if (s.libres > 0 && new Date(s.inicia_en).getTime() > desde)
      dias.add(diaCR(s.inicia_en));
  }
  return [...dias].sort();
}

/** Cuántos de los 4 filtros están activos (la búsqueda de texto no cuenta). */
export function contarFiltros(f: FiltrosTour): number {
  return [f.negocioId, f.dia, f.precioMaxCents, f.duracion].filter(
    (v) => v !== null,
  ).length;
}

/** Aplica la búsqueda y los 4 filtros a la vez. */
export function filtrarTours<T extends TourFiltrable>(
  tours: readonly T[],
  opciones: {
    texto: string;
    filtros: FiltrosTour;
    salidas: readonly SalidaProxima[];
    idioma: Idioma;
  },
): T[] {
  const { texto, filtros, salidas, idioma } = opciones;
  // Tours con cupo en el día elegido.
  const conCupoEseDia = filtros.dia
    ? new Set(
        salidas
          .filter((s) => s.libres > 0 && diaCR(s.inicia_en) === filtros.dia)
          .map((s) => s.tour_id),
      )
    : null;

  return tours.filter(
    (t) =>
      coincideBusqueda(t, texto, idioma) &&
      (filtros.negocioId === null || t.negocio_id === filtros.negocioId) &&
      (conCupoEseDia === null || conCupoEseDia.has(t.id)) &&
      (filtros.precioMaxCents === null ||
        t.precio_cents <= filtros.precioMaxCents) &&
      (filtros.duracion === null ||
        enRangoDuracion(t.duracion_min, filtros.duracion)),
  );
}
