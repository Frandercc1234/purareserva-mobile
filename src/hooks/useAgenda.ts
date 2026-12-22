import { useQuery } from '@tanstack/react-query';
import { useNegocioPropio } from '@/hooks/useNegocioPropio';
import { useSesionDueno } from '@/hooks/useSesionDueno';
import { CLAVE_AGENDA } from '@/lib/query';
import { consultarComoDueno } from '@/lib/sesion';
import type { ClienteSupabase } from '@/lib/supabase';

const DIA = 24 * 60 * 60 * 1000;

/** Salida de la agenda del dueño. Sin datos de clientes: puede guardarse en `pr.query`. */
export type SalidaAgenda = {
  id: string;
  tour_nombre: string;
  inicia_en: string;
  cupo: number;
  ocupados: number;
};

/**
 * Salidas programadas del negocio en los próximos 7 días. Siempre por `negocio_id`: RLS
 * también deja ver las salidas públicas de los demás negocios.
 */
export async function consultarAgenda(
  supabase: ClienteSupabase,
  negocioId: string,
): Promise<SalidaAgenda[]> {
  const ahora = Date.now();
  const { data, error } = await supabase
    .from('salidas_ocupacion')
    .select('id, tour_nombre, inicia_en, cupo, ocupados')
    .eq('negocio_id', negocioId)
    .eq('estado', 'programada')
    .gte('inicia_en', new Date(ahora).toISOString())
    .lt('inicia_en', new Date(ahora + 7 * DIA).toISOString())
    .order('inicia_en', { ascending: true })
    .limit(500);
  if (error) throw error;
  return (data ?? []).map((s) => ({ ...s, ocupados: s.ocupados ?? 0 }));
}

export function useAgenda() {
  const userId = useSesionDueno().usuario?.id ?? null;
  const negocioId = useNegocioPropio().data?.id ?? null;
  return useQuery({
    queryKey: [CLAVE_AGENDA, userId, negocioId],
    enabled: userId !== null && negocioId !== null,
    staleTime: 60 * 1000,
    queryFn: () =>
      consultarComoDueno(userId!, (supabase) =>
        consultarAgenda(supabase, negocioId!),
      ),
  });
}
