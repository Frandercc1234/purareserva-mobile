import { useQuery } from '@tanstack/react-query';
import { obtenerSupabase } from '@/lib/supabase';
import { uuid } from '@/lib/validaciones';
import type { Database } from '@/types/database';

type Tour = Pick<
  Database['public']['Tables']['tours']['Row'],
  'slug' | 'nombre_es' | 'nombre_en' | 'precio_cents'
>;
type Negocio = Pick<
  Database['public']['Tables']['negocios']['Row'],
  'slug' | 'nombre' | 'deposito_pct'
>;

/** Salida con su tour y su negocio: lo que necesita la pantalla de reservar. Sin tokens. */
export type SalidaReserva = {
  id: string;
  inicia_en: string;
  estado: Database['public']['Enums']['estado_salida'];
  libres: number;
  tour: Tour;
  negocio: Negocio;
};

/**
 * Se puede reservar con las mismas reglas que `crear_reserva` y la página del tour:
 * programada, con más de 1 hora de anticipación y con cupo. Se calcula al mostrar
 * (no al consultar) porque los datos pueden venir de la caché guardada.
 */
export function salidaReservable(
  s: Pick<SalidaReserva, 'estado' | 'inicia_en' | 'libres'>,
  ahora = Date.now(),
): boolean {
  return (
    s.estado === 'programada' &&
    Date.parse(s.inicia_en) > ahora + 60 * 60 * 1000 &&
    s.libres > 0
  );
}

/**
 * Datos públicos de una salida. `null` si no existe, no está programada, ya empezó o su
 * tour o negocio no están activos. Se filtra acá además de en RLS (`salidas_publico`): con
 * sesión, el dueño también puede leer sus salidas canceladas y pasadas. Con `habilitada`
 * en false no consulta (el asistente solo la pide cuando hay una reserva escrita por
 * consultar).
 */
export function useSalida(id: string, habilitada = true) {
  return useQuery({
    queryKey: ['salida', id],
    enabled: habilitada,
    staleTime: 60 * 1000,
    queryFn: async (): Promise<SalidaReserva | null> => {
      if (!uuid.safeParse(id).success) return null;
      const supabase = obtenerSupabase();

      const { data: s, error } = await supabase
        .from('salidas_ocupacion')
        .select('id, tour_id, negocio_id, inicia_en, cupo, ocupados, estado')
        .eq('id', id)
        .eq('estado', 'programada')
        .gt('inicia_en', new Date().toISOString())
        .maybeSingle();
      if (error) throw error;
      if (!s?.id || !s.inicia_en || !s.tour_id || !s.negocio_id) return null;

      const [tour, negocio] = await Promise.all([
        supabase
          .from('tours')
          .select('slug, nombre_es, nombre_en, precio_cents')
          .eq('id', s.tour_id)
          .eq('activo', true)
          .maybeSingle(),
        supabase
          .from('negocios')
          .select('slug, nombre, deposito_pct')
          .eq('id', s.negocio_id)
          .eq('activo', true)
          .maybeSingle(),
      ]);
      if (tour.error) throw tour.error;
      if (negocio.error) throw negocio.error;
      if (!tour.data || !negocio.data) return null;

      return {
        id: s.id,
        inicia_en: s.inicia_en,
        estado: s.estado,
        libres: (s.cupo ?? 0) - (s.ocupados ?? 0),
        tour: tour.data,
        negocio: negocio.data,
      };
    },
  });
}
