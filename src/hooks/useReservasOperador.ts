import { useQuery } from '@tanstack/react-query';
import { useNegocioPropio } from '@/hooks/useNegocioPropio';
import { useSesionDueno } from '@/hooks/useSesionDueno';
import { CLAVE_RESERVAS_OPERADOR } from '@/lib/query';
import { consultarComoDueno } from '@/lib/sesion';
import type { ClienteSupabase } from '@/lib/supabase';
import type { Database } from '@/types/database';

type EstadoReserva = Database['public']['Enums']['estado_reserva'];

export type ReservaOperador = {
  id: string;
  nombre: string;
  personas: number;
  estado: EstadoReserva;
  deposito_cents: number;
  inicia_en: string;
  tour_nombre: string;
};

/**
 * Últimas 100 reservas del negocio. Pide solo lo que se muestra: nunca email, teléfono,
 * `token_hash` ni datos de Stripe.
 */
export async function consultarReservasOperador(
  supabase: ClienteSupabase,
  negocioId: string,
  estado: EstadoReserva | 'todas' = 'todas',
): Promise<ReservaOperador[]> {
  let consulta = supabase
    .from('reservas')
    .select(
      'id, nombre, personas, estado, deposito_cents, salidas(inicia_en, tours(nombre_es))',
    )
    .eq('negocio_id', negocioId);
  if (estado !== 'todas') consulta = consulta.eq('estado', estado);
  const { data, error } = await consulta
    .order('creado_en', { ascending: false })
    .limit(100);
  if (error) throw error;
  return (data ?? []).map(({ salidas, ...reserva }) => ({
    ...reserva,
    inicia_en: salidas.inicia_en,
    tour_nombre: salidas.tours.nombre_es,
  }));
}

/** Tiene nombres de clientes: solo en memoria (`persist: false`), nunca en `pr.query`. */
export function useReservasOperador(estado: EstadoReserva | 'todas' = 'todas') {
  const userId = useSesionDueno().usuario?.id ?? null;
  const negocioId = useNegocioPropio().data?.id ?? null;
  return useQuery({
    queryKey: [CLAVE_RESERVAS_OPERADOR, userId, negocioId, estado],
    enabled: userId !== null && negocioId !== null,
    staleTime: 60 * 1000,
    meta: { persist: false },
    queryFn: () =>
      consultarComoDueno(userId!, (supabase) =>
        consultarReservasOperador(supabase, negocioId!, estado),
      ),
  });
}
