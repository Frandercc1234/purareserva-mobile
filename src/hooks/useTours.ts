import { useQuery } from '@tanstack/react-query';
import { obtenerSupabase } from '@/lib/supabase';
import type { SalidaProxima, TourLista } from '@/types/tour';

const MIN = 60 * 1000;
const HORA = 60 * MIN;
const DIA = 24 * HORA;

/** Tours activos de negocios activos (RLS) con el negocio al que pertenecen. */
export function useTours() {
  return useQuery({
    queryKey: ['tours'],
    staleTime: 5 * MIN,
    queryFn: async (): Promise<TourLista[]> => {
      const { data, error } = await obtenerSupabase()
        .from('tours')
        .select('*, negocios(id, slug, nombre)')
        .eq('activo', true)
        .order('creado_en', { ascending: true });
      if (error) throw error;
      return (data ?? []).flatMap((t) =>
        t.negocios ? [{ ...t, negocios: t.negocios }] : [],
      );
    },
  });
}

/**
 * Salidas programadas de los próximos 14 días, para el filtro por fecha.
 * Igual que la pantalla del tour, deja afuera las que empiezan en menos de 1 hora.
 */
export function useSalidasProximas() {
  return useQuery({
    queryKey: ['salidas-14d'],
    staleTime: MIN,
    queryFn: async (): Promise<SalidaProxima[]> => {
      const ahora = Date.now();
      const { data, error } = await obtenerSupabase()
        .from('salidas_ocupacion')
        .select('tour_id, inicia_en, cupo, ocupados')
        .eq('estado', 'programada')
        .gt('inicia_en', new Date(ahora + HORA).toISOString())
        .lt('inicia_en', new Date(ahora + 14 * DIA).toISOString())
        .order('inicia_en', { ascending: true })
        .limit(1000);
      if (error) throw error;
      return (data ?? []).flatMap((s) =>
        s.tour_id && s.inicia_en
          ? [
              {
                tour_id: s.tour_id,
                inicia_en: s.inicia_en,
                libres: (s.cupo ?? 0) - (s.ocupados ?? 0),
              },
            ]
          : [],
      );
    },
  });
}
