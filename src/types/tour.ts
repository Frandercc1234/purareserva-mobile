import type { Database } from '@/types/database';

type Tour = Database['public']['Tables']['tours']['Row'];

/** Tour activo con el negocio al que pertenece (lo que muestran las tarjetas). */
export type TourLista = Tour & {
  negocios: { id: string; slug: string; nombre: string };
};

/** Salida con cupo libre ya calculado (cupo - ocupados). */
export type SalidaDisponible = {
  id: string;
  inicia_en: string;
  libres: number;
};

/** Salida con lo mínimo para saber qué tour tiene cupo qué día (filtro por fecha). */
export type SalidaProxima = {
  tour_id: string;
  inicia_en: string;
  libres: number;
};
