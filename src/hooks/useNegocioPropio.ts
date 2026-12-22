import { useQuery } from '@tanstack/react-query';
import { useSesionDueno } from '@/hooks/useSesionDueno';
import { CLAVE_NEGOCIO_PROPIO } from '@/lib/query';
import { consultarComoDueno } from '@/lib/sesion';
import type { ClienteSupabase } from '@/lib/supabase';

export type NegocioPropio = { id: string; slug: string; nombre: string };

/**
 * Negocio del usuario, o null si no tiene (la app no lo crea). Siempre por `owner_id`: RLS
 * también deja ver los demás negocios activos.
 */
export async function consultarNegocioPropio(
  supabase: ClienteSupabase,
  userId: string,
): Promise<NegocioPropio | null> {
  const { data, error } = await supabase
    .from('negocios')
    .select('id, slug, nombre')
    .eq('owner_id', userId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export function useNegocioPropio() {
  const userId = useSesionDueno().usuario?.id ?? null;
  return useQuery({
    queryKey: [CLAVE_NEGOCIO_PROPIO, userId],
    enabled: userId !== null,
    staleTime: 5 * 60 * 1000,
    queryFn: () =>
      consultarComoDueno(userId!, (supabase) =>
        consultarNegocioPropio(supabase, userId!),
      ),
  });
}
