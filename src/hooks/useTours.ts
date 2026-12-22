import { useQuery } from '@tanstack/react-query';
import { type ClienteSupabase, obtenerSupabase } from '@/lib/supabase';
import type { SalidaProxima, TourLista } from '@/types/tour';

const MIN = 60 * 1000;
const HORA = 60 * MIN;
const DIA = 24 * HORA;

/**
 * Tours activos de negocios activos, con el negocio al que pertenecen. Los filtros van en
 * la consulta y no solo en RLS: con sesión, RLS también deja ver al dueño lo suyo inactivo,
 * y Explorar tiene que mostrar lo mismo con sesión que sin ella.
 */
export async function consultarTours(
  supabase: ClienteSupabase,
): Promise<TourLista[]> {
  const { data, error } = await supabase
    .from('tours')
    .select('*, negocios!inner(id, slug, nombre)')
    .eq('activo', true)
    .eq('negocios.activo', true)
    .order('creado_en', { ascending: true });
  if (error) throw error;
  return data ?? [];
}

/**
 * Salidas programadas de los próximos 14 días, de tours y negocios activos (mismo motivo
 * que `consultarTours`). Deja afuera las que empiezan en menos de 1 hora, igual que la
 * pantalla del tour.
 */
export async function consultarSalidasProximas(
  supabase: ClienteSupabase,
): Promise<SalidaProxima[]> {
  const ahora = Date.now();
  const { data, error } = await supabase
    .from('salidas_ocupacion')
    .select(
      'tour_id, inicia_en, cupo, ocupados, tours!inner(id), negocios!inner(id)',
    )
    .eq('estado', 'programada')
    .eq('tours.activo', true)
    .eq('negocios.activo', true)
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
}

export function useTours() {
  return useQuery({
    queryKey: ['tours'],
    staleTime: 5 * MIN,
    queryFn: () => consultarTours(obtenerSupabase()),
  });
}

/** Para el filtro por fecha de Explorar. */
export function useSalidasProximas() {
  return useQuery({
    queryKey: ['salidas-14d'],
    staleTime: MIN,
    queryFn: () => consultarSalidasProximas(obtenerSupabase()),
  });
}
